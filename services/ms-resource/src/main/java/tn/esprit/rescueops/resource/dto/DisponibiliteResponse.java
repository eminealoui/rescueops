package tn.esprit.rescueops.resource.dto;

import java.util.List;

/** Une ambulance, et pourquoi elle est (ou n'est pas) mobilisable. */
public record DisponibiliteResponse(AmbulanceResponse ambulance, boolean disponible, List<MotifIndisponibilite> motifs) {
}
