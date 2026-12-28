package tn.esprit.rescueops.training.service;

import tn.esprit.rescueops.common.error.BusinessRuleException;
import tn.esprit.rescueops.training.domain.Formation;
import tn.esprit.rescueops.training.domain.StatutFormation;
import tn.esprit.rescueops.training.dto.FormationRequest;
import tn.esprit.rescueops.training.dto.FormationResponse;
import tn.esprit.rescueops.training.repository.FormationRepository;
import tn.esprit.rescueops.common.error.NotFoundException;
import tn.esprit.rescueops.common.security.CurrentUser;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Service
public class FormationService {

    private final FormationRepository repository;
    private final UserDisplayNameResolver displayNames;

    public FormationService(FormationRepository repository, UserDisplayNameResolver displayNames) {
        this.repository = repository;
        this.displayNames = displayNames;
    }

    @Transactional
    public FormationResponse creer(FormationRequest request) {
        Formation formation = new Formation();
        appliquer(formation, request);
        formation.setStatut(StatutFormation.BROUILLON);
        formation.setCreePar(CurrentUser.current().orElseThrow().keycloakId());   // identité tirée du TOKEN
        formation.setCreeLe(Instant.now());
        return toResponse(repository.save(formation));
    }

    @Transactional
    public FormationResponse modifier(UUID id, FormationRequest request) {
        Formation formation = formationGeree(id);
        if (formation.getStatut() == StatutFormation.ARCHIVEE) {
            throw new BusinessRuleException("FORMATION_ARCHIVEE",
                    "Réactivez cette formation avant de la modifier.");
        }
        appliquer(formation, request);
        if (formation.getStatut() == StatutFormation.PUBLIEE) {
            exigerTitre(formation);
        }
        return toResponse(repository.save(formation));
    }

    /** Publie un brouillon ou réactive une formation archivée. */
    @Transactional
    public FormationResponse publier(UUID id) {
        Formation formation = formationGeree(id);
        exigerTitre(formation);
        formation.publier();
        return toResponse(repository.save(formation));
    }

    @Transactional
    public FormationResponse archiver(UUID id) {
        Formation formation = formationGeree(id);
        if (formation.getStatut() != StatutFormation.PUBLIEE) {
            throw new BusinessRuleException("FORMATION_NON_PUBLIEE", "Seule une formation publiée peut être archivée.");
        }
        formation.archiver();
        return toResponse(repository.save(formation));
    }

    @Transactional(readOnly = true)
    public FormationResponse trouver(UUID id) {
        Formation formation = repository.findById(id)
                .orElseThrow(() -> new NotFoundException("Formation introuvable"));
        AccesFormation.masquerBrouillon(formation);
        return toResponse(formation);
    }

    @Transactional(readOnly = true)
    public List<FormationResponse> listerPubliees() {
        return repository.findByStatutOrderByTitreAsc(StatutFormation.PUBLIEE).stream()
                .map(this::toResponse)
                .toList();
    }

    private Formation formationGeree(UUID id) {
        Formation formation = repository.findById(id)
                .orElseThrow(() -> new NotFoundException("Formation introuvable"));
        AccesFormation.exigerProprietaireOuAdmin(formation);
        return formation;
    }

    private void appliquer(Formation formation, FormationRequest request) {
        formation.setTitre(request.titre() == null || request.titre().isBlank() ? null : request.titre().trim());
        formation.setPrerequis(request.prerequis().trim());
        formation.setScenarioSimulation(request.scenarioSimulation());
        formation.setNiveauSimulation(request.niveauSimulation());
        formation.setPrerequisFormation(prerequis(formation, request.prerequisFormationId()));
    }

    private Formation prerequis(Formation formation, UUID prerequisId) {
        Formation actuel = formation.getPrerequisFormation();
        if (prerequisId == null || (actuel != null && prerequisId.equals(actuel.getId()))) {
            return prerequisId == null ? null : actuel;
        }
        Formation prerequis = repository.findById(prerequisId)
                .filter(candidate -> candidate.getStatut() == StatutFormation.PUBLIEE)
                .orElseThrow(() -> new BusinessRuleException("PREREQUIS_INVALIDE",
                        "La formation prérequise doit être publiée."));
        for (Formation etape = prerequis; etape != null; etape = etape.getPrerequisFormation()) {
            if (etape.getId().equals(formation.getId())) {
                throw new BusinessRuleException("PREREQUIS_CIRCULAIRE",
                        "Une formation ne peut pas dépendre d'elle-même, même indirectement.");
            }
        }
        return prerequis;
    }

    private static void exigerTitre(Formation formation) {
        if (formation.getTitre() == null || formation.getTitre().isBlank()) {
            throw new BusinessRuleException("TITRE_REQUIS", "Donnez un titre à la formation avant de la publier.");
        }
    }

    private FormationResponse toResponse(Formation x) {
        return toResponse(x, displayNames);
    }

    static FormationResponse toResponse(Formation x, UserDisplayNameResolver displayNames) {
        Formation prerequis = x.getPrerequisFormation();
        return new FormationResponse(x.getId(), x.getTitre(), x.getPrerequis(), x.getScenarioSimulation(),
                x.getNiveauSimulation(), x.getStatut(), x.getCreeLe(), displayNames.resolveOrNull(x.getCreePar()),
                prerequis == null ? null : prerequis.getId(), prerequis == null ? null : prerequis.getTitre());
    }
}
