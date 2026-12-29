import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Dialog } from '@angular/cdk/dialog';
import { Overlay } from '@angular/cdk/overlay';
import { toSignal } from '@angular/core/rxjs-interop';
import { startWith } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { FormationResponse } from '../data/training.models';
import { TrainingApi } from '../api/training.api';
import { FormationDetailDrawer } from './formation-detail-drawer';

@Component({
  selector: 'app-catalogue-page',
  imports: [DatePipe, ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './catalogue-page.html',
  styleUrl: './catalogue-page.scss',
})
export class CataloguePage {
  private readonly api = inject(TrainingApi);
  private readonly dialog = inject(Dialog);
  private readonly overlay = inject(Overlay);
  protected readonly auth = inject(AuthService);

  protected readonly formations = signal<FormationResponse[]>([]);
  protected readonly chargement = signal(true);
  protected readonly erreurChargement = signal(false);
  protected readonly recherche = new FormControl('', { nonNullable: true });
  protected readonly niveauChoisi = new FormControl('', { nonNullable: true });
  private readonly rechercheValeur = toSignal(this.recherche.valueChanges.pipe(startWith(this.recherche.value)), { initialValue: '' });
  private readonly niveauValeur = toSignal(this.niveauChoisi.valueChanges.pipe(startWith(this.niveauChoisi.value)), { initialValue: '' });

  protected readonly niveaux = computed(() =>
    [...new Set(this.formations().map((f) => f.niveauSimulation).filter((n): n is number => n !== null))].sort((a, b) => a - b),
  );

  protected readonly resultats = computed(() => {
    const terme = normaliser(this.rechercheValeur().trim());
    const niveau = this.niveauValeur() === '' ? null : Number(this.niveauValeur());
    return this.formations().filter((f) => {
      const correspondRecherche = !terme || normaliser(`${f.titre ?? ''} ${f.prerequis}`).includes(terme);
      const correspondNiveau = niveau === null || f.niveauSimulation === niveau;
      return correspondRecherche && correspondNiveau;
    });
  });

  protected readonly indicateurs = computed(() => {
    const formations = this.formations();
    return [
      { titre: 'Catalogue', valeur: this.chargement() ? '—' : formations.length, detail: 'formations publiées' },
      { titre: 'Préparation', valeur: this.chargement() ? '—' : formations.filter((f) => !!f.prerequis.trim()).length, detail: 'prérequis renseignés' },
      { titre: 'Simulation', valeur: this.chargement() ? '—' : formations.filter((f) => !!f.scenarioSimulation?.trim()).length, detail: 'scénarios décrits' },
      { titre: 'Niveaux', valeur: this.chargement() ? '—' : formations.filter((f) => f.niveauSimulation !== null).length, detail: 'niveaux renseignés' },
    ];
  });

  constructor() {
    this.charger();
  }

  protected charger(): void {
    this.chargement.set(true);
    this.erreurChargement.set(false);
    this.api.formationsPubliees().subscribe({
      next: (formations) => {
        this.formations.set(formations);
        this.chargement.set(false);
      },
      error: () => {
        this.erreurChargement.set(true);
        this.chargement.set(false);
      },
    });
  }

  protected ouvrir(formation: FormationResponse): void {
    this.dialog.open<boolean, { formation: FormationResponse }, FormationDetailDrawer>(FormationDetailDrawer, {
      data: { formation },
      ariaLabelledBy: 'training-drawer-title',
      panelClass: 'training-drawer-panel',
      width: 'min(560px, 100vw)',
      maxWidth: '100vw',
      height: '100vh',
      maxHeight: '100vh',
      positionStrategy: this.overlay.position().global().right('0').top('0'),
      autoFocus: 'first-tabbable',
      restoreFocus: true,
      backdropClass: 'dlg-fond',
    }).closed.subscribe((actualiser) => {
      if (actualiser) this.charger();
    });
  }

  protected nettoyerFiltres(): void {
    this.recherche.setValue('');
    this.niveauChoisi.setValue('');
  }

  protected titre(formation: FormationResponse): string {
    return formation.titre?.trim() || 'Formation sans titre';
  }
}

function normaliser(texte: string): string {
  return texte.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('fr');
}
