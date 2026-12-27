-- =====================================================================
--  ms-dispatch - données de démo (profil "demo" uniquement)
--  Jeu fixe pour tester les opérations sur les affectations, sans dépendre de ms-resource.
--  Incident 11111111-... = intervention statique de ms-intervention (V2).
--  Règle Flyway : ne jamais modifier ce fichier après sa première exécution.
-- =====================================================================

-- Deux ressources classées : la seconde sert d'alternative lors d'une annulation (BF-09).
INSERT INTO recommandation (incident_id, ressource_id, nom_ressource, type_ressource, score, justification,
                            distance_km, latitude_incident, longitude_incident, disponible, competences_ok)
VALUES ('11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222221',
        'Ambulance démo A', 'AMBULANCE', 0.8667, 'Donnée de démo : ressource la plus proche',
        0.5, 36.8065, 10.1815, TRUE, TRUE),
       ('11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222',
        'Ambulance démo B', 'AMBULANCE', 0.7333, 'Donnée de démo : ressource alternative',
        2.0, 36.8065, 10.1815, TRUE, TRUE);

-- Une affectation PROPOSEE, prête à être consultée, listée puis annulée.
INSERT INTO affectation (incident_id, ressource_id, type_ressource, statut, score, justification)
VALUES ('11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222221',
        'AMBULANCE', 'PROPOSEE', 0.8667, 'Affectation statique de test');
