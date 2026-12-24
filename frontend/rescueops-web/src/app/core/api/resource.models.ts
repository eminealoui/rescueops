/** Types des réponses de ms-resource, recopiés des records Java. Dates : chaînes ISO 8601 UTC. */

export type Disponibilite = 'DISPONIBLE' | 'RESERVEE' | 'EN_MISSION' | 'EN_MAINTENANCE';
export type TypeAmbulance = 'TRANSPORT' | 'SECOURS' | 'REANIMATION';
export type StatutEquipe = 'DISPONIBLE' | 'ENGAGEE' | 'EN_REPOS';
export type Competence = 'PREMIERS_SECOURS' | 'REANIMATION' | 'TRAUMATOLOGIE' | 'PEDIATRIE' | 'OBSTETRIQUE';
export type FonctionMembre = 'AMBULANCIER' | 'SECOURISTE' | 'INFIRMIER' | 'MEDECIN';
export type TypeEquipement = 'DEFIBRILLATEUR' | 'RESPIRATEUR' | 'OXYGENE' | 'BRANCARD' | 'MONITEUR' | 'TROUSSE_SECOURS' | 'AUTRE';
export type EtatEquipement = 'FONCTIONNEL' | 'EN_PANNE' | 'EN_REPARATION' | 'HORS_SERVICE';
export type TypeMaintenance = 'PREVENTIVE' | 'CORRECTIVE' | 'CONTROLE_TECHNIQUE' | 'DESINFECTION';
export type StatutMaintenance = 'PLANIFIEE' | 'EN_COURS' | 'TERMINEE' | 'ANNULEE';

export const LIB_DISPONIBILITE: Record<Disponibilite, string> = {
  DISPONIBLE: 'Disponible', RESERVEE: 'Réservée', EN_MISSION: 'En mission', EN_MAINTENANCE: 'En maintenance',
};
export const LIB_TYPE_AMBULANCE: Record<TypeAmbulance, string> = {
  TRANSPORT: 'Transport sanitaire', SECOURS: 'Secours', REANIMATION: 'Réanimation',
};
export const LIB_STATUT_EQUIPE: Record<StatutEquipe, string> = { DISPONIBLE: 'Disponible', ENGAGEE: 'Engagée', EN_REPOS: 'En repos' };
export const LIB_COMPETENCE: Record<Competence, string> = {
  PREMIERS_SECOURS: 'Premiers secours', REANIMATION: 'Réanimation', TRAUMATOLOGIE: 'Traumatologie', PEDIATRIE: 'Pédiatrie', OBSTETRIQUE: 'Obstétrique',
};
export const LIB_FONCTION: Record<FonctionMembre, string> = {
  AMBULANCIER: 'Ambulancier', SECOURISTE: 'Secouriste', INFIRMIER: 'Infirmier', MEDECIN: 'Médecin',
};
export const LIB_TYPE_EQUIPEMENT: Record<TypeEquipement, string> = {
  DEFIBRILLATEUR: 'Défibrillateur', RESPIRATEUR: 'Respirateur', OXYGENE: 'Oxygène', BRANCARD: 'Brancard', MONITEUR: 'Moniteur',
  TROUSSE_SECOURS: 'Trousse de secours', AUTRE: 'Autre',
};
export const LIB_ETAT_EQUIPEMENT: Record<EtatEquipement, string> = {
  FONCTIONNEL: 'Fonctionnel', EN_PANNE: 'En panne', EN_REPARATION: 'En réparation', HORS_SERVICE: 'Hors service',
};
export const LIB_TYPE_MAINTENANCE: Record<TypeMaintenance, string> = {
  PREVENTIVE: 'Préventive', CORRECTIVE: 'Corrective', CONTROLE_TECHNIQUE: 'Contrôle technique', DESINFECTION: 'Désinfection',
};
export const LIB_STATUT_MAINTENANCE: Record<StatutMaintenance, string> = {
  PLANIFIEE: 'Planifiée', EN_COURS: 'En cours', TERMINEE: 'Terminée', ANNULEE: 'Annulée',
};

export interface Ambulance {
  id: string;
  immatriculation: string;
  type: TypeAmbulance;
  modele: string | null;
  statut: Disponibilite;
  position: string | null;
  latitude: number | null;
  longitude: number | null;
  equipeId: string | null;
  equipeNom: string | null;
  creeLe: string;
}
export type AmbulanceRequest = Pick<Ambulance, 'immatriculation' | 'type' | 'modele' | 'position' | 'latitude' | 'longitude'>;

export interface Membre {
  nom: string;
  fonction: FonctionMembre;
}
export interface Equipe {
  id: string;
  nom: string;
  chefUserId: string | null;
  statut: StatutEquipe;
  competences: Competence[];
  membres: Membre[];
  deGarde: boolean;
  ambulanceId: string | null;
  ambulanceImmatriculation: string | null;
}
export type EquipeRequest = Pick<Equipe, 'nom' | 'chefUserId' | 'competences' | 'membres'>;

export interface Creneau {
  id: string;
  equipeId: string;
  debut: string;
  fin: string;
}

export interface Equipement {
  id: string;
  nom: string;
  numeroSerie: string;
  type: TypeEquipement;
  etat: EtatEquipement;
  ambulanceId: string | null;
  ambulanceImmatriculation: string | null;
}
export type EquipementRequest = Pick<Equipement, 'nom' | 'numeroSerie' | 'type' | 'etat' | 'ambulanceId'>;

export interface Maintenance {
  id: string;
  ambulanceId: string;
  ambulanceImmatriculation: string;
  type: TypeMaintenance;
  description: string | null;
  datePrevue: string;
  statut: StatutMaintenance;
  demarreeLe: string | null;
  termineeLe: string | null;
}
export type MaintenanceRequest = Pick<Maintenance, 'ambulanceId' | 'type' | 'description' | 'datePrevue'>;

export interface LigneDisponibilite {
  ambulance: Ambulance;
  disponible: boolean;
  motifs: { code: string; message: string }[];
}
