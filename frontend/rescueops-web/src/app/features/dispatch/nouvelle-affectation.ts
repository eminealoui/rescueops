import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { DispatchApi } from '../../core/api/dispatch.api';
import { ResourceApi } from '../../core/api/resource.api';
import { LigneDisponibilite } from '../../core/api/resource.models';
import { ToastService } from '../../core/ui/toast.service';
import { ChoixIncident } from './ui/choix-incident';
import { libelleAmbulance } from './ui/dispatch-widgets';

@Component({
  selector: 'app-nouvelle-affectation',
  imports: [ReactiveFormsModule, RouterLink, ChoixIncident],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './nouvelle-affectation.html',
  styleUrl: './nouvelle-affectation.scss',
})
export class NouvelleAffectation {
  private readonly api = inject(DispatchApi);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  protected readonly form = new FormGroup({
    incidentId: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    ressourceId: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    score: new FormControl<number>(85, { nonNullable: true, validators: [Validators.required, Validators.min(0), Validators.max(100)] }),
  });

  protected readonly envoi = signal(false);
  protected readonly ambulances = signal<LigneDisponibilite[] | null>(null);
  protected readonly enErreur = signal(false);
  protected readonly libelle = libelleAmbulance;
  protected readonly aucuneDisponible = computed(() => this.ambulances()?.every((l) => !l.disponible) ?? false);

  constructor() {
    inject(ResourceApi)
      .disponibilites()
      .pipe(takeUntilDestroyed())
      .subscribe({ next: (l) => this.ambulances.set(l), error: () => this.enErreur.set(true) });
  }

  protected soumettre(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const val = this.form.getRawValue();
    this.envoi.set(true);

    this.api
      .creerAffectation({
        incidentId: val.incidentId,
        ressourceId: val.ressourceId,
        score: val.score,
        typeRessource: 'AMBULANCE',
      })
      .pipe(finalize(() => this.envoi.set(false)))
      .subscribe({
        next: (aff) => {
          this.toast.ok('Affectation créée avec succès avec le statut PROPOSÉE !');
          void this.router.navigate(['/dispatch/affectations'], { queryParams: { id: aff.id } });
        },
      });
  }
}
