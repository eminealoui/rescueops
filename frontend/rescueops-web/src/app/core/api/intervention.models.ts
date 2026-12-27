/** Contrats de ms-intervention (Java /api/interventions). */
export type StatutMission = 'ACCEPTEE' | 'EN_ROUTE' | 'SUR_PLACE' | 'TERMINEE';
export type TypeItineraire = 'VERS_INCIDENT' | 'VERS_HOPITAL';
export type StatutReaffectation = 'EN_ATTENTE' | 'ACCEPTEE' | 'REFUSEE' | 'ANNULEE';

export interface Page<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  number: number;
  size: number;
  first?: boolean;
  last?: boolean;
}

export interface Mission {
  id: string;
  commentaire: string;
  statut: StatutMission;
  creeLe: string;
  creePar: string | null;
  affectationId: string | null;
  incidentId: string | null;
  ambulanceId: string | null;
  ambulancierKeycloakId: string | null;
  transfertId: string | null;
  serviceHospitalierId: string | null;
  destinationConfirmeeLe: string | null;
}

export interface HistoriqueMission {
  id: string;
  ancienStatut: string | null;
  nouveauStatut: string;
  dateChangement: string;
  modifiePar: string;
}

export interface ItineraireRequest {
  typeItineraire: TypeItineraire;
  latitudeDepart: number;
  longitudeDepart: number;
  latitudeDestination: number;
  longitudeDestination: number;
}

export interface Itineraire {
  missionId: string;
  typeItineraire: TypeItineraire;
  latitudeDepart: number;
  longitudeDepart: number;
  latitudeDestination: number;
  longitudeDestination: number;
  distanceKm: number;
  dureeEstimeeMinutes: number;
  itineraireModifieLe: string;
}

export interface RapportRequest {
  bilan: string;
  actionsRealisees: string;
  observations: string | null;
}

export interface RapportIntervention extends RapportRequest {
  id: string;
  missionId: string;
  creePar: string;
  creeLe: string;
}

export interface DemandeReaffectation {
  id: string;
  missionId: string;
  motif: string;
  statut: StatutReaffectation;
  demandePar: string;
  dateDemande: string;
  dateTraitement: string | null;
}

export const LIBELLES_STATUT: Record<StatutMission, string> = {
  ACCEPTEE: 'ACCEPTÉE',
  EN_ROUTE: 'EN ROUTE',
  SUR_PLACE: 'SUR PLACE',
  TERMINEE: 'TERMINÉE',
};

export const LIBELLES_REAFFECTATION: Record<StatutReaffectation, string> = {
  EN_ATTENTE: 'EN ATTENTE',
  ACCEPTEE: 'ACCEPTÉE',
  REFUSEE: 'REFUSÉE',
  ANNULEE: 'ANNULÉE',
};

export function codeCourt(prefixe: string, id: string | null | undefined): string {
  return id ? `${prefixe}-${id.replace(/-/g, '').slice(0, 6).toUpperCase()}` : '—';
}
