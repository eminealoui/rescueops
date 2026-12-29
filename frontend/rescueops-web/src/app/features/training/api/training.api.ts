import { HttpClient, HttpContext, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '../../../../environments/environment';
import {
  FormationRequest, FormationResponse, InscriptionHistoriqueResponse, InscriptionSessionResponse,
  SessionFormationRequest, SessionFormationResponse, StatistiquesRequest, StatistiquesResponse,
  TrainingPageResponse,
} from '../data/training.models';

/** Client des formations, sessions et inscriptions: 10 opérations ms-training vérifiées dans les contrôleurs Java. */
@Injectable({ providedIn: 'root' })
export class TrainingApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBase}/trainings`;

  formationsPubliees() {
    return this.http.get<FormationResponse[]>(`${this.base}/formations`);
  }

  creerFormation(request: FormationRequest) {
    return this.http.post<FormationResponse>(`${this.base}/formations`, request);
  }

  formation(id: string) {
    return this.http.get<FormationResponse>(`${this.base}/formations/${id}`);
  }

  modifierFormation(id: string, request: FormationRequest) {
    return this.http.put<FormationResponse>(`${this.base}/formations/${id}`, request);
  }

  archiverFormation(id: string) {
    return this.http.post<FormationResponse>(`${this.base}/formations/${id}/archiver`, null);
  }

  /** Publie un brouillon ou réactive une formation archivée. */
  publierFormation(id: string) {
    return this.http.post<FormationResponse>(`${this.base}/formations/${id}/publier`, null);
  }

  creerSession(formationId: string, request: SessionFormationRequest) {
    return this.http.post<SessionFormationResponse>(`${this.base}/formations/${formationId}/sessions`, request);
  }

  sessions(formationId: string) {
    return this.http.get<SessionFormationResponse[]>(`${this.base}/formations/${formationId}/sessions`);
  }

  session(id: string) {
    return this.http.get<SessionFormationResponse>(`${this.base}/sessions/${id}`);
  }

  modifierSession(id: string, request: SessionFormationRequest) {
    return this.http.put<SessionFormationResponse>(`${this.base}/sessions/${id}`, request);
  }

  annulerSession(id: string) {
    return this.http.post<SessionFormationResponse>(`${this.base}/sessions/${id}/annuler`, null);
  }

  desinscrire(sessionId: string) {
    return this.http.delete<void>(`${this.base}/sessions/${sessionId}/inscriptions/me`);
  }

  inscrire(sessionId: string) {
    return this.http.post<InscriptionSessionResponse>(`${this.base}/sessions/${sessionId}/inscriptions`, null);
  }

  formationsGestion(page = 0, size = 20, context?: HttpContext) {
    return this.http.get<TrainingPageResponse<FormationResponse>>(`${this.base}/formations/gestion`, {
      params: new HttpParams().set('page', page).set('size', size),
      ...(context ? { context } : {}),
    });
  }

  mesInscriptions(page = 0, size = 20) {
    return this.http.get<TrainingPageResponse<InscriptionHistoriqueResponse>>(`${this.base}/me/inscriptions`, {
      params: new HttpParams().set('page', page).set('size', size),
    });
  }

  statistiques(request: StatistiquesRequest, context?: HttpContext) {
    let params = new HttpParams()
      .set('du', request.du)
      .set('au', request.au)
      .set('page', request.page)
      .set('size', request.size);
    if (request.formationId) params = params.set('formationId', request.formationId);

    return this.http.get<StatistiquesResponse>(`${this.base}/statistiques`, {
      params,
      ...(context ? { context } : {}),
    });
  }
}
