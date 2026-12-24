package tn.esprit.rescueops.resource.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tn.esprit.rescueops.common.error.ConflictException;
import tn.esprit.rescueops.common.error.NotFoundException;
import tn.esprit.rescueops.resource.domain.Ambulance;
import tn.esprit.rescueops.resource.domain.Equipement;
import tn.esprit.rescueops.resource.dto.EquipementRequest;
import tn.esprit.rescueops.resource.dto.EquipementResponse;
import tn.esprit.rescueops.resource.repository.AmbulanceRepository;
import tn.esprit.rescueops.resource.repository.EquipementRepository;

import java.util.List;
import java.util.Objects;
import java.util.UUID;
import java.util.stream.Stream;

/** BF-04 : matériel médical, en stock ou embarqué. */
@Service
public class EquipementService {

    private final EquipementRepository equipements;
    private final AmbulanceRepository ambulances;

    public EquipementService(EquipementRepository equipements, AmbulanceRepository ambulances) {
        this.equipements = equipements;
        this.ambulances = ambulances;
    }

    @Transactional(readOnly = true)
    public List<EquipementResponse> lister() {
        return equipements.lister().stream().map(EquipementResponse::de).toList();
    }

    @Transactional
    public EquipementResponse creer(EquipementRequest req) {
        Equipement e = new Equipement();
        appliquer(e, req);
        return EquipementResponse.de(equipements.save(e));
    }

    @Transactional
    public EquipementResponse modifier(UUID id, EquipementRequest req) {
        Equipement e = charger(id);
        appliquer(e, req);
        return EquipementResponse.de(e);
    }

    @Transactional
    public void supprimer(UUID id) {
        Equipement e = charger(id);
        deplacer(e, null);
        equipements.delete(e);
    }

    private void appliquer(Equipement e, EquipementRequest req) {
        String serie = req.numeroSerie().trim();
        equipements.findByNumeroSerie(serie).filter(autre -> !autre.getId().equals(e.getId())).ifPresent(x -> {
            throw new ConflictException("SERIE_EXISTANTE", "Le numéro de série " + serie + " est déjà enregistré.");
        });
        deplacer(e, req.ambulanceId());
        e.setNom(req.nom().trim());
        e.setNumeroSerie(serie);
        e.setType(req.type());
        e.setEtat(req.etat());   // une panne peut être déclarée même pendant une mission
    }

    /** Embarque, débarque ou transfère le matériel ; refusé si l'une des deux ambulances est engagée. */
    private void deplacer(Equipement e, UUID versId) {
        UUID depuisId = e.getAmbulance() == null ? null : e.getAmbulance().getId();
        if (Objects.equals(depuisId, versId)) {
            return;
        }
        Ambulance destination = null;
        // Verrous toujours pris dans le même ordre : deux transferts croisés ne peuvent pas s'interbloquer.
        for (UUID id : Stream.of(depuisId, versId).filter(Objects::nonNull).sorted().toList()) {
            Ambulance a = ambulances.verrouiller(id).orElseThrow(AmbulanceService::introuvable);
            AmbulanceService.refuserSiEngagee(a);
            if (id.equals(versId)) {
                destination = a;
            }
        }
        e.setAmbulance(destination);
    }

    private Equipement charger(UUID id) {
        return equipements.findById(id).orElseThrow(() -> new NotFoundException("Équipement introuvable."));
    }
}
