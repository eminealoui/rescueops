package tn.esprit.rescueops.common.openapi;

import io.swagger.v3.oas.models.OpenAPI;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class OpenApiAutoConfigurationTest {

    @Test
    void swaggerAppelleLaGatewayEtPasLAdresseInterneDuService() {
        OpenAPI openApi = new OpenApiAutoConfiguration().rescueOpsOpenApi("ms-test");

        assertThat(openApi.getServers()).singleElement()
                .satisfies(server -> assertThat(server.getUrl()).isEqualTo("/"));
        assertThat(openApi.getInfo().getTitle()).isEqualTo("RescueOps - ms-test");
        assertThat(openApi.getComponents().getSecuritySchemes()).containsKey("bearer-jwt");
    }
}
