import { StatutFormation } from '../data/training.models';

const STATUTS: Record<StatutFormation, string> = { BROUILLON: 'Brouillon', PUBLIEE: 'Publiée', ARCHIVEE: 'Archivée' };

export function libelleStatut(statut: StatutFormation): string {
  return STATUTS[statut];
}

export function sessionCommencee(session: { dateDebut: string }): boolean {
  return new Date(session.dateDebut).getTime() <= Date.now();
}

/** À l'ouverture d'un écran, la première formation publiée est plus utile qu'un brouillon ou une archive. */
export function formationParDefaut<T extends object>(formations: readonly T[]): T | undefined {
  return formations.find((formation) => 'statut' in formation && formation.statut === 'PUBLIEE') ?? formations[0];
}
