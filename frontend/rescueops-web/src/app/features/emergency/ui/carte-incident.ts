import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';

import * as L from 'leaflet';

@Component({
  selector: 'app-carte-incident',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      #zone
      class="carte"
      role="region"
      aria-label="Carte de localisation de l'incident">
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .carte {
      height: 340px;
      width: 100%;
      border-radius: var(--radius);
      border: 1px solid var(--line);
      background: var(--map-bg);
    }
  `,
})
export class CarteIncident {

  readonly latitude = input<number | null>(null);
  readonly longitude = input<number | null>(null);
  readonly modifiable = input(true);

  readonly position = output<{
    latitude: number;
    longitude: number;
  }>();

  private readonly zone =
    viewChild.required<ElementRef<HTMLDivElement>>('zone');

  private carte?: L.Map;

  private marqueur?: L.CircleMarker;

  constructor() {

    afterNextRender(() => {

      this.carte = L.map(this.zone().nativeElement)
        .setView([36.8065, 10.1815], 12);

      L.tileLayer(
        'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
        {
          maxZoom: 19,
          attribution:
            '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        }
      ).addTo(this.carte);

      this.carte.on('click', (event: L.LeafletMouseEvent) => {

        if (!this.modifiable()) {
          return;
        }

        this.position.emit({
          latitude: Number(event.latlng.lat.toFixed(6)),
          longitude: Number(event.latlng.lng.toFixed(6)),
        });

      });

      this.actualiserPosition();

    });

    effect(() => {

      this.latitude();
      this.longitude();

      this.actualiserPosition();

    });

    inject(DestroyRef).onDestroy(() => {
      this.carte?.remove();
    });

  }

  private actualiserPosition(): void {

    const latitude = this.latitude();
    const longitude = this.longitude();

    if (!this.carte) {
      return;
    }

    if (
      latitude === null ||
      longitude === null ||
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      Math.abs(latitude) > 90 ||
      Math.abs(longitude) > 180
    ) {
      this.marqueur?.remove();
      this.marqueur = undefined;
      return;
    }

    if (this.marqueur) {
      this.marqueur.remove();
    }

    const couleur = getComputedStyle(
      document.documentElement
    ).getPropertyValue('--brand').trim();

    this.marqueur = L.circleMarker(
      [latitude, longitude],
      {
        radius: 10,
        color: couleur,
        fillColor: couleur,
        fillOpacity: 0.8,
      }
    ).addTo(this.carte);

    this.carte.setView(
      [latitude, longitude],
      Math.max(this.carte.getZoom(), 15)
    );

  }
}