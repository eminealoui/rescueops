import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '../../../environments/environment';

import {
  Incident,
  IncidentRequest,
  ValidationIncidentRequest,
  ResultatPriorisation,
  PageResponse,
  StatutIncident,
  TypeIncident,
  Doublon,
  FusionIncidentRequest,
  FusionIncidentResponse,
  HistoriqueIncident,
} from './emergency.models';

@Injectable({ providedIn: 'root' })
export class EmergencyApi {

  private readonly http = inject(HttpClient);

  private readonly base =
    `${environment.apiBase}/emergencies`;

  creer(request: IncidentRequest) {
    return this.http.post<Incident>(
      this.base, request
    );
  }

  detail(id: string) {
    return this.http.get<Incident>(
      `${this.base}/${id}`
    );
  }

  lister(
    statut: StatutIncident | null = null,
    type: TypeIncident | null = null,
    q = '',
    page = 0,
    size = 10
  ) {

    let params = new HttpParams()
      .set('page', page)
      .set('size', size);

    if (statut) {
      params = params.set('statut', statut);
    }

    if (type) {
      params = params.set('type', type);
    }

    if (q.trim()) {
      params = params.set('q', q.trim());
    }

    return this.http.get<PageResponse<Incident>>(
      this.base, { params }
    );
  }

  mesIncidents(page = 0, size = 10) {

    const params = new HttpParams()
      .set('page', page)
      .set('size', size);

    return this.http.get<PageResponse<Incident>>(
      `${this.base}/me`, { params }
    );
  }

  simulerPriorite(request: ValidationIncidentRequest) {

    return this.http.post<ResultatPriorisation>(
      `${this.base}/simuler-priorite`,
      request
    );
  }

  valider(id: string, request: ValidationIncidentRequest) {

    return this.http.patch<Incident>(
      `${this.base}/${id}/valider`,
      request
    );
  }

  rejeter(id: string, motif: string) {

    return this.http.patch<Incident>(
      `${this.base}/${id}/rejeter`,
      { motif }
    );
  }

  cloturer(id: string) {

    return this.http.patch<Incident>(
      `${this.base}/${id}/cloturer`,
      null
    );
  }

  doublons(id: string) {

    return this.http.get<Doublon[]>(
      `${this.base}/${id}/doublons`
    );
  }

  fusionner(id: string, request: FusionIncidentRequest) {

    return this.http.patch<FusionIncidentResponse>(
      `${this.base}/${id}/fusionner`,
      request
    );
  }

  historique(id: string) {

    return this.http.get<HistoriqueIncident[]>(
      `${this.base}/${id}/historique`
    );
  }
}