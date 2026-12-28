package tn.esprit.rescueops.training.service;

import com.lowagie.text.pdf.PdfReader;
import com.lowagie.text.pdf.parser.PdfTextExtractor;
import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

class CertificationPdfGeneratorTest {

    private final CertificationPdfGenerator generator = new CertificationPdfGenerator(new CertificationQrCodeGenerator());

    @Test
    void genereUnCertificatPdfAvecAccentsPoliceEmbarqueeEtQr() throws Exception {
        UUID id = UUID.fromString("55f15688-13d7-41ca-a136-a9e395fbc43a");
        byte[] pdf = generator.generate(new CertificationPdfData(id, "Élodie Noël",
                "Formation d’urgence et sécurité", Instant.parse("2026-12-24T23:30:00Z"),
                LocalDate.of(2027, 12, 24), LocalDate.of(2026, 12, 24),
                "https://rescueops.example/verification/certifications/" + id, "CERT-2026-00042"));

        assertThat(new String(pdf, 0, 4, StandardCharsets.ISO_8859_1)).isEqualTo("%PDF");
        try (PdfReader reader = new PdfReader(pdf)) {
            assertThat(reader.getNumberOfPages()).isEqualTo(1);
            String text = new PdfTextExtractor(reader).getTextFromPage(1);
            assertThat(text).contains("Certificat de réussite", "Élodie Noël", "Formation d’urgence et sécurité",
                    "24 décembre 2026", "24 décembre 2027", "CERT-2026-00042");
        }

        String objects = new String(pdf, StandardCharsets.ISO_8859_1);
        assertThat(objects).contains("/FontFile2", "/Subtype/Image");
    }
}
