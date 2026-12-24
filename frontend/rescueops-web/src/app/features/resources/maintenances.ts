import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { switchMap } from 'rxjs';
import { LIB_STATUT_MAINTENANCE, LIB_TYPE_MAINTENANCE, Maintenance, StatutMaintenance, TypeMaintenance } from '../../core/api/resource.models';
import { BaseEcran } from './base-ecran';
import { enRetard, options, versChampDate, versIso } from './ressources.logic';
import { StatutRessource } from './ui';

/** BF-04 : maintenances, de la planification à la remise en service. */
@Component({
  selector: 'app-maintenances',
  imports: [StatutRessource, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './ressources.scss',
  template: `
    <div class="entete">
      <div>
        <div class="eyebrow">Atelier</div>
        <h1 class="page-title"><em>Maintenance</em> du parc</h1>
        <p class="page-sub">Une ambulance n'est plus proposée dès 2 heures avant sa maintenance, et jusqu'à la fin de celle-ci.</p>
      </div>
      <button type="button" class="btn btn-primary" (click)="planifier()">Planifier <span class="arr">→</span></button>
    </div>
    <div class="chips" role="group" aria-label="Filtrer par statut">
      <button type="button" class="chip" [class.on]="filtre() === null" (click)="filtre.set(null)">Toutes</button>
      @for (s of filtres; track s.valeur) {
        <button type="button" class="chip" [class.on]="filtre() === s.valeur" (click)="filtre.set($any(s.valeur))">{{ s.libelle }}</button>
      }
    </div>
    <div class="card tableau"><div class="scroll">
      <table class="table">
        <thead><tr><th>Ambulance</th><th>Type</th><th>Description</th><th>Prévue le</th><th>Statut</th><th><span class="sr-only">Actions</span></th></tr></thead>
        <tbody>
          @for (m of visibles(); track m.id) {
            <tr>
              <td class="mono">{{ m.ambulanceImmatriculation }}</td><td>{{ types[m.type] }}</td><td>{{ m.description ?? '—' }}</td>
              <td>{{ m.datePrevue | date: 'dd/MM/yyyy HH:mm' }}@if (retard(m)) { <span class="retard"> · en retard</span> }</td>
              <td><app-statut-ressource [statut]="m.statut" [libelle]="statuts[m.statut]" /></td>
              <td><div class="outils">
                @if (m.statut === 'PLANIFIEE') {
                  <button type="button" class="btn btn-primary mini" (click)="agir(m, 'demarrer', 'Maintenance démarrée')">Démarrer</button>
                  <button type="button" class="btn btn-outline mini" (click)="agir(m, 'annuler', 'Maintenance annulée')">Annuler</button>
                }
                @if (m.statut === 'EN_COURS') {
                  <button type="button" class="btn btn-primary mini" (click)="agir(m, 'terminer', 'Ambulance remise en service')">Terminer</button>
                }
              </div></td>
            </tr>
          } @empty { <tr><td colspan="6" class="vide">{{ charge() ? 'Aucune maintenance.' : 'Chargement…' }}</td></tr> }
        </tbody>
      </table>
    </div></div>
  `,
})
export class Maintenances extends BaseEcran {
  protected readonly types = LIB_TYPE_MAINTENANCE;
  protected readonly statuts = LIB_STATUT_MAINTENANCE;
  protected readonly filtres = options(LIB_STATUT_MAINTENANCE);
  protected readonly retard = (m: Maintenance) => enRetard(m);
  protected readonly liste = signal<Maintenance[]>([]);
  protected readonly charge = signal(false);
  protected readonly filtre = signal<StatutMaintenance | null>(null);
  protected readonly visibles = computed(() => this.liste().filter((m) => !this.filtre() || m.statut === this.filtre()));

  constructor() {
    super();
    this.charger();
  }

  protected planifier(): void {
    this.executer(
      this.api.ambulances().pipe(
        switchMap((ambulances) => this.saisir({
          titre: 'Planifier une maintenance',
          action: 'Planifier',
          champs: [
            { cle: 'ambulance', libelle: 'Ambulance', type: 'select', requis: true, valeur: ambulances[0]?.id,
              options: ambulances.map((a) => ({ valeur: a.id, libelle: a.immatriculation })) },
            { cle: 'type', libelle: 'Type', type: 'select', valeur: 'PREVENTIVE', options: options(LIB_TYPE_MAINTENANCE) },
            { cle: 'date', libelle: 'Date prévue', type: 'datetime-local', requis: true, valeur: versChampDate(new Date(Date.now() + 86_400_000)) },
            { cle: 'description', libelle: 'Description', type: 'textarea', max: 500 },
          ],
        })),
        switchMap(({ valeurs: v }) => this.api.planifierMaintenance({
          ambulanceId: v['ambulance']!, type: v['type'] as TypeMaintenance, description: v['description'] || null, datePrevue: versIso(v['date']!)!,
        })),
      ),
      'Maintenance planifiée',
    );
  }

  protected agir(m: Maintenance, action: 'demarrer' | 'terminer' | 'annuler', message: string): void {
    this.executer(this.api.actionMaintenance(m.id, action), message);
  }

  protected charger(): void {
    this.api.maintenances().subscribe({ next: (l) => { this.liste.set(l); this.charge.set(true); }, error: () => this.charge.set(true) });
  }
}
