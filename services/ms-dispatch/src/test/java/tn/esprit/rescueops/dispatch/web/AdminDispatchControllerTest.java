package tn.esprit.rescueops.dispatch.web;

import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import tn.esprit.rescueops.common.error.ConflictException;
import tn.esprit.rescueops.dispatch.WebSliceTest;
import tn.esprit.rescueops.dispatch.dto.StatistiquesDispatch;
import tn.esprit.rescueops.dispatch.messaging.IncidentPrioriseListener;
import tn.esprit.rescueops.dispatch.service.AdminDispatchService;
import tn.esprit.rescueops.dispatch.service.AffectationService;
import tn.esprit.rescueops.dispatch.service.ScoringService;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebSliceTest
class AdminDispatchControllerTest {

    @Autowired
    MockMvc mvc;

    @MockitoBean
    AdminDispatchService service;

    @MockitoBean
    AffectationService affectationService;

    @MockitoBean
    ScoringService scoringService;

    @MockitoBean
    IncidentPrioriseListener incidentPrioriseListener;

    private static RequestPostProcessor as(String role) {
        return jwt().jwt(j -> j.subject("u-" + role)).authorities(new SimpleGrantedAuthority("ROLE_" + role));
    }

    @Test
    void sansToken_401() throws Exception {
        mvc.perform(get("/api/dispatch/admin/statistiques")).andExpect(status().isUnauthorized());
    }

    @Test
    void operateur_403() throws Exception {
        mvc.perform(get("/api/dispatch/admin/statistiques").with(as("OPERATEUR"))).andExpect(status().isForbidden());
        mvc.perform(delete("/api/dispatch/admin/affectations/1").with(as("OPERATEUR"))).andExpect(status().isForbidden());
        mvc.perform(delete("/api/dispatch/admin/recommandations/INC-1").with(as("OPERATEUR"))).andExpect(status().isForbidden());
        Mockito.verifyNoInteractions(service);
    }

    @Test
    void admin_litLesStatistiques() throws Exception {
        Mockito.when(service.statistiques()).thenReturn(new StatistiquesDispatch(3, 1, 1, 1, 4, 0.5));
        mvc.perform(get("/api/dispatch/admin/statistiques").with(as("ADMIN")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.affectations").value(3));
    }

    @Test
    void admin_supprime_204() throws Exception {
        mvc.perform(delete("/api/dispatch/admin/affectations/1").with(as("ADMIN"))).andExpect(status().isNoContent());
        Mockito.verify(service).supprimer(1L);
    }

    @Test
    void suppressionRefusee_409() throws Exception {
        Mockito.doThrow(new ConflictException("SUPPRESSION_INTERDITE", "confirmée")).when(service).supprimer(2L);
        mvc.perform(delete("/api/dispatch/admin/affectations/2").with(as("ADMIN"))).andExpect(status().isConflict());
    }

    @Test
    void modificationSansRessource_400() throws Exception {
        mvc.perform(put("/api/dispatch/admin/affectations/1").with(as("ADMIN"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"ressourceId\":\"\"}"))
                .andExpect(status().isBadRequest());
    }
}
