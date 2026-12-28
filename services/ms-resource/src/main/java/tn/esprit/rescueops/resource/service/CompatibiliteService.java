package tn.esprit.rescueops.resource.service;

import org.springframework.stereotype.Service;
import tn.esprit.rescueops.resource.config.ResourceProperties;
import tn.esprit.rescueops.resource.domain.*;
import tn.esprit.rescueops.resource.dto.MotifIndisponibilite;
import tn.esprit.rescueops.resource.dto.MotifIndisponibilite.Code;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Contrôle de compatibilité : une ambulance peut-elle partir, avec cet équipage et ce matériel, à cet instant ?
 * Règles pures, sans accès à la base : la liste des disponibilités et la réservation appliquent exactement les mêmes.
 */
@Service
public class CompatibiliteService {

    private final ResourceProperties reglages;

    public CompatibiliteService(ResourceProperties reglages) {
        this.reglages = reglages;
    }

    /**
     * @param futur      true pour une date à venir : l'engagement actuel (réservation, mission) n'est pas compté
     * @param deGarde    l'équipe a un créneau de garde à cet instant
     * @param maintenances maintenances PLANIFIEE ou EN_COURS de l'ambulance
     * @return les motifs d'indisponibilité, vide si l'ambulance est mobilisable
     */
    public List<MotifIndisponibilite> evaluer(Ambulance a, Collection<Equipement> equipements,
                                              Collection<Maintenance> maintenances, boolean deGarde,
                                              Instant instant, boolean futur) {
        List<MotifIndisponibilite> motifs = new ArrayList<>();
        if (a.getStatut() == Disponibilite.EN_MAINTENANCE) {
            ajouter(motifs, Code.MAINTENANCE, "Immobilisée en maintenance");
        } else if (a.getStatut().engagee() && !futur) {
            ajouter(motifs, Code.STATUT, a.getStatut() == Disponibilite.RESERVEE ? "Déjà réservée" : "En mission");
        }
        boolean maintenanceDue = maintenances.stream().anyMatch(m -> m.getStatut() == StatutMaintenance.PLANIFIEE
                && !m.getDatePrevue().isAfter(instant.plus(reglages.margeMaintenance())));
        if (maintenanceDue) {
            ajouter(motifs, Code.MAINTENANCE, "Maintenance prévue ou en retard");
        }
        evaluerEquipe(a, deGarde, futur, motifs);
        evaluerEquipements(a, equipements, motifs);
        return motifs;
    }

    private static void evaluerEquipe(Ambulance a, boolean deGarde, boolean futur, List<MotifIndisponibilite> motifs) {
        EquipeSecours e = a.getEquipe();
        if (e == null) {
            ajouter(motifs, Code.SANS_EQUIPE, "Aucune équipe affectée");
            return;
        }
        if (e.getStatut() == StatutEquipe.EN_REPOS && !futur) {
            ajouter(motifs, Code.EQUIPE_INDISPONIBLE, "Équipe « " + e.getNom() + " » en repos");
        }
        if (!deGarde) {
            ajouter(motifs, Code.HORS_PLANNING, "Équipe « " + e.getNom() + " » hors de ses créneaux de garde");
        }
        Set<Competence> manquantes = EnumSet.noneOf(Competence.class);
        manquantes.addAll(a.getType().competencesRequises());
        manquantes.removeAll(e.getCompetences());
        if (!manquantes.isEmpty()) {
            ajouter(motifs, Code.COMPETENCE_MANQUANTE, "Compétence manquante : " + libelles(manquantes));
        }
    }

    private static void evaluerEquipements(Ambulance a, Collection<Equipement> equipements,
                                           List<MotifIndisponibilite> motifs) {
        Set<TypeEquipement> manquants = EnumSet.noneOf(TypeEquipement.class);
        manquants.addAll(a.getType().equipementsRequis());
        equipements.stream().filter(e -> e.getEtat() == EtatEquipement.FONCTIONNEL)
                .forEach(e -> manquants.remove(e.getType()));
        if (!manquants.isEmpty()) {
            ajouter(motifs, Code.EQUIPEMENT_MANQUANT, "Équipement fonctionnel manquant : " + libelles(manquants));
        }
    }

    private static String libelles(Set<? extends Libelle> valeurs) {
        return valeurs.stream().map(Libelle::libelle).collect(Collectors.joining(", "));
    }

    private static void ajouter(List<MotifIndisponibilite> motifs, Code code, String message) {
        motifs.add(new MotifIndisponibilite(code, message));
    }
}
