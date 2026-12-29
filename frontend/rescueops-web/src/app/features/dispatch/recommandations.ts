import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { DispatchApi } from '../../core/api/dispatch.api';
import { Incident } from '../../core/api/emergency.models';
import { RecommandationResponse, codeCourt } from '../../core/api/models';
import { ResourceApi } from '../../core/api/resource.api';
import { LigneDisponibilite } from '../../core/api/resource.models';
import { ToastService } from '../../core/ui/toast.service';
import { ScoreRing } from '../hospital/ui/widgets';
import { ChoixIncident } from './ui/choix-incident';

@Component({
  selector: 'app-recommandations',
  imports: [ReactiveFormsModule, RouterLink, ScoreRing, ChoixIncident],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './recommandations.html',
  styleUrl: './recommandations.scss',
})
export class Recommandations {
  private readonly api = inject(DispatchApi);
  private readonly ressources = inject(ResourceApi);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  // Valeurs alignées sur le contrat ms-resource / ms-dispatch (AMBULANCE, EQUIPE, EQUIPEMENT).
  protected readonly typesRessource = [
    { label: 'Tous les types', value: '' },
    { label: 'Ambulance', value: 'AMBULANCE' },
    { label: 'Équipe', value: 'EQUIPE' },
    { label: 'Équipement', value: 'EQUIPEMENT' },
  ];

  protected readonly form = new FormGroup({
    incidentId: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    latitudeIncident: new FormControl<number>(36.8065, { nonNullable: true }),
    longitudeIncident: new FormControl<number>(10.1815, { nonNullable: true }),
    typeRessource: new FormControl<string>('', { nonNullable: true }),
  });

  protected readonly calculEnCours = signal(false);
  protected readonly affectationEnCours = signal<string | null>(null);
  protected readonly recommandations = signal<RecommandationResponse[] | null>(null);
  protected readonly modeConsulte = signal(false);
  /** Ambulances du parc absentes du classement, avec la raison donnée par ms-resource (ex. nouvelle ambulance hors garde). */
  protected readonly nonProposees = signal<LigneDisponibilite[]>([]);

  /** Reprend la position de l'incident choisi et efface le résultat du précédent. */
  protected surIncident(incident: Incident | null): void {
    if (incident?.latitude != null && incident.longitude != null) {
      this.form.patchValue({ latitudeIncident: incident.latitude, longitudeIncident: incident.longitude });
    }
    this.recommandations.set(null);
    this.nonProposees.set([]);
    this.modeConsulte.set(false);
  }

  protected calculer(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const val = this.form.getRawValue();
    this.calculEnCours.set(true);
    this.modeConsulte.set(false);

    this.api
      .calculerRecommandations({
        incidentId: val.incidentId,
        latitudeIncident: val.latitudeIncident,
        longitudeIncident: val.longitudeIncident,
        typeRessource: val.typeRessource || null,
      })
      .pipe(finalize(() => this.calculEnCours.set(false)))
      .subscribe({
        next: (res) => {
          this.recommandations.set(res);
          this.expliquerAbsentes(res);
          this.toast.ok(`${res.length} recommandation(s) calculée(s) pour cet incident.`);
        },
        // Les erreurs HTTP sont déjà traduites en toast par errorInterceptor (401/403/404/409...).
      });
  }

  protected consulterExistant(): void {
    const id = this.form.controls.incidentId.value;
    if (!id) {
      this.toast.danger('Choisissez d’abord un incident.');
      return;
    }
    this.calculEnCours.set(true);
    this.api
      .getRecommandations(id)
      .pipe(finalize(() => this.calculEnCours.set(false)))
      .subscribe({
        next: (res) => {
          this.recommandations.set(res);
          this.expliquerAbsentes(res);
          this.modeConsulte.set(true);
          this.toast.ok(`${res.length} recommandation(s) enregistrée(s) trouvée(s).`);
        },
      });
  }

  protected affecter(rec: RecommandationResponse): void {
    const incidentId = this.form.controls.incidentId.value;
    this.affectationEnCours.set(rec.ressourceId);

    this.api
      .creerAffectation({
        incidentId,
        ressourceId: rec.ressourceId,
        typeRessource: rec.typeRessource,
        score: rec.score,
      })
      .pipe(finalize(() => this.affectationEnCours.set(null)))
      .subscribe({
        next: (aff) => {
          this.toast.ok(`Affectation créée avec succès pour la ressource ${this.codeRessource(rec.ressourceId)} !`);
          void this.router.navigate(['/dispatch/affectations'], { queryParams: { id: aff.id } });
        },
      });
  }

  /** Lit les disponibilités du parc et garde les ambulances absentes du classement. Sans droit de lecture : rien. */
  private expliquerAbsentes(classement: RecommandationResponse[]): void {
    const proposees = new Set(classement.map((r) => r.ressourceId));
    this.ressources.disponibilites().subscribe({
      next: (parc) => this.nonProposees.set(parc.filter((l) => !proposees.has(l.ambulance.id))),
      error: () => this.nonProposees.set([]),
    });
  }

  protected motifsDe(l: LigneDisponibilite): string {
    return l.motifs.length ? l.motifs.map((m) => m.message).join(' · ') : 'Disponible depuis le calcul : relancez « Calculer ».';
  }

  protected codeRessource(id: string): string {
    return codeCourt('RES', id);
  }
}
