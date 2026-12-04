import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  inject,
  signal,
  viewChild,
} from '@angular/core';

import { FormsModule } from '@angular/forms';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';

import {
  EMPTY,
  expand,
  finalize,
  forkJoin,
  map,
  reduce,
} from 'rxjs';

import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import * as L from 'leaflet';

import { EmergencyApi } from '../../core/api/emergency.api';

import {
  Incident,
  StatutIncident,
  TypeIncident,
  NiveauPriorite,
  TYPES_INCIDENT,
  LIBELLES_TYPE,
  LIBELLES_STATUT,
  LIBELLES_PRIORITE,
} from '../../core/api/emergency.models';

@Component({
  selector: 'app-carte-urgences',

  imports: [
    FormsModule,
    DatePipe,
    RouterLink,
  ],

  changeDetection: ChangeDetectionStrategy.OnPush,

  templateUrl: './carte-urgences.html',
  styleUrl: './carte-urgences.scss',
})
export class CarteUrgences {

  private readonly api = inject(EmergencyApi);
  private readonly destroyRef = inject(DestroyRef);

  private readonly zone =
    viewChild.required<ElementRef<HTMLDivElement>>('zone');

  private carte?: L.Map;
  private marqueurs?: L.LayerGroup;

  protected readonly incidents = signal<Incident[]>([]);

  protected readonly selection =
    signal<Incident | null>(null);

  protected readonly chargement = signal(false);
  protected readonly erreur = signal(false);

  protected readonly statut =
    signal<StatutIncident | null>(null);

  protected readonly type =
    signal<TypeIncident | null>(null);

  protected readonly types = TYPES_INCIDENT;

  protected readonly libellesType = LIBELLES_TYPE;
  protected readonly libellesStatut = LIBELLES_STATUT;
  protected readonly libellesPriorite = LIBELLES_PRIORITE;

  protected readonly statutsActifs: StatutIncident[] = [
    'SIGNALE',
    'VALIDE',
    'EN_COURS',
  ];

  constructor() {

    afterNextRender(() => {

      this.carte = L.map(this.zone().nativeElement)
        .setView([36.8065, 10.1815], 10);

      L.tileLayer(
        'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
        {
          maxZoom: 19,
          attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        }
      ).addTo(this.carte);

      this.marqueurs = L.layerGroup()
        .addTo(this.carte);

      this.charger();

    });

    this.destroyRef.onDestroy(() => {
      this.carte?.remove();
    });

  }

  private chargerParStatut(
    statut: StatutIncident,
    type: TypeIncident | null
  ) {

    return this.api.lister(
      statut, type, '', 0, 10
    ).pipe(

      expand(page =>
        !page.last && page.page + 1 < page.totalPages

          ? this.api.lister(
              statut,
              type,
              '',
              page.page + 1,
              10
            )

          : EMPTY
      ),

      map(page => page.content),

      reduce(
        (total, incidents) => [...total, ...incidents],
        [] as Incident[]
      )

    );

  }

  protected charger(): void {

    if (this.chargement()) {
      return;
    }

    this.chargement.set(true);
    this.erreur.set(false);
    this.selection.set(null);

    const statut = this.statut();
    const type = this.type();

    const statuts = statut
      ? [statut]
      : this.statutsActifs;

    forkJoin(
      statuts.map(s => this.chargerParStatut(s, type))
    )
    .pipe(

      takeUntilDestroyed(this.destroyRef),

      finalize(() => this.chargement.set(false))

    )
    .subscribe({

      next: resultat => {

        const incidents = [
          ...new Map(
            resultat.flat().map(i => [i.id, i])
          ).values()
        ];

        this.incidents.set(incidents);
        this.actualiserCarte();

      },

      error: () => {
        this.erreur.set(true);
      },

    });

  }

  protected couleur(
    priorite: NiveauPriorite | null
  ): string {

    switch (priorite) {

      case 'CRITIQUE':
        return '#c8331f';

      case 'HAUTE':
        return '#d99a00';

      case 'MOYENNE':
        return '#17698a';

      case 'FAIBLE':
        return '#1e7a52';

      default:
        return '#8a9490';

    }

  }

  private actualiserCarte(): void {

    if (!this.carte || !this.marqueurs) {
      return;
    }

    this.marqueurs.clearLayers();

    const positions: L.LatLngTuple[] = [];

    for (const i of this.incidents()) {

      if (
        i.latitude === null ||
        i.longitude === null ||
        !Number.isFinite(i.latitude) ||
        !Number.isFinite(i.longitude) ||
        Math.abs(i.latitude) > 90 ||
        Math.abs(i.longitude) > 180
      ) {
        continue;
      }

      const position: L.LatLngTuple = [
        i.latitude,
        i.longitude,
      ];

      positions.push(position);

      const couleur = this.couleur(i.priorite);

      const marqueur = L.circleMarker(
        position,
        {
          radius: 10,
          color: couleur,
          fillColor: couleur,
          fillOpacity: 0.85,
          weight: 3,
        }
      );

      const contenu = document.createElement('div');

      const titre = document.createElement('strong');

      titre.textContent =
        i.titre || 'Incident sans titre';

      const adresse = document.createElement('p');

      adresse.textContent =
        i.adresse || 'Adresse inconnue';

      const priorite = document.createElement('p');

      priorite.textContent =
        'Priorité : ' +
        (
          i.priorite
            ? LIBELLES_PRIORITE[i.priorite]
            : 'Non évaluée'
        );

      contenu.append(titre, adresse, priorite);

      marqueur.bindPopup(contenu);

      marqueur.on('click', () => {
        this.selection.set(i);
      });

      marqueur.addTo(this.marqueurs);

    }

    if (positions.length > 0) {

      this.carte.fitBounds(positions, {
        padding: [40, 40],
        maxZoom: 15,
      });

    }

  }

  protected compter(
    priorite: NiveauPriorite | null
  ): number {

    return this.incidents()
      .filter(i => i.priorite === priorite)
      .length;

  }

  protected nombreGeolocalises(): number {

    return this.incidents().filter(i =>
      i.latitude !== null &&
      i.longitude !== null &&
      Number.isFinite(i.latitude) &&
      Number.isFinite(i.longitude) &&
      Math.abs(i.latitude) <= 90 &&
      Math.abs(i.longitude) <= 180
    ).length;

  }

  protected centrer(i: Incident): void {

    this.selection.set(i);

    if (
      i.latitude !== null &&
      i.longitude !== null &&
      Number.isFinite(i.latitude) &&
      Number.isFinite(i.longitude) &&
      Math.abs(i.latitude) <= 90 &&
      Math.abs(i.longitude) <= 180
    ) {

      this.carte?.setView(
        [i.latitude, i.longitude],
        15
      );

    }

  }

  protected reinitialiser(): void {

    this.statut.set(null);
    this.type.set(null);
    this.charger();

  }

}