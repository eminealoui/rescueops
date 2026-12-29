import {
  SimulationExecutionHistoriqueResponse, SimulationExecutionProgressResponse, SimulationScenarioApprenantResponse,
  SimulationScenarioGestionResponse,
} from '../data/training.models';
import {
  estRevision, libelleTransition, obstacleParcours, obstaclePublication, progressionValide, situationApprenant,
  situationDeReprise,
} from './simulation-parcours';

const revision: SimulationScenarioGestionResponse = {
  id: 'revision-1', scenarioKey: 'scenario-1', formationId: 'formation-1', revision: 1, titre: 'Zone inondée',
  description: null, niveau: 2, statut: 'PUBLIEE', creePar: 'formateur-1', creeLe: '2026-12-01T09:00:00Z', publieLe: '2026-12-01T10:00:00Z',
  situations: [
    { id: 'situation-1', ordre: 1, titre: 'Arrivée', consigne: 'L’eau monte', pointsMax: 10, actions: [
      { id: 'action-1', ordre: 1, libelle: 'Évaluer le courant', feedback: 'Bon choix', points: 10 },
      { id: 'action-2', ordre: 2, libelle: 'Entrer', feedback: 'Risque', points: 0 },
    ] },
    { id: 'situation-2', ordre: 2, titre: 'Victime', consigne: 'Une victime appelle', pointsMax: 20, actions: [
      { id: 'action-3', ordre: 1, libelle: 'Rassurer', feedback: 'Bien', points: 20 },
      { id: 'action-4', ordre: 2, libelle: 'Ignorer', feedback: 'Non', points: 0 },
    ] },
  ],
};

const execution = (reponses: SimulationExecutionHistoriqueResponse['reponses'], statut: 'EN_COURS' | 'TERMINEE' = 'EN_COURS'): SimulationExecutionHistoriqueResponse => ({
  id: 'execution-1', scenarioRevisionId: 'revision-1', scenarioKey: 'scenario-1', revision: 1, formationId: 'formation-1',
  scenarioTitre: 'Zone inondée', apprenantUserId: 'apprenant-1', statut, scoreSur100: null,
  commenceeLe: '2026-12-02T09:00:00Z', termineeLe: null, reponses,
});
const premiereReponse = {
  situationId: 'situation-1', situationTitre: 'Arrivée', actionId: 'action-1', actionChoisie: 'Évaluer le courant',
  pointsObtenus: 10, feedback: 'Bon choix', repondueLe: '2026-12-02T09:01:00Z',
};
const situationApprenante = situationApprenant(revision.situations[0]);
const debut: SimulationExecutionProgressResponse = {
  executionId: 'execution-1', scenarioRevisionId: 'revision-1', statut: 'EN_COURS', situationCourante: situationApprenante,
  pointsObtenusPourEtapePrecedente: null, feedbackEtapePrecedente: null, scoreSur100: null,
  commenceeLe: '2026-12-02T09:00:00Z', termineeLe: null,
};

