package tn.esprit.rescueops.resource.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tn.esprit.rescueops.common.error.ConflictException;
import tn.esprit.rescueops.common.error.NotFoundException;
import tn.esprit.rescueops.common.security.CurrentUser;
import tn.esprit.rescueops.resource.domain.*;
import tn.esprit.rescueops.resource.dto.AmbulanceRequest;
import tn.esprit.rescueops.resource.dto.AmbulanceResponse;
import tn.esprit.rescueops.resource.repository.AmbulanceRepository;
import tn.esprit.rescueops.resource.repository.EquipeSecoursRepository;
import tn.esprit.rescueops.resource.repository.EquipementRepository;
import tn.esprit.rescueops.resource.repository.MaintenanceRepository;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** BF-04 : parc des ambulances et affectation des équipes. */
@Service
public class AmbulanceService {

    private final AmbulanceRepository repository;
    private final EquipeSecoursRepository equipes;
    private final EquipementRepository equipements;
    private final MaintenanceRepository maintenances;

    public AmbulanceService(AmbulanceRepository repository, EquipeSecoursRepository equipes,
                            EquipementRepository equipements, MaintenanceRepository maintenances) {
        this.repository = repository;
        this.equipes = equipes;
        this.equipements = equipements;
        this.maintenances = maintenances;
    }

    @Transactional(readOnly = true)
    public List<AmbulanceResponse> lister(Disponibilite statut, TypeAmbulance type) {
        return repository.rechercher(statut, type).stream().map(AmbulanceResponse::de).toList();
    }

    @Transactional(readOnly = true)
    public AmbulanceResponse trouver(UUID id) {
        return repository.trouverActive(id).map(AmbulanceResponse::de).orElseThrow(AmbulanceService::introuvable);
    }

    @Transactional
    public AmbulanceResponse creer(AmbulanceRequest request) {
        Ambulance ambulance = new Ambulance();
        appliquer(ambulance, request);
        ambulance.setStatut(Disponibilite.DISPONIBLE);
        ambulance.setCreePar(CurrentUser.current().orElseThrow().keycloakId());   // identité tirée du TOKEN
        ambulance.setCreeLe(Instant.now());
        return AmbulanceResponse.de(repository.save(ambulance));
    }

    /** Le statut n'est pas modifiable ici : il suit les réservations et les maintenances. */
    @Transactional
    public AmbulanceResponse modifier(UUID id, AmbulanceRequest request) {
        Ambulance ambulance = verrouiller(id);
        if (request.type() != null && request.type() != ambulance.getType()) {
            refuserSiEngagee(ambulance);
        }
        appliquer(ambulance, request);
        return AmbulanceResponse.de(ambulance);
    }

    /** Retrait du parc : l'équipe et le matériel redeviennent libres, les maintenances planifiées sont annulées. */
    @Transactional
    public void retirer(UUID id) {
        Ambulance ambulance = verrouiller(id);
        if (ambulance.getStatut() != Disponibilite.DISPONIBLE) {
            throw new ConflictException("AMBULANCE_OCCUPEE",
                    "Libérez l'ambulance ou terminez sa maintenance avant de la retirer du parc.");
        }
        ambulance.setActif(false);
        ambulance.setEquipe(null);
        equipements.findByAmbulanceId(id).forEach(e -> e.setAmbulance(null));
        maintenances.findByAmbulanceIdAndStatutIn(id, List.of(StatutMaintenance.PLANIFIEE))
                .forEach(m -> m.setStatut(StatutMaintenance.ANNULEE));
    }

    @Transactional
    public AmbulanceResponse affecterEquipe(UUID id, UUID equipeId) {
        Ambulance ambulance = verrouiller(id);
        refuserSiEngagee(ambulance);
        if (equipeId == null) {
            ambulance.setEquipe(null);
            return AmbulanceResponse.de(ambulance);
        }
        EquipeSecours equipe = equipes.verrouiller(equipeId)
                .orElseThrow(() -> new NotFoundException("Équipe introuvable."));
        repository.findByEquipeId(equipeId).filter(autre -> !autre.getId().equals(id)).ifPresent(autre -> {
            throw new ConflictException("EQUIPE_DEJA_AFFECTEE", "L'équipe « " + equipe.getNom()
                    + " » est déjà affectée à l'ambulance " + autre.getImmatriculation() + ".");
        });
        ambulance.setEquipe(equipe);
        return AmbulanceResponse.de(ambulance);
    }

    private Ambulance verrouiller(UUID id) {
        return repository.verrouiller(id).orElseThrow(AmbulanceService::introuvable);
    }

    private void appliquer(Ambulance a, AmbulanceRequest r) {
        String immatriculation = r.immatriculation().trim();
        repository.findByImmatriculation(immatriculation).filter(autre -> !autre.getId().equals(a.getId())).ifPresent(x -> {
            throw new ConflictException("IMMATRICULATION_EXISTANTE",
                    "L'immatriculation " + immatriculation + " est déjà enregistrée.");
        });
        a.setImmatriculation(immatriculation);
        if (r.type() != null) {
            a.setType(r.type());
        } else if (a.getType() == null) {
            a.setType(TypeAmbulance.SECOURS);
        }
        a.setModele(Textes.nettoyer(r.modele()));
        a.setPosition(Textes.nettoyer(r.position()));
        a.setLatitude(r.latitude());
        a.setLongitude(r.longitude());
    }

    static void refuserSiEngagee(Ambulance a) {
        if (a.getStatut().engagee()) {
            throw new ConflictException("AMBULANCE_ENGAGEE", "L'ambulance " + a.getImmatriculation()
                    + " est réservée ou en mission : son équipage et son matériel ne peuvent pas changer.");
        }
    }

    static NotFoundException introuvable() {
        return new NotFoundException("Ambulance introuvable.");
    }
}
