package tn.esprit.rescueops.training.service;

import org.slf4j.MDC;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tn.esprit.rescueops.common.error.BusinessRuleException;
import tn.esprit.rescueops.common.error.ConflictException;
import tn.esprit.rescueops.common.error.NotFoundException;
import tn.esprit.rescueops.common.error.ProblemResponses;
import tn.esprit.rescueops.training.domain.ActionCertification;
import tn.esprit.rescueops.training.domain.Certification;
import tn.esprit.rescueops.training.domain.CertificationEventOutbox;
import tn.esprit.rescueops.training.dto.CertificationCreateRequest;
import tn.esprit.rescueops.training.dto.CertificationResponse;
import tn.esprit.rescueops.training.repository.CertificationEventOutboxRepository;
import tn.esprit.rescueops.training.repository.CertificationRepository;
import tn.esprit.rescueops.training.repository.EvaluationRepository;
import tn.esprit.rescueops.training.repository.TentativeEvaluationRepository;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

@Service
public class CertificationService {

    private final EvaluationRepository evaluations;
    private final TentativeEvaluationRepository tentatives;
    private final CertificationRepository certifications;
    private final CertificationEventOutboxRepository outbox;
    private final Clock clock;
    private final UserDisplayNameResolver displayNames;

    public CertificationService(EvaluationRepository evaluations, TentativeEvaluationRepository tentatives,
                                CertificationRepository certifications, CertificationEventOutboxRepository outbox,
                                Clock clock, UserDisplayNameResolver displayNames) {
        this.evaluations = evaluations;
        this.tentatives = tentatives;
        this.certifications = certifications;
        this.outbox = outbox;
        this.clock = clock;
        this.displayNames = displayNames;
    }

    @Transactional
    public CertificationResponse delivrer(CertificationCreateRequest request) {
        var evaluation = evaluations.findByIdForUpdate(request.evaluationId())
                .orElseThrow(() -> new NotFoundException("Évaluation introuvable"));
        AccesFormation.exigerProprietaireOuAdmin(evaluation.getFormation());

        LocalDate aujourdHuiUtc = LocalDate.now(clock);
        if (request.valideJusquAu().isBefore(aujourdHuiUtc)) {
            throw new BusinessRuleException("DATE_EXPIRATION_INVALIDE",
                    "La date d'expiration ne peut pas précéder la date de délivrance.");
        }
        String titulaireId = request.titulaireUserId().toString();
        if (!tentatives.existsByEvaluation_IdAndApprenantUserIdAndReussieTrue(
                evaluation.getId(), titulaireId)) {
            throw new BusinessRuleException("EVALUATION_NON_REUSSIE",
                    "Une certification ne peut être délivrée qu'après la réussite de l'évaluation.");
        }
        if (certifications.existsByEvaluation_IdAndTitulaireUserIdAndRevoqueeLeIsNullAndValideJusquAuGreaterThanEqual(
                evaluation.getId(), titulaireId, aujourdHuiUtc)) {
            throw new ConflictException("CERTIFICATION_VALIDE_EXISTANTE",
                    "Une certification encore valide existe déjà pour ce titulaire et cette évaluation.");
        }

        Instant maintenant = Instant.now(clock);
        Certification certification = new Certification();
        certification.setEvaluation(evaluation);
        certification.setTitulaireUserId(titulaireId);
        certification.setDateDelivrance(maintenant);
        certification.setValideJusquAu(request.valideJusquAu());
        Certification saved = certifications.saveAndFlush(certification); // Le numéro est attribué à l'insertion.
        enregistrerEvenement(saved, ActionCertification.DELIVREE, maintenant);
        return toResponse(saved, aujourdHuiUtc);
    }

    @Transactional
    public CertificationResponse revoquer(UUID certificationId, String motif) {
        Certification certification = certifications.findById(certificationId)
                .orElseThrow(() -> new NotFoundException("Certification introuvable"));
        AccesFormation.exigerProprietaireOuAdmin(certification.getEvaluation().getFormation());
        if (certification.getRevoqueeLe() != null) {
            throw new ConflictException("CERTIFICATION_DEJA_REVOQUEE", "Cette certification est déjà révoquée.");
        }
        Instant maintenant = Instant.now(clock);
        certification.setRevoqueeLe(maintenant);
        certification.setMotifRevocation(motif.trim());
        Certification saved = certifications.save(certification);
        enregistrerEvenement(saved, ActionCertification.REVOQUEE, maintenant);
        return toResponse(saved, LocalDate.now(clock));
    }

    private void enregistrerEvenement(Certification certification, ActionCertification action, Instant maintenant) {
        CertificationEventOutbox event = new CertificationEventOutbox();
        event.setCertification(certification);
        event.setAction(action);
        event.setCorrelationId(MDC.get(ProblemResponses.MDC_CORRELATION_ID));
        event.setCreeLe(maintenant);
        outbox.save(event);
    }

    @Transactional(readOnly = true)
    public List<CertificationResponse> certificationsValides(UUID titulaireUserId) {
        LocalDate aujourdHuiUtc = LocalDate.now(clock);
        return certifications
                .findByTitulaireUserIdAndRevoqueeLeIsNullAndValideJusquAuGreaterThanEqualOrderByValideJusquAuAsc(
                        titulaireUserId.toString(), aujourdHuiUtc).stream()
                .map(certification -> toResponse(certification, aujourdHuiUtc))
                .toList();
    }

    private CertificationResponse toResponse(Certification certification, LocalDate aujourdHuiUtc) {
        return toResponse(certification, aujourdHuiUtc, displayNames);
    }

    static CertificationResponse toResponse(Certification certification, LocalDate aujourdHuiUtc,
                                            UserDisplayNameResolver displayNames) {
        return new CertificationResponse(certification.getId(), certification.getEvaluation().getId(),
                certification.getEvaluation().getFormation().getId(), UUID.fromString(certification.getTitulaireUserId()),
                certification.getDateDelivrance(), certification.getValideJusquAu(),
                certification.estValideAu(aujourdHuiUtc), displayNames.resolveOrNull(certification.getTitulaireUserId()),
                certification.getRevoqueeLe(), certification.getMotifRevocation(), certification.numero(),
                certification.getEvaluation().getFormation().getTitre());
    }
}
