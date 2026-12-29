import {
  SimulationActionGestionResponse as ActionGestion,
  SimulationExecutionHistoriqueResponse as Execution,
  SimulationExecutionProgressResponse as Progression,
  SimulationScenarioApprenantResponse as Scenario,
  SimulationScenarioGestionResponse as Revision,
  SimulationSituationApprenantResponse as Situation,
  SimulationSituationGestionResponse as SituationGestion,
  SimulationTransitionType,
} from '../data/training.models';

type ActionParcours = Pick<ActionGestion, 'libelle' | 'points' | 'transitionType' | 'situationCibleOrdre'>;
type SituationParcours = { ordre: number; pointsMax: number; actions: readonly ActionParcours[] };

export function estRevision(valeur: Scenario | Revision): valeur is Revision {
  return !!valeur && 'statut' in valeur && !!valeur.id && !!valeur.titre && !!valeur.scenarioKey
    && !!valeur.formationId && Number.isInteger(valeur.revision) && valeur.revision > 0
    && Array.isArray(valeur.situations) && valeur.situations.every(s =>
      !!s?.id && !!s.titre && !!s.consigne && Number.isInteger(s.pointsMax)
      && Array.isArray(s.actions) && s.actions.every(a =>
        !!a?.id && !!a.libelle && !!a.feedback && Number.isInteger(a.points)
        && (a.transitionType == null || ['SUIVANTE', 'SITUATION', 'FIN'].includes(a.transitionType))));
}

/** Reprises des règles serveur pour guider l’auteur avant publication. Le serveur reste décisionnaire. */
export function obstaclePublication(scenario: Revision): string | null {
  return obstacleParcours(scenario.situations);
}

export function obstacleParcours(situations: readonly SituationParcours[]): string | null {
  if (!situations.length) return 'Ajoutez une situation avant de publier.';

  const edges = new Map<number, Set<number>>();
  for (const [index, situation] of situations.entries()) {
    const ordre = index + 1;
    if (situation.ordre !== ordre) return 'Réordonnez les situations à partir de 1 sans laisser de trou.';
    if (!Number.isInteger(situation.pointsMax) || situation.pointsMax < 1 || situation.pointsMax > 100) {
      return 'Le maximum de points doit être un entier positif pour la situation ' + ordre + '.';
    }
    if (situation.actions.length < 2) return 'Ajoutez au moins deux actions à la situation ' + ordre + '.';

    const destinations = new Set<number>();
    for (const action of situation.actions) {
      if (!Number.isInteger(action.points) || action.points < 0 || action.points > situation.pointsMax) {
        return 'Une action dépasse le maximum de la situation ' + ordre + '.';
      }
      const transition = transitionDe(action);
      if (!transitionValide(transition)) return 'Une action contient un type de transition inconnu.';
      if (transition === 'SITUATION') {
        const cible = action.situationCibleOrdre;
        if (!Number.isInteger(cible) || cible! < 1 || cible! > situations.length) {
          return 'Choisissez une situation cible valide pour l’action « ' + action.libelle + ' ». ';
        }
        destinations.add(cible!);
      } else if (action.situationCibleOrdre != null) {
        return 'Seule une transition vers une situation peut avoir une cible.';
      } else if (transition === 'SUIVANTE' && ordre < situations.length) {
        destinations.add(ordre + 1);
      }
    }
    edges.set(ordre, destinations);
  }

  const indegree = new Map<number, number>(situations.map(situation => [situation.ordre, 0]));
  for (const destinations of edges.values()) {
    for (const destination of destinations) indegree.set(destination, (indegree.get(destination) ?? 0) + 1);
  }
  const queue = [...indegree.entries()].filter(([, degree]) => degree === 0).map(([ordre]) => ordre);
  let processed = 0;
  while (queue.length) {
    const ordre = queue.shift()!;
    processed++;
    for (const destination of edges.get(ordre) ?? []) {
      const next = (indegree.get(destination) ?? 0) - 1;
      indegree.set(destination, next);
      if (next === 0) queue.push(destination);
    }
  }
  if (processed !== situations.length) return 'Le parcours contient une boucle. Corrigez les transitions avant publication.';

  const accessibles = new Set<number>();
  const aVisiter = [1];
  while (aVisiter.length) {
    const ordre = aVisiter.shift()!;
    if (accessibles.has(ordre)) continue;
    accessibles.add(ordre);
    aVisiter.push(...(edges.get(ordre) ?? []));
  }
  if (accessibles.size !== situations.length) {
    return 'Chaque situation doit pouvoir être atteinte depuis la première.';
  }
  return null;
}

