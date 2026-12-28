package tn.esprit.rescueops.training.service;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.sql.Date;
import java.time.Clock;
import java.time.LocalDate;

@Service
public class CertificationExpirationOutboxService {

    private final JdbcTemplate jdbc;
    private final Clock clock;

    public CertificationExpirationOutboxService(JdbcTemplate jdbc, Clock clock) {
        this.jdbc = jdbc;
        this.clock = clock;
    }

    /**
     * Inserts at most one expiration event for each certification. The unique key in V4 also
     * makes simultaneous scans by multiple service instances safe.
     */
    @Transactional
    public int programmerEvenementsExpiration() {
        LocalDate aujourdHuiUtc = LocalDate.now(clock);
        return jdbc.update("""
                INSERT IGNORE INTO certification_event_outbox
                    (id, certification_id, action, correlation_id, cree_le, publie_le)
                SELECT UUID_TO_BIN(UUID()), c.id, 'EXPIREE', NULL, UTC_TIMESTAMP(6), NULL
                FROM certification c
                WHERE c.valide_jusqu_au < ?
                  AND c.revoquee_le IS NULL
                  AND NOT EXISTS (
                      SELECT 1 FROM certification_event_outbox o
                      WHERE o.certification_id = c.id AND o.action = 'EXPIREE'
                  )
                """, Date.valueOf(aujourdHuiUtc));
    }
}
