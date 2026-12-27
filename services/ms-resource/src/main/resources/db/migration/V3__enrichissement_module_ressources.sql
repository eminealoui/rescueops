-- =====================================================================
--  ms-resource : équipes, plannings, équipements, maintenances, réservations.
--  Les clés étrangères restent INTERNES à resource_db : mission_id, incident_id et les
--  *_user_id sont des identifiants externes (ms-intervention, ms-emergency, Keycloak), sans FK.
-- =====================================================================
CREATE TABLE equipe_secours (
    id            BINARY(16)   NOT NULL PRIMARY KEY,
    nom           VARCHAR(100) NOT NULL,
    chef_user_id  VARCHAR(36),
    statut        VARCHAR(30)  NOT NULL,
    actif         BOOLEAN      NOT NULL DEFAULT TRUE,
    cree_le       DATETIME(6)  NOT NULL,
    version       BIGINT       NOT NULL,
    CONSTRAINT uk_equipe_nom UNIQUE (nom)
);

CREATE TABLE equipe_competence (
    equipe_id   BINARY(16)  NOT NULL,
    competence  VARCHAR(30) NOT NULL,
    PRIMARY KEY (equipe_id, competence),
    CONSTRAINT fk_competence_equipe FOREIGN KEY (equipe_id) REFERENCES equipe_secours (id)
);

CREATE TABLE equipe_membre (
    equipe_id  BINARY(16)   NOT NULL,
    ordre      INT          NOT NULL,
    nom        VARCHAR(100) NOT NULL,
    fonction   VARCHAR(30)  NOT NULL,
    PRIMARY KEY (equipe_id, ordre),
    CONSTRAINT fk_membre_equipe FOREIGN KEY (equipe_id) REFERENCES equipe_secours (id)
);

-- Planning : une équipe n'est mobilisable que pendant un de ses créneaux de garde (BF-05).
CREATE TABLE creneau_garde (
    id         BINARY(16)  NOT NULL PRIMARY KEY,
    equipe_id  BINARY(16)  NOT NULL,
    debut      DATETIME(6) NOT NULL,
    fin        DATETIME(6) NOT NULL,
    CONSTRAINT fk_creneau_equipe FOREIGN KEY (equipe_id) REFERENCES equipe_secours (id),
    CONSTRAINT ck_creneau_ordre CHECK (fin > debut)
);
CREATE INDEX idx_creneau_equipe ON creneau_garde (equipe_id, debut, fin);

ALTER TABLE ambulance
    MODIFY immatriculation VARCHAR(50) NOT NULL,
    ADD COLUMN type        VARCHAR(30)  NOT NULL DEFAULT 'SECOURS',
    ADD COLUMN modele      VARCHAR(100),
    ADD COLUMN position    VARCHAR(150),
    ADD COLUMN latitude    DOUBLE,
    ADD COLUMN longitude   DOUBLE,
    ADD COLUMN equipe_id   BINARY(16),
    ADD COLUMN actif       BOOLEAN      NOT NULL DEFAULT TRUE,
    ADD CONSTRAINT uk_ambulance_immatriculation UNIQUE (immatriculation),
    -- Une équipe est affectée à une seule ambulance à la fois.
    ADD CONSTRAINT uk_ambulance_equipe UNIQUE (equipe_id),
    ADD CONSTRAINT fk_ambulance_equipe FOREIGN KEY (equipe_id) REFERENCES equipe_secours (id);

CREATE TABLE equipement (
    id            BINARY(16)   NOT NULL PRIMARY KEY,
    nom           VARCHAR(100) NOT NULL,
    numero_serie  VARCHAR(60)  NOT NULL,
    type          VARCHAR(30)  NOT NULL,
    etat          VARCHAR(30)  NOT NULL,
    ambulance_id  BINARY(16),
    version       BIGINT       NOT NULL,
    CONSTRAINT uk_equipement_serie UNIQUE (numero_serie),
    CONSTRAINT fk_equipement_ambulance FOREIGN KEY (ambulance_id) REFERENCES ambulance (id)
);

CREATE TABLE maintenance (
    id            BINARY(16)   NOT NULL PRIMARY KEY,
    ambulance_id  BINARY(16)   NOT NULL,
    type          VARCHAR(30)  NOT NULL,
    description   VARCHAR(500),
    date_prevue   DATETIME(6)  NOT NULL,
    statut        VARCHAR(30)  NOT NULL,
    demarree_le   DATETIME(6),
    terminee_le   DATETIME(6),
    cree_par      VARCHAR(36)  NOT NULL,
    version       BIGINT       NOT NULL,
    CONSTRAINT fk_maintenance_ambulance FOREIGN KEY (ambulance_id) REFERENCES ambulance (id)
);
CREATE INDEX idx_maintenance_statut_date ON maintenance (statut, date_prevue);

CREATE TABLE reservation (
    id            BINARY(16)   NOT NULL PRIMARY KEY,
    ambulance_id  BINARY(16)   NOT NULL,
    mission_id    BINARY(16),
    incident_id   VARCHAR(36),
    statut        VARCHAR(20)  NOT NULL,
    reservee_par  VARCHAR(36)  NOT NULL,
    reservee_le   DATETIME(6)  NOT NULL,
    liberee_par   VARCHAR(36),
    liberee_le    DATETIME(6),
    -- Garde-fou ultime (BNF-05) : la base refuse une 2e réservation ACTIVE de la même ambulance.
    -- La colonne vaut NULL pour les réservations closes, et un index unique ignore les NULL.
    ambulance_active BINARY(16) GENERATED ALWAYS AS (CASE WHEN statut = 'ACTIVE' THEN ambulance_id END) VIRTUAL,
    CONSTRAINT uk_reservation_active UNIQUE (ambulance_active),
    CONSTRAINT fk_reservation_ambulance FOREIGN KEY (ambulance_id) REFERENCES ambulance (id)
);
CREATE INDEX idx_reservation_mission ON reservation (mission_id, statut);
CREATE INDEX idx_reservation_date ON reservation (reservee_le);

-- Idempotence des consommateurs RabbitMQ (BNF-08) : un eventId n'est traité qu'une fois.
CREATE TABLE evenement_traite (
    event_id   BINARY(16)  NOT NULL PRIMARY KEY,
    traite_le  DATETIME(6) NOT NULL
);
