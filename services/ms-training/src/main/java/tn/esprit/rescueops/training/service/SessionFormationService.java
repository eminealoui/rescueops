package tn.esprit.rescueops.training.service;

import org.springframework.security.access.AccessDeniedException;
import tn.esprit.rescueops.common.error.BusinessRuleException;
import tn.esprit.rescueops.training.repository.CertificationRepository;
import java.time.ZoneOffset;
import java.time.LocalDate;
import java.time.Clock;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tn.esprit.rescueops.common.error.ConflictException;
import tn.esprit.rescueops.common.error.NotFoundException;
import tn.esprit.rescueops.common.security.CurrentUser;
import tn.esprit.rescueops.common.security.Role;
import tn.esprit.rescueops.training.domain.Formation;
import tn.esprit.rescueops.training.domain.InscriptionSession;
import tn.esprit.rescueops.training.domain.SessionFormation;
import tn.esprit.rescueops.training.dto.InscriptionSessionResponse;
import tn.esprit.rescueops.training.dto.SessionFormationRequest;
import tn.esprit.rescueops.training.dto.SessionFormationResponse;
import tn.esprit.rescueops.training.repository.FormationRepository;
import tn.esprit.rescueops.training.repository.InscriptionSessionRepository;
import tn.esprit.rescueops.training.repository.SessionFormationRepository;

import java.util.List;
import java.util.UUID;

@Service
public class SessionFormationService {

    private final FormationRepository formations;
    private final SessionFormationRepository sessions;
    private final InscriptionSessionRepository inscriptions;
    private final CertificationRepository certifications;
    private final UserDisplayNameResolver displayNames;
    private final Clock clock;

    public SessionFormationService(FormationRepository formations, SessionFormationRepository sessions,
                                   InscriptionSessionRepository inscriptions,
                                   CertificationRepository certifications,
                                   UserDisplayNameResolver displayNames, Clock clock) {
        this.formations = formations;
        this.sessions = sessions;
        this.inscriptions = inscriptions;
        this.certifications = certifications;
        this.displayNames = displayNames;
        this.clock = clock;
    }

    @Transactional
    public SessionFormationResponse creer(UUID formationId, SessionFormationRequest request) {
        Formation formation = formations.findById(formationId)
                .orElseThrow(() -> new NotFoundException("Formation introuvable"));
        AccesFormation.exigerProprietaireOuAdmin(formation);
        SessionFormation session = new SessionFormation();
        session.setFormation(formation);
        appliquer(session, request);
        return toResponse(sessions.save(session), 0);
    }

    @Transactional
    public SessionFormationResponse modifier(UUID id, SessionFormationRequest request) {
        SessionFormation session = sessionGeree(id);
        exigerSessionOuverte(session);
        long inscrits = inscriptions.countBySession_Id(id);
        if (request.capacite() < inscrits) {
            throw new ConflictException("CAPACITE_INSUFFISANTE",
                    "La capacité ne peut pas être inférieure au nombre d'inscrits (" + inscrits + ").");
        }
        appliquer(session, request);
        return toResponse(sessions.save(session), inscrits);
    }

    /** Les inscriptions sont conservées : l'apprenant voit que sa session est annulée. */
    @Transactional
    public SessionFormationResponse annuler(UUID id) {
        SessionFormation session = sessionGeree(id);
        exigerSessionOuverte(session);
        session.setAnnuleeLe(clock.instant());
        return toResponse(sessions.save(session));
    }

    @Transactional
    public void desinscrire(UUID sessionId) {
        String userId = AccesFormation.utilisateurCourant().keycloakId();
        SessionFormation session = sessions.findByIdForUpdate(sessionId)
                .orElseThrow(() -> new NotFoundException("Session de formation introuvable"));
        if (!inscriptions.existsBySession_IdAndApprenantUserId(sessionId, userId)) {
            throw new NotFoundException("Inscription introuvable");
        }
        exigerSessionOuverte(session);
        inscriptions.deleteBySession_IdAndApprenantUserId(sessionId, userId);
    }

