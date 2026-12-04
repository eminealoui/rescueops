export type StatutIncident =
  | 'SIGNALE'
  | 'VALIDE'
  | 'EN_COURS'
  | 'CLOTURE'
  | 'REJETE'
  | 'FUSIONNE';

export type TypeIncident =
  | 'ACCIDENT_ROUTIER'
  | 'INCENDIE'
  | 'URGENCE_MEDICALE'
  | 'CATASTROPHE_NATURELLE'
  | 'AGRESSION'
  | 'INTOXICATION'
  | 'AUTRE';

export type NiveauGravite =
  | 'MINEURE'
  | 'MODEREE'
  | 'GRAVE'
  | 'TRES_GRAVE';

export type NiveauPriorite =
  | 'FAIBLE'
  | 'MOYENNE'
  | 'HAUTE'
  | 'CRITIQUE';

export interface Incident {
  id: string;
  titre: string | null;
  description: string;
  type: TypeIncident | null;
  adresse: string | null;
  latitude: number | null;
  longitude: number | null;
  nombreVictimes: number | null;
  statut: StatutIncident;

  creeLe: string;
  traiteLe: string | null;
  motifRejet: string | null;
  clotureLe: string | null;

  gravite: NiveauGravite | null;
  dangerImmediat: boolean | null;
  personnesVulnerables: boolean | null;

  scorePriorite: number | null;
  priorite: NiveauPriorite | null;
  prioriteSuggeree: NiveauPriorite | null;
  explicationPriorite: string | null;
  motifAjustementPriorite: string | null;

  incidentPrincipalId: string | null;
  fusionnePar: string | null;
  fusionneLe: string | null;
  motifFusion: string | null;
}

export interface IncidentRequest {
  titre: string;
  description: string;
  type: TypeIncident;
  adresse: string;
  latitude: number;
  longitude: number;
  nombreVictimes: number | null;
}

export interface ValidationIncidentRequest {
  type: TypeIncident;
  gravite: NiveauGravite;
  nombreVictimes: number | null;
  dangerImmediat: boolean;
  personnesVulnerables: boolean;
  prioriteManuelle?: NiveauPriorite | null;
  motifAjustementPriorite?: string | null;
}

export interface ResultatPriorisation {
  score: number;
  priorite: NiveauPriorite;
  explication: string;
}

export interface PageResponse<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  first: boolean;
  last: boolean;
}

export interface Doublon {
  incidentId: string;
  titre: string | null;
  description: string;
  type: TypeIncident | null;
  statut: StatutIncident;
  creeLe: string;
  distanceMetres: number;
  ecartMinutes: number;
  similariteTexte: number;
  scoreSimilarite: number;
  recommandation: string;
}

export interface FusionIncidentRequest {
  incidentSecondaireId: string;
  motif: string;
}

export interface FusionIncidentResponse {
  incidentPrincipalId: string;
  incidentSecondaireId: string;
  statutPrincipal: StatutIncident;
  statutSecondaire: StatutIncident;
  motif: string;
  fusionneLe: string;
}

export interface HistoriqueIncident {
  id: string;
  incidentId: string;
  action: string;
  ancienStatut: StatutIncident | null;
  nouveauStatut: StatutIncident | null;
  auteur: string;
  details: string | null;
  dateAction: string;
}


export const TYPES_INCIDENT: TypeIncident[] = [
  'ACCIDENT_ROUTIER',
  'INCENDIE',
  'URGENCE_MEDICALE',
  'CATASTROPHE_NATURELLE',
  'AGRESSION',
  'INTOXICATION',
  'AUTRE',
];

export const LIBELLES_TYPE: Record<TypeIncident, string> = {
  ACCIDENT_ROUTIER: 'Accident routier',
  INCENDIE: 'Incendie',
  URGENCE_MEDICALE: 'Urgence médicale',
  CATASTROPHE_NATURELLE: 'Catastrophe naturelle',
  AGRESSION: 'Agression',
  INTOXICATION: 'Intoxication',
  AUTRE: 'Autre',
};

export const LIBELLES_STATUT: Record<StatutIncident, string> = {
  SIGNALE: 'Signalé',
  VALIDE: 'Validé',
  EN_COURS: 'En cours',
  CLOTURE: 'Clôturé',
  REJETE: 'Rejeté',
  FUSIONNE: 'Fusionné',
};

export const LIBELLES_PRIORITE: Record<NiveauPriorite, string> = {
  FAIBLE: 'Faible',
  MOYENNE: 'Moyenne',
  HAUTE: 'Haute',
  CRITIQUE: 'Critique',
};

export const STATUTS_INCIDENT: StatutIncident[] = [
  'SIGNALE',
  'VALIDE',
  'EN_COURS',
  'CLOTURE',
  'REJETE',
  'FUSIONNE',
];

export const NIVEAUX_GRAVITE: NiveauGravite[] = [
  'MINEURE',
  'MODEREE',
  'GRAVE',
  'TRES_GRAVE',
];

export const NIVEAUX_PRIORITE: NiveauPriorite[] = [
  'FAIBLE',
  'MOYENNE',
  'HAUTE',
  'CRITIQUE',
];

export const LIBELLES_GRAVITE: Record<NiveauGravite, string> = {
  MINEURE: 'Mineure',
  MODEREE: 'Modérée',
  GRAVE: 'Grave',
  TRES_GRAVE: 'Très grave',
};