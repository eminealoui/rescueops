package tn.esprit.rescueops.training.service;

import feign.FeignException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import tn.esprit.rescueops.common.error.NotFoundException;
import tn.esprit.rescueops.common.security.CurrentUser;
import tn.esprit.rescueops.common.security.Role;
import tn.esprit.rescueops.training.client.MsUserSummaryClient;
import tn.esprit.rescueops.training.client.UserSummaryResponse;
import tn.esprit.rescueops.training.domain.Certification;
import tn.esprit.rescueops.training.dto.CertificationVerificationResponse;
import tn.esprit.rescueops.training.repository.CertificationRepository;

import java.net.URI;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Objects;
import java.util.UUID;

@Service
public class CertificationDocumentService {

    private final CertificationRepository certifications;
    private final MsUserSummaryClient users;
    private final CertificationPdfGenerator pdfGenerator;
    private final Clock clock;
    private final String verificationUrlBase;

    public CertificationDocumentService(CertificationRepository certifications, MsUserSummaryClient users,
                                        CertificationPdfGenerator pdfGenerator, Clock clock,
                                        @Value("${rescueops.training.certificates.verification-url}")
                                        String verificationUrlBase) {
        this.certifications = certifications;
        this.users = users;
        this.pdfGenerator = pdfGenerator;
        this.clock = clock;
        this.verificationUrlBase = verificationUrlBase;
    }

    public byte[] pdfPourTitulaire(UUID certificationId) {
        CurrentUser user = currentUser();
        Certification certification = load(certificationId);
        if (!user.has(Role.APPRENANT) || !Objects.equals(certification.getTitulaireUserId(), user.keycloakId())) {
            throw new NotFoundException("Certification introuvable");
        }
        return pdfGenerator.generate(toPdfData(certification));
    }

    public CertificationVerificationResponse verifier(UUID certificationId) {
        CurrentUser user = currentUser();
        Certification certification = load(certificationId);
        boolean privilegedVerifier = user.has(Role.ADMIN) || user.has(Role.GESTIONNAIRE_RESSOURCES);
        boolean titular = user.has(Role.APPRENANT)
                && Objects.equals(certification.getTitulaireUserId(), user.keycloakId());
        if (!privilegedVerifier && !titular) {
            throw new NotFoundException("Certification introuvable");
        }

        UserSummaryResponse holder = loadHolder(certification.getTitulaireUserId());
        String title = requireValue(certification.getEvaluation().getFormation().getTitre(), "Titre de formation indisponible");
        LocalDate todayUtc = LocalDate.now(clock.withZone(ZoneOffset.UTC));
        return new CertificationVerificationResponse(certification.getId(), holder.displayName().trim(), title,
                certification.getDateDelivrance(), certification.getValideJusquAu(),
                certification.estValideAu(todayUtc));
    }

    private CertificationPdfData toPdfData(Certification certification) {
        UserSummaryResponse holder = loadHolder(certification.getTitulaireUserId());
        String title = requireValue(certification.getEvaluation().getFormation().getTitre(), "Titre de formation indisponible");
        LocalDate todayUtc = LocalDate.now(clock.withZone(ZoneOffset.UTC));
        return new CertificationPdfData(certification.getId(), holder.displayName().trim(), title,
                certification.getDateDelivrance(), certification.getValideJusquAu(), todayUtc,
                verificationUrl(certification.getId()));
    }

    private UserSummaryResponse loadHolder(String keycloakId) {
        UserSummaryResponse summary;
        try {
            summary = users.summary(keycloakId);
        } catch (FeignException failure) {
            if (failure instanceof FeignException.NotFound) {
                throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_CONTENT,
                        "Le profil du titulaire est introuvable.");
            }
            throw new ServiceProfilIndisponibleException();
        }
        if (summary == null || !Objects.equals(summary.keycloakId(), keycloakId)) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                    "Le service de profil a retourné un titulaire inattendu.");
        }
        if (summary.displayName() == null || summary.displayName().isBlank()
                || "Utilisateur".equals(summary.displayName().trim())) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_CONTENT,
                    "Le nom du titulaire n'est pas renseigné.");
        }
        return summary;
    }

    private String verificationUrl(UUID certificationId) {
        URI base;
        try {
            base = URI.create(verificationUrlBase.trim());
        } catch (IllegalArgumentException failure) {
            throw new IllegalStateException("URL frontend de vérification invalide.", failure);
        }
        if (base.getHost() == null || base.getUserInfo() != null || base.getQuery() != null
                || base.getFragment() != null || !("https".equalsIgnoreCase(base.getScheme())
                || "http".equalsIgnoreCase(base.getScheme()))) {
            throw new IllegalStateException("L'URL frontend de vérification doit être une URL HTTP(S) sans paramètre.");
        }
        String normalizedBase = base.toString().replaceAll("/+$", "");
        return normalizedBase + "/" + certificationId;
    }

    private Certification load(UUID certificationId) {
        return certifications.findById(certificationId)
                .orElseThrow(() -> new NotFoundException("Certification introuvable"));
    }

    private static String requireValue(String value, String message) {
        if (value == null || value.isBlank()) {
            throw new ResponseStatusException(HttpStatus.UNPROCESSABLE_CONTENT, message);
        }
        return value.trim();
    }

    private static CurrentUser currentUser() {
        return CurrentUser.current().orElseThrow(() -> new AccessDeniedException("Authentification requise"));
    }
}
