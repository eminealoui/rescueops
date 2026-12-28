package tn.esprit.rescueops.training.repository;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;
import tn.esprit.rescueops.training.domain.StatutFormation;
import tn.esprit.rescueops.training.dto.StatistiquesResponse.Granularite;

import java.math.BigDecimal;
import java.nio.ByteBuffer;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;

/**
 * Agrégats du tableau de bord, calculés par MySQL.
 * <p>
 * Chaque famille de données a sa propre requête; elle ne joint que des relations « plusieurs vers un »
 * (fait → session/évaluation/révision → formation), ce qui exclut toute multiplication de lignes. Les capacités
 * sont lues une fois par session, le nombre d'inscrits étant une sous-requête corrélée. Les filtres temporels
 * portent directement sur les colonnes horodatées, en intervalle semi-ouvert. Le périmètre (propriétaire, filtre
 * de formation, formations de la page) est appliqué à la formation racine dans chaque requête.
 * <p>
 * Les fragments SQL variables sont des constantes internes : aucune valeur reçue n'est concaténée.
 */
@Repository
public class StatistiquesRepository {

    private static final String CLE_TOTAL = "TOTAL";

    private final NamedParameterJdbcTemplate jdbc;

    public StatistiquesRepository(JdbcTemplate jdbcTemplate) {
        this.jdbc = new NamedParameterJdbcTemplate(jdbcTemplate);
    }

    /**
     * Périmètre autorisé.
     *
     * @param proprietaire sub exact du formateur, {@code null} pour ADMIN
     * @param formationId  filtre facultatif
     */
    public record Portee(String proprietaire, UUID formationId) {
    }

    /** Ligne de formation de la page de détail. */
    public record LigneFormation(UUID id, String titre, StatutFormation statut, Instant creeLe) {
    }

    public record AgregatFormations(long total, long brouillons, long publiees, long archivees, long creees) {
    }

    public record AgregatSessions(long sessions, long sansInscrit, long places, long inscrits) {
        public static final AgregatSessions VIDE = new AgregatSessions(0, 0, 0, 0);
    }

    public record AgregatInscriptions(long inscriptions, long apprenantsDistincts) {
        public static final AgregatInscriptions VIDE = new AgregatInscriptions(0, 0);
    }

    public record AgregatQcm(long tentatives, long reussies, BigDecimal sommeScores) {
        public static final AgregatQcm VIDE = new AgregatQcm(0, 0, BigDecimal.ZERO);
    }

    public record AgregatAchevements(long terminees, long notees, BigDecimal sommeScores) {
        public static final AgregatAchevements VIDE = new AgregatAchevements(0, 0, BigDecimal.ZERO);
    }

    /** Mode de regroupement d'une requête d'agrégat. */
    public sealed interface Regroupement<K> {

        /** Une seule ligne pour tout le périmètre. */
        static Regroupement<String> total() {
            return new Total();
        }

        /** Une ligne par jour UTC, ou par lundi de semaine ISO, de l'horodatage de référence. */
        static Regroupement<LocalDate> parIntervalle(Granularite granularite) {
            return new ParIntervalle(granularite);
        }

        /** Une ligne par formation de la liste. */
        static Regroupement<UUID> parFormation(Collection<UUID> formationIds) {
            return new ParFormation(List.copyOf(formationIds));
        }
    }

    private record Total() implements Regroupement<String> {
    }

    private record ParIntervalle(Granularite granularite) implements Regroupement<LocalDate> {
    }

    private record ParFormation(List<UUID> formationIds) implements Regroupement<UUID> {
    }

    // ------------------------------------------------------------------ formations

    /** Nombre de formations du périmètre; sert aussi au contrôle d'existence du filtre et à la pagination. */
    public long compterFormations(Portee portee) {
        MapSqlParameterSource params = new MapSqlParameterSource();
        String sql = "SELECT COUNT(*) FROM formation f WHERE 1 = 1" + portee(portee, null, params);
        return Objects.requireNonNull(jdbc.queryForObject(sql, params, Long.class));
    }

    /** Page de formations, triée comme les listes de gestion existantes : création décroissante puis id. */
    public List<LigneFormation> pageFormations(Portee portee, int page, int size) {
        MapSqlParameterSource params = new MapSqlParameterSource()
                .addValue("limite", size)
                .addValue("decalage", (long) page * size);
        String sql = "SELECT f.id, f.titre, f.statut, f.cree_le FROM formation f WHERE 1 = 1"
                + portee(portee, null, params)
                + " ORDER BY f.cree_le DESC, f.id DESC LIMIT :limite OFFSET :decalage";
        return jdbc.query(sql, params, (rs, i) -> new LigneFormation(uuid(rs.getBytes("id")), rs.getString("titre"),
                StatutFormation.valueOf(rs.getString("statut")), instant(rs, "cree_le")));
    }

