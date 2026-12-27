package tn.esprit.rescueops.resource.web;

import org.junit.jupiter.api.Test;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** Vérifie que le service démarre avec la sécurité RescueOps, sans Docker. */
class PingControllerTest extends ApiTestBase {

    @Test
    void sansTokenLaRequeteEstRefusee() throws Exception {
        mvc.perform(get("/api/resources/ping"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("NON_AUTHENTIFIE"));
    }

    @Test
    void avecTokenLeServiceRepondEtReconnaitLUtilisateur() throws Exception {
        mvc.perform(get("/api/resources/ping").with(as("GESTIONNAIRE_RESSOURCES")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.service").value("ms-resource"))
                .andExpect(jsonPath("$.utilisateur").value("u-GESTIONNAIRE_RESSOURCES"))
                .andExpect(jsonPath("$.roles[0]").value("ROLE_GESTIONNAIRE_RESSOURCES"));
    }
}
