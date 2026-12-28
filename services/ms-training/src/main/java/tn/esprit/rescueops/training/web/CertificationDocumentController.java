package tn.esprit.rescueops.training.web;

import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import tn.esprit.rescueops.training.dto.CertificationVerificationResponse;
import tn.esprit.rescueops.training.service.CertificationDocumentService;

import java.util.UUID;

@RestController
@RequestMapping("/api/trainings")
public class CertificationDocumentController {

    private final CertificationDocumentService documents;

    public CertificationDocumentController(CertificationDocumentService documents) {
        this.documents = documents;
    }

    @GetMapping(value = "/me/certifications/{id}/pdf", produces = MediaType.APPLICATION_PDF_VALUE)
    @PreAuthorize("hasRole('APPRENANT')")
    public ResponseEntity<byte[]> telecharger(@PathVariable UUID id) {
        byte[] pdf = documents.pdfPourTitulaire(id);
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_PDF)
                .contentLength(pdf.length)
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"certificat-rescueops-" + id + ".pdf\"")
                .header("X-Content-Type-Options", "nosniff")
                .cacheControl(CacheControl.noStore().cachePrivate())
                .body(pdf);
    }

    @GetMapping("/certifications/verification")
    @PreAuthorize("hasAnyRole('APPRENANT', 'FORMATEUR', 'ADMIN', 'GESTIONNAIRE_RESSOURCES')")
    public CertificationVerificationResponse verifierNumero(@RequestParam String numero) {
        return documents.verifierNumero(numero);
    }

    @GetMapping("/certifications/{id}/verification")
    @PreAuthorize("hasAnyRole('APPRENANT', 'FORMATEUR', 'ADMIN', 'GESTIONNAIRE_RESSOURCES')")
    public CertificationVerificationResponse verifier(@PathVariable UUID id) {
        return documents.verifier(id);
    }
}