describe('simulation-parcours', () => {
  it('reconnaît un DTO de gestion complet et refuse le DTO apprenant', () => {
    expect(estRevision(revision)).toBe(true);
    const apprenant: SimulationScenarioApprenantResponse = {
      id: 'revision-1', scenarioKey: 'scenario-1', revision: 1, titre: 'Zone inondée', description: null, niveau: 2,
      situations: [situationApprenante],
    };
    expect(estRevision(apprenant)).toBe(false);
  });

  it('valide aussi les transitions, destinations, cycles et situations accessibles avant publication', () => {
    expect(obstaclePublication(revision)).toBeNull();
    expect(obstaclePublication({ ...revision, situations: [] })).toContain('Ajoutez une situation');
    expect(obstaclePublication({ ...revision, situations: [{ ...revision.situations[0], actions: [revision.situations[0].actions[0]] }] }))
      .toContain('deux actions');
    expect(obstaclePublication({ ...revision, situations: [{ ...revision.situations[0], pointsMax: 5 }] })).toContain('dépasse');
    const boucle = [
      { ordre: 1, pointsMax: 10, actions: [
        { points: 4, libelle: 'Retour', transitionType: 'SITUATION' as const, situationCibleOrdre: 1 },
        { points: 5, libelle: 'Fin', transitionType: 'FIN' as const, situationCibleOrdre: null },
      ] },
      { ordre: 2, pointsMax: 10, actions: [
        { points: 4, libelle: 'Fin A', transitionType: 'FIN' as const, situationCibleOrdre: null },
        { points: 5, libelle: 'Fin B', transitionType: 'FIN' as const, situationCibleOrdre: null },
      ] },
    ];
    expect(obstacleParcours(boucle)).toContain('boucle');
    const inaccessible = boucle.map((step, index) => ({ ...step, ordre: index + 1, actions: step.actions.map(action => ({
      ...action, transitionType: 'FIN' as const, situationCibleOrdre: null,
    })) }));
    expect(obstacleParcours(inaccessible)).toContain('atteinte');
    const branche = [
      { ordre: 1, pointsMax: 10, actions: [
        { points: 4, libelle: 'Passer à 3', transitionType: 'SITUATION' as const, situationCibleOrdre: 3 },
        { points: 5, libelle: 'Continuer', transitionType: 'SUIVANTE' as const, situationCibleOrdre: null },
      ] },
      { ordre: 2, pointsMax: 10, actions: [
        { points: 4, libelle: 'Aller à 3', transitionType: 'SITUATION' as const, situationCibleOrdre: 3 },
        { points: 5, libelle: 'Fin', transitionType: 'FIN' as const, situationCibleOrdre: null },
      ] },
      { ordre: 3, pointsMax: 10, actions: [
        { points: 4, libelle: 'Fin A', transitionType: 'FIN' as const, situationCibleOrdre: null },
        { points: 5, libelle: 'Fin B', transitionType: 'FIN' as const, situationCibleOrdre: null },
      ] },
    ];
    expect(obstacleParcours(branche)).toBeNull();
    expect(libelleTransition({ id: 'a', ordre: 1, libelle: 'Go', feedback: '', points: 0,
      transitionType: 'SITUATION', situationCibleOrdre: 2 }, 1, 2, revision.situations)).toContain('Victime');
  });

  it('projette une situation en liste blanche sans points ni feedback', () => {
    const projetee = situationApprenant(revision.situations[0] as never);
    expect(JSON.stringify(projetee)).not.toContain('feedback');
    expect(JSON.stringify(projetee)).not.toContain('points');
    expect(projetee.actions).toEqual([
      { id: 'action-1', ordre: 1, libelle: 'Évaluer le courant' },
      { id: 'action-2', ordre: 2, libelle: 'Entrer' },
    ]);
  });

  it('reprend le chemin projeté par le serveur, y compris lorsqu’il saute une situation d’ordre auteur', () => {
    expect(situationDeReprise(execution([]), revision)?.id).toBe('situation-1');
    const suivante = situationDeReprise(execution([premiereReponse]), revision);
    expect(suivante?.id).toBe('situation-2');
    expect(JSON.stringify(suivante)).not.toContain('feedback');
    const situationBranchee = { ...revision.situations[1], id: 'situation-3', ordre: 2, titre: 'Coordonner les renforts' };
    const projectionBranchee = { ...revision, situations: [revision.situations[0], situationBranchee] };
    expect(situationDeReprise(execution([premiereReponse]), projectionBranchee)?.id).toBe('situation-3');
    expect(situationDeReprise(execution([{ ...premiereReponse, situationId: 'situation-2' }]), projectionBranchee)).toBeNull();
    expect(situationDeReprise(execution([{ ...premiereReponse, actionId: 'action-3' }]), revision)).toBeNull();
    expect(situationDeReprise(execution([premiereReponse], 'TERMINEE'), revision)).toBeNull();
    expect(situationDeReprise({ ...execution([]), scenarioRevisionId: 'autre' }, revision)).toBeNull();
    expect(situationDeReprise({ ...execution([]), formationId: 'autre' }, revision)).toBeNull();
  });

  it('valide le démarrage, l’étape suivante et la fin uniquement selon la réponse serveur', () => {
    expect(progressionValide(debut, 'revision-1')).toBe(true);
    expect(progressionValide(debut, 'autre-revision')).toBe(false);
    expect(progressionValide({ ...debut, feedbackEtapePrecedente: 'prématuré' }, 'revision-1')).toBe(false);

    const precedent = { executionId: 'execution-1', situation: situationApprenante };
    const etape2: SimulationExecutionProgressResponse = {
      ...debut, situationCourante: situationApprenant(revision.situations[1]), pointsObtenusPourEtapePrecedente: 10, feedbackEtapePrecedente: 'Bon choix',
    };
    expect(progressionValide(etape2, 'revision-1', precedent)).toBe(true);
    const branche = { ...situationApprenante, id: 'situation-3', ordre: 2, titre: 'Coordonner les renforts' };
    expect(progressionValide({ ...etape2, situationCourante: branche }, 'revision-1', precedent)).toBe(true);
    expect(progressionValide({ ...etape2, executionId: 'autre' }, 'revision-1', precedent)).toBe(false);
    expect(progressionValide({ ...etape2, situationCourante: situationApprenante }, 'revision-1', precedent)).toBe(false);

    const fin: SimulationExecutionProgressResponse = {
      ...etape2, statut: 'TERMINEE', situationCourante: null, scoreSur100: 100, termineeLe: '2026-12-02T09:05:00Z',
    };
    expect(progressionValide(fin, 'revision-1', { executionId: 'execution-1', situation: situationApprenant(revision.situations[1]) })).toBe(true);
    expect(progressionValide({ ...fin, scoreSur100: null }, 'revision-1', precedent)).toBe(false);
    expect(progressionValide(fin, 'revision-1')).toBe(false);
  });
});
