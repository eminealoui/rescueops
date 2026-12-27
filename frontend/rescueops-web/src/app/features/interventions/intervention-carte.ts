import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, OnDestroy, ViewChild, effect, input } from '@angular/core';
import * as L from 'leaflet';
import { Itineraire } from '../../core/api/intervention.models';

/** Carte de repérage : marqueurs GPS + segment indicatif (pas la géométrie OSRM). */
@Component({
  selector: 'app-intervention-carte',
  standalone: true,
  template: `<div #carte class="carte" aria-label="Positions de départ et de destination sur une carte"></div>`,
  styleUrl: './intervention-carte.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InterventionCarte implements AfterViewInit, OnDestroy {
  readonly itineraire = input.required<Itineraire>();
  @ViewChild('carte', { static: true }) private carteEl!: ElementRef<HTMLDivElement>;
  private carte: L.Map | null = null;
  private trajet: L.LayerGroup | null = null;
  private redimensionnement: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    effect(() => {
      const trajet = this.itineraire();
      if (this.carte) this.afficher(trajet);
    });
  }

  ngAfterViewInit(): void {
    this.carte = L.map(this.carteEl.nativeElement, { scrollWheelZoom: false, zoomControl: true });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; contributeurs OpenStreetMap',
      maxZoom: 19,
    }).addTo(this.carte);
    this.trajet = L.layerGroup().addTo(this.carte);
    this.afficher(this.itineraire());
    this.redimensionnement = setTimeout(() => this.carte?.invalidateSize(), 520);
  }

  private afficher(t: Itineraire): void {
    if (!this.carte || !this.trajet) return;
    this.trajet.clearLayers();
    const depart: L.LatLngTuple = [t.latitudeDepart, t.longitudeDepart];
    const arrivee: L.LatLngTuple = [t.latitudeDestination, t.longitudeDestination];
    const style = getComputedStyle(this.carteEl.nativeElement);
    const marque = style.getPropertyValue('--brand').trim();
    const arriveeCouleur = style.getPropertyValue('--warn').trim();
    L.circleMarker(depart, { radius: 8, color: marque, fillColor: marque, fillOpacity: 1 }).bindTooltip('Départ').addTo(this.trajet);
    L.circleMarker(arrivee, { radius: 8, color: arriveeCouleur, fillColor: arriveeCouleur, fillOpacity: 1 }).bindTooltip('Destination').addTo(this.trajet);
    L.polyline([depart, arrivee], { color: marque, weight: 3, dashArray: '6 8', opacity: .8 }).addTo(this.trajet);
    const bornes = L.latLngBounds([depart, arrivee]);
    if (bornes.isValid()) this.carte.fitBounds(bornes.pad(.25), { maxZoom: 14 });
  }

  ngOnDestroy(): void {
    if (this.redimensionnement) clearTimeout(this.redimensionnement);
    this.carte?.remove();
  }
}
