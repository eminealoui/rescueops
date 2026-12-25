package tn.esprit.rescueops.resource.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Limit;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tn.esprit.rescueops.common.error.BusinessRuleException;
import tn.esprit.rescueops.common.error.ConflictException;
import tn.esprit.rescueops.common.error.NotFoundException;
import tn.esprit.rescueops.resource.domain.*;
import tn.esprit.rescueops.resource.dto.MotifIndisponibilite;
import tn.esprit.rescueops.resource.dto.ReservationResponse;
import tn.esprit.rescueops.resource.dto.ReserverRequest;
import tn.esprit.rescueops.resource.event.ReservationChangee;
import tn.esprit.rescueops.resource.repository.AmbulanceRepository;
import tn.esprit.rescueops.resource.repository.EquipeSecoursRepository;
import tn.esprit.rescueops.resource.repository.EvenementTraiteRepository;
import tn.esprit.rescueops.resource.repository.ReservationRepository;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * BF-06 : réserver et libérer une ambulance, sans double affectation (BNF-05).
 * <p>
 * Chaque opération verrouille d'abord la ligne de l'ambulance (SELECT ... FOR UPDATE), puis vérifie, puis écrit,
 * dans une seule transaction. En dernier recours, l'index unique uk_reservation_active refuse une 2e réservation active.
 */
@Service
public class ReservationService {

    private static final Logger log = LoggerFactory.getLogger(ReservationService.class);
    private static final Limit TAILLE_HISTORIQUE = Limit.of(100);
    /** Auteur des libérations automatiques. */
    private static final String SYSTEME = "SYSTEME";

    private final AmbulanceRepository ambulances;
    private final EquipeSecoursRepository equipes;
    private final ReservationRepository reservations;
    private final EvenementTraiteRepository traites;
    private final DisponibiliteService disponibilites;
    private final ApplicationEventPublisher events;

    public ReservationService(AmbulanceRepository ambulances, EquipeSecoursRepository equipes,
                              ReservationRepository reservations, EvenementTraiteRepository traites,
                              DisponibiliteService disponibilites, ApplicationEventPublisher events) {
        this.ambulances = ambulances;
        this.equipes = equipes;
        this.reservations = reservations;
        this.traites = traites;
        this.disponibilites = disponibilites;
        this.events = events;
    }

    @Transactional(readOnly = true)
    public List<ReservationResponse> historique(UUID ambulanceId, StatutReservation statut) {
        return reservations.historique(ambulanceId, statut, TAILLE_HISTORIQUE).stream()
                .map(ReservationResponse::de).toList();
    }

    @Transactional(readOnly = true)
    public ReservationResponse trouver(UUID id) {
        return reservations.findById(id).map(ReservationResponse::de).orElseThrow(
                () -> new NotFoundException("RESERVATION_INTROUVABLE", "Cette réservation n'existe pas."));
    }

    /** 409 si l'ambulance est déjà prise, 422 si elle est libre mais ne peut pas partir (équipage, matériel...). */
    @Transactional
    public ReservationResponse reserver(UUID ambulanceId, ReserverRequest req, String acteur) {
        Ambulance a = verrouiller(ambulanceId);
        if (a.getStatut() != Disponibilite.DISPONIBLE) {
            throw new ConflictException("AMBULANCE_INDISPONIBLE",
                    "L'ambulance " + a.getImmatriculation() + " n'est plus disponible.");
        }
        List<MotifIndisponibilite> motifs = disponibilites.motifs(a);
        if (!motifs.isEmpty()) {
            throw new BusinessRuleException("AMBULANCE_INCOMPATIBLE", "L'ambulance " + a.getImmatriculation()
                    + " ne peut pas partir. " + motifs.stream().map(MotifIndisponibilite::message)
                    .collect(Collectors.joining(" ; ")) + ".");
        }
        a.setStatut(Disponibilite.RESERVEE);
        a.getEquipe().setStatut(StatutEquipe.ENGAGEE);

        Reservation r = new Reservation();
        r.setAmbulance(a);
        r.setMissionId(req == null ? null : req.missionId());
        r.setIncidentId(req == null ? null : Textes.nettoyer(req.incidentId()));
        r.setStatut(StatutReservation.ACTIVE);
        r.setReserveePar(acteur);
        r.setReserveeLe(Instant.now());
        reservations.save(r);
        events.publishEvent(ReservationChangee.de(r));
        return ReservationResponse.de(r);
    }