    /** Stock courant par statut et créations de la période ({@code cree_le}). */
    public AgregatFormations formations(Portee portee, Instant debut, Instant fin) {
        MapSqlParameterSource params = periode(debut, fin);
        String sql = """
                SELECT COUNT(*) AS total,
                       COALESCE(SUM(f.statut = 'BROUILLON'), 0) AS brouillons,
                       COALESCE(SUM(f.statut = 'PUBLIEE'), 0) AS publiees,
                       COALESCE(SUM(f.statut = 'ARCHIVEE'), 0) AS archivees,
                       COALESCE(SUM(f.cree_le >= :debut AND f.cree_le < :fin), 0) AS creees
                FROM formation f WHERE 1 = 1""" + portee(portee, null, params);
        return jdbc.queryForObject(sql, params, (rs, i) -> new AgregatFormations(rs.getLong("total"),
                rs.getLong("brouillons"), rs.getLong("publiees"), rs.getLong("archivees"), rs.getLong("creees")));
    }

    /** Créations de formations ({@code cree_le}) par intervalle. */
    public Map<LocalDate, Long> formationsCreees(Portee portee, Granularite granularite, Instant debut, Instant fin) {
        Regroupement<LocalDate> r = Regroupement.parIntervalle(granularite);
        MapSqlParameterSource params = periode(debut, fin);
        String sql = "SELECT " + cle(r, "f.cree_le", "f.id") + " AS cle, COUNT(*) AS n FROM formation f"
                + " WHERE f.cree_le >= :debut AND f.cree_le < :fin" + portee(portee, r, params) + groupBy(r);
        return lire(r, sql, params, rs -> rs.getLong("n"));
    }

    // ------------------------------------------------------------------ sessions

    /**
     * Sessions dont {@code date_debut} est dans la période : nombre, capacités (une fois par session), inscriptions
     * existantes de ces sessions, et sessions sans inscrit (incluses dans les capacités).
     * Les sessions annulées sont exclues.
     */
    public <K> Map<K, AgregatSessions> sessions(Portee portee, Regroupement<K> r, Instant debut, Instant fin) {
        MapSqlParameterSource params = periode(debut, fin);
        String sql = "SELECT " + cle(r, "x.date_debut", "x.formation_id") + " AS cle,"
                + " COUNT(*) AS sessions,"
                + " COALESCE(SUM(x.inscrits = 0), 0) AS sans_inscrit,"
                + " COALESCE(SUM(x.capacite), 0) AS places,"
                + " COALESCE(SUM(x.inscrits), 0) AS inscrits"
                + " FROM (SELECT s.formation_id, s.date_debut, s.capacite,"
                + "        (SELECT COUNT(*) FROM inscription_session i WHERE i.session_id = s.id) AS inscrits"
                + "       FROM session_formation s JOIN formation f ON f.id = s.formation_id"
                + "       WHERE s.annulee_le IS NULL AND s.date_debut >= :debut AND s.date_debut < :fin" + portee(portee, r, params)
                + "      ) x" + groupBy(r);
        return lire(r, sql, params, rs -> new AgregatSessions(rs.getLong("sessions"), rs.getLong("sans_inscrit"),
                rs.getLong("places"), rs.getLong("inscrits")));
    }

    // ------------------------------------------------------------------ inscriptions

    /** Inscriptions dont {@code inscrit_le} est dans la période et apprenants distincts parmi elles. */
    public <K> Map<K, AgregatInscriptions> inscriptions(Portee portee, Regroupement<K> r, Instant debut, Instant fin) {
        MapSqlParameterSource params = periode(debut, fin);
        String sql = "SELECT " + cle(r, "i.inscrit_le", "f.id") + " AS cle,"
                + " COUNT(*) AS inscriptions, COUNT(DISTINCT i.apprenant_user_id) AS apprenants"
                + " FROM inscription_session i"
                + " JOIN session_formation s ON s.id = i.session_id"
                + " JOIN formation f ON f.id = s.formation_id"
                + " WHERE s.annulee_le IS NULL AND i.inscrit_le >= :debut AND i.inscrit_le < :fin" + portee(portee, r, params) + groupBy(r);
        return lire(r, sql, params, rs -> new AgregatInscriptions(rs.getLong("inscriptions"),
                rs.getLong("apprenants")));
    }

