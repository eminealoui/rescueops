import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import {
  DemandeReaffectation, HistoriqueMission, Itineraire,
  ItineraireRequest, Mission, Page, RapportIntervention, RapportRequest, StatutMission,
} from './intervention.models';

/** API typée du module 4. Utilise le proxy /api -> Gateway et l'intercepteur JWT existant. */
@Injectable({ providedIn: 'root' })
export class InterventionApi {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/interventions';

  // Missions
  lister(page = 0, size = 10) {
    return this.http.get<Page<Mission>>(`${this.base}/missions`, {
      params: new HttpParams().set('page', page).set('size', size),
    });
  }
  trouver(id: string) {
    return this.http.get<Mission>(`${this.base}/missions/${id}`);
  }
  creer(commentaire: string) {
    return this.http.post<Mission>(`${this.base}/missions`, { commentaire });
  }
  modifier(id: string, commentaire: string) {
    return this.http.put<Mission>(`${this.base}/missions/${id}`, { commentaire });
  }
  supprimer(id: string) {
    return this.http.delete<void>(`${this.base}/missions/${id}`);
  }
  changerStatut(id: string, statut: StatutMission) {
    return this.http.patch<Mission>(`${this.base}/missions/${id}/statut`, { statut });
  }
  historique(id: string) {
    return this.http.get<HistoriqueMission[]>(`${this.base}/missions/${id}/historique`);
  }

  // Itinéraire : distance et ETA calculées côté Spring Boot par OSRM.
  itineraire(id: string) {
    return this.http.get<Itineraire>(`${this.base}/missions/${id}/itineraire`);
  }
  calculerItineraire(id: string, corps: ItineraireRequest) {
    return this.http.put<Itineraire>(`${this.base}/missions/${id}/itineraire`, corps);
  }
  supprimerItineraire(id: string) {
    return this.http.delete<void>(`${this.base}/missions/${id}/itineraire`);
  }

  // Rapports : endpoints réservés à AMBULANCIER / ADMIN.
  listerRapports(page = 0, size = 10) {
    return this.http.get<Page<RapportIntervention>>(`${this.base}/rapports`, {
      params: new HttpParams().set('page', page).set('size', size),
    });
  }
  rapport(missionId: string) {
    return this.http.get<RapportIntervention>(`${this.base}/missions/${missionId}/rapport`);
  }
  creerRapport(missionId: string, corps: RapportRequest) {
    return this.http.post<RapportIntervention>(`${this.base}/missions/${missionId}/rapport`, corps);
  }
  modifierRapport(missionId: string, corps: RapportRequest) {
    return this.http.put<RapportIntervention>(`${this.base}/missions/${missionId}/rapport`, corps);
  }
  supprimerRapport(missionId: string) {
    return this.http.delete<void>(`${this.base}/missions/${missionId}/rapport`);
  }

  // Réaffectations : décision finale reçue de Dispatch par RabbitMQ, pas depuis cette UI.
  reaffectations(missionId: string) {
    return this.http.get<DemandeReaffectation[]>(`${this.base}/missions/${missionId}/reaffectations`);
  }
  reaffectation(id: string) {
    return this.http.get<DemandeReaffectation>(`${this.base}/reaffectations/${id}`);
  }
  demanderReaffectation(missionId: string, motif: string) {
    return this.http.post<DemandeReaffectation>(`${this.base}/missions/${missionId}/reaffectations`, { motif });
  }
  modifierReaffectation(id: string, motif: string) {
    return this.http.put<DemandeReaffectation>(`${this.base}/reaffectations/${id}`, { motif });
  }
  annulerReaffectation(id: string) {
    return this.http.delete<void>(`${this.base}/reaffectations/${id}`);
  }
}
