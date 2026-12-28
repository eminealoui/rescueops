import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { switchMap } from 'rxjs';
import { Ambulance, LIB_DISPONIBILITE, LIB_TYPE_AMBULANCE, LigneDisponibilite } from '../../core/api/resource.models';
import { Carte, PointCarte } from '../hospital/ui/carte';
import { BaseEcran } from './base-ecran';
import { versIso } from './ressources.logic';
import { StatutRessource } from './ui';

const RAFRAICHISSEMENT_MS = 15_000;

/** BF-05 et BF-06 : qui peut partir maintenant (ou à une date donnée), et pourquoi les autres ne le peuvent pas. */
@Component({
  selector: 'app-disponibilites',
  imports: [StatutRessource, Carte],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './ressources.scss',
  styles: `
    .carte { height: 260px; border-radius: var(--radius); border: 1px solid var(--line); margin-bottom: 18px; }
  `,
  template: `
    <div class="entete">
      <div>
        <div class="eyebrow">Ressources</div>
        <h1 class="page-title"><em>Disponibilités</em> du parc</h1>
        <p class="page-sub">Selon les plannings de garde, les équipages, le matériel et les maintenances.</p>
      </div>
      <div class="field">
        <label for="d-date">Voir à une autre date</label>
        <input id="d-date" class="input" type="datetime-local" [value]="date()" (change)="changerDate($any($event.target).value)" />
      </div>
    </div>

    <div class="kpis">
      <div class="card kpi"><b class="num">{{ pretes().length }}</b><span class="meta">Mobilisables</span></div>
      <div class="card kpi"><b class="num">{{ compter('RESERVEE') }}</b><span class="meta">Réservées</span></div>
      <div class="card kpi"><b class="num">{{ compter('EN_MISSION') }}</b><span class="meta">En mission</span></div>
      <div class="card kpi"><b class="num">{{ compter('EN_MAINTENANCE') }}</b><span class="meta">En maintenance</span></div>
    </div>

    @if (points().length) { <app-carte class="carte" [points]="points()" libelle="Ambulances mobilisables" /> }

    <div class="chips" role="group" aria-label="Filtrer">
      <button type="button" class="chip" [class.on]="!seulementPretes()" (click)="seulementPretes.set(false)">Tout le parc</button>
      <button type="button" class="chip" [class.on]="seulementPretes()" (click)="seulementPretes.set(true)">Mobilisables</button>
    </div>

    <div class="grille">
      @for (l of visibles(); track l.ambulance.id) {
        <article class="card fiche">
          <div class="haut">
            <div>
              <h2 class="mono">{{ l.ambulance.immatriculation }}</h2>
              <div class="meta">{{ types[l.ambulance.type] }}@if (l.ambulance.position) { · {{ l.ambulance.position }}}</div>
            </div>
            <app-statut-ressource [statut]="l.ambulance.statut" [libelle]="statuts[l.ambulance.statut]" />
          </div>
          <div class="meta">Équipe : {{ l.ambulance.equipeNom ?? 'aucune' }}</div>
          @if (l.disponible) {
            <span class="tag tag-ok">MOBILISABLE</span>
          } @else {
            <ul class="motifs">@for (m of l.motifs; track m.message) { <li>{{ m.message }}</li> }</ul>
          }
          @if (!date()) {
            <div class="outils">
              @if (l.disponible && peutReserver()) {
                <button type="button" class="btn btn-primary mini" (click)="reserver(l.ambulance)">Réserver</button>
              }
              @if (l.ambulance.statut === 'RESERVEE') {
                <button type="button" class="btn btn-primary mini" (click)="partir(l.ambulance)">Départ en mission</button>
              }
              @if (peutReserver() && (l.ambulance.statut === 'RESERVEE' || l.ambulance.statut === 'EN_MISSION')) {
                <button type="button" class="btn btn-outline mini" (click)="liberer(l.ambulance)">Libérer</button>
              }
            </div>
          }
        </article>
      } @empty {
        <div class="card vide">{{ charge() ? 'Aucune ambulance à afficher.' : 'Chargement…' }}</div>
      }
    </div>
  `,
})
export class Disponibilites extends BaseEcran {
  protected readonly types = LIB_TYPE_AMBULANCE;
  protected readonly statuts = LIB_DISPONIBILITE;
  protected readonly lignes = signal<LigneDisponibilite[]>([]);
  protected readonly charge = signal(false);
  /** Vide = maintenant. */
  protected readonly date = signal('');
  protected readonly seulementPretes = signal(false);
  protected readonly pretes = computed(() => this.lignes().filter((l) => l.disponible));
  protected readonly visibles = computed(() => (this.seulementPretes() ? this.pretes() : this.lignes()));
  protected readonly points = computed<PointCarte[]>(() =>
    this.pretes()
      .filter((l) => l.ambulance.latitude !== null && l.ambulance.longitude !== null)
      .map((l) => ({ lat: l.ambulance.latitude!, lon: l.ambulance.longitude!, libelle: l.ambulance.immatriculation, type: 'hopital' })),
  );

  constructor() {
    super();
    this.charger();
    const t = setInterval(() => this.charger(), RAFRAICHISSEMENT_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(t));
  }

  protected compter(statut: Ambulance['statut']): number {
    return this.lignes().filter((l) => l.ambulance.statut === statut).length;
  }

  protected changerDate(valeur: string): void {
    this.date.set(valeur);
    this.charger();
  }

  protected reserver(a: Ambulance): void {
    this.executer(
      this.saisir({
        titre: `Réserver ${a.immatriculation}`,
        action: 'Réserver',
        champs: [{ cle: 'incident', libelle: 'Référence de l\'incident (facultatif)', max: 36 }],
      }).pipe(switchMap((s) => this.api.reserver(a.id, s.valeurs['incident'] || null))),
      `${a.immatriculation} réservée`,
    );
  }

  protected partir(a: Ambulance): void {
    this.executer(this.api.partir(a.id), `${a.immatriculation} est en mission`);
  }

  protected liberer(a: Ambulance): void {
    this.confirmer(`Libérer ${a.immatriculation} ?`, 'L\'ambulance et son équipe redeviennent disponibles.', 'Libérer',
      () => this.api.liberer(a.id), `${a.immatriculation} libérée`);
  }

  protected charger(): void {
    const date = this.date();
    this.api.disponibilites(versIso(date)).subscribe({
      next: (l) => {
        if (date !== this.date()) return;   // réponse d'une date qui n'est plus affichée
        this.lignes.set(l);
        this.charge.set(true);
      },
      error: () => this.charge.set(true),
    });
  }
}
