package tn.esprit.rescueops.resource.web;

import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.web.bind.annotation.*;
import tn.esprit.rescueops.resource.domain.*;
import tn.esprit.rescueops.resource.dto.*;
import tn.esprit.rescueops.resource.service.*;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * BF-05 et BF-06 : disponibilités et réservations.
 * /available, /{id}/reserve et /{id}/release forment le contrat appelé par ms-dispatch (ResourceClient) ;
 * les chemins /ambulances/... sont ceux du diagramme de séquence. Les deux mènent au même code.
 */
@RestController
@RequestMapping("/api/resources")
@PreAuthorize(Droits.RESERVATION)
public class ReservationController {

    private final DisponibiliteService disponibilites;
    private final ReservationService reservations;
    private final SuiviReservationService suivi;

    public ReservationController(DisponibiliteService disponibilites, ReservationService reservations,
                                 SuiviReservationService suivi) {
        this.disponibilites = disponibilites;
        this.reservations = reservations;
        this.suivi = suivi;
    }

    @GetMapping({"/available", "/ambulances/disponibles"})
    public List<RessourceDisponible> disponibles(@RequestParam(required = false) String type) {
        return disponibilites.disponibles(type);
    }

    /** Tout le parc avec les motifs d'indisponibilité ; date au format ISO 8601, maintenant par défaut. */
    @GetMapping("/disponibilites")
    @PreAuthorize(Droits.LECTURE)
    public List<DisponibiliteResponse> consulter(@RequestParam(required = false) Instant date) {
        return disponibilites.consulter(date);
    }

    @GetMapping("/reservations")
    public List<ReservationResponse> historique(@RequestParam(required = false) UUID ambulanceId,
                                                @RequestParam(required = false) StatutReservation statut) {
        return reservations.historique(ambulanceId, statut);
    }

    /** Réservation avec son incident, sa mission et les noms, lus dans les autres services (OpenFeign). */
    @GetMapping("/reservations/{id}/suivi")
    public SuiviReservationResponse suivre(@PathVariable UUID id) {
        return suivi.suivre(id);
    }

    @PostMapping({"/{id}/reserve", "/ambulances/{id}/reserver"})
    public ReservationResponse reserver(@PathVariable UUID id, @Valid @RequestBody(required = false) ReserverRequest request,
                                        JwtAuthenticationToken auth) {
        return reservations.reserver(id, request, auth.getToken().getSubject());
    }

    @PostMapping("/ambulances/{id}/depart")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize(Droits.LECTURE)
    public void partir(@PathVariable UUID id) {
        reservations.partir(id);
    }

    @PostMapping({"/{id}/release", "/ambulances/{id}/liberer"})
    public ReservationResponse liberer(@PathVariable UUID id, JwtAuthenticationToken auth) {
        return reservations.liberer(id, auth.getToken().getSubject());
    }
}
