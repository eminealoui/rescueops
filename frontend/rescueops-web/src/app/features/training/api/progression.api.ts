import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '../../../../environments/environment';
import { ProgressionFormationResponse, SuiviApprenantResponse, TrainingPageResponse } from '../data/training.models';

/** Lecture du suivi pédagogique MS6, avec le périmètre appliqué par ms-training. */
@Injectable({ providedIn: 'root' })
export class ProgressionApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBase}/trainings`;

  maProgression(page = 0, size = 20) {
    return this.http.get<TrainingPageResponse<ProgressionFormationResponse>>(`${this.base}/me/progression`, {
      params: new HttpParams().set('page', page).set('size', size),
    });
  }

  progressionFormation(formationId: string, page = 0, size = 100) {
    return this.http.get<TrainingPageResponse<SuiviApprenantResponse>>(
      `${this.base}/formations/${encodeURIComponent(formationId)}/progression`,
      { params: new HttpParams().set('page', page).set('size', size) },
    );
  }
}
