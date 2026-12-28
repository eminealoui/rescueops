
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  NgZone,
  OnDestroy,
  ViewChild,
  effect,
  inject,
  input,
  output
} from '@angular/core';

import * as L from 'leaflet';

export interface PointGps {
  latitude: number;
  longitude: number;
}

@Component({
  selector: 'app-selection-destination-carte',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,

  template: `
    <div
      #conteneur
      class="carte-choix"
      aria-label="Carte interactive pour choisir une destination">
    </div>
  `,

  styles: [`
    :host {
      display: block;
      width: 100%;
      min-width: 0;
      margin: 14px 0;
    }

    .carte-choix {
      position: relative;
      width: 100%;
      height: 340px;
      min-height: 340px;
      border: 1px solid var(--line);
      border-radius: var(--radius);
      background: var(--map-bg);
      overflow: hidden;
      z-index: 0;
      cursor: crosshair;
    }

    @media (max-width: 420px) {
      .carte-choix {
        height: 300px;
        min-height: 300px;
      }
    }
  `]
})
export class SelectionDestinationCarte
  implements AfterViewInit, OnDestroy {

  readonly depart = input<PointGps | null>(null);
  readonly destination = input<PointGps | null>(null);

  readonly destinationChoisie = output<PointGps>();

  @ViewChild('conteneur', { static: true })
  private conteneur!: ElementRef<HTMLDivElement>;

  private readonly zone = inject(NgZone);

  private carte: L.Map | null = null;
  private calque: L.LayerGroup | null = null;

  private observateur: ResizeObserver | null = null;
  private raf: number | null = null;
  private delai: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    effect(() => {
      const depart = this.depart();
      const destination = this.destination();

      if (this.carte && this.calque) {
        this.afficherPoints(depart, destination);
      }
    });
  }

  ngAfterViewInit(): void {
    const element = this.conteneur.nativeElement;

    this.observateur = new ResizeObserver(() => {
      if (!this.carte) {
        this.initialiser();
      } else {
        this.carte.invalidateSize({ pan: false });
      }
    });

    this.observateur.observe(element);

    this.raf = requestAnimationFrame(() => {
      this.initialiser();
    });

    // Actualiser après l'animation du tiroir.
    this.delai = setTimeout(() => {
      this.carte?.invalidateSize({ pan: false });
    }, 650);
  }

  private initialiser(): void {
    if (this.carte) return;

    const element = this.conteneur.nativeElement;

    // Ne pas initialiser pendant que le conteneur est masqué.
    if (element.clientWidth === 0 ||
        element.clientHeight === 0) {
      return;
    }

    this.carte = L.map(element, {
      zoomControl: true,
      scrollWheelZoom: false
    });

    L.tileLayer(
      'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
      {
        maxZoom: 19,
        attribution: '&copy; contributeurs OpenStreetMap'
      }
    ).addTo(this.carte);

    this.calque = L.layerGroup().addTo(this.carte);

    // Vue initiale de démonstration.
    this.carte.setView([36.8065, 10.1815], 12);

    this.carte.on('click', (event: L.LeafletMouseEvent) => {
      this.zone.run(() => {
        this.destinationChoisie.emit({
          latitude: Number(event.latlng.lat.toFixed(6)),
          longitude: Number(event.latlng.lng.toFixed(6))
        });
      });
    });

    this.afficherPoints(
      this.depart(),
      this.destination()
    );

    this.carte.invalidateSize({ pan: false });
  }

  private afficherPoints(
    depart: PointGps | null,
    destination: PointGps | null
  ): void {
    if (!this.carte || !this.calque) return;

    this.calque.clearLayers();

    const styles = getComputedStyle(
      this.conteneur.nativeElement
    );

    const couleurDepart =
      styles.getPropertyValue('--brand').trim();

    const couleurDestination =
      styles.getPropertyValue('--warn').trim();

    if (depart) {
      L.circleMarker(
        [depart.latitude, depart.longitude],
        {
          radius: 9,
          color: couleurDepart,
          fillColor: couleurDepart,
          fillOpacity: 1
        }
      )
      .bindTooltip('Position de départ')
      .addTo(this.calque);
    }

    if (destination) {
      L.circleMarker(
        [destination.latitude, destination.longitude],
        {
          radius: 10,
          color: couleurDestination,
          fillColor: couleurDestination,
          fillOpacity: 1
        }
      )
      .bindTooltip('Destination choisie')
      .addTo(this.calque);
    }

    if (depart && destination) {
      this.carte.fitBounds(
        [
          [depart.latitude, depart.longitude],
          [destination.latitude, destination.longitude]
        ],
        {
          padding: [30, 30],
          maxZoom: 15
        }
      );
    } else if (depart) {
      this.carte.setView(
        [depart.latitude, depart.longitude],
        14
      );
    } else if (destination) {
      this.carte.setView(
        [destination.latitude, destination.longitude],
        14
      );
    }
  }

  ngOnDestroy(): void {
    this.observateur?.disconnect();

    if (this.raf !== null) {
      cancelAnimationFrame(this.raf);
    }

    if (this.delai !== null) {
      clearTimeout(this.delai);
    }

    this.carte?.remove();
    this.carte = null;
  }
}
