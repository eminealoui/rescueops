package tn.esprit.rescueops.training.service;

import org.springframework.stereotype.Service;
import tn.esprit.rescueops.common.security.CurrentUser;
import tn.esprit.rescueops.training.client.MsUserSummaryClient;
import tn.esprit.rescueops.training.client.UserSummaryResponse;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.concurrent.ConcurrentHashMap;

/** Résout un nom uniquement dans le périmètre d'une requête autorisée et conserve un cache mémoire court. */
@Service
public class UserDisplayNameResolver {

    private static final Duration SUCCESS_TTL = Duration.ofMinutes(5);
    private static final Duration FAILURE_TTL = Duration.ofSeconds(20);

    private final MsUserSummaryClient users;
    private final Clock clock;
    private final ConcurrentHashMap<ResolutionKey, CachedName> cache = new ConcurrentHashMap<>();

    public UserDisplayNameResolver(MsUserSummaryClient users, Clock clock) {
        this.users = users;
        this.clock = clock;
    }

    /** Retourne null si le profil est absent, incohérent ou momentanément inaccessible. */
    public String resolveOrNull(String userId) {
        if (userId == null || userId.isBlank()) return null;

        CurrentUser viewer = CurrentUser.current().orElse(null);
        String viewerId = viewer == null ? "anonymous" : viewer.keycloakId();
        if (viewer != null && userId.equals(viewerId)) {
            String claimName = joinName(viewer.givenName(), viewer.familyName());
            if (claimName != null) return claimName;
        }

        Instant now = clock.instant();
        ResolutionKey key = new ResolutionKey(viewerId, userId);
        CachedName result = cache.compute(key, (ignored, current) -> {
            if (current != null && now.isBefore(current.expiresAt())) return current;
            String name = resolveFromMsUser(userId);
            return new CachedName(name, now.plus(name == null ? FAILURE_TTL : SUCCESS_TTL));
        });
        if (cache.size() > 4096) cache.entrySet().removeIf(entry -> !now.isBefore(entry.getValue().expiresAt()));
        return result.displayName();
    }

    private String resolveFromMsUser(String userId) {
        try {
            UserSummaryResponse summary = users.summary(userId);
            if (summary == null || !userId.equals(summary.keycloakId())) return null;
            String name = summary.displayName();
            if (name == null || name.isBlank() || "Utilisateur".equalsIgnoreCase(name.trim())) return null;
            return name.trim();
        } catch (RuntimeException unavailable) {
            return null;
        }
    }

    private static String joinName(String givenName, String familyName) {
        String name = ((givenName == null ? "" : givenName.trim()) + " "
                + (familyName == null ? "" : familyName.trim())).trim();
        return name.isBlank() ? null : name;
    }

    private record ResolutionKey(String viewerId, String targetId) { }
    private record CachedName(String displayName, Instant expiresAt) { }
}
