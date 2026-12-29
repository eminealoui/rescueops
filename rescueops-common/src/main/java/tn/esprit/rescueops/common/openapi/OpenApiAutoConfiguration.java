package tn.esprit.rescueops.common.openapi;

import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.security.SecurityRequirement;
import io.swagger.v3.oas.models.security.SecurityScheme;
import io.swagger.v3.oas.models.servers.Server;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.AutoConfiguration;
import org.springframework.boot.autoconfigure.condition.ConditionalOnClass;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.context.annotation.Bean;

import java.util.List;

/**
 * Documentation OpenAPI commune : titre = nom du service, authentification Bearer JWT dans Swagger UI.
 * Serveur « / » : Swagger UI (servi par la Gateway) appelle la même origine, donc Nginx puis la Gateway,
 * et non l'adresse interne Docker du service (ex. http://172.20.0.3:8082), injoignable depuis le navigateur.
 */
@AutoConfiguration
@ConditionalOnClass(OpenAPI.class)
public class OpenApiAutoConfiguration {

    @Bean
    @ConditionalOnMissingBean
    OpenAPI rescueOpsOpenApi(@Value("${spring.application.name:rescueops}") String name) {
        return new OpenAPI()
                .info(new Info().title("RescueOps - " + name).version("v1"))
                .servers(List.of(new Server().url("/").description("Via la Gateway (même origine que Swagger)")))
                .components(new Components().addSecuritySchemes("bearer-jwt",
                        new SecurityScheme().type(SecurityScheme.Type.HTTP).scheme("bearer").bearerFormat("JWT")))
                .addSecurityItem(new SecurityRequirement().addList("bearer-jwt"));
    }
}
