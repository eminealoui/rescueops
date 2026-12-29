package tn.esprit.rescueops.training.service;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

record CertificationPdfData(UUID certificationId, String titulaire, String formation,
                            Instant dateDelivrance, LocalDate valideJusquAu,
                            LocalDate aujourdHuiUtc, String verificationUrl, String numero) {
}
