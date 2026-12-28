import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { switchMap } from 'rxjs';
import { Ambulance, Disponibilite, LIB_DISPONIBILITE, LIB_TYPE_AMBULANCE, TypeAmbulance } from '../../core/api/resource.models';
import { BaseEcran } from './base-ecran';
import { options } from './ressources.logic';
import { StatutRessource } from './ui';

/** BF-04 : parc des ambulances et affectation des équipes. */
@Component({
  selector: 'app-ambulances',
  imports: [StatutRessource],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './ressources.scss',
  template: `
    <div class="entete">
      <div>
        <div class="eyebrow">Parc</div>
        <h1 class="page-title">Parc des <em>ambulances</em></h1>
        <p class="page-sub">Le statut suit les réservations et les maintenances : il ne se modifie pas à la main.</p>
      </div>
      <button type="button" class="btn btn-primary" (click)="editer(null)">Nouvelle ambulance <span class="arr">→</span></button>
    </div>
    <div class="chips" role="group" aria-label="Filtrer par statut">
      <button type="button" class="chip" [class.on]="filtre() === null" (click)="filtre.set(null)">Toutes</button>
      @for (s of filtres; track s.valeur) {
        <button type="button" class="chip" [class.on]="filtre() === s.valeur" (click)="filtre.set($any(s.valeur))">{{ s.libelle }}</button>
      }
    </div>
    <div class="grille">
      @for (a of visibles(); track a.id) {
        <article class="card fiche">
          <div class="haut">
            <div>
              <h2 class="mono">{{ a.immatriculation }}</h2>
              <div class="meta">{{ types[a.type] }}@if (a.modele) { · {{ a.modele }}}</div>
            </div>
            <app-statut-ressource [statut]="a.statut" [libelle]="statuts[a.statut]" />
          </div>
          <div class="meta">Position : {{ a.position ?? 'non renseignée' }}</div>
          <div class="meta">Équipe : {{ a.equipeNom ?? 'aucune' }}</div>
          <div class="outils">
            <button type="button" class="btn btn-outline mini" (click)="editer(a)">Modifier</button>
            <button type="button" class="btn btn-outline mini" [disabled]="engagee(a)" (click)="affecter(a)">Équipe</button>
            <button type="button" class="btn btn-outline mini danger" [disabled]="a.statut !== 'DISPONIBLE'" (click)="retirer(a)">Retirer</button>
          </div>
        </article>
      } @empty {
        <div class="card vide">{{ charge() ? 'Aucune ambulance.' : 'Chargement…' }}</div>
      }
    </div>
  `,
})
export class Ambulances extends BaseEcran {
  protected readonly types = LIB_TYPE_AMBULANCE;
  protected readonly statuts = LIB_DISPONIBILITE;
  protected readonly filtres = options(LIB_DISPONIBILITE);
  protected readonly liste = signal<Ambulance[]>([]);
  protected readonly charge = signal(false);
  protected readonly filtre = signal<Disponibilite | null>(null);
  protected readonly visibles = computed(() => this.liste().filter((a) => !this.filtre() || a.statut === this.filtre()));

  constructor() {
    super();
    this.charger();
  }

  protected engagee(a: Ambulance): boolean {
    return a.statut === 'RESERVEE' || a.statut === 'EN_MISSION';
  }

  protected editer(a: Ambulance | null): void {
    const position = a?.latitude != null && a.longitude != null ? { lat: a.latitude, lon: a.longitude } : null;
    this.executer(
      this.saisir({
        titre: a ? `Modifier ${a.immatriculation}` : 'Nouvelle ambulance',
        action: 'Enregistrer',
        position,
        champs: [
          { cle: 'immatriculation', libelle: 'Immatriculation', valeur: a?.immatriculation, requis: true, max: 50, aide: 'Ex. 123 TU 4567' },
          { cle: 'type', libelle: 'Type', type: 'select', valeur: a?.type ?? 'SECOURS', options: options(LIB_TYPE_AMBULANCE),
            aide: 'Secours : défibrillateur et premiers secours exigés. Réanimation : respirateur et compétence réanimation en plus.' },
          { cle: 'modele', libelle: 'Modèle', valeur: a?.modele, max: 100 },
          { cle: 'position', libelle: 'Lieu de stationnement', valeur: a?.position, max: 150 },
        ],
      }).pipe(switchMap(({ valeurs: v, position: p }) => this.api.enregistrerAmbulance(a?.id ?? null, {
        immatriculation: v['immatriculation']!, type: v['type'] as TypeAmbulance, modele: v['modele'] || null,
        position: v['position'] || null, latitude: p?.lat ?? null, longitude: p?.lon ?? null,
      }))),
      a ? 'Ambulance modifiée' : 'Ambulance ajoutée au parc',
    );
  }

  /** Seules les équipes libres sont proposées, plus celle déjà en place. */
  protected affecter(a: Ambulance): void {
    this.executer(
      this.api.equipes().pipe(
        switchMap((equipes) => this.saisir({
          titre: `Équipe de ${a.immatriculation}`,
          action: 'Affecter',
          champs: [{
            cle: 'equipe', libelle: 'Équipe', type: 'select', valeur: a.equipeId,
            options: [{ valeur: '', libelle: 'Aucune équipe' },
              ...equipes.filter((e) => !e.ambulanceId || e.ambulanceId === a.id).map((e) => ({ valeur: e.id, libelle: e.nom }))],
          }],
        })),
        switchMap((s) => this.api.affecterEquipe(a.id, s.valeurs['equipe'] || null)),
      ),
      'Affectation enregistrée',
    );
  }

  protected retirer(a: Ambulance): void {
    this.confirmer(`Retirer ${a.immatriculation} du parc ?`,
      'Son équipe et son matériel redeviennent libres, ses maintenances planifiées sont annulées.', 'Retirer',
      () => this.api.retirerAmbulance(a.id), 'Ambulance retirée du parc');
  }

  protected charger(): void {
    this.api.ambulances().subscribe({ next: (l) => { this.liste.set(l); this.charge.set(true); }, error: () => this.charge.set(true) });
  }
}
