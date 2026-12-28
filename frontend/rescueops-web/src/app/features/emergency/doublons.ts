import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';

import { EmergencyApi } from '../../core/api/emergency.api';
import { ToastService } from '../../core/ui/toast.service';

import {
  Incident,
  Doublon,
  LIBELLES_STATUT,
  LIBELLES_TYPE,
} from '../../core/api/emergency.models';

@Component({
  selector: 'app-doublons',

  imports: [
    DatePipe,
    DecimalPipe,
    FormsModule,
    RouterLink,
  ],

  changeDetection: ChangeDetectionStrategy.OnPush,

  templateUrl: './doublons.html',
  styleUrl: './doublons.scss',
})
export class Doublons {

  private readonly api = inject(EmergencyApi);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  readonly incident = input.required<Incident>();

  readonly actualise = output<void>();

  protected readonly statuts = LIBELLES_STATUT;
  protected readonly types = LIBELLES_TYPE;

  protected readonly candidats = signal<Doublon[]>([]);

  protected readonly chargement = signal(false);
  protected readonly rechercheEffectuee = signal(false);

  protected readonly selection =
    signal<Doublon | null>(null);

  protected readonly motif = signal('');

  protected readonly fusionEnCours = signal(false);

  protected rechercher(): void {

    if (this.chargement() || this.fusionEnCours()) {
      return;
    }

    this.chargement.set(true);
    this.rechercheEffectuee.set(false);
    this.candidats.set([]);

    this.selection.set(null);
    this.motif.set('');

    this.api.doublons(this.incident().id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.chargement.set(false))
      )
      .subscribe({

        next: resultat => {

          this.candidats.set(resultat);
          this.rechercheEffectuee.set(true);

          if (resultat.length === 0) {

            this.toast.info(
              'Aucun doublon potentiel détecté.'
            );

          }

        },

        error: () => {},

      });

  }

  protected selectionner(candidat: Doublon): void {

    if (
      candidat.statut !== 'SIGNALE' ||
      this.fusionEnCours()
    ) {
      return;
    }

    this.selection.set(candidat);
    this.motif.set('');

  }

  protected annuler(): void {

    if (this.fusionEnCours()) {
      return;
    }

    this.selection.set(null);
    this.motif.set('');

  }

  protected fusionner(): void {

    const candidat = this.selection();
    const motif = this.motif().trim();

    if (
      !candidat ||
      candidat.statut !== 'SIGNALE' ||
      this.fusionEnCours()
    ) {
      return;
    }

    if (!motif || motif.length > 500) {

      this.toast.danger(
        'Un motif de fusion valide est obligatoire.'
      );

      return;

    }

    this.fusionEnCours.set(true);

    this.api.fusionner(
      this.incident().id,
      {
        incidentSecondaireId: candidat.incidentId,
        motif: motif,
      }
    )
    .pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.fusionEnCours.set(false))
    )
    .subscribe({

      next: () => {

        this.candidats.update(liste =>
          liste.filter(
            i => i.incidentId !== candidat.incidentId
          )
        );

        this.selection.set(null);
        this.motif.set('');

        this.toast.ok(
          'Les signalements ont été fusionnés.'
        );

        this.actualise.emit();

      },

      error: () => {},

    });

  }
}