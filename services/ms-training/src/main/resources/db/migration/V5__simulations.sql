-- BF-18 : scénarios versionnés, actions et historique d'exécution.
-- Les champs scenario_simulation et niveau_simulation de formation restent inchangés.

CREATE TABLE simulation_scenario (
    id                  BINARY(16)    NOT NULL PRIMARY KEY,
    scenario_key        BINARY(16)    NOT NULL,
    formation_id        BINARY(16)    NOT NULL,
    revision            INT           NOT NULL,
    statut              VARCHAR(20)   NOT NULL,
    titre               VARCHAR(150)  NOT NULL,
    description         VARCHAR(1000) NULL,
    niveau              INT           NULL,
    cree_par            VARCHAR(36)   NOT NULL,
    cree_le             DATETIME(6)   NOT NULL,
    publie_le           DATETIME(6)   NULL,
    version             BIGINT        NOT NULL,
    draft_scenario_key  BINARY(16) GENERATED ALWAYS AS
        (CASE WHEN statut = 'BROUILLON' THEN scenario_key ELSE NULL END) STORED,
    active_scenario_key BINARY(16) GENERATED ALWAYS AS
        (CASE WHEN statut = 'PUBLIEE' THEN scenario_key ELSE NULL END) STORED,
    CONSTRAINT fk_simulation_scenario_formation
        FOREIGN KEY (formation_id) REFERENCES formation (id),
    CONSTRAINT uk_simulation_scenario_revision UNIQUE (scenario_key, revision),
    CONSTRAINT uk_simulation_scenario_draft UNIQUE (draft_scenario_key),
    CONSTRAINT uk_simulation_scenario_active UNIQUE (active_scenario_key),
    CONSTRAINT ck_simulation_scenario_revision CHECK (revision > 0),
    CONSTRAINT ck_simulation_scenario_statut CHECK (statut IN ('BROUILLON', 'PUBLIEE', 'ARCHIVEE'))
);
CREATE INDEX idx_simulation_scenario_formation ON simulation_scenario (formation_id, statut, titre);
CREATE INDEX idx_simulation_scenario_key ON simulation_scenario (scenario_key, revision);

CREATE TABLE simulation_situation (
    id                    BINARY(16)   NOT NULL PRIMARY KEY,
    scenario_revision_id  BINARY(16)   NOT NULL,
    ordre                 INT          NOT NULL,
    titre                 VARCHAR(150) NOT NULL,
    consigne              VARCHAR(2000) NOT NULL,
    points_max            INT          NOT NULL,
    CONSTRAINT fk_simulation_situation_scenario
        FOREIGN KEY (scenario_revision_id) REFERENCES simulation_scenario (id),
    CONSTRAINT uk_simulation_situation_ordre UNIQUE (scenario_revision_id, ordre),
    CONSTRAINT uk_simulation_situation_id_revision UNIQUE (id, scenario_revision_id),
    CONSTRAINT ck_simulation_situation_ordre CHECK (ordre > 0),
    CONSTRAINT ck_simulation_situation_points_max CHECK (points_max BETWEEN 1 AND 100)
);
CREATE INDEX idx_simulation_situation_revision ON simulation_situation (scenario_revision_id, ordre);

CREATE TABLE simulation_action (
    id            BINARY(16)   NOT NULL PRIMARY KEY,
    situation_id  BINARY(16)   NOT NULL,
    ordre         INT          NOT NULL,
    libelle       VARCHAR(500) NOT NULL,
    feedback      VARCHAR(1000) NOT NULL,
    points        INT          NOT NULL,
    CONSTRAINT fk_simulation_action_situation
        FOREIGN KEY (situation_id) REFERENCES simulation_situation (id),
    CONSTRAINT uk_simulation_action_ordre UNIQUE (situation_id, ordre),
    CONSTRAINT uk_simulation_action_id_situation UNIQUE (id, situation_id),
    CONSTRAINT ck_simulation_action_ordre CHECK (ordre > 0),
    CONSTRAINT ck_simulation_action_points CHECK (points BETWEEN 0 AND 100)
);
CREATE INDEX idx_simulation_action_situation ON simulation_action (situation_id, ordre);

CREATE TABLE simulation_execution (
    id                    BINARY(16)    NOT NULL PRIMARY KEY,
    scenario_revision_id  BINARY(16)    NOT NULL,
    apprenant_user_id     VARCHAR(36)   NOT NULL,
    statut                VARCHAR(20)   NOT NULL,
    score_sur_100         DECIMAL(5,2)  NULL,
    commencee_le          DATETIME(6)   NOT NULL,
    terminee_le           DATETIME(6)   NULL,
    version               BIGINT        NOT NULL,
    CONSTRAINT fk_simulation_execution_scenario
        FOREIGN KEY (scenario_revision_id) REFERENCES simulation_scenario (id),
    CONSTRAINT uk_simulation_execution_id_revision UNIQUE (id, scenario_revision_id),
    CONSTRAINT ck_simulation_execution_statut CHECK (statut IN ('EN_COURS', 'TERMINEE')),
    CONSTRAINT ck_simulation_execution_score CHECK (score_sur_100 IS NULL OR score_sur_100 BETWEEN 0 AND 100)
);
CREATE INDEX idx_simulation_execution_learner
    ON simulation_execution (apprenant_user_id, commencee_le, id);
CREATE INDEX idx_simulation_execution_scenario
    ON simulation_execution (scenario_revision_id, commencee_le, id);

CREATE TABLE simulation_reponse (
    id                    BINARY(16)   NOT NULL PRIMARY KEY,
    execution_id          BINARY(16)   NOT NULL,
    scenario_revision_id  BINARY(16)   NOT NULL,
    situation_id          BINARY(16)   NOT NULL,
    action_id             BINARY(16)   NOT NULL,
    ordre                 INT          NOT NULL,
    points_obtenus        INT          NOT NULL,
    repondue_le           DATETIME(6)  NOT NULL,
    CONSTRAINT fk_simulation_reponse_execution_revision
        FOREIGN KEY (execution_id, scenario_revision_id)
        REFERENCES simulation_execution (id, scenario_revision_id),
    CONSTRAINT fk_simulation_reponse_situation_revision
        FOREIGN KEY (situation_id, scenario_revision_id)
        REFERENCES simulation_situation (id, scenario_revision_id),
    CONSTRAINT fk_simulation_reponse_action_situation
        FOREIGN KEY (action_id, situation_id)
        REFERENCES simulation_action (id, situation_id),
    CONSTRAINT uk_simulation_reponse_etape UNIQUE (execution_id, ordre),
    CONSTRAINT uk_simulation_reponse_situation UNIQUE (execution_id, situation_id),
    CONSTRAINT ck_simulation_reponse_ordre CHECK (ordre > 0),
    CONSTRAINT ck_simulation_reponse_points CHECK (points_obtenus BETWEEN 0 AND 100)
);
CREATE INDEX idx_simulation_reponse_execution ON simulation_reponse (execution_id, ordre);
