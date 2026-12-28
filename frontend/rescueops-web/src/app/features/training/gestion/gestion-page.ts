import { DatePipe } from '@angular/common';
import { Dialog } from '@angular/cdk/dialog';
import { Overlay } from '@angular/cdk/overlay';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { toSignal } from '@angular/core/rxjs-interop';
import { EMPTY, Observable, finalize, startWith, switchMap, take } from 'rxjs';
import { Confirm, ConfirmData } from '../../../core/ui/confirm';
import { ToastService } from '../../../core/ui/toast.service';
import { TrainingApi } from '../api/training.api';
import { FormationResponse, StatutFormation, TrainingPageResponse } from '../data/training.models';
import { libelleStatut } from '../shared/libelles';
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
  protected readonly libelleStatut = libelleStatut;
  protected readonly formulaireOuvert = signal(false);
  protected readonly formationEditee = signal<FormationResponse | null>(null);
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
      { titre: 'Formations', valeur: page?.totalElements ?? '—', detail: 'au total' },
      { titre: 'Publiées', valeur: this.compter('PUBLIEE'), detail: 'sur cette page' },
      { titre: 'Brouillons', valeur: this.compter('BROUILLON'), detail: 'sur cette page' },
      { titre: 'Archivées', valeur: this.compter('ARCHIVEE'), detail: 'sur cette page' },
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
  protected basculerFormulaire(): void { this.formationEditee.set(null); this.formulaireOuvert.update((value) => !value); }

  protected modifier(formation: FormationResponse): void {
    this.formulaireOuvert.set(false);
    this.formationEditee.set(formation);
  }

  protected apresModification(): void {
    this.formationEditee.set(null);
    this.charger(this.pageData()?.page ?? 0);
  }

  private compter(statut: StatutFormation): number | string {
    return this.pageData() ? this.formations().filter((formation) => formation.statut === statut).length : '—';
  }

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
    if (formation.statut === 'PUBLIEE') return;
    const reactivation = formation.statut === 'ARCHIVEE';
    this.changerStatut(formation, {
      titre: reactivation ? 'Réactiver cette formation ?' : 'Publier cette formation ?',
      texte: 'Elle sera visible dans le catalogue et les apprenants pourront s’y inscrire.',
      action: reactivation ? 'Réactiver' : 'Publier',
    }, () => this.api.publierFormation(formation.id), reactivation ? 'Formation réactivée.' : 'Formation publiée.');
  }

  protected archiver(formation: FormationResponse): void {
    if (formation.statut !== 'PUBLIEE') return;
    this.changerStatut(formation, {
      titre: 'Archiver cette formation ?',
      texte: 'Elle quittera le catalogue et ses inscrits ne pourront plus passer les évaluations. L’historique est conservé et vous pourrez la réactiver.',
      action: 'Archiver',
    }, () => this.api.archiverFormation(formation.id), 'Formation archivée.');
  }

  private changerStatut(formation: FormationResponse, question: ConfirmData,
                        requete: () => Observable<FormationResponse>, succes: string): void {
    if (this.publicationEnCours().has(formation.id)) return;
    this.publicationEnCours.update((current) => new Set(current).add(formation.id));
    this.erreurPublication.set(false);
    this.confirm.demander(question).pipe(
      take(1),
      switchMap((confirmation) => confirmation === null ? EMPTY : requete()),
      finalize(() => this.publicationEnCours.update((current) => {
        const copy = new Set(current); copy.delete(formation.id); return copy;
      })),
    ).subscribe({
      next: () => { this.toast.ok(succes); this.charger(this.pageData()?.page ?? 0); },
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
