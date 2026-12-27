import { DatePipe } from '@angular/common';
import { Dialog } from '@angular/cdk/dialog';
import { Overlay } from '@angular/cdk/overlay';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { toSignal } from '@angular/core/rxjs-interop';
import { EMPTY, finalize, startWith, switchMap, take } from 'rxjs';
import { Confirm } from '../../../core/ui/confirm';
import { ToastService } from '../../../core/ui/toast.service';
import { TrainingApi } from '../api/training.api';
import { FormationResponse, StatutFormation, TrainingPageResponse } from '../data/training.models';
import { FormationCreateForm } from './formation-create-form';
import { FormationGestionDrawer } from './formation-gestion-drawer';

const PAGE_SIZE = 12;
type FiltreStatut = StatutFormation | 'TOUTES';
const FILTRES: readonly { id: FiltreStatut; label: string }[] = [
  { id: 'TOUTES', label: 'Toutes' }, { id: 'PUBLIEE', label: 'Publiées' },
  { id: 'BROUILLON', label: 'Brouillons' }, { id: 'ARCHIVEE', label: 'Archivées' },
];

@Component({
  selector: 'app-training-gestion-page',
  imports: [DatePipe, ReactiveFormsModule, FormationCreateForm],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './gestion-page.html',
  styleUrl: './gestion-page.scss',
})
export class GestionPage {
  private readonly api = inject(TrainingApi);
  private readonly dialog = inject(Dialog);
  private readonly overlay = inject(Overlay);
  private readonly confirm = inject(Confirm);
  private readonly toast = inject(ToastService);
  protected readonly pageData = signal<TrainingPageResponse<FormationResponse> | null>(null);
  protected readonly chargement = signal(true);
  protected readonly erreurChargement = signal(false);
  protected readonly formulaireOuvert = signal(false);
  protected readonly publicationEnCours = signal<ReadonlySet<string>>(new Set());
  protected readonly erreurPublication = signal(false);
  protected readonly recherche = new FormControl('', { nonNullable: true });
  protected readonly statutChoisi = new FormControl<FiltreStatut>('TOUTES', { nonNullable: true });
  private readonly rechercheValeur = toSignal(this.recherche.valueChanges.pipe(startWith(this.recherche.value)), { initialValue: '' });
  private readonly statutValeur = toSignal(this.statutChoisi.valueChanges.pipe(startWith(this.statutChoisi.value)), { initialValue: 'TOUTES' as FiltreStatut });
  protected readonly filtres = FILTRES;
  protected readonly formations = computed(() => this.pageData()?.content ?? []);
  protected readonly aDesPages = computed(() => (this.pageData()?.totalPages ?? 0) > 0);
  protected readonly resultats = computed(() => {
    const terme = normaliser(this.rechercheValeur().trim());
    const statut = this.statutValeur();
    return this.formations().filter((formation) => {
      const correspondTerme = !terme || normaliser(`${formation.titre ?? ''} ${formation.prerequis}`).includes(terme);
      return correspondTerme && (statut === 'TOUTES' || formation.statut === statut);
    });
  });
  protected readonly indicateurs = computed(() => {
    const page = this.pageData();
    return [
      { titre: 'Périmètre', valeur: page?.totalElements ?? '—', detail: 'formations au total' },
      { titre: 'Résultats', valeur: page?.content.length ?? '—', detail: 'éléments chargés' },
      { titre: 'Page', valeur: page?.totalPages ? page.page + 1 : '—', detail: 'page chargée' },
      { titre: 'Pagination', valeur: page?.totalPages ?? '—', detail: 'pages disponibles' },
    ];
  });

  constructor() { this.charger(0); }

  protected charger(page: number): void {
    this.chargement.set(true);
    this.erreurChargement.set(false);
    this.api.formationsGestion(page, PAGE_SIZE).subscribe({
      next: (response) => { this.pageData.set(response); this.chargement.set(false); },
      error: () => { this.chargement.set(false); this.erreurChargement.set(true); },
    });
  }

  protected pagePrecedente(): void {
    const page = this.pageData();
    if (page && !page.first) this.charger(Math.max(0, page.page - 1));
  }

  protected pageSuivante(): void {
    const page = this.pageData();
    if (page && !page.last) this.charger(page.page + 1);
  }

  protected changerFiltre(statut: FiltreStatut): void { this.statutChoisi.setValue(statut); }
  protected basculerFormulaire(): void { this.formulaireOuvert.update((value) => !value); }

  protected ouvrirGestion(formation: FormationResponse): void {
    this.dialog.open<void, { formation: FormationResponse }, FormationGestionDrawer>(FormationGestionDrawer, {
      data: { formation },
      ariaLabelledBy: 'training-drawer-title',
      panelClass: 'training-drawer-panel',
      width: 'min(620px, 100vw)', maxWidth: '100vw', height: '100vh', maxHeight: '100vh',
      positionStrategy: this.overlay.position().global().right('0').top('0'),
      autoFocus: 'first-tabbable', restoreFocus: true, backdropClass: 'dlg-fond',
    });
  }

  protected publier(formation: FormationResponse): void {
    if (formation.statut !== 'BROUILLON' || this.publicationEnCours().has(formation.id)) return;
    this.publicationEnCours.update((current) => new Set(current).add(formation.id));
    this.erreurPublication.set(false);
    this.confirm.demander({
      titre: 'Publier cette formation ?',
      texte: 'Elle deviendra visible dans le catalogue. Aucune évaluation QCM obligatoire n’est imposée ici.',
      action: 'Publier',
    }).pipe(
      take(1),
      switchMap((confirmation) => confirmation === null ? EMPTY : this.api.publierFormation(formation.id)),
      finalize(() => this.publicationEnCours.update((current) => {
        const copy = new Set(current); copy.delete(formation.id); return copy;
      })),
    ).subscribe({
      next: () => { this.toast.ok('Formation publiée.'); this.charger(this.pageData()?.page ?? 0); },
      error: () => this.erreurPublication.set(true),
    });
  }

  protected apresCreation(): void {
    this.formulaireOuvert.set(false);
    this.recherche.setValue('');
    this.statutChoisi.setValue('TOUTES');
    this.charger(0);
  }

  protected titre(formation: FormationResponse): string { return formation.titre?.trim() || 'Formation sans titre'; }
  protected enPublication(id: string): boolean { return this.publicationEnCours().has(id); }
}

function normaliser(texte: string): string {
  return texte.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('fr');
}
