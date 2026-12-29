package tn.esprit.rescueops.training.service;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.context.SecurityContextHolder;
import tn.esprit.rescueops.training.client.MsUserSummaryClient;
import tn.esprit.rescueops.training.client.UserSummaryResponse;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.when;

class UserDisplayNameResolverTest {
    private static final String VIEWER = "viewer-1";
    private final MsUserSummaryClient users = mock(MsUserSummaryClient.class);
    private final UserDisplayNameResolver resolver = new UserDisplayNameResolver(users,
            Clock.fixed(Instant.parse("2026-12-28T10:00:00Z"), ZoneOffset.UTC));

    @AfterEach
    void clearContext() { SecurityContextHolder.clearContext(); }

    @Test
    void returnsAndCachesOnlyAnIdentityMatchedByMsUser() {
        FormationServiceTest.authentifierAvecRoles(VIEWER, "FORMATEUR");
        when(users.summary("learner-1")).thenReturn(new UserSummaryResponse("learner-1", "Amina Diallo", null));

        assertThat(resolver.resolveOrNull("learner-1")).isEqualTo("Amina Diallo");
        assertThat(resolver.resolveOrNull("learner-1")).isEqualTo("Amina Diallo");

        verify(users).summary("learner-1");
    }

    @Test
    void hidesMissingMismatchedAndUnavailableProfilesWithoutChangingTheIdentifier() {
        FormationServiceTest.authentifierAvecRoles(VIEWER, "ADMIN");
        when(users.summary("mismatch")).thenReturn(new UserSummaryResponse("other-user", "Unexpected Name", null));
        when(users.summary("missing")).thenReturn(new UserSummaryResponse("missing", "Utilisateur", null));
        when(users.summary("unavailable")).thenThrow(new IllegalStateException("offline"));

        assertThat(resolver.resolveOrNull("mismatch")).isNull();
        assertThat(resolver.resolveOrNull("missing")).isNull();
        assertThat(resolver.resolveOrNull("unavailable")).isNull();
        assertThat(resolver.resolveOrNull(null)).isNull();
        verify(users).summary("mismatch");
        verify(users).summary("missing");
        verify(users).summary("unavailable");
        verifyNoMoreInteractions(users);
    }

    @Test
    void unePanneNInterrogePlusMsUserPourLesNomsSuivants() {
        FormationServiceTest.authentifierAvecRoles(VIEWER, "FORMATEUR");
        when(users.summary("learner-1")).thenThrow(new IllegalStateException("offline"));

        assertThat(resolver.resolveOrNull("learner-1")).isNull();
        assertThat(resolver.resolveOrNull("learner-2")).isNull();

        verify(users).summary("learner-1");
        verifyNoMoreInteractions(users);
    }
}
