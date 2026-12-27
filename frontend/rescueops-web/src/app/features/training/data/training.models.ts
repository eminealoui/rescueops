/** Types reflétant les records Java de ms-training. UUID = string, Instant/LocalDate = chaînes JSON ISO. */

export type StatutFormation = 'BROUILLON' | 'PUBLIEE' | 'ARCHIVEE';
export type StatutScenarioSimulation = 'BROUILLON' | 'PUBLIEE' | 'ARCHIVEE';
export type StatutExecutionSimulation = 'EN_COURS' | 'TERMINEE';

export interface TrainingPageResponse<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  first: boolean;
  last: boolean;
}

export type StatistiquesPortee = 'TOUTES_FORMATIONS' | 'FORMATIONS_DU_FORMATEUR';
export type StatistiquesGranularite = 'JOUR' | 'SEMAINE';

export interface StatistiquesRequest {
  du: string;
  au: string;
  formationId?: string;
  page: number;
  size: number;
}

export interface StatistiquesResponse {
  perimetre: { portee: StatistiquesPortee; formationId: string | null };
  periode: {
    du: string;
    au: string;
    debutInclus: string;
    finExclue: string;
    nombreJours: number;
    granularite: StatistiquesGranularite;
  };
  calculeLe: string;
  indicateurs: {
    formations: {
      total: number;
      brouillons: number;
      publiees: number;
      archivees: number;
      creeesSurPeriode: number;
    };
    sessions: {
      sessions: number;
      sessionsSansInscrit: number;
      placesOffertes: number;
      inscriptionsRetenues: number;
      tauxRemplissage: number | null;
    };
    inscriptions: { inscriptions: number; apprenantsDistincts: number };
    qcm: { tentatives: number; reussies: number; tauxReussite: number | null; scoreMoyen: number | null };
    certifications: { delivreesSurPeriode: number; validesALaDateDuCalcul: number };
    simulations: { demarrees: number; terminees: number; scoreMoyenTerminees: number | null };
  };
  series: StatistiquesPointSerie[];
  formations: TrainingPageResponse<StatistiquesFormation>;
}

export interface StatistiquesPointSerie {
  debut: string;
  fin: string;
  formationsCreees: number;
  sessions: number;
  placesOffertes: number;
  inscriptionsRetenues: number;
  tauxRemplissage: number | null;
  inscriptions: number;
  apprenantsDistincts: number;
  tentativesQcm: number;
  tentativesReussies: number;
  tauxReussiteQcm: number | null;
  scoreMoyenQcm: number | null;
  certificationsDelivrees: number;
  simulationsDemarrees: number;
  simulationsTerminees: number;
  scoreMoyenSimulationsTerminees: number | null;
}

export interface StatistiquesFormation {
  formationId: string;
  titre: string | null;
  statut: StatutFormation;
  creeLe: string;
  sessions: {
    sessions: number;
    sessionsSansInscrit: number;
    placesOffertes: number;
    inscriptionsRetenues: number;
    tauxRemplissage: number | null;
  };
  inscriptions: { inscriptions: number; apprenantsDistincts: number };
  qcm: { tentatives: number; reussies: number; tauxReussite: number | null; scoreMoyen: number | null };
  certifications: { delivreesSurPeriode: number; validesALaDateDuCalcul: number };
  simulations: { demarrees: number; terminees: number; scoreMoyenTerminees: number | null };
}

export interface SimulationPageResponse<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  first: boolean;
  last: boolean;
}

export interface FormationRequest {
  titre?: string | null;
  prerequis: string;
  scenarioSimulation?: string | null;
  niveauSimulation?: number | null;
}

export interface FormationResponse {
  id: string;
  titre: string | null;
  prerequis: string;
  scenarioSimulation: string | null;
  niveauSimulation: number | null;
  statut: StatutFormation;
  creeLe: string;
}

export interface SessionFormationRequest {
  dateDebut: string;
  capacite: number;
}

export interface SessionFormationResponse {
  id: string;
  formationId: string;
  dateDebut: string;
  capacite: number;
  inscrits: number;
  placesRestantes: number;
}

export interface InscriptionSessionResponse {
  id: string;
  sessionId: string;
  apprenantUserId: string;
  inscritLe: string;
}

export interface InscriptionHistoriqueResponse {
  inscriptionId: string;
  sessionId: string;
  formationId: string;
  formationTitre: string | null;
  prerequis: string;
  dateDebut: string;
  capacite: number;
  inscritLe: string;
}

/** Corps de création/gestion. Le booléen correcte n'existe jamais dans les DTO de lecture apprenant. */
export interface EvaluationCreateRequest {
  scoreMinimal: number;
  questions: EvaluationQuestionRequest[];
}

export interface EvaluationQuestionRequest {
  enonce: string;
  options: EvaluationOptionRequest[];
}

export interface EvaluationOptionRequest {
  texte: string;
  correcte: boolean;
}