export function libelleTransition(action: ActionGestion, ordre: number, total: number, situations: readonly SituationGestion[]): string {
  switch (transitionDe(action)) {
    case 'FIN': return 'Fin du parcours';
    case 'SITUATION': {
      const cible = situations.find(situation => situation.ordre === action.situationCibleOrdre);
      return cible ? 'Situation ' + cible.ordre + ' · ' + cible.titre : 'Destination invalide';
    }
    case 'SUIVANTE': return ordre < total ? 'Situation ' + (ordre + 1) + ' · ' + (situations.find(s => s.ordre === ordre + 1)?.titre ?? 'suivante') : 'Fin du parcours';
    default: return 'Transition invalide';
  }
}

function transitionDe(action: ActionParcours): SimulationTransitionType | string {
  return action.transitionType ?? 'SUIVANTE';
}

function transitionValide(transition: string): transition is SimulationTransitionType {
  return transition === 'SUIVANTE' || transition === 'SITUATION' || transition === 'FIN';
}

function situationValide(situation: Situation | null, ordreAttendu?: number): situation is Situation {
  return !!situation?.id && Number.isInteger(situation.ordre) && situation.ordre > 0
    && (ordreAttendu == null || situation.ordre === ordreAttendu)
    && !!situation.titre && !!situation.consigne && Array.isArray(situation.actions)
    && situation.actions.length >= 2 && situation.actions.every((action, index) =>
      !!action?.id && !!action.libelle && action.ordre === index + 1)
    && new Set(situation.actions.map(action => action.id)).size === situation.actions.length;
}

/** Le DTO apprenant reste en liste blanche : ni les points, ni les feedbacks, ni les transitions d’auteur. */
export function situationApprenant(situation: Situation): Situation {
  return {
    id: situation.id, ordre: situation.ordre, titre: situation.titre, consigne: situation.consigne,
    actions: situation.actions.map(({ id, ordre, libelle }) => ({ id, ordre, libelle })),
  };
}

/**
 * L’API renvoie pour une reprise le chemin déjà suivi suivi de l’étape courante.
 * On vérifie sa concordance avec l’historique, sans supposer l’ordre global du scénario.
 */
export function situationDeReprise(execution: Execution, scenario: Scenario | Revision): Situation | null {
  if (execution.statut !== 'EN_COURS' || !scenario || execution.scenarioRevisionId !== scenario.id
    || execution.scenarioKey !== scenario.scenarioKey || execution.revision !== scenario.revision
    || ('formationId' in scenario && scenario.formationId !== execution.formationId)
    || !Array.isArray(scenario.situations) || !Array.isArray(execution.reponses)
    || scenario.situations.length < execution.reponses.length + 1) return null;

  const projection = scenario.situations;
  const dejaVues = new Set<string>();
  for (const [index, reponse] of execution.reponses.entries()) {
    const etape = projection[index];
    if (!situationValide(etape, index + 1) || etape.id !== reponse.situationId || dejaVues.has(etape.id)
      || !etape.actions.some(action => action.id === reponse.actionId)) return null;
    dejaVues.add(etape.id);
  }
  const courante = projection[execution.reponses.length];
  return situationValide(courante, execution.reponses.length + 1) && !dejaVues.has(courante.id)
    ? situationApprenant(courante) : null;
}

/** Accepte l’étape choisie par le serveur, même si elle ne suit pas l’ordre auteur du scénario. */
export function progressionValide(
  retour: Progression, revisionId: string, precedent?: { executionId: string; situation: Situation },
): boolean {
  if (!retour?.executionId || retour.scenarioRevisionId !== revisionId || !retour.commenceeLe) return false;
  if (precedent) {
    if (retour.executionId !== precedent.executionId || !Number.isInteger(retour.pointsObtenusPourEtapePrecedente)
      || retour.pointsObtenusPourEtapePrecedente! < 0 || retour.pointsObtenusPourEtapePrecedente! > 100
      || typeof retour.feedbackEtapePrecedente !== 'string' || !retour.feedbackEtapePrecedente.trim()) return false;
  } else if (retour.pointsObtenusPourEtapePrecedente != null || retour.feedbackEtapePrecedente != null) {
    return false;
  }
  if (retour.statut === 'TERMINEE') {
    return !!precedent && retour.situationCourante === null && Number.isFinite(retour.scoreSur100)
      && retour.scoreSur100! >= 0 && retour.scoreSur100! <= 100 && !!retour.termineeLe;
  }
  if (retour.statut !== 'EN_COURS' || retour.scoreSur100 != null || retour.termineeLe != null
    || !situationValide(retour.situationCourante)) return false;
  return precedent ? retour.situationCourante.id !== precedent.situation.id : retour.situationCourante.ordre === 1;
}
