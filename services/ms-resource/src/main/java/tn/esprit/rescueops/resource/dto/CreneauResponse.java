package tn.esprit.rescueops.resource.dto;

import tn.esprit.rescueops.resource.domain.CreneauGarde;

import java.time.Instant;
import java.util.UUID;

public record CreneauResponse(UUID id, UUID equipeId, Instant debut, Instant fin) {

    public static CreneauResponse de(CreneauGarde c) {
        return new CreneauResponse(c.getId(), c.getEquipe().getId(), c.getDebut(), c.getFin());
    }
}
