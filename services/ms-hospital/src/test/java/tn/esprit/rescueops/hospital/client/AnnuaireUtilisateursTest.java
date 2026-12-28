package tn.esprit.rescueops.hospital.client;

import feign.FeignException;
import feign.Request;
import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;

class AnnuaireUtilisateursTest {

    private final UserClient users = mock(UserClient.class);
    private final AnnuaireUtilisateurs annuaire = new AnnuaireUtilisateurs(users);

    @Test
    void renvoieLeNomFourniParMsUser() {
        given(users.summary("sub-1")).willReturn(new UserClient.UserSummary("sub-1", "Ines Gharbi", null));

        assertThat(annuaire.nomAffichable("sub-1")).contains("Ines Gharbi");
    }

    @Test
    void profilInconnuDansMsUserDonneVideSansErreur() {
        Request requete = Request.create(Request.HttpMethod.GET, "/api/users/sub-2/summary", Map.of(),
                null, StandardCharsets.UTF_8, null);
        given(users.summary("sub-2")).willThrow(new FeignException.NotFound("Profil introuvable", requete, null, Map.of()));

        assertThat(annuaire.nomAffichable("sub-2")).isEmpty();
    }

    @Test
    void msUserIndisponibleDonneVideSansErreur() {
        given(users.summary("sub-3")).willThrow(new IllegalStateException("Load balancer does not contain an instance"));

        assertThat(annuaire.nomAffichable("sub-3")).isEmpty();
    }

    @Test
    void sansIdentifiantAucunAppel() {
        assertThat(annuaire.nomAffichable(null)).isEmpty();
        verifyNoInteractions(users);
    }
}
