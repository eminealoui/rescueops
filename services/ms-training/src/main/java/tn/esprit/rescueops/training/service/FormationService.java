package tn.esprit.rescueops.training.service;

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
        formation.setTitre(request.titre());
        formation.setPrerequis(request.prerequis());
        formation.setScenarioSimulation(request.scenarioSimulation());
        formation.setNiveauSimulation(request.niveauSimulation());
        formation.setStatut(StatutFormation.BROUILLON);
        formation.setCreePar(CurrentUser.current().orElseThrow().keycloakId());   // identité tirée du TOKEN
        formation.setCreeLe(Instant.now());
        return toResponse(repository.save(formation));
    }

    @Transactional
    public FormationResponse publier(UUID id) {
        Formation formation = repository.findById(id)
                .orElseThrow(() -> new NotFoundException("Formation introuvable"));
        AccesFormation.exigerProprietaireOuAdmin(formation);
        formation.publier();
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

    private FormationResponse toResponse(Formation x) {
        return new FormationResponse(x.getId(), x.getTitre(), x.getPrerequis(), x.getScenarioSimulation(),
                x.getNiveauSimulation(), x.getStatut(), x.getCreeLe(), displayNames.resolveOrNull(x.getCreePar()));
    }
}
