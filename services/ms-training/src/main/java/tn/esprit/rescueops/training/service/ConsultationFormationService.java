package tn.esprit.rescueops.training.service;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tn.esprit.rescueops.common.error.BadRequestException;
import tn.esprit.rescueops.common.error.NotFoundException;
import tn.esprit.rescueops.common.security.CurrentUser;
import tn.esprit.rescueops.common.security.Role;
import tn.esprit.rescueops.training.domain.Certification;
import tn.esprit.rescueops.training.domain.Evaluation;
import tn.esprit.rescueops.training.domain.Formation;
import tn.esprit.rescueops.training.domain.InscriptionSession;
import tn.esprit.rescueops.training.domain.TentativeEvaluation;
import tn.esprit.rescueops.training.dto.CertificationResponse;
import tn.esprit.rescueops.training.dto.EvaluationResultatResponse;
import tn.esprit.rescueops.training.dto.FormationResponse;
import tn.esprit.rescueops.training.dto.InscriptionHistoriqueResponse;
import tn.esprit.rescueops.training.dto.TentativeEvaluationHistoriqueResponse;
import tn.esprit.rescueops.training.dto.TrainingPageResponse;
import tn.esprit.rescueops.training.repository.CertificationRepository;
import tn.esprit.rescueops.training.repository.EvaluationRepository;
import tn.esprit.rescueops.training.repository.FormationRepository;
import tn.esprit.rescueops.training.repository.InscriptionSessionRepository;
import tn.esprit.rescueops.training.repository.TentativeEvaluationRepository;

import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.UUID;

@Service
public class ConsultationFormationService {

    private static final int MAX_PAGE_SIZE = 100;

    private final FormationRepository formations;
    private final InscriptionSessionRepository inscriptions;
    private final EvaluationRepository evaluations;
    private final TentativeEvaluationRepository tentatives;
    private final CertificationRepository certifications;
    private final Clock clock;
    private final UserDisplayNameResolver displayNames;

    public ConsultationFormationService(FormationRepository formations,
                                        InscriptionSessionRepository inscriptions,
                                        EvaluationRepository evaluations,
                                        TentativeEvaluationRepository tentatives,
                                        CertificationRepository certifications,
                                        Clock clock,
                                        UserDisplayNameResolver displayNames) {
        this.formations = formations;
        this.inscriptions = inscriptions;
        this.evaluations = evaluations;
        this.tentatives = tentatives;
        this.certifications = certifications;
        this.clock = clock;
        this.displayNames = displayNames;
    }

    @Transactional(readOnly = true)
    public TrainingPageResponse<FormationResponse> formationsGestion(int page, int size) {
        CurrentUser user = currentUser();
        var pageable = pageRequest(page, size, "creeLe");
        Page<Formation> result;
        if (user.has(Role.ADMIN)) {
            result = formations.findAllByOrderByCreeLeDescIdDesc(pageable);
        } else if (user.has(Role.FORMATEUR)) {
            result = formations.findByCreeParOrderByCreeLeDescIdDesc(user.keycloakId(), pageable);
        } else {
            throw new AccessDeniedException("Accès réservé au formateur et à l'administrateur.");
        }
        return TrainingPageResponse.from(result, this::toResponse);
    }

    @Transactional(readOnly = true)
    public TrainingPageResponse<InscriptionHistoriqueResponse> inscriptionsPersonnelles(int page, int size) {
        String userId = currentUser().keycloakId();
        Page<InscriptionSession> result = inscriptions.findByApprenantUserIdOrderByInscritLeDescIdDesc(
                userId, pageRequest(page, size, "inscritLe"));
        return TrainingPageResponse.from(result, ConsultationFormationService::toInscriptionResponse);
    }

    @Transactional(readOnly = true)
    public TrainingPageResponse<TentativeEvaluationHistoriqueResponse> evaluationsPersonnelles(int page, int size) {
        String userId = currentUser().keycloakId();
        Page<TentativeEvaluation> result = tentatives.findByApprenantUserIdOrderBySoumiseLeDescIdDesc(
                userId, pageRequest(page, size, "soumiseLe"));
        return TrainingPageResponse.from(result, ConsultationFormationService::toTentativeHistorique);
    }

    @Transactional(readOnly = true)
    public TrainingPageResponse<EvaluationResultatResponse> resultatsEvaluation(UUID evaluationId,
                                                                                int page, int size) {
        CurrentUser user = currentUser();
        Evaluation evaluation = evaluations.findById(evaluationId)
                .orElseThrow(() -> new NotFoundException("Évaluation introuvable"));
        requireFormationOwnerOrAdmin(evaluation.getFormation(), user);
        Page<TentativeEvaluation> result = tentatives.findByEvaluation_IdOrderBySoumiseLeDescIdDesc(
                evaluationId, pageRequest(page, size, "soumiseLe"));
        return TrainingPageResponse.from(result, this::toResultat);
    }

