import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
} from '@angular/core';

import {
  FormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';

import { Router } from '@angular/router';
import { finalize } from 'rxjs';

import { EmergencyApi } from '../../core/api/emergency.api';

import {
  IncidentRequest,
  TypeIncident,
  TYPES_INCIDENT,
  LIBELLES_TYPE,
} from '../../core/api/emergency.models';

import { ToastService } from '../../core/ui/toast.service';
import { CarteIncident } from './ui/carte-incident';
import { HttpClient, HttpParams } from '@angular/common/http';
import { timeout } from 'rxjs';

@Component({
  selector: 'app-declaration',
  imports: [
    ReactiveFormsModule,
    CarteIncident,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './declaration.html',
  styleUrl: './declaration.scss',
})
export class Declaration {

  private readonly fb = inject(FormBuilder);
  private readonly api = inject(EmergencyApi);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  private readonly http = inject(HttpClient);

  protected readonly rechercheAdresse = signal(false);

  // URL de ton instance de géocodage autorisée
  private readonly geocodingUrl = 'https://api.geoapify.com/v1/geocode/reverse';

  private readonly geocodingApiKey = '2dca1e0216ad40888c8861c55896ac1a';

  protected readonly types = TYPES_INCIDENT;
  protected readonly libelles = LIBELLES_TYPE;

  protected readonly envoi = signal(false);
  protected readonly localisation = signal(false);

  protected readonly latitude = signal<number | null>(null);
  protected readonly longitude = signal<number | null>(null);

  protected readonly formulaire = this.fb.group({

    titre: this.fb.nonNullable.control('', [
      Validators.required,
      Validators.maxLength(150),
    ]),

    description: this.fb.nonNullable.control('', [
      Validators.required,
      Validators.maxLength(500),
    ]),

    type: this.fb.control<TypeIncident | null>(
      null,
      Validators.required
    ),

    adresse: this.fb.nonNullable.control('', [
      Validators.required,
      Validators.maxLength(255),
    ]),

    latitude: this.fb.control<number | null>(null, [
      Validators.required,
      Validators.min(-90),
      Validators.max(90),
    ]),

    longitude: this.fb.control<number | null>(null, [
      Validators.required,
      Validators.min(-180),
      Validators.max(180),
    ]),

    nombreVictimes: this.fb.control<number | null>(
      null,
      [
        Validators.min(0),
        Validators.pattern(/^\d+$/),
      ]
    ),
 }
);

    private recupererAdresse(
    latitude: number,
    longitude: number
    ): void {

    this.rechercheAdresse.set(true);

    const params = new HttpParams()
        .set('lat', latitude)
        .set('lon', longitude)
        .set('format', 'json')
        .set('lang', 'fr')
        .set('apiKey', this.geocodingApiKey);

    this.http.get<{
        results: {
        formatted: string;
        }[];
    }>(
        this.geocodingUrl,
        { params }
    )
    .pipe(
        timeout(10000),
        finalize(() => this.rechercheAdresse.set(false))
    )
    .subscribe({

        next: (resultat) => {

        if (
            this.latitude() !== latitude ||
            this.longitude() !== longitude
        ) {
            return;
        }

        const adresse = resultat.results?.[0]?.formatted;

        if (adresse) {

            this.formulaire.patchValue({
            adresse: adresse.slice(0, 255),
            });

            this.toast.ok(
            'Adresse récupérée automatiquement.'
            );

        } else {

            this.toast.info(
            'Adresse introuvable. Veuillez la saisir.'
            );

        }

        },

        error: () => {

        this.toast.info(
            'Impossible de récupérer automatiquement l’adresse.'
        );

        },

    });

    }

    protected choisirPositionCarte(position: {
    latitude: number;
    longitude: number;
    }): void {

    this.choisirPosition(position);

    this.formulaire.patchValue({
        adresse: '',
    });

    this.recupererAdresse(
        position.latitude,
        position.longitude
    );

    }

  protected choisirPosition(position: {
    latitude: number;
    longitude: number;
  }): void {

    this.latitude.set(position.latitude);
    this.longitude.set(position.longitude);

    this.formulaire.patchValue({
      latitude: position.latitude,
      longitude: position.longitude,
    });




  }

  protected actualiserCarte(): void {

    const valeur = this.formulaire.getRawValue();

    this.latitude.set(valeur.latitude);
    this.longitude.set(valeur.longitude);

    

  }

 protected maPosition(): void {

  if (!navigator.geolocation) {

    this.toast.danger(
      "La géolocalisation n'est pas disponible."
    );

    return;
  }

  if (this.localisation() || this.rechercheAdresse()) {
    return;
  }

  this.localisation.set(true);

  navigator.geolocation.getCurrentPosition(

    (position) => {

      const latitude = Number(
        position.coords.latitude.toFixed(6)
      );

      const longitude = Number(
        position.coords.longitude.toFixed(6)
      );

      this.choisirPosition({
        latitude,
        longitude,
      });

      this.formulaire.patchValue({
        adresse: '',
      });

      this.localisation.set(false);

      this.recupererAdresse(
        latitude,
        longitude
      );

    },

    () => {

      this.localisation.set(false);

      this.toast.danger(
        'Impossible de récupérer votre position GPS.'
      );

    },

    {
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 0,
    }

  );

}

  protected envoyer(): void {

    this.formulaire.markAllAsTouched();

    if (this.formulaire.invalid || this.envoi()) {

      this.toast.danger(
        'Veuillez compléter correctement les champs obligatoires.'
      );

      return;
    }

    const valeur = this.formulaire.getRawValue();

    if (
      !valeur.titre.trim() ||
      !valeur.description.trim() ||
      !valeur.adresse.trim() ||
      valeur.type === null ||
      valeur.latitude === null ||
      valeur.longitude === null
    ) {
      this.toast.danger(
        'Veuillez renseigner toutes les informations obligatoires.'
      );
      return;
    }

    const request: IncidentRequest = {

      titre: valeur.titre.trim(),
      description: valeur.description.trim(),
      type: valeur.type,
      adresse: valeur.adresse.trim(),
      latitude: valeur.latitude,
      longitude: valeur.longitude,
      nombreVictimes: valeur.nombreVictimes,

    };

    this.envoi.set(true);

    this.api.creer(request)
      .pipe(
        finalize(() => this.envoi.set(false))
      )
      .subscribe({

        next: () => {

          this.toast.ok(
            'Votre signalement a été enregistré.'
          );

          void this.router.navigate([
            '/urgences/mes-incidents',
          ]);

        },

        error: () => {
          // Les erreurs sont gérées par
          // l'intercepteur HTTP commun.
        },

      });

  }


  
}

