import {
  SimulationExecutionHistoriqueResponse, SimulationExecutionProgressResponse, SimulationScenarioApprenantResponse,
  SimulationScenarioGestionResponse,
} from '../data/training.models';
import { estRevision, obstaclePublication, progressionValide, situationApprenant, situationDeReprise } from './simulation-parcours';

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

  it('reprend les règles de publication du backend : une situation et deux actions bornées par pointsMax', () => {
    expect(obstaclePublication(revision)).toBeNull();
    expect(obstaclePublication({ ...revision, situations: [] })).toContain('Ajoutez une situation');
    expect(obstaclePublication({ ...revision, situations: [{ ...revision.situations[0], actions: [revision.situations[0].actions[0]] }] }))
      .toContain('deux actions');
    expect(obstaclePublication({ ...revision, situations: [{ ...revision.situations[0], pointsMax: 5 }] })).toContain('dépasse');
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

  it('calcule la situation de reprise uniquement si les réponses forment un préfixe exact de la révision', () => {
    expect(situationDeReprise(execution([]), revision)?.id).toBe('situation-1');
    const suivante = situationDeReprise(execution([premiereReponse]), revision);
    expect(suivante?.id).toBe('situation-2');
    expect(JSON.stringify(suivante)).not.toContain('feedback');
    expect(situationDeReprise(execution([{ ...premiereReponse, situationId: 'situation-2' }]), revision)).toBeNull();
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