    /** Départ sur intervention : RESERVEE vers EN_MISSION. */
    @Transactional
    public void partir(UUID ambulanceId) {
        Ambulance a = verrouiller(ambulanceId);
        if (a.getStatut() != Disponibilite.RESERVEE) {
            throw new ConflictException("TRANSITION_INVALIDE",
                    "Seule une ambulance réservée peut partir en mission (statut actuel : " + a.getStatut() + ").");
        }
        a.setStatut(Disponibilite.EN_MISSION);
    }

    @Transactional
    public ReservationResponse liberer(UUID ambulanceId, String acteur) {
        Ambulance a = verrouiller(ambulanceId);
        Reservation r = reservations.verrouillerParStatut(ambulanceId, StatutReservation.ACTIVE)
                .orElseThrow(() -> new ConflictException("AUCUNE_RESERVATION",
                        "L'ambulance " + a.getImmatriculation() + " n'est pas réservée."));
        clore(a, r, acteur);
        return ReservationResponse.de(r);
    }

    /**
     * Fin de mission reçue de ms-intervention. L'eventId est enregistré dans la MÊME transaction que la libération :
     * un message livré deux fois n'a qu'un seul effet (BNF-08).
     *
     * @param ambulanceId ambulance citée par l'événement, ou null : elle est alors retrouvée par la mission
     */
    @Transactional
    public void terminerMission(UUID eventId, Instant survenuLe, UUID missionId, UUID ambulanceId) {
        if (traites.existsById(eventId)) {
            return;
        }
        traites.save(new EvenementTraite(eventId, Instant.now()));
        List<UUID> concernees = List.of();
        if (ambulanceId != null) {
            concernees = List.of(ambulanceId);
        } else if (missionId != null) {
            concernees = reservations.ambulancesDeLaMission(missionId, StatutReservation.ACTIVE).stream().sorted().toList();
        }
        int liberees = 0;
        for (UUID id : concernees) {
            Ambulance a = verrouillerSiPresente(id);
            Reservation r = a == null ? null
                    : reservations.verrouillerParStatut(id, StatutReservation.ACTIVE).orElse(null);
            if (r != null && concerne(r, missionId, survenuLe)) {
                clore(a, r, SYSTEME);
                liberees++;
            }
        }
        if (liberees == 0) {
            log.warn("mission.terminee {} : aucune réservation active à libérer (mission {}, ambulance {})",
                    eventId, missionId, ambulanceId);
        } else {
            log.info("mission.terminee {} : {} ambulance(s) libérée(s)", missionId, liberees);
        }
    }

    /** Un message en retard ne doit jamais libérer une ambulance déjà repartie pour une AUTRE mission. */
    private static boolean concerne(Reservation r, UUID missionId, Instant survenuLe) {
        if (r.getMissionId() != null && missionId != null) {
            return r.getMissionId().equals(missionId);
        }
        return survenuLe == null || !r.getReserveeLe().isAfter(survenuLe);
    }

    private void clore(Ambulance a, Reservation r, String acteur) {
        r.setStatut(StatutReservation.LIBEREE);
        r.setLibereePar(acteur);
        r.setLibereeLe(Instant.now());
        a.setStatut(Disponibilite.DISPONIBLE);
        if (a.getEquipe() != null) {
            a.getEquipe().setStatut(StatutEquipe.DISPONIBLE);
        }
        events.publishEvent(ReservationChangee.de(r));
    }

    /** Verrouille l'ambulance PUIS son équipe : le statut de l'équipe ne peut plus changer pendant l'opération. */
    private Ambulance verrouiller(UUID id) {
        Ambulance a = verrouillerSiPresente(id);
        if (a == null) {
            throw AmbulanceService.introuvable();
        }
        return a;
    }

    private Ambulance verrouillerSiPresente(UUID id) {
        Ambulance a = ambulances.verrouiller(id).orElse(null);
        if (a != null && a.getEquipe() != null) {
            equipes.verrouiller(a.getEquipe().getId());
        }
        return a;
    }
}
