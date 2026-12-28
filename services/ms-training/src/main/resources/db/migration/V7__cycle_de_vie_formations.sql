-- Évolution additive : les lignes existantes gardent leur comportement (colonnes nullables).

-- Prérequis vérifiable : l'apprenant doit détenir une certification valide de cette formation.
ALTER TABLE formation
    ADD COLUMN prerequis_formation_id BINARY(16) NULL,
    ADD CONSTRAINT fk_formation_prerequis
        FOREIGN KEY (prerequis_formation_id) REFERENCES formation (id);

-- Une session annulée reste dans l'historique des apprenants inscrits.
ALTER TABLE session_formation
    ADD COLUMN date_fin DATETIME(6) NULL,
    ADD COLUMN lieu VARCHAR(255) NULL,
    ADD COLUMN annulee_le DATETIME(6) NULL,
    ADD CONSTRAINT ck_session_formation_dates CHECK (date_fin IS NULL OR date_fin > date_debut);

-- Un QCM déjà passé se désactive au lieu d'être modifié ou supprimé.
ALTER TABLE evaluation
    ADD COLUMN tentatives_max INT NULL,
    ADD COLUMN desactivee_le DATETIME(6) NULL,
    ADD CONSTRAINT ck_evaluation_tentatives_max CHECK (tentatives_max IS NULL OR tentatives_max > 0);

-- numero_sequence : base du numéro lisible CERT-2026-00042; les certificats existants sont numérotés ici.
ALTER TABLE certification
    ADD COLUMN revoquee_le DATETIME(6) NULL,
    ADD COLUMN motif_revocation VARCHAR(500) NULL,
    ADD COLUMN numero_sequence BIGINT NOT NULL AUTO_INCREMENT,
    ADD CONSTRAINT uk_certification_numero UNIQUE (numero_sequence);

ALTER TABLE certification_event_outbox DROP CHECK ck_certification_event_action;
ALTER TABLE certification_event_outbox
    ADD CONSTRAINT ck_certification_event_action CHECK (action IN ('DELIVREE', 'EXPIREE', 'REVOQUEE'));
