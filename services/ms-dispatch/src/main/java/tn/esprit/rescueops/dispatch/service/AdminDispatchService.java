package tn.esprit.rescueops.dispatch.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tn.esprit.rescueops.common.error.ConflictException;
import tn.esprit.rescueops.common.error.NotFoundException;
import tn.esprit.rescueops.dispatch.domain.Affectation;
import tn.esprit.rescueops.dispatch.domain.Recommandation;
import tn.esprit.rescueops.dispatch.domain.StatutAffectation;
import tn.esprit.rescueops.dispatch.dto.AffectationModification;
import tn.esprit.rescueops.dispatch.dto.AffectationResponse;
import tn.esprit.rescueops.dispatch.dto.RecommandationResponse;
import tn.esprit.rescueops.dispatch.dto.StatistiquesDispatch;
import tn.esprit.rescueops.dispatch.repository.AffectationRepository;
import tn.esprit.rescueops.dispatch.repository.RecommandationRepository;

import java.util.List;
import java.util.Objects;
import java.util.OptionalDouble;

/** Opérations du back-office du dispatching, réservées à l'administrateur. */
@Service
public class AdminDispatchService {

    private static final Logger log = LoggerFactory.getLogger(AdminDispatchService.class);

    private final AffectationRepository affectations;
    private final RecommandationRepository recommandations;

    public AdminDispatchService(AffectationRepository affectations, RecommandationRepository recommandations) {
        this.affectations = affectations;
        this.recommandations = recommandations;
    }

    @Transactional(readOnly = true)
    public StatistiquesDispatch statistiques() {
        List<Affectation> toutes = affectations.findAll();
        OptionalDouble moyenne = toutes.stream().map(Affectation::getScore).filter(Objects::nonNull)
                .mapToDouble(Double::doubleValue).average();
        return new StatistiquesDispatch(
                toutes.size(),
                compter(toutes, StatutAffectation.PROPOSEE),
                compter(toutes, StatutAffectation.CONFIRMEE),
                compter(toutes, StatutAffectation.ANNULEE),
                recommandations.count(),
                moyenne.isPresent() ? moyenne.getAsDouble() : null);
    }

    /** Corrige une affectation encore PROPOSEE. */
    @Transactional
    public AffectationResponse modifier(Long id, AffectationModification demande) {
        Affectation affectation = trouver(id);
        if (affectation.getStatut() != StatutAffectation.PROPOSEE) {
            throw new ConflictException("MODIFICATION_INTERDITE",
                    "Seule une affectation proposée peut être modifiée.");
        }
        boolean ressourceChangee = !affectation.getRessourceId().equals(demande.ressourceId());
        if (ressourceChangee && affectations.existsByRessourceIdAndStatutIn(demande.ressourceId(),
                List.of(StatutAffectation.PROPOSEE, StatutAffectation.CONFIRMEE))) {
            throw new ConflictException("RESSOURCE_DEJA_AFFECTEE",
                    "La ressource " + demande.ressourceId() + " est déjà affectée à un autre incident.");
        }
        if (ressourceChangee) {
            // Le score avait été calculé pour l'ancienne ressource.
            affectation.setScore(null);
        }
        affectation.setRessourceId(demande.ressourceId());
        affectation.setTypeRessource(demande.typeRessource());
        affectation.setJustification(demande.justification());
        log.info("[dispatch-admin] Affectation modifiée id={}", id);
        return versReponse(affectations.saveAndFlush(affectation));
    }

    /** Supprime définitivement une affectation. Une affectation confirmée doit d'abord être annulée. */
    @Transactional
    public void supprimer(Long id) {
        Affectation affectation = trouver(id);
        if (affectation.getStatut() == StatutAffectation.CONFIRMEE) {
            throw new ConflictException("SUPPRESSION_INTERDITE",
                    "Annulez l'affectation avant de la supprimer : sa ressource est réservée.");
        }
        affectations.delete(affectation);
        log.info("[dispatch-admin] Affectation supprimée id={}", id);
    }

    @Transactional(readOnly = true)
    public List<RecommandationResponse> listerRecommandations() {
        return recommandations.findAll(Sort.by(Sort.Order.asc("incidentId"), Sort.Order.desc("score")))
                .stream().map(this::versReponse).toList();
    }

    @Transactional
    public void purgerRecommandations(String incidentId) {
        recommandations.deleteByIncidentId(incidentId);
        log.info("[dispatch-admin] Recommandations purgées incidentId={}", incidentId);
    }

    private static long compter(List<Affectation> liste, StatutAffectation statut) {
        return liste.stream().filter(a -> a.getStatut() == statut).count();
    }

    private Affectation trouver(Long id) {
        return affectations.findById(id).orElseThrow(() -> new NotFoundException(
                "AFFECTATION_INTROUVABLE", "Affectation introuvable : id=" + id));
    }

    private AffectationResponse versReponse(Affectation a) {
        return new AffectationResponse(a.getId(), a.getIncidentId(), a.getRessourceId(), a.getTypeRessource(),
                a.getStatut(), a.getScore(), a.getJustification(), a.getOperateurId(),
                a.getCreatedAt(), a.getUpdatedAt());
    }

    private RecommandationResponse versReponse(Recommandation r) {
        return new RecommandationResponse(r.getId(), r.getIncidentId(), r.getRessourceId(), r.getNomRessource(),
                r.getTypeRessource(), r.getScore(), r.getJustification(), r.getDistanceKm(),
                r.getDisponible(), r.getCompetencesOk(), r.getCreatedAt());
    }
}
