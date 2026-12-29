import { HttpClient, HttpContext, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '../../../../environments/environment';
import {
  CertificationCreateRequest, CertificationResponse, CertificationVerificationResponse, TrainingPageResponse,
} from '../data/training.models';

/** Client de certifications: les indicateurs de validité sont ceux retournés par le backend. */
@Injectable({ providedIn: 'root' })
export class CertificationApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBase}/trainings`;

  delivrer(request: CertificationCreateRequest, context?: HttpContext) {
    return this.http.post<CertificationResponse>(`${this.base}/certifications`, request, {
      ...(context ? { context } : {}),
    });
  }

  certificationsValides(userId: string, context?: HttpContext) {
    return this.http.get<CertificationResponse[]>(`${this.base}/certifications/valides`, {
      params: new HttpParams().set('userId', userId),
      ...(context ? { context } : {}),
    });
  }

  mesCertifications(page = 0, size = 20, context?: HttpContext) {
    return this.http.get<TrainingPageResponse<CertificationResponse>>(`${this.base}/me/certifications`, {
      params: new HttpParams().set('page', page).set('size', size),
      ...(context ? { context } : {}),
    });
  }

  pourFormation(formationId: string, page = 0, size = 20, context?: HttpContext) {
    return this.http.get<TrainingPageResponse<CertificationResponse>>(`${this.base}/formations/${formationId}/certifications`, {
      params: new HttpParams().set('page', page).set('size', size),
      ...(context ? { context } : {}),
    });
  }

  telechargerPdf(id: string, context?: HttpContext) {
    return this.http.get(`${this.base}/me/certifications/${encodeURIComponent(id)}/pdf`, {
      responseType: 'blob',
      ...(context ? { context } : {}),
    });
  }

  revoquer(id: string, motif: string, context?: HttpContext) {
    return this.http.post<CertificationResponse>(`${this.base}/certifications/${encodeURIComponent(id)}/revoquer`, { motif }, {
      ...(context ? { context } : {}),
    });
  }

  verifierNumero(numero: string, context?: HttpContext) {
    return this.http.get<CertificationVerificationResponse>(`${this.base}/certifications/verification`, {
      params: new HttpParams().set('numero', numero),
      ...(context ? { context } : {}),
    });
  }

  verifier(id: string, context?: HttpContext) {
    return this.http.get<CertificationVerificationResponse>(
      `${this.base}/certifications/${encodeURIComponent(id)}/verification`,
      { ...(context ? { context } : {}) },
    );
  }

}
