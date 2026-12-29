import { EntreeJournal } from './journal.api';

/** Services émetteurs proposés dans le filtre, avec leur module métier. */
export const SOURCES: { code: string; libelle: string }[] = [
  { code: 'ms-emergency', libelle: 'Urgences' },
  { code: 'ms-dispatch', libelle: 'Dispatch' },
  { code: 'ms-resource', libelle: 'Ressources' },
  { code: 'ms-intervention', libelle: 'Interventions' },
  { code: 'ms-hospital', libelle: 'Hôpitaux' },
  { code: 'ms-training', libelle: 'Formations' },
];

export function libelleSource(code: string): string {
  return SOURCES.find((s) => s.code === code)?.libelle ?? code;
}

/** Code court lisible d'un identifiant (comme MSN-1A2B ou TRF-1A2B dans les autres écrans). */
export function court(prefixe: string, id: string | undefined): string | null {
  return id ? `${prefixe}-${id.replace(/-/g, '').slice(0, 4).toUpperCase()}` : null;
}

/** Détails utiles d'une étape, en une ligne : statut de mission, références métier. */
export function resume(e: EntreeJournal): string {
  const p = e.payload;
  const morceaux: string[] = [];
  if (e.eventType === 'mission.statut' && p['nouveauStatut']) {
    morceaux.push(`${String(p['ancienStatut'] ?? '?')} → ${String(p['nouveauStatut'])}`);
  }
  for (const [prefixe, id] of [
    ['INC', e.cles.incidentId],
    ['MSN', e.cles.missionId],
    ['TRF', e.cles.transfertId],
    ['AMB', e.cles.ambulanceId],
  ] as const) {
    const c = court(prefixe, id);
    if (c) morceaux.push(c);
  }
  return morceaux.join(' · ');
}
