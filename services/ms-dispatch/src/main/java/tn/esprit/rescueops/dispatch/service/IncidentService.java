package tn.esprit.rescueops.dispatch.service;

import feign.FeignException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import tn.esprit.rescueops.common.error.BusinessRuleException;
import tn.esprit.rescueops.common.error.NotFoundException;
import tn.esprit.rescueops.dispatch.client.IncidentClient;

import java.util.Optional;
import java.util.Set;

/** Incidents lus dans ms-emergency par OpenFeign. */
@Service
public class IncidentService {

    private static final Logger log = LoggerFactory.getLogger(IncidentService.class);
    /** Statuts pour lesquels ms-emergency accepte une affectation. */
    private static final Set<String> AFFECTABLES = Set.of("VALIDE", "EN_COURS");

    private final IncidentClient incidents;

    public IncidentService(IncidentClient incidents) {
        this.incidents = incidents;
    }

    /** Vide si ms-emergency ne connaît pas l'incident, ne répond pas, ou si l'appel n'a pas de jeton (RabbitMQ). */
    public Optional<IncidentClient.Incident> chercher(String incidentId) {
        try {
            return Optional.ofNullable(incidents.trouver(incidentId));
        } catch (FeignException e) {
            log.warn("[dispatch] Incident {} illisible dans ms-emergency : {}", incidentId, e.getMessage());
            return Optional.empty();
        }
    }

    /**
     * Refuse une affectation vers un incident inconnu ou non validé. Si ms-emergency est arrêté, on laisse passer :
     * une panne de lecture ne doit pas empêcher d'envoyer les secours.
     */
    public void verifierAffectable(String incidentId) {
        IncidentClient.Incident incident;
        try {
            incident = incidents.trouver(incidentId);
        } catch (FeignException e) {
            if (e.status() == 404 || e.status() == 400) {
                throw new NotFoundException("INCIDENT_INTROUVABLE", "L'incident " + incidentId + " n'existe pas.");
            }
            log.warn("[dispatch] Incident {} non vérifié, ms-emergency indisponible : {}", incidentId, e.getMessage());
            return;
        }
        if (!AFFECTABLES.contains(incident.statut())) {
            throw new BusinessRuleException("INCIDENT_NON_AFFECTABLE",
                    "L'incident doit être validé avant d'affecter une ressource (statut actuel : " + incident.statut() + ").");
        }
    }
}
