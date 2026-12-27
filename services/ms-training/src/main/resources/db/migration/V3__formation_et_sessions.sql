-- Évolution additive : V1 et V2 ont déjà été appliquées. Les colonnes Formation
-- restent nullables pour conserver les lignes créées avant l'ajout de ces champs.
ALTER TABLE formation
    ADD COLUMN titre VARCHAR(255) NULL,
    ADD COLUMN scenario_simulation TEXT NULL,
    ADD COLUMN niveau_simulation INT NULL;

CREATE TABLE session_formation (
    id            BINARY(16)  NOT NULL PRIMARY KEY,
    formation_id  BINARY(16)  NOT NULL,
    date_debut    DATETIME(6) NOT NULL,
    capacite      INT         NOT NULL,
    version       BIGINT      NOT NULL,
    CONSTRAINT fk_session_formation_formation
        FOREIGN KEY (formation_id) REFERENCES formation (id),
    CONSTRAINT ck_session_formation_capacite CHECK (capacite > 0)
);
CREATE INDEX idx_session_formation_date ON session_formation (formation_id, date_debut);

CREATE TABLE inscription_session (
    id                  BINARY(16)  NOT NULL PRIMARY KEY,
    session_id          BINARY(16)  NOT NULL,
    apprenant_user_id   VARCHAR(36) NOT NULL,
    inscrit_le          DATETIME(6) NOT NULL,
    CONSTRAINT fk_inscription_session
        FOREIGN KEY (session_id) REFERENCES session_formation (id),
    CONSTRAINT uk_inscription_apprenant UNIQUE (session_id, apprenant_user_id)
);
CREATE INDEX idx_inscription_apprenant ON inscription_session (apprenant_user_id);
