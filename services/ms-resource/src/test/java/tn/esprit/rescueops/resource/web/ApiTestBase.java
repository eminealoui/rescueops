package tn.esprit.rescueops.resource.web;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import tn.esprit.rescueops.resource.WebSliceTest;
import tn.esprit.rescueops.resource.event.MissionTermineeListener;
import tn.esprit.rescueops.resource.event.ResourceEventPublisher;
import tn.esprit.rescueops.resource.service.*;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;

/** Base des tests d'API : sécurité réelle, TOUS les services métier simulés (pas de base, pas de broker). */
@WebSliceTest
abstract class ApiTestBase {

    @Autowired
    protected MockMvc mvc;

    @MockitoBean
    protected AmbulanceService ambulances;

    @MockitoBean
    protected EquipeService equipes;

    @MockitoBean
    protected EquipementService equipements;

    @MockitoBean
    protected MaintenanceService maintenances;

    @MockitoBean
    protected DisponibiliteService disponibilites;

    @MockitoBean
    protected ReservationService reservations;

    @MockitoBean
    protected SuiviReservationService suivi;

    @MockitoBean
    protected ResourceEventPublisher eventPublisher;

    @MockitoBean
    protected MissionTermineeListener missionTermineeListener;

    static RequestPostProcessor as(String role) {
        return jwt().jwt(j -> j.subject("u-" + role)).authorities(new SimpleGrantedAuthority("ROLE_" + role));
    }
}
