-- BF-18 : transitions configurables par action. Les actions existantes restent linéaires.
ALTER TABLE simulation_action
    ADD COLUMN transition_type VARCHAR(20) NOT NULL DEFAULT 'SUIVANTE',
    ADD COLUMN situation_cible_ordre INT NULL;

ALTER TABLE simulation_action
    ADD CONSTRAINT ck_simulation_action_transition_type
        CHECK (transition_type IN ('SUIVANTE', 'SITUATION', 'FIN')),
    ADD CONSTRAINT ck_simulation_action_transition_cible
        CHECK ((transition_type = 'SITUATION' AND situation_cible_ordre IS NOT NULL AND situation_cible_ordre >= 1)
            OR (transition_type IN ('SUIVANTE', 'FIN') AND situation_cible_ordre IS NULL));
