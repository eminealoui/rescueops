package tn.esprit.rescueops.training.service;

import org.springframework.http.HttpStatus;
import tn.esprit.rescueops.common.error.ApiException;

/** Réponse métier stable lorsque le profil ms-user ne peut pas être chargé. */
public final class ServiceProfilIndisponibleException extends ApiException {

    public static final String CODE = "SERVICE_PROFIL_INDISPONIBLE";

    public ServiceProfilIndisponibleException() {
        super(CODE, "Le service de profil est indisponible.");
    }

    @Override
    public HttpStatus status() {
        return HttpStatus.SERVICE_UNAVAILABLE;
    }
}
