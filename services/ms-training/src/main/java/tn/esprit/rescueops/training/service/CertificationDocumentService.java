package tn.esprit.rescueops.training.service;

import tn.esprit.rescueops.common.error.BadRequestException;
import java.util.regex.Pattern;
import java.util.Locale;
import tn.esprit.rescueops.common.error.BusinessRuleException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import tn.esprit.rescueops.common.error.NotFoundException;
import tn.esprit.rescueops.common.security.CurrentUser;
import tn.esprit.rescueops.common.security.Role;
import tn.esprit.rescueops.training.client.MsUserSummaryClient;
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

    private static final Pattern NUMERO = Pattern.compile("CERT-\\d{4}-(\\d{5,18})");

    private final CertificationRepository certifications;
    private final UserDisplayNameResolver displayNames;
    private final CertificationPdfGenerator pdfGenerator;
    private final Clock clock;
    private final String verificationUrlBase;

    @Autowired
    public CertificationDocumentService(CertificationRepository certifications, UserDisplayNameResolver displayNames,
                                        CertificationPdfGenerator pdfGenerator, Clock clock,
                                        @Value("${rescueops.training.certificates.verification-url}")
                                        String verificationUrlBase) {
        this.certifications = certifications;
        this.displayNames = displayNames;
        this.pdfGenerator = pdfGenerator;
        this.clock = clock;
        this.verificationUrlBase = verificationUrlBase;
    }

    public CertificationDocumentService(CertificationRepository certifications, MsUserSummaryClient users,
                                        CertificationPdfGenerator pdfGenerator, Clock clock,
                                        String verificationUrlBase) {
        this(certifications, new UserDisplayNameResolver(users, clock), pdfGenerator, clock, verificationUrlBase);
    }

    public byte[] pdfPourTitulaire(UUID certificationId) {
        CurrentUser user = currentUser();
        Certification certification = load(certificationId);
        if (!user.has(Role.APPRENANT) || !Objects.equals(certification.getTitulaireUserId(), user.keycloakId())) {
            throw new NotFoundException("Certification introuvable");
        }
        if (certification.getRevoqueeLe() != null) {
            throw new BusinessRuleException("CERTIFICATION_REVOQUEE", "Cette certification a été révoquée.");
        }
        return pdfGenerator.generate(toPdfData(certification));
    }

    public CertificationVerificationResponse verifier(UUID certificationId) {
        return verifier(load(certificationId));
    }

    /** Recherche par le numéro imprimé sur le certificat, par exemple CERT-2026-00042. */
    public CertificationVerificationResponse verifierNumero(String numero) {
        String normalise = numero.trim().toUpperCase(Locale.ROOT);
        var format = NUMERO.matcher(normalise);
        if (!format.matches()) {
            throw new BadRequestException("NUMERO_INVALIDE", "Le numéro attendu ressemble à CERT-2026-00042.");
        }
        return verifier(certifications.findByNumeroSequence(Long.valueOf(format.group(1)))
                .filter(certification -> normalise.equals(certification.numero()))
                .orElseThrow(() -> new NotFoundException("Certification introuvable")));
    }

    private CertificationVerificationResponse verifier(Certification certification) {
        CurrentUser user = currentUser();
        boolean privilegedVerifier = user.has(Role.ADMIN) || user.has(Role.GESTIONNAIRE_RESSOURCES)
                || user.has(Role.FORMATEUR);
        boolean titular = user.has(Role.APPRENANT)
                && Objects.equals(certification.getTitulaireUserId(), user.keycloakId());
        if (!privilegedVerifier && !titular) {
            throw new NotFoundException("Certification introuvable");
        }

        String title = requireValue(certification.getEvaluation().getFormation().getTitre(), "Titre de formation indisponible");
        LocalDate todayUtc = LocalDate.now(clock.withZone(ZoneOffset.UTC));
        return new CertificationVerificationResponse(certification.getId(), displayName(certification.getTitulaireUserId()), title,
                certification.getDateDelivrance(), certification.getValideJusquAu(),
                certification.estValideAu(todayUtc), certification.getRevoqueeLe() != null, certification.numero());
    }

    private CertificationPdfData toPdfData(Certification certification) {
        String title = requireValue(certification.getEvaluation().getFormation().getTitre(), "Titre de formation indisponible");
        LocalDate todayUtc = LocalDate.now(clock.withZone(ZoneOffset.UTC));
        return new CertificationPdfData(certification.getId(), displayName(certification.getTitulaireUserId()), title,
                certification.getDateDelivrance(), certification.getValideJusquAu(), todayUtc,
                verificationUrl(certification.getId()), certification.numero());
    }

    private String displayName(String keycloakId) {
        String displayName = displayNames.resolveOrNull(keycloakId);
        return displayName == null ? "Titulaire non identifié" : displayName;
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
