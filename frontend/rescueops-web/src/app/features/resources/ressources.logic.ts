import { Disponibilite, EtatEquipement, StatutEquipe, StatutMaintenance } from '../../core/api/resource.models';

export type Ton = 'ok' | 'warn' | 'danger' | 'neutre';

const TONS: Record<Disponibilite | StatutEquipe | EtatEquipement | StatutMaintenance, Ton> = {
  DISPONIBLE: 'ok', RESERVEE: 'warn', EN_MISSION: 'warn', EN_MAINTENANCE: 'danger',
  ENGAGEE: 'warn', EN_REPOS: 'neutre',
  FONCTIONNEL: 'ok', EN_PANNE: 'danger', EN_REPARATION: 'warn', HORS_SERVICE: 'danger',
  PLANIFIEE: 'neutre', EN_COURS: 'warn', TERMINEE: 'ok', ANNULEE: 'neutre',
};

/** Couleur de statut commune à tout le module. */
export function tonStatut(statut: keyof typeof TONS): Ton {
  return TONS[statut];
}

/** Date locale au format d'un champ datetime-local (AAAA-MM-JJTHH:mm). */
export function versChampDate(d: Date): string {
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

/** Valeur d'un champ datetime-local (heure du navigateur) vers ISO 8601 UTC ; null si vide ou invalide. */
export function versIso(champ: string): string | null {
  const d = new Date(champ);
  return champ && !Number.isNaN(d.getTime()) ? d.toISOString() : null;
}

/** Une maintenance planifiée dont la date est passée. */
export function enRetard(m: { statut: StatutMaintenance; datePrevue: string }, maintenant = Date.now()): boolean {
  return m.statut === 'PLANIFIEE' && Date.parse(m.datePrevue) < maintenant;
}

/** Options d'une liste déroulante à partir d'une table de libellés. */
export function options(libelles: Record<string, string>): { valeur: string; libelle: string }[] {
  return Object.entries(libelles).map(([valeur, libelle]) => ({ valeur, libelle }));
}
