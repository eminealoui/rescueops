import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { switchMap } from 'rxjs';
import { Equipe, EquipeRequest, LIB_COMPETENCE, LIB_FONCTION, LIB_STATUT_EQUIPE } from '../../core/api/resource.models';
import { BaseEcran } from './base-ecran';
import { EquipeDialog, PlanningDialog } from './equipe-dialogs';
import { StatutRessource } from './ui';

/** BF-04 et BF-05 : équipes de secours, compétences et planning de garde. */
@Component({
  selector: 'app-equipes',
  imports: [StatutRessource],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './ressources.scss',
  template: `
    <div class="entete">
      <div>
        <div class="eyebrow">Équipages</div>
        <h1 class="page-title"><em>Équipes</em> de secours</h1>
        <p class="page-sub">Une équipe n'est mobilisable que pendant ses créneaux de garde.</p>
      </div>
      <button type="button" class="btn btn-primary" (click)="editer(null)">Nouvelle équipe <span class="arr">→</span></button>
    </div>
    <div class="grille">
      @for (e of liste(); track e.id) {
        <article class="card fiche">
          <div class="haut">
            <div>
              <h2>{{ e.nom }}</h2>
              <div class="meta">{{ e.deGarde ? 'De garde en ce moment' : 'Hors garde' }} · {{ e.ambulanceImmatriculation ?? 'sans ambulance' }}</div>
            </div>
            <app-statut-ressource [statut]="e.statut" [libelle]="statuts[e.statut]" />
          </div>
          <div class="etiquettes">
            @for (c of e.competences; track c) { <span class="etiquette">{{ competences[c] }}</span> } @empty { <span class="meta">Aucune compétence.</span> }
          </div>
          <ul class="motifs">
            @for (m of e.membres; track $index) { <li>{{ m.nom }} · {{ fonctions[m.fonction] }}</li> } @empty { <li>Aucun membre</li> }
          </ul>
          <div class="outils">
            <button type="button" class="btn btn-outline mini" (click)="planning(e)">Planning</button>
            <button type="button" class="btn btn-outline mini" (click)="editer(e)">Modifier</button>
            @if (e.statut !== 'ENGAGEE') {
              <button type="button" class="btn btn-outline mini" (click)="basculer(e)">{{ e.statut === 'EN_REPOS' ? 'Reprise' : 'Mettre en repos' }}</button>
              <button type="button" class="btn btn-outline mini danger" (click)="dissoudre(e)">Dissoudre</button>
            }
          </div>
        </article>
      } @empty {
        <div class="card vide">{{ charge() ? 'Aucune équipe.' : 'Chargement…' }}</div>
      }
    </div>
  `,
})
export class Equipes extends BaseEcran {
  protected readonly statuts = LIB_STATUT_EQUIPE;
  protected readonly competences = LIB_COMPETENCE;
  protected readonly fonctions = LIB_FONCTION;
  protected readonly liste = signal<Equipe[]>([]);
  protected readonly charge = signal(false);

  constructor() {
    super();
    this.charger();
  }

  protected editer(e: Equipe | null): void {
    this.executer(this.ouvrir<EquipeRequest>(EquipeDialog, e).pipe(switchMap((req) => this.api.enregistrerEquipe(e?.id ?? null, req))),
      e ? 'Équipe modifiée' : 'Équipe créée');
  }

  protected planning(e: Equipe): void {
    this.dialog.open(PlanningDialog, { data: e, backdropClass: 'dlg-fond' }).closed.subscribe(() => this.charger());
  }

  protected basculer(e: Equipe): void {
    const repos = e.statut !== 'EN_REPOS';
    this.executer(this.api.changerStatutEquipe(e.id, repos ? 'EN_REPOS' : 'DISPONIBLE'), repos ? 'Équipe en repos' : 'Équipe de nouveau disponible');
  }

  protected dissoudre(e: Equipe): void {
    this.confirmer(`Dissoudre ${e.nom} ?`, 'Refusé si l\'équipe est encore affectée à une ambulance.', 'Dissoudre',
      () => this.api.dissoudreEquipe(e.id), 'Équipe dissoute');
  }

  protected charger(): void {
    this.api.equipes().subscribe({ next: (l) => { this.liste.set(l); this.charge.set(true); }, error: () => this.charge.set(true) });
  }
}
