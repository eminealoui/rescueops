package tn.esprit.rescueops.resource.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tn.esprit.rescueops.resource.domain.*;
import tn.esprit.rescueops.resource.dto.AmbulanceResponse;
import tn.esprit.rescueops.resource.dto.DisponibiliteResponse;
import tn.esprit.rescueops.resource.dto.MotifIndisponibilite;
import tn.esprit.rescueops.resource.dto.RessourceDisponible;
import tn.esprit.rescueops.resource.repository.AmbulanceRepository;
import tn.esprit.rescueops.resource.repository.CreneauGardeRepository;
import tn.esprit.rescueops.resource.repository.EquipementRepository;
import tn.esprit.rescueops.resource.repository.MaintenanceRepository;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/** BF-05 : disponibilités du parc selon les plannings, les équipages, le matériel et les maintenances. */
@Service
public class DisponibiliteService {

    static final List<StatutMaintenance> OUVERTES = List.of(StatutMaintenance.PLANIFIEE, StatutMaintenance.EN_COURS);
    private static final String TYPE_AMBULANCE = "AMBULANCE";

    private final AmbulanceRepository ambulances;
    private final EquipementRepository equipements;
    private final MaintenanceRepository maintenances;
    private final CreneauGardeRepository creneaux;
    private final CompatibiliteService compatibilite;

    public DisponibiliteService(AmbulanceRepository ambulances, EquipementRepository equipements,
                                MaintenanceRepository maintenances, CreneauGardeRepository creneaux,
                                CompatibiliteService compatibilite) {
        this.ambulances = ambulances;
        this.equipements = equipements;
        this.maintenances = maintenances;
        this.creneaux = creneaux;
        this.compatibilite = compatibilite;
    }

    /** État de tout le parc à une date (maintenant si null), avec les motifs d'indisponibilité. */
    @Transactional(readOnly = true)
    public List<DisponibiliteResponse> consulter(Instant date) {
        return evaluerParc(date).stream()
                .map(e -> new DisponibiliteResponse(AmbulanceResponse.de(e.ambulance()), e.motifs().isEmpty(), e.motifs()))
                .toList();
    }

    /**
     * Ressources immédiatement réservables, au format attendu par ms-dispatch.
     * L'unité réservable est l'ambulance : son équipe et son matériel partent avec elle. Les filtres EQUIPE et
     * EQUIPEMENT renvoient donc une liste vide.
     */
    @Transactional(readOnly = true)
    public List<RessourceDisponible> disponibles(String type) {
        if (type != null && !type.isBlank() && !TYPE_AMBULANCE.equalsIgnoreCase(type)) {
            return List.of();
        }
        return evaluerParc(null).stream().filter(e -> e.motifs().isEmpty()).map(e -> {
            Ambulance a = e.ambulance();
            return new RessourceDisponible(a.getId(), a.getImmatriculation(), TYPE_AMBULANCE, true, a.getLatitude(),
                    a.getLongitude(), a.getEquipe().getCompetences().stream().map(Enum::name).sorted().toList());
        }).toList();
    }

    /** Contrôle d'une seule ambulance, déjà verrouillée par l'appelant. */
    List<MotifIndisponibilite> motifs(Ambulance a) {
        Instant maintenant = Instant.now();
        boolean deGarde = a.getEquipe() != null
                && creneaux.equipesDeGarde(maintenant).contains(a.getEquipe().getId());
        return compatibilite.evaluer(a, equipements.findByAmbulanceId(a.getId()),
                maintenances.findByAmbulanceIdAndStatutIn(a.getId(), OUVERTES), deGarde, maintenant, false);
    }

    private record Evaluation(Ambulance ambulance, List<MotifIndisponibilite> motifs) {
    }

    /** Un nombre fixe de requêtes, quelle que soit la taille du parc. */
    private List<Evaluation> evaluerParc(Instant date) {
        Instant maintenant = Instant.now();
        Instant instant = date == null ? maintenant : date;
        boolean futur = instant.isAfter(maintenant.plus(Duration.ofMinutes(1)));
        Map<UUID, List<Equipement>> materiel = equipements.findByAmbulanceIsNotNull().stream()
                .collect(Collectors.groupingBy(e -> e.getAmbulance().getId()));
        Map<UUID, List<Maintenance>> travaux = maintenances.findByStatutIn(OUVERTES).stream()
                .collect(Collectors.groupingBy(m -> m.getAmbulance().getId()));
        Set<UUID> deGarde = creneaux.equipesDeGarde(instant);

        List<Evaluation> resultat = new ArrayList<>();
        for (Ambulance a : ambulances.rechercher(null, null)) {
            boolean garde = a.getEquipe() != null && deGarde.contains(a.getEquipe().getId());
            resultat.add(new Evaluation(a, compatibilite.evaluer(a, materiel.getOrDefault(a.getId(), List.of()),
                    travaux.getOrDefault(a.getId(), List.of()), garde, instant, futur)));
        }
        return resultat;
    }
}
