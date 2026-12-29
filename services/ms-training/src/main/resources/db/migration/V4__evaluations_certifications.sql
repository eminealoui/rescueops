CREATE TABLE evaluation (
    id              BINARY(16)   NOT NULL PRIMARY KEY,
    formation_id    BINARY(16)   NOT NULL,
    score_minimal   INT          NOT NULL,
    cree_par        VARCHAR(36)  NOT NULL,
    cree_le         DATETIME(6)  NOT NULL,
    version         BIGINT       NOT NULL,
    CONSTRAINT fk_evaluation_formation
        FOREIGN KEY (formation_id) REFERENCES formation (id),
    CONSTRAINT ck_evaluation_score_minimal CHECK (score_minimal BETWEEN 0 AND 100),
    CONSTRAINT uk_evaluation_id_formation UNIQUE (id, formation_id)
);
CREATE INDEX idx_evaluation_formation ON evaluation (formation_id, cree_le);

CREATE TABLE evaluation_question (
    id              BINARY(16)   NOT NULL PRIMARY KEY,
    evaluation_id   BINARY(16)   NOT NULL,
    enonce          VARCHAR(1000) NOT NULL,
    ordre           INT          NOT NULL,
    CONSTRAINT fk_evaluation_question
        FOREIGN KEY (evaluation_id) REFERENCES evaluation (id) ON DELETE CASCADE,
    CONSTRAINT uk_evaluation_question_ordre UNIQUE (evaluation_id, ordre),
    CONSTRAINT uk_evaluation_question_id_evaluation UNIQUE (id, evaluation_id),
    CONSTRAINT ck_evaluation_question_ordre CHECK (ordre > 0)
);

CREATE TABLE evaluation_option (
    id              BINARY(16)  NOT NULL PRIMARY KEY,
    question_id     BINARY(16)  NOT NULL,
    texte           VARCHAR(500) NOT NULL,
    correcte        BOOLEAN     NOT NULL,
    ordre           INT         NOT NULL,
    CONSTRAINT fk_evaluation_option_question
        FOREIGN KEY (question_id) REFERENCES evaluation_question (id) ON DELETE CASCADE,
    CONSTRAINT uk_evaluation_option_ordre UNIQUE (question_id, ordre),
    CONSTRAINT uk_evaluation_option_id_question UNIQUE (id, question_id),
    CONSTRAINT ck_evaluation_option_ordre CHECK (ordre > 0)
);

CREATE TABLE evaluation_attempt (
    id                  BINARY(16)    NOT NULL PRIMARY KEY,
    evaluation_id       BINARY(16)    NOT NULL,
    apprenant_user_id   VARCHAR(36)  NOT NULL,
    score_sur_100       DECIMAL(5,2) NOT NULL,
    reussie             BOOLEAN      NOT NULL,
    soumise_le          DATETIME(6)  NOT NULL,
    version             BIGINT       NOT NULL,
    CONSTRAINT fk_evaluation_attempt
        FOREIGN KEY (evaluation_id) REFERENCES evaluation (id),
    CONSTRAINT uk_evaluation_attempt_id_evaluation UNIQUE (id, evaluation_id),
    CONSTRAINT ck_evaluation_attempt_score CHECK (score_sur_100 BETWEEN 0 AND 100)
);
CREATE INDEX idx_evaluation_attempt_learner
    ON evaluation_attempt (evaluation_id, apprenant_user_id, reussie);

CREATE TABLE evaluation_attempt_answer (
    id                  BINARY(16) NOT NULL PRIMARY KEY,
    tentative_id        BINARY(16) NOT NULL,
    evaluation_id       BINARY(16) NOT NULL,
    question_id         BINARY(16) NOT NULL,
    option_id           BINARY(16) NOT NULL,
    CONSTRAINT fk_attempt_answer_attempt
        FOREIGN KEY (tentative_id, evaluation_id)
        REFERENCES evaluation_attempt (id, evaluation_id) ON DELETE CASCADE,
    CONSTRAINT fk_attempt_answer_question
        FOREIGN KEY (question_id, evaluation_id)
        REFERENCES evaluation_question (id, evaluation_id),
    CONSTRAINT fk_attempt_answer_option
        FOREIGN KEY (option_id, question_id)
        REFERENCES evaluation_option (id, question_id),
    CONSTRAINT uk_attempt_answer_question UNIQUE (tentative_id, question_id)
);

CREATE TABLE certification (
    id                  BINARY(16)  NOT NULL PRIMARY KEY,
    evaluation_id       BINARY(16)  NOT NULL,
    titulaire_user_id   VARCHAR(36) NOT NULL,
    date_delivrance     DATETIME(6) NOT NULL,
    valide_jusqu_au     DATE        NOT NULL,
    version             BIGINT      NOT NULL,
    CONSTRAINT fk_certification_evaluation
        FOREIGN KEY (evaluation_id) REFERENCES evaluation (id),
    CONSTRAINT uk_certification_id_evaluation UNIQUE (id, evaluation_id)
);
CREATE INDEX idx_certification_holder_validity
    ON certification (titulaire_user_id, valide_jusqu_au);

CREATE TABLE certification_event_outbox (
    id                  BINARY(16)  NOT NULL PRIMARY KEY,
    certification_id    BINARY(16)  NOT NULL,
    action              VARCHAR(20) NOT NULL,
    correlation_id      VARCHAR(100) NULL,
    cree_le             DATETIME(6) NOT NULL,
    publie_le           DATETIME(6) NULL,
    CONSTRAINT fk_certification_event_certification
        FOREIGN KEY (certification_id) REFERENCES certification (id) ON DELETE CASCADE,
    CONSTRAINT uk_certification_event_action UNIQUE (certification_id, action),
    CONSTRAINT ck_certification_event_action CHECK (action IN ('DELIVREE', 'EXPIREE'))
);
CREATE INDEX idx_certification_event_pending ON certification_event_outbox (publie_le, cree_le);
