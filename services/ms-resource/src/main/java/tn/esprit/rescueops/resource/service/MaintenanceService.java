package tn.esprit.rescueops.resource.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tn.esprit.rescueops.common.error.ConflictException;
import tn.esprit.rescueops.common.error.NotFoundException;
import tn.esprit.rescueops.resource.domain.*;
import tn.esprit.rescueops.resource.dto.MaintenanceRequest;
import tn.esprit.rescueops.resource.dto.MaintenanceResponse;
import tn.esprit.rescueops.resource.repository.AmbulanceRepository;
import tn.esprit.rescueops.resource.repository.MaintenanceRepository;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** BF-04 : maintenances. Une maintenance démarrée immobilise l'ambulance jusqu'à sa fin. */
@Service
public class MaintenanceService {

    private final MaintenanceRepository maintenances;
    private final AmbulanceRepository ambulances;

    public MaintenanceService(MaintenanceRepository maintenances, AmbulanceRepository ambulances) {
        this.maintenances = maintenances;
        this.ambulances = ambulances;
    }

    @Transactional(readOnly = true)
    public List<MaintenanceResponse> lister(StatutMaintenance statut, UUID ambulanceId) {
        return maintenances.rechercher(statut, ambulanceId).stream().map(MaintenanceResponse::de).toList();
    }

    @Transactional
    public MaintenanceResponse planifier(MaintenanceRequest req, String acteur) {
        Maintenance m = new Maintenance();
        m.setAmbulance(ambulances.verrouiller(req.ambulanceId()).orElseThrow(AmbulanceService::introuvable));
        m.setType(req.type());
        m.setDescription(Textes.nettoyer(req.description()));
        m.setDatePrevue(req.datePrevue());
        m.setStatut(StatutMaintenance.PLANIFIEE);
        m.setCreePar(acteur);
        return MaintenanceResponse.de(maintenances.save(m));
    }

    @Transactional
    public MaintenanceResponse demarrer(UUID id) {
        Maintenance m = chargerEtVerrouiller(id, StatutMaintenance.PLANIFIEE);
        if (m.getAmbulance().getStatut() != Disponibilite.DISPONIBLE) {
            throw new ConflictException("AMBULANCE_OCCUPEE",
                    "L'ambulance " + m.getAmbulance().getImmatriculation() + " est réservée, en mission ou déjà en maintenance.");
        }
        m.getAmbulance().setStatut(Disponibilite.EN_MAINTENANCE);
        m.setStatut(StatutMaintenance.EN_COURS);
        m.setDemarreeLe(Instant.now());
        return MaintenanceResponse.de(m);
    }

    @Transactional
    public MaintenanceResponse terminer(UUID id) {
        Maintenance m = chargerEtVerrouiller(id, StatutMaintenance.EN_COURS);
        m.getAmbulance().setStatut(Disponibilite.DISPONIBLE);
        m.setStatut(StatutMaintenance.TERMINEE);
        m.setTermineeLe(Instant.now());
        return MaintenanceResponse.de(m);
    }

    @Transactional
    public MaintenanceResponse annuler(UUID id) {
        Maintenance m = chargerEtVerrouiller(id, StatutMaintenance.PLANIFIEE);
        m.setStatut(StatutMaintenance.ANNULEE);
        return MaintenanceResponse.de(m);
    }

    private Maintenance chargerEtVerrouiller(UUID id, StatutMaintenance attendu) {
        Maintenance m = maintenances.findById(id).orElseThrow(() -> new NotFoundException("Maintenance introuvable."));
        if (m.getStatut() != attendu) {
            throw new ConflictException("TRANSITION_INVALIDE",
                    "Action impossible : la maintenance est au statut " + m.getStatut() + ".");
        }
        ambulances.verrouiller(m.getAmbulance().getId()).orElseThrow(AmbulanceService::introuvable);
        return m;
    }
}