    // ------------------------------------------------------------------ QCM

    /** Tentatives dont {@code soumise_le} est dans la période : nombre, réussites et somme des scores. */
    public <K> Map<K, AgregatQcm> qcm(Portee portee, Regroupement<K> r, Instant debut, Instant fin) {
        MapSqlParameterSource params = periode(debut, fin);
        String sql = "SELECT " + cle(r, "t.soumise_le", "f.id") + " AS cle,"
                + " COUNT(*) AS tentatives, COALESCE(SUM(t.reussie), 0) AS reussies,"
                + " COALESCE(SUM(t.score_sur_100), 0) AS somme"
                + " FROM evaluation_attempt t"
                + " JOIN evaluation e ON e.id = t.evaluation_id"
                + " JOIN formation f ON f.id = e.formation_id"
                + " WHERE t.soumise_le >= :debut AND t.soumise_le < :fin" + portee(portee, r, params) + groupBy(r);
        return lire(r, sql, params, rs -> new AgregatQcm(rs.getLong("tentatives"), rs.getLong("reussies"),
                rs.getBigDecimal("somme")));
    }

    // ------------------------------------------------------------------ certifications

    /** Délivrances dont {@code date_delivrance} est dans la période; chaque renouvellement est une ligne. */
    public <K> Map<K, Long> certificationsDelivrees(Portee portee, Regroupement<K> r, Instant debut, Instant fin) {
        MapSqlParameterSource params = periode(debut, fin);
        String sql = "SELECT " + cle(r, "c.date_delivrance", "f.id") + " AS cle, COUNT(*) AS n"
                + " FROM certification c"
                + " JOIN evaluation e ON e.id = c.evaluation_id"
                + " JOIN formation f ON f.id = e.formation_id"
                + " WHERE c.date_delivrance >= :debut AND c.date_delivrance < :fin"
                + portee(portee, r, params) + groupBy(r);
        return lire(r, sql, params, rs -> rs.getLong("n"));
    }

    /** Stock de certifications valides : {@code valide_jusqu_au} inclus, comparé à la date UTC du calcul. */
    public <K> Map<K, Long> certificationsValides(Portee portee, Regroupement<K> r, LocalDate aujourdhuiUtc) {
        if (r instanceof ParIntervalle) {
            throw new IllegalArgumentException("Le stock de certifications valides n'est pas une série temporelle.");
        }
        MapSqlParameterSource params = new MapSqlParameterSource("aujourdhui", aujourdhuiUtc);
        String sql = "SELECT " + cle(r, null, "f.id") + " AS cle, COUNT(*) AS n"
                + " FROM certification c"
                + " JOIN evaluation e ON e.id = c.evaluation_id"
                + " JOIN formation f ON f.id = e.formation_id"
                + " WHERE c.revoquee_le IS NULL AND c.valide_jusqu_au >= :aujourdhui" + portee(portee, r, params) + groupBy(r);
        return lire(r, sql, params, rs -> rs.getLong("n"));
    }

    // ------------------------------------------------------------------ simulations

    /** Exécutions démarrées ({@code commencee_le}) dans la période, toutes révisions confondues. */
    public <K> Map<K, Long> simulationsDemarrees(Portee portee, Regroupement<K> r, Instant debut, Instant fin) {
        MapSqlParameterSource params = periode(debut, fin);
        String sql = "SELECT " + cle(r, "x.commencee_le", "f.id") + " AS cle, COUNT(*) AS n"
                + " FROM simulation_execution x"
                + " JOIN simulation_scenario sc ON sc.id = x.scenario_revision_id"
                + " JOIN formation f ON f.id = sc.formation_id"
                + " WHERE x.commencee_le >= :debut AND x.commencee_le < :fin" + portee(portee, r, params) + groupBy(r);
        return lire(r, sql, params, rs -> rs.getLong("n"));
    }

