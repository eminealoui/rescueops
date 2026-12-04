import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  input,
  effect,
  signal,
} from '@angular/core';

import { DatePipe } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize, Subscription } from 'rxjs';

import { EmergencyApi } from '../../core/api/emergency.api';

import {
  HistoriqueIncident,
  LIBELLES_STATUT,
} from '../../core/api/emergency.models';

@Component({
  selector: 'app-historique',

  imports: [DatePipe],

  changeDetection: ChangeDetectionStrategy.OnPush,

  templateUrl: './historique.html',
  styleUrl: './historique.scss',
})
export class Historique {

  private readonly api = inject(EmergencyApi);
  private readonly destroyRef = inject(DestroyRef);

  readonly incidentId = input.required<string>();

  readonly revision = input(0);

  protected readonly historique =
    signal<HistoriqueIncident[]>([]);

  protected readonly chargement = signal(false);
  protected readonly erreur = signal(false);

  protected readonly statuts = LIBELLES_STATUT;

  private requete?: Subscription;

  protected readonly libellesAction: Record<string, string> = {
    CREATION: 'Déclaration de l’incident',
    VALIDATION: 'Validation et priorisation',
    REJET: 'Rejet du signalement',
    DEBUT_TRAITEMENT: 'Début du traitement',
    CLOTURE: 'Clôture de l’incident',
    FUSION: 'Fusion du signalement',
    RATTACHEMENT_DOUBLON: 'Rattachement d’un doublon',
  };

  constructor() {

    effect(() => {

      const id = this.incidentId();
      this.revision();

      this.charger(id);

    });

  }

  protected actualiser(): void {

    this.charger(this.incidentId());

  }

  private charger(id: string): void {

    this.requete?.unsubscribe();

    this.chargement.set(true);
    this.erreur.set(false);

    this.requete = this.api.historique(id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.chargement.set(false))
      )
      .subscribe({

        next: resultat => {

          this.historique.set(resultat);

        },

        error: () => {

          this.erreur.set(true);

        },

      });

  }
}