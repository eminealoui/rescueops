import { Cles } from './evenement.schema';

/** Événement prêt à être enregistré, obtenu à partir d'un message RabbitMQ. */
export interface EvenementLu {
  eventId: string;
  eventType: string;
  source: string;
  version?: number;
  occurredAt: Date;
  payload: Record<string, unknown>;
  cles: Cles;
}

/** Préfixe du type d'événement → microservice émetteur. */
const SOURCES: Record<string, string> = {
  incident: 'ms-emergency',
  affectation: 'ms-dispatch',
  ressource: 'ms-resource',
  mission: 'ms-intervention',
  transfert: 'ms-hospital',
  capacite: 'ms-hospital',
  certification: 'ms-training',
};

const CLES_SUIVIES: (keyof Cles)[] = ['incidentId', 'missionId', 'transfertId', 'affectationId', 'ambulanceId'];

/** Libellés lisibles pour l'affichage de la chronologie. */
export const LIBELLES: Record<string, string> = {
  'incident.priorise': 'Incident validé et priorisé',
  'affectation.confirmee': 'Ambulance affectée (Dispatch)',
  'ressource.reservee': 'Ambulance réservée',
  'ressource.liberee': 'Ambulance libérée',
  'mission.statut': 'Changement de statut de la mission',
  'mission.terminee': 'Mission terminée',
  'mission.reaffectation.demandee': 'Réaffectation demandée',
  'mission.reaffectation.confirmee': 'Réaffectation confirmée',
  'mission.reaffectation.refusee': 'Réaffectation refusée',
  'mission.reaffectation.modifiee': 'Réaffectation modifiée',
  'mission.reaffectation.annulee': 'Réaffectation annulée',
  'transfert.place_retenue': 'Place hospitalière retenue',
  'transfert.confirme': 'Transfert hospitalier confirmé',
  'transfert.refuse': 'Transfert hospitalier refusé',
  'transfert.expire': 'Réservation hospitalière expirée',
  'capacite.maj': 'Capacité hospitalière mise à jour',
  'certification.maj': 'Certification mise à jour (Formations)',
};

export function sourceDe(eventType: string): string {
  return SOURCES[eventType.split('.')[0]] ?? 'inconnue';
}

function texte(v: unknown): string | undefined {
  if (v === null || v === undefined || v === '') return undefined;
  return String(v);
}

function date(v: unknown, repli: Date): Date {
  // Jackson peut écrire un Instant en texte ISO ou en secondes (nombre décimal).
  if (typeof v === 'number') return new Date(v > 1e12 ? v : v * 1000);
  if (typeof v === 'string') {
    const d = new Date(v);
    if (!Number.isNaN(d.getTime())) return d;
  }
  return repli;
}

/**
 * Transforme le corps d'un message RabbitMQ (enveloppe RescueOpsEvent) en événement à enregistrer.
 * Tolérant : un champ manquant ne bloque pas l'enregistrement, seul eventId/eventType sont exigés.
 * Renvoie null si le message n'est pas un événement RescueOps.
 */
export function lireEvenement(corps: unknown, cleRoutage: string, maintenant = new Date()): EvenementLu | null {
  if (!corps || typeof corps !== 'object') return null;
  const e = corps as Record<string, unknown>;
  const eventType = texte(e.eventType) ?? texte(cleRoutage);
  const eventId = texte(e.eventId);
  if (!eventType || !eventId) return null;

  const payload =
    e.payload && typeof e.payload === 'object' ? (e.payload as Record<string, unknown>) : {};
  const cles: Cles = {};
  for (const cle of CLES_SUIVIES) {
    const v = texte(payload[cle]);
    if (v) cles[cle] = v;
  }
  // ms-resource publie l'ambulance sous « ressourceId » dans certains cas.
  if (!cles.ambulanceId && texte(payload.ressourceId)) cles.ambulanceId = texte(payload.ressourceId);

  return {
    eventId,
    eventType,
    source: sourceDe(eventType),
    version: typeof e.version === 'number' ? e.version : undefined,
    occurredAt: date(e.occurredAt, maintenant),
    payload,
    cles,
  };
}
