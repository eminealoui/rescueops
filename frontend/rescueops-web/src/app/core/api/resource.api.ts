import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '../../../environments/environment';
import {
  Ambulance, AmbulanceRequest, Creneau, Equipe, EquipeRequest, Equipement, EquipementRequest, LigneDisponibilite, Maintenance,
  MaintenanceRequest, StatutEquipe,
} from './resource.models';

/** Client typé de ms-resource (/api/resources/**). */
@Injectable({ providedIn: 'root' })
export class ResourceApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiBase}/resources`;

  /** @param date ISO 8601 ; maintenant si absente */
  disponibilites(date?: string | null) {
    const params = date ? new HttpParams().set('date', date) : undefined;
    return this.http.get<LigneDisponibilite[]>(`${this.base}/disponibilites`, { params });
  }

  reserver(ambulanceId: string, incidentId: string | null) {
    return this.http.post<unknown>(`${this.base}/${ambulanceId}/reserve`, { incidentId });
  }

  partir(ambulanceId: string) {
    return this.http.post<void>(`${this.base}/ambulances/${ambulanceId}/depart`, null);
  }

  liberer(ambulanceId: string) {
    return this.http.post<unknown>(`${this.base}/${ambulanceId}/release`, null);
  }

  ambulances() {
    return this.http.get<Ambulance[]>(`${this.base}/ambulances`);
  }

  enregistrerAmbulance(id: string | null, req: AmbulanceRequest) {
    return id ? this.http.put<Ambulance>(`${this.base}/ambulances/${id}`, req) : this.http.post<Ambulance>(`${this.base}/ambulances`, req);
  }

  retirerAmbulance(id: string) {
    return this.http.delete<void>(`${this.base}/ambulances/${id}`);
  }

  affecterEquipe(ambulanceId: string, equipeId: string | null) {
    return this.http.put<Ambulance>(`${this.base}/ambulances/${ambulanceId}/equipe`, { equipeId });
  }

  equipes() {
    return this.http.get<Equipe[]>(`${this.base}/equipes`);
  }

  enregistrerEquipe(id: string | null, req: EquipeRequest) {
    return id ? this.http.put<Equipe>(`${this.base}/equipes/${id}`, req) : this.http.post<Equipe>(`${this.base}/equipes`, req);
  }

  changerStatutEquipe(id: string, statut: StatutEquipe) {
    return this.http.patch<Equipe>(`${this.base}/equipes/${id}/statut`, { statut });
  }

  dissoudreEquipe(id: string) {
    return this.http.delete<void>(`${this.base}/equipes/${id}`);
  }

  planning(equipeId: string) {
    return this.http.get<Creneau[]>(`${this.base}/equipes/${equipeId}/creneaux`);
  }

  ajouterCreneau(equipeId: string, debut: string, fin: string) {
    return this.http.post<Creneau>(`${this.base}/equipes/${equipeId}/creneaux`, { debut, fin });
  }

  supprimerCreneau(id: string) {
    return this.http.delete<void>(`${this.base}/equipes/creneaux/${id}`);
  }

  equipements() {
    return this.http.get<Equipement[]>(`${this.base}/equipements`);
  }

  enregistrerEquipement(id: string | null, req: EquipementRequest) {
    return id ? this.http.put<Equipement>(`${this.base}/equipements/${id}`, req) : this.http.post<Equipement>(`${this.base}/equipements`, req);
  }

  supprimerEquipement(id: string) {
    return this.http.delete<void>(`${this.base}/equipements/${id}`);
  }

  maintenances() {
    return this.http.get<Maintenance[]>(`${this.base}/maintenances`);
  }

  planifierMaintenance(req: MaintenanceRequest) {
    return this.http.post<Maintenance>(`${this.base}/maintenances`, req);
  }

  actionMaintenance(id: string, action: 'demarrer' | 'terminer' | 'annuler') {
    return this.http.post<Maintenance>(`${this.base}/maintenances/${id}/${action}`, null);
  }
}
