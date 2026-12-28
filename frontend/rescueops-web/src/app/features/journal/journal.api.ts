import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '../../../environments/environment';

/** Événement du journal (ms-notification, service NestJS + MongoDB). */
export interface EntreeJournal {
  eventId: string;
  eventType: string;
  libelle: string;
  source: string;
  occurredAt: string;
  cles: { incidentId?: string; missionId?: string; transfertId?: string; affectationId?: string; ambulanceId?: string };
  payload: Record<string, unknown>;
}

export interface PageJournal {
  content: EntreeJournal[];
  page: number;
  size: number;
  totalElements: number;
}

export interface Chronologie {
  incidentId: string;
  missionIds: string[];
  missionsDisponibles: boolean;
  etapes: EntreeJournal[];
}

export interface StatJournal {
  eventType: string;
  libelle: string;
  total: number;
}

/** Client de ms-notification (/api/notifications/**), via la Gateway. */
@Injectable({ providedIn: 'root' })
export class JournalApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBase}/notifications`;

  lister(f: { source?: string | null; page?: number; size?: number } = {}) {
    let params = new HttpParams().set('page', f.page ?? 0).set('size', f.size ?? 30);
    if (f.source) params = params.set('source', f.source);
    return this.http.get<PageJournal>(this.base, { params });
  }

  chronologie(incidentId: string) {
    return this.http.get<Chronologie>(`${this.base}/incidents/${incidentId}/chronologie`);
  }

  statistiques() {
    return this.http.get<StatJournal[]>(`${this.base}/statistiques`);
  }
}
