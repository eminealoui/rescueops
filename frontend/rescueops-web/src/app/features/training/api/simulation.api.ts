import { HttpClient, HttpContext, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '../../../../environments/environment';
import { ERREUR_GEREE } from '../../../core/http/error.interceptor';
import {
  SimulationExecutionHistoriqueResponse, SimulationExecutionProgressResponse, SimulationPageResponse,
  SimulationReponseRequest, SimulationScenarioApprenantResponse, SimulationScenarioGestionResponse,
  SimulationScenarioRequest, SimulationScenarioResumeResponse,
} from '../data/training.models';

/** Client BF-18. Les DTO apprenant et les DTO de gestion restent distincts. */
@Injectable({ providedIn: 'root' })
export class SimulationApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBase}/trainings`;

  creerBrouillon(formationId: string, request: SimulationScenarioRequest) {
    return this.http.post<SimulationScenarioGestionResponse>(`${this.base}/formations/${formationId}/simulations`, request);
  }

  enregistrerBrouillon(scenarioKey: string, request: SimulationScenarioRequest) {
    return this.http.put<SimulationScenarioGestionResponse>(`${this.base}/simulations/${scenarioKey}/brouillon`, request);
  }

  publier(scenarioKey: string) {
    return this.http.post<SimulationScenarioGestionResponse>(`${this.base}/simulations/${scenarioKey}/publier`, null);
  }

  pourFormation(formationId: string) {
    // Un refus sur une formation ne doit pas fermer l'historique personnel d'un compte multirôle.
    return this.http.get<SimulationScenarioResumeResponse[]>(`${this.base}/formations/${formationId}/simulations`, {
      context: new HttpContext().set(ERREUR_GEREE, true),
    });
  }

  detail(scenarioRevisionId: string) {
    return this.http.get<SimulationScenarioGestionResponse | SimulationScenarioApprenantResponse>(`${this.base}/simulations/${scenarioRevisionId}`, {
      context: new HttpContext().set(ERREUR_GEREE, true),
    });
  }

  demarrer(scenarioRevisionId: string) {
    return this.http.post<SimulationExecutionProgressResponse>(`${this.base}/simulations/${scenarioRevisionId}/executions`, null);
  }

  repondre(executionId: string, request: SimulationReponseRequest) {
    return this.http.post<SimulationExecutionProgressResponse>(`${this.base}/simulations/executions/${executionId}/reponses`, request);
  }

  execution(executionId: string, context?: HttpContext) {
    return this.http.get<SimulationExecutionHistoriqueResponse>(`${this.base}/simulations/executions/${executionId}`, { context });
  }

  scenarioDeReprise(executionId: string) {
    return this.http.get<SimulationScenarioApprenantResponse>(`${this.base}/simulations/executions/${executionId}/reprise`, {
      context: new HttpContext().set(ERREUR_GEREE, true),
    });
  }

  monHistorique(page = 0, size = 20) {
    return this.http.get<SimulationPageResponse<SimulationExecutionHistoriqueResponse>>(`${this.base}/me/simulations`, {
      params: new HttpParams().set('page', page).set('size', size),
    });
  }

  resultatsFormation(formationId: string, page = 0, size = 20) {
    return this.http.get<SimulationPageResponse<SimulationExecutionHistoriqueResponse>>(
      `${this.base}/formations/${formationId}/simulations/executions`,
      { params: new HttpParams().set('page', page).set('size', size) },
    );
  }
}