    /** Exécutions terminées ({@code terminee_le}) dans la période et somme de leurs scores. */
    public <K> Map<K, AgregatAchevements> simulationsTerminees(Portee portee, Regroupement<K> r,
                                                               Instant debut, Instant fin) {
        MapSqlParameterSource params = periode(debut, fin);
        String sql = "SELECT " + cle(r, "x.terminee_le", "f.id") + " AS cle,"
                + " COUNT(*) AS terminees, COUNT(x.score_sur_100) AS notees,"
                + " COALESCE(SUM(x.score_sur_100), 0) AS somme"
                + " FROM simulation_execution x"
                + " JOIN simulation_scenario sc ON sc.id = x.scenario_revision_id"
                + " JOIN formation f ON f.id = sc.formation_id"
                + " WHERE x.statut = 'TERMINEE' AND x.terminee_le >= :debut AND x.terminee_le < :fin"
                + portee(portee, r, params) + groupBy(r);
        return lire(r, sql, params, rs -> new AgregatAchevements(rs.getLong("terminees"), rs.getLong("notees"),
                rs.getBigDecimal("somme")));
    }

    // ------------------------------------------------------------------ outils SQL

    private static String cle(Regroupement<?> r, String colonneDate, String colonneFormation) {
        return switch (r) {
            case Total t -> "'" + CLE_TOTAL + "'";
            case ParIntervalle p -> p.granularite() == Granularite.JOUR
                    ? "DATE(" + colonneDate + ")"
                    : "DATE_SUB(DATE(" + colonneDate + "), INTERVAL WEEKDAY(" + colonneDate + ") DAY)";
            case ParFormation f -> colonneFormation;
        };
    }

    private static String groupBy(Regroupement<?> r) {
        return r instanceof Total ? "" : " GROUP BY cle";
    }

    /** Filtre de périmètre sur l'alias {@code f} de la formation racine. */
    private static String portee(Portee portee, Regroupement<?> r, MapSqlParameterSource params) {
        StringBuilder sql = new StringBuilder();
        if (portee.proprietaire() != null) {
            // Égalité exacte, indépendante de la collation insensible à la casse de la colonne.
            sql.append(" AND f.cree_par = :proprietaire AND CAST(f.cree_par AS BINARY) = CAST(:proprietaire AS BINARY)");
            params.addValue("proprietaire", portee.proprietaire());
        }
        if (portee.formationId() != null) {
            sql.append(" AND f.id = :formationId");
            params.addValue("formationId", octets(portee.formationId()));
        }
        if (r instanceof ParFormation(List<UUID> ids)) {
            sql.append(" AND f.id IN (:formationIds)");
            params.addValue("formationIds", ids.stream().map(StatistiquesRepository::octets).toList());
        }
        return sql.toString();
    }

    private static MapSqlParameterSource periode(Instant debut, Instant fin) {
        // LocalDateTime UTC : transmis sans conversion de fuseau, comme les DATETIME(6) écrits par Hibernate.
        return new MapSqlParameterSource()
                .addValue("debut", LocalDateTime.ofInstant(debut, ZoneOffset.UTC))
                .addValue("fin", LocalDateTime.ofInstant(fin, ZoneOffset.UTC));
    }

    @FunctionalInterface
    private interface Lecteur<V> {
        V lire(ResultSet rs) throws SQLException;
    }

    @SuppressWarnings("unchecked")
    private <K, V> Map<K, V> lire(Regroupement<K> r, String sql, MapSqlParameterSource params, Lecteur<V> lecteur) {
        if (r instanceof ParFormation(List<UUID> ids) && ids.isEmpty()) {
            return Map.of();
        }
        Map<K, V> resultat = new LinkedHashMap<>();
        jdbc.query(sql, params, rs -> {
            Object cle = switch (r) {
                case Total t -> CLE_TOTAL;
                case ParIntervalle p -> rs.getObject("cle", LocalDate.class);
                case ParFormation f -> uuid(rs.getBytes("cle"));
            };
            resultat.put((K) cle, lecteur.lire(rs));
        });
        return resultat;
    }

    private static Instant instant(ResultSet rs, String colonne) throws SQLException {
        LocalDateTime valeur = rs.getObject(colonne, LocalDateTime.class);
        return valeur == null ? null : valeur.toInstant(ZoneOffset.UTC);
    }

    /** Même ordre d'octets que {@code UUID_TO_BIN(uuid)} et que le stockage BINARY(16) d'Hibernate. */
    static byte[] octets(UUID id) {
        return ByteBuffer.allocate(16).putLong(id.getMostSignificantBits()).putLong(id.getLeastSignificantBits())
                .array();
    }

    static UUID uuid(byte[] octets) {
        ByteBuffer buffer = ByteBuffer.wrap(octets);
        return new UUID(buffer.getLong(), buffer.getLong());
    }
}
