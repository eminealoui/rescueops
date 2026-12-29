import { HttpClient, HttpContext, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '../../../../environments/environment';
import {
  EvaluationAnswerRequest, EvaluationAttemptResponse, EvaluationCreateRequest, EvaluationGestionResponse, EvaluationResponse,
  EvaluationResultatResponse, TentativeEvaluationHistoriqueResponse, TrainingPageResponse,
} from '../data/training.models';

/** Client QCM et historiques. */
@Injectable({ providedIn: 'root' })
export class EvaluationApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBase}/trainings`;

  creer(formationId: string, request: EvaluationCreateRequest) {
    return this.http.post<EvaluationResponse>(`${this.base}/formations/${formationId}/evaluations`, request);
  }

  pourFormation(formationId: string, context?: HttpContext) {
    return this.http.get<EvaluationResponse[]>(`${this.base}/formations/${formationId}/evaluations`, {
      ...(context ? { context } : {}),
    });
  }

  detail(evaluationId: string) {
    return this.http.get<EvaluationResponse>(`${this.base}/evaluations/${evaluationId}`);
  }

  gestion(evaluationId: string) {
    return this.http.get<EvaluationGestionResponse>(`${this.base}/evaluations/${evaluationId}/gestion`);
  }

  modifier(evaluationId: string, request: EvaluationCreateRequest) {
    return this.http.put<EvaluationGestionResponse>(`${this.base}/evaluations/${evaluationId}`, request);
  }

  changerActivation(evaluationId: string, active: boolean) {
    return this.http.post<EvaluationGestionResponse>(
      `${this.base}/evaluations/${evaluationId}/${active ? 'activer' : 'desactiver'}`, null);
  }

  passer(evaluationId: string, request: EvaluationAnswerRequest) {
    return this.http.post<EvaluationAttemptResponse>(`${this.base}/evaluations/${evaluationId}/passer`, request);
  }

  mesTentatives(page = 0, size = 20) {
    return this.http.get<TrainingPageResponse<TentativeEvaluationHistoriqueResponse>>(`${this.base}/me/evaluations`, {
      params: new HttpParams().set('page', page).set('size', size),
    });
  }

  resultats(evaluationId: string, page = 0, size = 20, context?: HttpContext) {
    return this.http.get<TrainingPageResponse<EvaluationResultatResponse>>(`${this.base}/evaluations/${evaluationId}/resultats`, {
      params: new HttpParams().set('page', page).set('size', size),
      ...(context ? { context } : {}),
    });
  }
}
