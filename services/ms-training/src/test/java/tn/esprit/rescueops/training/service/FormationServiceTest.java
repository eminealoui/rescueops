package tn.esprit.rescueops.training.service;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import tn.esprit.rescueops.common.error.NotFoundException;
import tn.esprit.rescueops.training.domain.Formation;
import tn.esprit.rescueops.training.domain.StatutFormation;
import tn.esprit.rescueops.training.dto.FormationRequest;
import tn.esprit.rescueops.training.repository.FormationRepository;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class FormationServiceTest {

    private final FormationRepository repository = mock(FormationRepository.class);
    private final UserDisplayNameResolver displayNames = mock(UserDisplayNameResolver.class);
    private final FormationService service = new FormationService(repository, displayNames);

    @AfterEach
    void nettoyerSecurite() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void creerConserveLeContratExistantEtAjouteLesNouveauxChamps() {
        authentifier("formateur-1");
        when(repository.save(any(Formation.class))).thenAnswer(invocation -> {
            Formation formation = invocation.getArgument(0);
            formation.setId(UUID.randomUUID());
            return formation;
        });

        var response = service.creer(new FormationRequest(null, "Certification de premiers secours", "Mise en situation", 2));

        assertThat(response.id()).isNotNull();
        assertThat(response.titre()).isNull();
        assertThat(response.prerequis()).isEqualTo("Certification de premiers secours");
        assertThat(response.scenarioSimulation()).isEqualTo("Mise en situation");
        assertThat(response.niveauSimulation()).isEqualTo(2);
        assertThat(response.statut()).isEqualTo(StatutFormation.BROUILLON);
        verify(repository).save(any(Formation.class));
    }

    @Test
    void publierChangeLeStatut() {
        authentifierAvecRoles("formateur-1", "FORMATEUR");
        UUID id = UUID.randomUUID();
        Formation formation = formation(id, StatutFormation.BROUILLON);
        when(repository.findById(id)).thenReturn(Optional.of(formation));
        when(repository.save(formation)).thenReturn(formation);

        assertThat(service.publier(id).statut()).isEqualTo(StatutFormation.PUBLIEE);
    }

    @Test
    void formationAbsenteRenvoieNotFound() {
        UUID id = UUID.randomUUID();
        when(repository.findById(id)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.trouver(id)).isInstanceOf(NotFoundException.class);
    }

    @Test
    void publicationEstRefuseeHorsProprieteEtAdminConserveLaPorteeGlobale() {
        UUID id = UUID.randomUUID();
        Formation formation = formation(id, StatutFormation.BROUILLON);
        when(repository.findById(id)).thenReturn(Optional.of(formation));
        when(repository.save(formation)).thenReturn(formation);

        authentifierAvecRoles("formateur-2", "FORMATEUR");
        assertThatThrownBy(() -> service.publier(id)).isInstanceOf(
                org.springframework.security.access.AccessDeniedException.class);

        authentifierAvecRoles("admin-1", "ADMIN", "APPRENANT");
        assertThat(service.publier(id).statut()).isEqualTo(StatutFormation.PUBLIEE);
    }

    @Test
    void brouillonEstVisibleAuProprietaireEtAdminMaisMasqueAuxAutres() {
        UUID id = UUID.randomUUID();
        Formation draft = formation(id, StatutFormation.BROUILLON);
        when(repository.findById(id)).thenReturn(Optional.of(draft));

        authentifierAvecRoles("formateur-1", "FORMATEUR");
        assertThat(service.trouver(id).id()).isEqualTo(id);

        authentifierAvecRoles("formateur-2", "FORMATEUR");
        assertThatThrownBy(() -> service.trouver(id)).isInstanceOf(NotFoundException.class);

        authentifierAvecRoles("admin-1", "ADMIN", "FORMATEUR");
        assertThat(service.trouver(id).id()).isEqualTo(id);

        draft.setStatut(StatutFormation.PUBLIEE);
        authentifierAvecRoles("apprenant-1", "APPRENANT");
        assertThat(service.trouver(id).id()).isEqualTo(id);
    }

    private static Formation formation(UUID id, StatutFormation statut) {
        Formation formation = new Formation();
        formation.setId(id);
        formation.setTitre("Premiers secours");
        formation.setPrerequis("Aucun préalable indiqué");
        formation.setStatut(statut);
        formation.setCreePar("formateur-1");
        formation.setCreeLe(Instant.now());
        return formation;
    }

    static void authentifier(String subject) {
        Jwt jwt = Jwt.withTokenValue("test-token")
                .header("alg", "none")
                .subject(subject)
                .issuedAt(Instant.now())
                .expiresAt(Instant.now().plusSeconds(60))
                .build();
        SecurityContextHolder.getContext().setAuthentication(new JwtAuthenticationToken(jwt));
    }

    static void authentifierAvecRoles(String subject, String... roles) {
        Instant now = Instant.now();
        Jwt jwt = Jwt.withTokenValue("test-token")
                .header("alg", "none")
                .subject(subject)
                .claim("realm_access", java.util.Map.of("roles", java.util.List.of(roles)))
                .issuedAt(now)
                .expiresAt(now.plusSeconds(60))
                .build();
        var authorities = java.util.Arrays.stream(roles)
                .map(role -> new org.springframework.security.core.authority.SimpleGrantedAuthority("ROLE_" + role))
                .toList();
        SecurityContextHolder.getContext().setAuthentication(new JwtAuthenticationToken(jwt, authorities));
    }
}