/** DTO de lecture partagé: l'API n'y expose ni correcte, ni les points de correction. */
export interface EvaluationResponse {
  id: string;
  formationId: string;
  scoreMinimal: number | null;
  creeLe: string;
  questions: EvaluationQuestionResponse[];
}

export interface EvaluationQuestionResponse {
  id: string;
  enonce: string;
  ordre: number;
  options: EvaluationOptionResponse[];
}

export interface EvaluationOptionResponse {
  id: string;
  texte: string;
  ordre: number;
}

export interface EvaluationAnswerRequest {
  reponses: SelectedAnswerRequest[];
}

export interface SelectedAnswerRequest {
  questionId: string;
  optionId: string;
}

export interface EvaluationAttemptResponse {
  id: string;
  evaluationId: string;
  scoreSur100: number;
  reussie: boolean;
  soumiseLe: string;
}

export interface EvaluationResultatResponse {
  id: string;
  evaluationId: string;
  apprenantUserId: string;
  scoreSur100: number;
  reussie: boolean;
  soumiseLe: string;
}

export interface TentativeEvaluationHistoriqueResponse {
  id: string;
  evaluationId: string;
  formationId: string;
  formationTitre: string | null;
  scoreMinimal: number;
  scoreSur100: number;
  reussie: boolean;
  soumiseLe: string;
}

export interface CertificationCreateRequest {
  evaluationId: string;
  titulaireUserId: string;
  valideJusquAu: string;
}

export interface CertificationResponse {
  id: string;
  evaluationId: string;
  formationId: string;
  titulaireUserId: string;
  dateDelivrance: string;
  valideJusquAu: string;
  valide: boolean;
}

/** Contrat minimal retourné par GET /api/trainings/certifications/{id}/verification. */
export interface CertificationVerificationResponse {
  certificationId: string;
  titulaire: string;
  formation: string;
  dateDelivrance: string;
  valideJusquAu: string;
  valide: boolean;
}

export interface SimulationScenarioRequest {
  titre: string;
  description?: string | null;
  niveau?: number | null;
  situations?: SimulationSituationRequest[] | null;
}

export interface SimulationSituationRequest {
  titre: string;
  consigne: string;
  pointsMax: number;
  actions?: SimulationActionRequest[] | null;
}

export interface SimulationActionRequest {
  libelle: string;
  feedback: string;
  points: number;
}

/** DTO de gestion FORMATEUR/ADMIN, incluant volontairement points et feedback. */
export interface SimulationScenarioGestionResponse {
  id: string;
  scenarioKey: string;
  formationId: string;
  revision: number;
  titre: string;
  description: string | null;
  niveau: number | null;
  statut: StatutScenarioSimulation;
  creePar: string;
  creeLe: string;
  publieLe: string | null;
  situations: SimulationSituationGestionResponse[];
}

export interface SimulationSituationGestionResponse {
  id: string;
  ordre: number;
  titre: string;
  consigne: string;
  pointsMax: number;
  actions: SimulationActionGestionResponse[];
}

export interface SimulationActionGestionResponse {
  id: string;
  ordre: number;
  libelle: string;
  feedback: string;
  points: number;
}

export interface SimulationScenarioResumeResponse {
  id: string;
  scenarioKey: string;
  formationId: string;
  revision: number;
  titre: string;
  description: string | null;
  niveau: number | null;
  statut: StatutScenarioSimulation;
  publieLe: string | null;
}

/** DTO apprenant sans points d'action ni feedback de correction avant le choix. */
export interface SimulationScenarioApprenantResponse {
  id: string;
  scenarioKey: string;
  revision: number;
  titre: string;
  description: string | null;
  niveau: number | null;
  situations: SimulationSituationApprenantResponse[];
}

export interface SimulationSituationApprenantResponse {
  id: string;
  ordre: number;
  titre: string;
  consigne: string;
  actions: SimulationActionApprenantResponse[];
}

export interface SimulationActionApprenantResponse {
  id: string;
  ordre: number;
  libelle: string;
}

export interface SimulationReponseRequest {
  situationId: string;
  actionId: string;
}

export interface SimulationExecutionProgressResponse {
  executionId: string;
  scenarioRevisionId: string;
  statut: StatutExecutionSimulation;
  situationCourante: SimulationSituationApprenantResponse | null;
  pointsObtenusPourEtapePrecedente: number | null;
  feedbackEtapePrecedente: string | null;
  scoreSur100: number | null;
  commenceeLe: string;
  termineeLe: string | null;
}

export interface SimulationExecutionHistoriqueResponse {
  id: string;
  scenarioRevisionId: string;
  scenarioKey: string;
  revision: number;
  formationId: string;
  scenarioTitre: string;
  apprenantUserId: string;
  statut: StatutExecutionSimulation;
  scoreSur100: number | null;
  commenceeLe: string;
  termineeLe: string | null;
  reponses: SimulationReponseHistoriqueResponse[];
}

export interface SimulationReponseHistoriqueResponse {
  situationId: string;
  situationTitre: string;
  actionId: string;
  actionChoisie: string;
  pointsObtenus: number;
  feedback: string;
  repondueLe: string;
}
