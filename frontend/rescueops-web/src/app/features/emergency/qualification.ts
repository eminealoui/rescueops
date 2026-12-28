import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  output,
  signal,
  OnInit,
  DestroyRef,
} from '@angular/core';

import {
  FormBuilder,
  FormControl,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';

import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';

import { EmergencyApi } from '../../core/api/emergency.api';

import {
  Incident,
  TypeIncident,
  NiveauGravite,
  NiveauPriorite,
  ValidationIncidentRequest,
  ResultatPriorisation,
  TYPES_INCIDENT,
  NIVEAUX_GRAVITE,
  NIVEAUX_PRIORITE,
  LIBELLES_TYPE,
  LIBELLES_GRAVITE,
  LIBELLES_PRIORITE,
} from '../../core/api/emergency.models';

import { ToastService } from '../../core/ui/toast.service';

@Component({
  selector: 'app-qualification',
  imports: [ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './qualification.html',
  styleUrl: './qualification.scss',
})
export class Qualification implements OnInit {

  private readonly api = inject(EmergencyApi);
  private readonly fb = inject(FormBuilder);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  readonly incident = input.required<Incident>();

  readonly actualise = output<Incident>();

  protected readonly types = TYPES_INCIDENT;
  protected readonly gravites = NIVEAUX_GRAVITE;
  protected readonly priorites = NIVEAUX_PRIORITE;

  protected readonly libellesType = LIBELLES_TYPE;
  protected readonly libellesGravite = LIBELLES_GRAVITE;
  protected readonly libellesPriorite = LIBELLES_PRIORITE;

  protected readonly chargement = signal(false);

  protected readonly resultat =
    signal<ResultatPriorisation | null>(null);

  protected readonly formulaire = this.fb.group({

    type: this.fb.control<TypeIncident | null>(
      null,
      Validators.required
    ),

    gravite: this.fb.control<NiveauGravite | null>(
      null,
      Validators.required
    ),

    nombreVictimes: this.fb.control<number | null>(
      null,
      [
        Validators.min(0),
        Validators.pattern(/^\d+$/),
      ]
    ),

    dangerImmediat:
      this.fb.nonNullable.control(false),

    personnesVulnerables:
      this.fb.nonNullable.control(false),

  });

  protected readonly prioriteManuelle =
    new FormControl<NiveauPriorite | null>(null);

  protected readonly motif =
    new FormControl('', {
      nonNullable: true,
      validators: [Validators.maxLength(500)],
    });

  ngOnInit(): void {

    const i = this.incident();

    this.formulaire.patchValue({
      type: i.type,
      gravite: i.gravite,
      nombreVictimes: i.nombreVictimes,
      dangerImmediat: i.dangerImmediat ?? false,
      personnesVulnerables: i.personnesVulnerables ?? false,
    });

    this.formulaire.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {

        this.resultat.set(null);
        this.prioriteManuelle.reset(null);
        this.motif.reset('');

      });

  }

  private construireRequest():
    ValidationIncidentRequest | null {

    this.formulaire.markAllAsTouched();

    const valeur = this.formulaire.getRawValue();

    if (
      this.formulaire.invalid ||
      valeur.type === null ||
      valeur.gravite === null
    ) {

      this.toast.danger(
        'Veuillez compléter la qualification.'
      );

      return null;
    }

    return {
      type: valeur.type,
      gravite: valeur.gravite,
      nombreVictimes: valeur.nombreVictimes,
      dangerImmediat: valeur.dangerImmediat,
      personnesVulnerables: valeur.personnesVulnerables,
    };

  }

  protected simuler(): void {

    if (this.chargement()) {
      return;
    }

    const request = this.construireRequest();

    if (!request) {
      return;
    }

    this.chargement.set(true);
    this.resultat.set(null);
    this.formulaire.disable({ emitEvent: false });

    this.api.simulerPriorite(request)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.chargement.set(false);
          this.formulaire.enable({ emitEvent: false });
        })
      )
      .subscribe({

        next: resultat => {

          this.resultat.set(resultat);
          this.prioriteManuelle.reset(null);
          this.motif.reset('');

        },

        error: () => {},

      });

  }

  protected valider(): void {

    if (this.chargement() || !this.resultat()) {
      return;
    }

    const request = this.construireRequest();

    if (!request) {
      return;
    }

    const priorite = this.prioriteManuelle.value;
    const motif = this.motif.value.trim();

    if (
      priorite !== null &&
      priorite !== this.resultat()?.priorite &&
      !motif
    ) {

      this.toast.danger(
        'Un motif est obligatoire pour modifier la priorité.'
      );

      return;
    }

    if (this.motif.invalid) {
      this.toast.danger('Le motif est trop long.');
      return;
    }

    request.prioriteManuelle = priorite;
    request.motifAjustementPriorite = motif || null;

    this.chargement.set(true);
    this.formulaire.disable({ emitEvent: false });

    this.api.valider(this.incident().id, request)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.chargement.set(false);
          this.formulaire.enable({ emitEvent: false });
        })
      )
      .subscribe({

        next: incident => {

          this.toast.ok(
            'Incident validé et priorisé avec succès.'
          );

          this.actualise.emit(incident);

        },

        error: () => {},

      });

  }
}