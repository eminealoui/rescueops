package tn.esprit.rescueops.training.client;

import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;

@FeignClient(name = "ms-user", url = "${rescueops.training.ms-user-base-url:}",
        path = "/api/users", configuration = MsUserFeignConfiguration.class)
public interface MsUserSummaryClient {

    @GetMapping("/{keycloakId}/summary")
    UserSummaryResponse summary(@PathVariable("keycloakId") String keycloakId);
}
