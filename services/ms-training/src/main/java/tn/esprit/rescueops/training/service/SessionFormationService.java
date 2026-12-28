package tn.esprit.rescueops.training.service;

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

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Service
public class SessionFormationService {

    private final FormationRepository formations;
    private final SessionFormationRepository sessions;
    private final InscriptionSessionRepository inscriptions;
    private final UserDisplayNameResolver displayNames;

    public SessionFormationService(FormationRepository formations, SessionFormationRepository sessions,
                                   InscriptionSessionRepository inscriptions,
                                   UserDisplayNameResolver displayNames) {
        this.formations = formations;
        this.sessions = sessions;
        this.inscriptions = inscriptions;
        this.displayNames = displayNames;
    }

    @Transactional
    public SessionFormationResponse creer(UUID formationId, SessionFormationRequest request) {
        Formation formation = formations.findById(formationId)
                .orElseThrow(() -> new NotFoundException("Formation introuvable"));
        AccesFormation.exigerProprietaireOuAdmin(formation);
        SessionFormation session = new SessionFormation();
        session.setFormation(formation);
        session.setDateDebut(request.dateDebut());
        session.setCapacite(request.capacite());
        return toResponse(sessions.save(session), 0);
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
        if (!user.has(Role.ADMIN)) {
            AccesFormation.exigerFormationPublieePourApprenant(session.getFormation());
        }

        if (inscriptions.existsBySession_IdAndApprenantUserId(sessionId, userId)) {
            throw new ConflictException("INSCRIPTION_EXISTANTE", "Cet apprenant est déjà inscrit à cette session.");
        }
        long inscrits = inscriptions.countBySession_Id(sessionId);
        if (inscrits >= session.getCapacite()) {
            throw new ConflictException("SESSION_COMPLETE", "La capacité de cette session est atteinte.");
        }

        InscriptionSession inscription = new InscriptionSession();
        inscription.setSession(session);
        inscription.setApprenantUserId(userId);
        inscription.setInscritLe(Instant.now());
        try {
            InscriptionSession saved = inscriptions.saveAndFlush(inscription);
            return new InscriptionSessionResponse(saved.getId(), sessionId, userId, saved.getInscritLe(),
                    displayNames.resolveOrNull(userId));
        } catch (DataIntegrityViolationException duplicate) {
            // La contrainte unique reste le dernier garde-fou si deux requêtes se chevauchent.
            throw new ConflictException("INSCRIPTION_EXISTANTE", "Cet apprenant est déjà inscrit à cette session.");
        }
    }

    private SessionFormationResponse toResponse(SessionFormation session) {
        return toResponse(session, inscriptions.countBySession_Id(session.getId()));
    }

    private static SessionFormationResponse toResponse(SessionFormation session, long inscrits) {
        return new SessionFormationResponse(session.getId(), session.getFormation().getId(), session.getDateDebut(),
                session.getCapacite(), inscrits, Math.max(0, session.getCapacite() - inscrits));
    }
}
