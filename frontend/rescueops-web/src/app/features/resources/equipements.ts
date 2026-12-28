import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { switchMap } from 'rxjs';
import { Equipement, EtatEquipement, LIB_ETAT_EQUIPEMENT, LIB_TYPE_EQUIPEMENT, TypeEquipement } from '../../core/api/resource.models';
import { BaseEcran } from './base-ecran';
import { options } from './ressources.logic';
import { StatutRessource } from './ui';

/** BF-04 : matériel médical, en stock ou embarqué. */
@Component({
  selector: 'app-equipements',
  imports: [StatutRessource],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './ressources.scss',
  template: `
    <div class="entete">
      <div>
        <div class="eyebrow">Matériel</div>
        <h1 class="page-title"><em>Équipements</em> médicaux</h1>
        <p class="page-sub">Seul un équipement fonctionnel et embarqué rend une ambulance mobilisable.</p>
      </div>
      <button type="button" class="btn btn-primary" (click)="editer(null)">Nouvel équipement <span class="arr">→</span></button>
    </div>
    <div class="chips" role="group" aria-label="Filtrer par état">
      <button type="button" class="chip" [class.on]="filtre() === null" (click)="filtre.set(null)">Tous</button>
      @for (s of filtres; track s.valeur) {
        <button type="button" class="chip" [class.on]="filtre() === s.valeur" (click)="filtre.set($any(s.valeur))">{{ s.libelle }}</button>
      }
    </div>
    <div class="card tableau"><div class="scroll">
      <table class="table">
        <thead><tr><th>Équipement</th><th>Type</th><th>N° de série</th><th>État</th><th>Emplacement</th><th><span class="sr-only">Actions</span></th></tr></thead>
        <tbody>
          @for (e of visibles(); track e.id) {
            <tr>
              <td>{{ e.nom }}</td><td>{{ types[e.type] }}</td><td class="mono">{{ e.numeroSerie }}</td>
              <td><app-statut-ressource [statut]="e.etat" [libelle]="etats[e.etat]" /></td>
              <td>{{ e.ambulanceImmatriculation ?? 'En stock' }}</td>
              <td><div class="outils">
                <button type="button" class="btn btn-outline mini" (click)="editer(e)">Modifier</button>
                <button type="button" class="btn btn-outline mini danger" (click)="supprimer(e)">Supprimer</button>
              </div></td>
            </tr>
          } @empty { <tr><td colspan="6" class="vide">{{ charge() ? 'Aucun équipement.' : 'Chargement…' }}</td></tr> }
        </tbody>
      </table>
    </div></div>
  `,
})
export class Equipements extends BaseEcran {
  protected readonly types = LIB_TYPE_EQUIPEMENT;
  protected readonly etats = LIB_ETAT_EQUIPEMENT;
  protected readonly filtres = options(LIB_ETAT_EQUIPEMENT);
  protected readonly liste = signal<Equipement[]>([]);
  protected readonly charge = signal(false);
  protected readonly filtre = signal<EtatEquipement | null>(null);
  protected readonly visibles = computed(() => this.liste().filter((e) => !this.filtre() || e.etat === this.filtre()));

  constructor() {
    super();
    this.charger();
  }

  protected editer(e: Equipement | null): void {
    this.executer(
      this.api.ambulances().pipe(
        switchMap((ambulances) => this.saisir({
          titre: e ? `Modifier ${e.nom}` : 'Nouvel équipement',
          action: 'Enregistrer',
          champs: [
            { cle: 'nom', libelle: 'Nom', valeur: e?.nom, requis: true, max: 100 },
            { cle: 'type', libelle: 'Type', type: 'select', valeur: e?.type ?? 'DEFIBRILLATEUR', options: options(LIB_TYPE_EQUIPEMENT) },
            { cle: 'serie', libelle: 'Numéro de série', valeur: e?.numeroSerie, requis: true, max: 60 },
            { cle: 'etat', libelle: 'État', type: 'select', valeur: e?.etat ?? 'FONCTIONNEL', options: options(LIB_ETAT_EQUIPEMENT) },
            { cle: 'ambulance', libelle: 'Emplacement', type: 'select', valeur: e?.ambulanceId,
              options: [{ valeur: '', libelle: 'En stock' }, ...ambulances.map((a) => ({ valeur: a.id, libelle: a.immatriculation }))] },
          ],
        })),
        switchMap(({ valeurs: v }) => this.api.enregistrerEquipement(e?.id ?? null, {
          nom: v['nom']!, numeroSerie: v['serie']!, type: v['type'] as TypeEquipement, etat: v['etat'] as EtatEquipement, ambulanceId: v['ambulance'] || null,
        })),
      ),
      e ? 'Équipement modifié' : 'Équipement ajouté',
    );
  }

  protected supprimer(e: Equipement): void {
    this.confirmer(`Supprimer ${e.nom} ?`, `N° de série ${e.numeroSerie}. Cette suppression est définitive.`, 'Supprimer',
      () => this.api.supprimerEquipement(e.id), 'Équipement supprimé');
  }

  protected charger(): void {
    this.api.equipements().subscribe({ next: (l) => { this.liste.set(l); this.charge.set(true); }, error: () => this.charge.set(true) });
  }
}
