package tn.esprit.rescueops.resource.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tn.esprit.rescueops.common.error.BusinessRuleException;
import tn.esprit.rescueops.common.error.ConflictException;
import tn.esprit.rescueops.common.error.NotFoundException;
import tn.esprit.rescueops.resource.domain.*;
import tn.esprit.rescueops.resource.dto.CreneauRequest;
import tn.esprit.rescueops.resource.dto.CreneauResponse;
import tn.esprit.rescueops.resource.dto.EquipeRequest;
import tn.esprit.rescueops.resource.dto.EquipeResponse;
import tn.esprit.rescueops.resource.repository.AmbulanceRepository;
import tn.esprit.rescueops.resource.repository.CreneauGardeRepository;
import tn.esprit.rescueops.resource.repository.EquipeSecoursRepository;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

/** BF-04 et BF-05 : équipes de secours et planning de garde. */
@Service
public class EquipeService {

    private static final Duration DUREE_MAX = Duration.ofHours(24);

    private final EquipeSecoursRepository equipes;
    private final AmbulanceRepository ambulances;
    private final CreneauGardeRepository creneaux;

    public EquipeService(EquipeSecoursRepository equipes, AmbulanceRepository ambulances, CreneauGardeRepository creneaux) {
        this.equipes = equipes;
        this.ambulances = ambulances;
        this.creneaux = creneaux;
    }

    @Transactional(readOnly = true)
    public List<EquipeResponse> lister() {
        Map<UUID, Ambulance> parEquipe = ambulances.avecEquipe().stream()
                .collect(Collectors.toMap(a -> a.getEquipe().getId(), Function.identity()));
        Set<UUID> deGarde = creneaux.equipesDeGarde(Instant.now());
        return equipes.findByActifTrueOrderByNomAsc().stream()
                .map(e -> EquipeResponse.de(e, parEquipe.get(e.getId()), deGarde.contains(e.getId()))).toList();
    }

    @Transactional(readOnly = true)
    public EquipeResponse trouver(UUID id) {
        return reponse(equipes.findById(id).filter(EquipeSecours::isActif).orElseThrow(EquipeService::introuvable));
    }

    @Transactional
    public EquipeResponse creer(EquipeRequest req) {
        EquipeSecours e = new EquipeSecours();
        e.setStatut(StatutEquipe.DISPONIBLE);
        e.setCreeLe(Instant.now());
        appliquer(e, req);
        return EquipeResponse.de(equipes.save(e), null, false);
    }

    @Transactional
    public EquipeResponse modifier(UUID id, EquipeRequest req) {
        EquipeSecours e = verrouiller(id);
        appliquer(e, req);
        return reponse(e);
    }

    /** Met l'équipe en repos ou la rend disponible. ENGAGEE n'est posé que par une réservation. */
    @Transactional
    public EquipeResponse changerStatut(UUID id, StatutEquipe statut) {
        EquipeSecours e = verrouiller(id);
        if (statut == StatutEquipe.ENGAGEE) {
            throw new BusinessRuleException("STATUT_RESERVE", "Une équipe n'est engagée que par une réservation d'ambulance.");
        }
        refuserSiEngagee(e);
        e.setStatut(statut);
        return reponse(e);
    }

    @Transactional
    public void dissoudre(UUID id) {
        EquipeSecours e = verrouiller(id);
        ambulances.findByEquipeId(id).ifPresent(a -> {
            throw new ConflictException("EQUIPE_AFFECTEE",
                    "Retirez d'abord l'équipe de l'ambulance " + a.getImmatriculation() + ".");
        });
        e.setActif(false);
    }

    /** Créneaux en cours et à venir. */
    @Transactional(readOnly = true)
    public List<CreneauResponse> planning(UUID equipeId) {
        trouver(equipeId);
        return creneaux.findByEquipeIdAndFinAfterOrderByDebutAsc(equipeId, Instant.now()).stream()
                .map(CreneauResponse::de).toList();
    }

    /** L'équipe est verrouillée : deux ajouts simultanés ne peuvent pas créer deux créneaux qui se chevauchent. */
    @Transactional
    public CreneauResponse ajouterCreneau(UUID equipeId, CreneauRequest req) {
        EquipeSecours e = verrouiller(equipeId);
        if (!req.fin().isAfter(req.debut())) {
            throw new BusinessRuleException("CRENEAU_INVALIDE", "La fin du créneau doit suivre son début.");
        }
        if (!req.fin().isAfter(Instant.now())) {
            throw new BusinessRuleException("CRENEAU_INVALIDE", "Ce créneau est déjà passé.");
        }
        if (Duration.between(req.debut(), req.fin()).compareTo(DUREE_MAX) > 0) {
            throw new BusinessRuleException("CRENEAU_INVALIDE", "Une garde ne peut pas dépasser 24 heures.");
        }
        if (creneaux.chevauche(equipeId, req.debut(), req.fin())) {
            throw new ConflictException("CRENEAU_CHEVAUCHANT", "L'équipe a déjà une garde sur cette période.");
        }
        CreneauGarde c = new CreneauGarde();
        c.setEquipe(e);
        c.setDebut(req.debut());
        c.setFin(req.fin());
        return CreneauResponse.de(creneaux.save(c));
    }

    @Transactional
    public void supprimerCreneau(UUID creneauId) {
        creneaux.delete(creneaux.findById(creneauId).orElseThrow(() -> new NotFoundException("Créneau introuvable.")));
    }

    private EquipeResponse reponse(EquipeSecours e) {
        return EquipeResponse.de(e, ambulances.findByEquipeId(e.getId()).orElse(null),
                creneaux.equipesDeGarde(Instant.now()).contains(e.getId()));
    }

    private void appliquer(EquipeSecours e, EquipeRequest req) {
        String nom = req.nom().trim();
        equipes.findByNom(nom).filter(autre -> !autre.getId().equals(e.getId())).ifPresent(x -> {
            throw new ConflictException("EQUIPE_EXISTANTE", "Le nom d'équipe « " + nom + " » est déjà utilisé.");
        });
        Set<Competence> competences = req.competences() == null ? Set.of() : req.competences();
        List<MembreEquipe> membres = req.membres() == null ? List.of()
                : req.membres().stream().map(m -> new MembreEquipe(m.nom().trim(), m.fonction())).toList();
        if (e.getStatut() == StatutEquipe.ENGAGEE
                && !(e.getCompetences().equals(competences) && List.copyOf(e.getMembres()).equals(membres))) {
            refuserSiEngagee(e);
        }
        e.setNom(nom);
        e.setChefUserId(Textes.nettoyer(req.chefUserId()));
        e.getCompetences().retainAll(competences);
        e.getCompetences().addAll(competences);
        e.getMembres().clear();
        e.getMembres().addAll(membres);
    }

    private static void refuserSiEngagee(EquipeSecours e) {
        if (e.getStatut() == StatutEquipe.ENGAGEE) {
            throw new ConflictException("EQUIPE_ENGAGEE",
                    "L'équipe « " + e.getNom() + " » est engagée sur une intervention.");
        }
    }

    private EquipeSecours verrouiller(UUID id) {
        return equipes.verrouiller(id).orElseThrow(EquipeService::introuvable);
    }

    private static NotFoundException introuvable() {
        return new NotFoundException("Équipe introuvable.");
    }
}
