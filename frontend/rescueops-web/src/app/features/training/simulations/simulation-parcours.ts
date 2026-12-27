import {
  SimulationExecutionHistoriqueResponse as Execution,
  SimulationExecutionProgressResponse as Progression,
  SimulationScenarioApprenantResponse as Scenario,
  SimulationScenarioGestionResponse as Revision,
  SimulationSituationApprenantResponse as Situation,
} from '../data/training.models';

export function estRevision(valeur: Scenario | Revision): valeur is Revision {
  return !!valeur && 'statut' in valeur && !!valeur.id && !!valeur.titre && !!valeur.scenarioKey
    && !!valeur.formationId && Number.isInteger(valeur.revision) && valeur.revision > 0
    && Array.isArray(valeur.situations) && valeur.situations.every(s =>
      !!s?.id && !!s.titre && !!s.consigne && Number.isInteger(s.pointsMax)
      && Array.isArray(s.actions) && s.actions.every(a =>
        !!a?.id && !!a.libelle && !!a.feedback && Number.isInteger(a.points)));
}

export function obstaclePublication(scenario: Revision): string | null {
  if (!scenario.situations.length) return 'Ajoutez une situation avant de publier.';
  for (const situation of scenario.situations) {
    if (situation.actions.length < 2) return 'Ajoutez au moins deux actions à la situation ' + situation.ordre + '.';
    if (situation.actions.some(action => action.points > situation.pointsMax)) {
      return 'Une action dépasse le maximum de la situation ' + situation.ordre + '.';
    }
  }
  return null;
}

function situationValide(s: Situation | null, ordre: number): s is Situation {
  return !!s?.id && s.ordre === ordre && !!s.titre && !!s.consigne && Array.isArray(s.actions)
    && s.actions.length >= 2 && s.actions.every((a, index) => !!a?.id && !!a.libelle && a.ordre === index + 1)
    && new Set(s.actions.map(a => a.id)).size === s.actions.length;
}

/** Le détail peut être un DTO de gestion pour les comptes multirôles. Projection en liste blanche. */
export function situationApprenant(s: Situation): Situation {
  return {
    id: s.id, ordre: s.ordre, titre: s.titre, consigne: s.consigne,
    actions: s.actions.map(({ id, ordre, libelle }) => ({ id, ordre, libelle })),
  };
}

/** L'API ne fournit pas de GET de progression. On ne reprend qu'un préfixe exact de la révision initiale. */
export function situationDeReprise(execution: Execution, scenario: Scenario | Revision): Situation | null {
  if (execution.statut !== 'EN_COURS' || !scenario || execution.scenarioRevisionId !== scenario.id
    || execution.scenarioKey !== scenario.scenarioKey || execution.revision !== scenario.revision
    || ('formationId' in scenario && scenario.formationId !== execution.formationId)
    || !Array.isArray(scenario.situations) || !Array.isArray(execution.reponses)) return null;

  const etapes = scenario.situations;
  const dejaVues = new Set<string>();
  for (const [index, reponse] of execution.reponses.entries()) {
    const etape = etapes[index];
    if (!situationValide(etape, index + 1) || etape.id !== reponse.situationId || dejaVues.has(etape.id)
      || !etape.actions.some(action => action.id === reponse.actionId)) return null;
    dejaVues.add(etape.id);
  }
  const courante = etapes[execution.reponses.length];
  return situationValide(courante, execution.reponses.length + 1) && !dejaVues.has(courante.id)
    ? situationApprenant(courante) : null;
}

/** N'accepte que la progression de l'exécution en cours, jamais une étape locale de remplacement. */
export function progressionValide(
  retour: Progression, revisionId: string, precedent?: { executionId: string; situation: Situation },
): boolean {
  if (!retour?.executionId || retour.scenarioRevisionId !== revisionId || !retour.commenceeLe) return false;
  if (precedent) {
    if (retour.executionId !== precedent.executionId || !Number.isInteger(retour.pointsObtenusPourEtapePrecedente)
      || !retour.feedbackEtapePrecedente) return false;
  } else if (retour.pointsObtenusPourEtapePrecedente != null || retour.feedbackEtapePrecedente != null) {
    return false;
  }
  if (retour.statut === 'TERMINEE') {
    return !!precedent && retour.situationCourante === null && Number.isFinite(retour.scoreSur100) && !!retour.termineeLe;
  }
  return retour.statut === 'EN_COURS' && retour.scoreSur100 == null && retour.termineeLe == null
    && situationValide(retour.situationCourante, precedent ? precedent.situation.ordre + 1 : 1)
    && retour.situationCourante.id !== precedent?.situation.id;
}
