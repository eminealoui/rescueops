package tn.esprit.rescueops.training.dto;

import java.util.UUID;

/** DTO d'exécution : aucune note ni feedback de correction n'est renvoyé avant le choix. */
public record SimulationActionApprenantResponse(UUID id, int ordre, String libelle) {
}