    @Transactional(readOnly = true)
    public List<SessionFormationResponse> listerPourFormation(UUID formationId) {
        Formation formation = formations.findById(formationId)
                .orElseThrow(() -> new NotFoundException("Formation introuvable"));
        AccesFormation.masquerBrouillon(formation);
        return sessions.findByFormation_IdOrderByDateDebutAsc(formationId).stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public SessionFormationResponse trouver(UUID id) {
        SessionFormation session = sessions.findById(id)
                .orElseThrow(() -> new NotFoundException("Session de formation introuvable"));
        AccesFormation.masquerBrouillon(session.getFormation());
        return toResponse(session);
    }

    @Transactional
    public InscriptionSessionResponse inscrire(UUID sessionId) {
        CurrentUser user = AccesFormation.utilisateurCourant();
        String userId = user.keycloakId();
        SessionFormation session = sessions.findByIdForUpdate(sessionId)
                .orElseThrow(() -> new NotFoundException("Session de formation introuvable"));
        if (!user.has(Role.APPRENANT)) {
            throw new AccessDeniedException("L'inscription est réservée aux apprenants.");
        }
        AccesFormation.exigerFormationPublieePourApprenant(session.getFormation());
        exigerSessionOuverte(session);

        if (inscriptions.existsBySession_IdAndApprenantUserId(sessionId, userId)) {
            throw new ConflictException("INSCRIPTION_EXISTANTE", "Cet apprenant est déjà inscrit à cette session.");
        }
        long inscrits = inscriptions.countBySession_Id(sessionId);
        if (inscrits >= session.getCapacite()) {
            throw new ConflictException("SESSION_COMPLETE", "La capacité de cette session est atteinte.");
        }

        Formation prerequis = session.getFormation().getPrerequisFormation();
        if (prerequis != null && !certifications
                .existsByEvaluation_Formation_IdAndTitulaireUserIdAndRevoqueeLeIsNullAndValideJusquAuGreaterThanEqual(
                        prerequis.getId(), userId, LocalDate.now(clock.withZone(ZoneOffset.UTC)))) {
            throw new BusinessRuleException("PREREQUIS_NON_SATISFAIT",
                    "Une certification valide de la formation « " + prerequis.getTitre() + " » est requise.");
        }

        InscriptionSession inscription = new InscriptionSession();
        inscription.setSession(session);
        inscription.setApprenantUserId(userId);
        inscription.setInscritLe(clock.instant());
        try {
            InscriptionSession saved = inscriptions.saveAndFlush(inscription);
            return new InscriptionSessionResponse(saved.getId(), sessionId, userId, saved.getInscritLe(),
                    displayNames.resolveOrNull(userId));
        } catch (DataIntegrityViolationException duplicate) {
            // La contrainte unique reste le dernier garde-fou si deux requêtes se chevauchent.
            throw new ConflictException("INSCRIPTION_EXISTANTE", "Cet apprenant est déjà inscrit à cette session.");
        }
    }

    private SessionFormation sessionGeree(UUID id) {
        SessionFormation session = sessions.findByIdForUpdate(id)
                .orElseThrow(() -> new NotFoundException("Session de formation introuvable"));
        AccesFormation.exigerProprietaireOuAdmin(session.getFormation());
        return session;
    }

    private void exigerSessionOuverte(SessionFormation session) {
        if (session.getAnnuleeLe() != null) {
            throw new BusinessRuleException("SESSION_ANNULEE", "Cette session a été annulée.");
        }
        if (!session.getDateDebut().isAfter(clock.instant())) {
            throw new BusinessRuleException("SESSION_COMMENCEE", "Cette session a déjà commencé.");
        }
    }

    private void appliquer(SessionFormation session, SessionFormationRequest request) {
        if (!request.dateDebut().isAfter(clock.instant())) {
            throw new BusinessRuleException("DATE_SESSION_PASSEE", "La session doit commencer dans le futur.");
        }
        if (request.dateFin() != null && !request.dateFin().isAfter(request.dateDebut())) {
            throw new BusinessRuleException("DATE_FIN_INVALIDE", "La fin de la session doit suivre son début.");
        }
        session.setDateDebut(request.dateDebut());
        session.setDateFin(request.dateFin());
        session.setLieu(request.lieu() == null || request.lieu().isBlank() ? null : request.lieu().trim());
        session.setCapacite(request.capacite());
    }

    private SessionFormationResponse toResponse(SessionFormation session) {
        return toResponse(session, inscriptions.countBySession_Id(session.getId()));
    }

    private static SessionFormationResponse toResponse(SessionFormation session, long inscrits) {
        return new SessionFormationResponse(session.getId(), session.getFormation().getId(), session.getDateDebut(),
                session.getCapacite(), inscrits, Math.max(0, session.getCapacite() - inscrits),
                session.getDateFin(), session.getLieu(), session.getAnnuleeLe());
    }
}