    @Transactional(readOnly = true)
    public TrainingPageResponse<CertificationResponse> certificationsPersonnelles(int page, int size) {
        String userId = currentUser().keycloakId();
        Page<Certification> result = certifications.findByTitulaireUserIdOrderByDateDelivranceDescIdDesc(
                userId, pageRequest(page, size, "dateDelivrance"));
        return TrainingPageResponse.from(result, this::toCertificationResponse);
    }

    @Transactional(readOnly = true)
    public TrainingPageResponse<CertificationResponse> certificationsFormation(UUID formationId,
                                                                               int page, int size) {
        CurrentUser user = currentUser();
        Formation formation = formations.findById(formationId)
                .orElseThrow(() -> new NotFoundException("Formation introuvable"));
        requireFormationOwnerOrAdmin(formation, user);
        Page<Certification> result = certifications.findByEvaluation_Formation_IdOrderByDateDelivranceDescIdDesc(
                formationId, pageRequest(page, size, "dateDelivrance"));
        return TrainingPageResponse.from(result, this::toCertificationResponse);
    }

    private CertificationResponse toCertificationResponse(Certification certification) {
        LocalDate todayUtc = LocalDate.now(clock.withZone(ZoneOffset.UTC));
        return new CertificationResponse(certification.getId(), certification.getEvaluation().getId(),
                certification.getEvaluation().getFormation().getId(),
                UUID.fromString(certification.getTitulaireUserId()), certification.getDateDelivrance(),
                certification.getValideJusquAu(), certification.estValideAu(todayUtc),
                displayNames.resolveOrNull(certification.getTitulaireUserId()));
    }

    private FormationResponse toResponse(Formation formation) {
        return new FormationResponse(formation.getId(), formation.getTitre(), formation.getPrerequis(),
                formation.getScenarioSimulation(), formation.getNiveauSimulation(), formation.getStatut(),
                formation.getCreeLe(), displayNames.resolveOrNull(formation.getCreePar()));
    }

    private static InscriptionHistoriqueResponse toInscriptionResponse(InscriptionSession inscription) {
        var session = inscription.getSession();
        var formation = session.getFormation();
        return new InscriptionHistoriqueResponse(inscription.getId(), session.getId(), formation.getId(),
                formation.getTitre(), formation.getPrerequis(), session.getDateDebut(), session.getCapacite(),
                inscription.getInscritLe());
    }

    private static TentativeEvaluationHistoriqueResponse toTentativeHistorique(TentativeEvaluation tentative) {
        var evaluation = tentative.getEvaluation();
        var formation = evaluation.getFormation();
        return new TentativeEvaluationHistoriqueResponse(tentative.getId(), evaluation.getId(), formation.getId(),
                formation.getTitre(), evaluation.getScoreMinimal(), tentative.getScoreSur100(),
                tentative.isReussie(), tentative.getSoumiseLe());
    }

    private EvaluationResultatResponse toResultat(TentativeEvaluation tentative) {
        return new EvaluationResultatResponse(tentative.getId(), tentative.getEvaluation().getId(),
                tentative.getApprenantUserId(), tentative.getScoreSur100(), tentative.isReussie(),
                tentative.getSoumiseLe(), displayNames.resolveOrNull(tentative.getApprenantUserId()));
    }

    private static PageRequest pageRequest(int page, int size, String primarySort) {
        if (page < 0 || size < 1 || size > MAX_PAGE_SIZE) {
            throw new BadRequestException("PAGINATION_INVALIDE",
                    "page doit être positif et size doit être compris entre 1 et 100.");
        }
        return PageRequest.of(page, size,
                Sort.by(Sort.Order.desc(primarySort), Sort.Order.desc("id")));
    }

    private static void requireFormationOwnerOrAdmin(Formation formation, CurrentUser user) {
        if (user.has(Role.ADMIN)) {
            return;
        }
        if (!user.has(Role.FORMATEUR) || !formation.getCreePar().equals(user.keycloakId())) {
            throw new AccessDeniedException("Le formateur ne possède pas cette formation.");
        }
    }

    private static CurrentUser currentUser() {
        return CurrentUser.current().orElseThrow(() -> new AccessDeniedException("Authentification requise"));
    }
}
