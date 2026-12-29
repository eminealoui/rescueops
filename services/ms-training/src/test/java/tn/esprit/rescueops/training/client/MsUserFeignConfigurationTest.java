package tn.esprit.rescueops.training.client;

import feign.RequestTemplate;
import org.springframework.cloud.openfeign.FeignClient;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;

import java.time.Instant;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class MsUserFeignConfigurationTest {

    @Test
    void urlLocaleEstConfigurableEtLaDecouverteResteLeDefaut() {
        FeignClient client = MsUserSummaryClient.class.getAnnotation(FeignClient.class);

        assertThat(client.name()).isEqualTo("ms-user");
        assertThat(client.url()).isEqualTo("${rescueops.training.ms-user-base-url:}");
    }

    @AfterEach
    void clearContext() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void relaieUniquementLeJetonJwtValideCourantAuClientMsUser() {
        Instant now = Instant.now();
        Jwt jwt = Jwt.withTokenValue("jwt-courant")
                .header("alg", "none")
                .subject("learner-1")
                .issuedAt(now)
                .expiresAt(now.plusSeconds(60))
                .build();
        SecurityContextHolder.getContext().setAuthentication(new JwtAuthenticationToken(jwt,
                List.of(new SimpleGrantedAuthority("ROLE_APPRENANT"))));
        RequestTemplate request = new RequestTemplate();

        new MsUserFeignConfiguration().msUserBearerTokenPropagation().apply(request);

        assertThat(request.headers().get(HttpHeaders.AUTHORIZATION)).containsExactly("Bearer jwt-courant");
    }

    @Test
    void neCreePasDeJetonQuandAucuneAuthentificationJwtNestPresente() {
        RequestTemplate request = new RequestTemplate();

        new MsUserFeignConfiguration().msUserBearerTokenPropagation().apply(request);

        assertThat(request.headers()).doesNotContainKey(HttpHeaders.AUTHORIZATION);
    }
}
