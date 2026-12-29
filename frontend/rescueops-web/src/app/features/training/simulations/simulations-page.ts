import { Dialog } from '@angular/cdk/dialog';
import { Overlay } from '@angular/cdk/overlay';
import { DatePipe, DecimalPipe } from '@angular/common';
import { afterNextRender, ChangeDetectionStrategy, Component, computed, DestroyRef, ElementRef, inject, Injector, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { map, Observable, of, switchMap, take } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { SimulationApi } from '../api/simulation.api';
import { TrainingApi } from '../api/training.api';
import { formationParDefaut } from '../shared/libelles';
import { ActivatedRoute } from '@angular/router';
import {
  SimulationExecutionHistoriqueResponse as Execution, SimulationScenarioResumeResponse as Resume,
  StatutFormation, TrainingPageResponse as Page,
} from '../data/training.models';
import { TrainingPagination } from '../shared/training-pagination';
import { ExecutionData, ExecutionDrawer } from './execution-drawer';
import { ScenarioData, ScenarioDrawer } from './scenario-drawer';
import { LectureSimulation } from './simulation-requetes';

const TAILLE = 12;
interface FormationChoix { id: string; titre: string; statut?: StatutFormation }

@Component({
  selector: 'app-simulations-page',
  imports: [DatePipe, DecimalPipe, TrainingPagination],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './simulations-page.html',
  styleUrl: './simulations-page.scss',
})
export class SimulationsPage {
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly training = inject(TrainingApi);
  private readonly api = inject(SimulationApi);
  private readonly dialog = inject(Dialog);
  private readonly overlay = inject(Overlay);
  private readonly injector = inject(Injector);
  private readonly destruction = inject(DestroyRef);
  private readonly titreListe = viewChild<ElementRef<HTMLElement>>('titreListe');
  private readonly selecteur = viewChild<ElementRef<HTMLSelectElement>>('selecteur');
  protected readonly peutGerer = computed(() => this.auth.hasRole('FORMATEUR') || this.auth.hasRole('ADMIN'));
  protected readonly apprenant = computed(() => this.auth.hasRole('APPRENANT'));
  protected readonly gestion = signal(this.peutGerer());
  protected readonly resultats = signal(false);
  protected readonly formations = new LectureSimulation<Page<FormationChoix>>();
  protected readonly selection = signal<FormationChoix | null>(null);
  protected readonly scenarios = new LectureSimulation<Resume[]>();
  protected readonly executions = new LectureSimulation<Page<Execution>>();
  protected pageFormations = 0;
  protected pageExecutions = 0;

  protected readonly groupes = computed(() => {
    const groupes = new Map<string, Resume[]>();
    for (const s of this.scenarios.valeur() ?? []) {
      const groupe = groupes.get(s.scenarioKey) ?? [];
      groupe.push(s);
      groupes.set(s.scenarioKey, groupe);
    }
    return [...groupes.values()].map(revisions => revisions.sort((a, b) => b.revision - a.revision));
  });

  protected readonly indicateurs = computed(() => {
    const gestion = this.gestion();
    const scenarios = this.scenarios.valeur();
    const executions = this.executions.valeur();
    return [
      { titre: gestion ? 'Formations' : 'Inscriptions', valeur: this.formations.valeur()?.totalElements, detail: gestion ? 'dans votre périmètre' : 'toutes vos sessions' },
      { titre: gestion ? 'Scénarios' : 'Simulations', valeur: scenarios ? this.groupes().length : null, detail: 'formation sélectionnée' },
      gestion
        ? { titre: 'Brouillons', valeur: scenarios?.filter(s => s.statut === 'BROUILLON').length, detail: 'formation sélectionnée' }
        : { titre: 'En cours', valeur: executions?.content.filter(e => e.statut === 'EN_COURS').length, detail: 'page d’historique affichée' },
      { titre: gestion ? 'Exécutions' : 'Tentatives', valeur: executions?.totalElements, detail: gestion ? 'formation sélectionnée' : 'toutes vos formations' },
    ];
  });

  constructor() {
    this.chargerEspace();
    const executionId = this.route.snapshot.queryParamMap.get('executionId');
    if (executionId && this.apprenant()) this.ouvrirDepuisProgression(executionId);
  }

  protected changerMode(gestion: boolean): void {
    if (gestion === this.gestion() || !(gestion ? this.peutGerer() : this.apprenant())) return;
    this.gestion.set(gestion);
    this.resultats.set(false);
    this.chargerEspace();
  }

  protected chargerFormations(page: number, focus = false): void {
    if (page < 0 || !(this.gestion() ? this.peutGerer() : this.apprenant())) return;
    this.pageFormations = page;
    this.selection.set(null);
    this.scenarios.vider();
    if (this.gestion()) this.executions.vider();
    const source: Observable<Page<FormationChoix>> = this.gestion()
      ? this.training.formationsGestion(page, TAILLE).pipe(map(p => ({
          ...p, content: p.content.map(f => ({ id: f.id, titre: f.titre?.trim() || 'Formation sans titre', statut: f.statut })),
        })))
      : this.training.mesInscriptions(page, TAILLE).pipe(map(p => {
          const choix = new Map<string, FormationChoix>();
          for (const i of p.content) {
            if (!choix.has(i.formationId) || i.formationTitre?.trim()) {
              choix.set(i.formationId, { id: i.formationId, titre: i.formationTitre?.trim() || 'Formation sans titre' });
            }
          }
          return { ...p, content: [...choix.values()] };
        }));
    this.formations.charger(source, liste => {
      const formation = formationParDefaut(liste.content);
      if (formation) this.choisir(formation.id);
      if (focus) this.ciblerFormation();
    });
  }

  protected choisir(id: string): void {
    const formation = this.formations.valeur()?.content.find(f => f.id === id);
    if (!formation || this.selection()?.id === id) return;
    this.selection.set(formation);
    this.chargerScenarios();
    if (this.gestion()) this.chargerExecutions(0);
  }

  protected chargerScenarios(): void {
    const formation = this.selection();
    const gestion = this.gestion();
    if (!formation || !(gestion ? this.peutGerer() : this.apprenant())) return;
    // En mode apprenant multirôle, vérifier la publication; le backend choisit le DTO selon la propriété.
    const source = !gestion && this.peutGerer()
      ? this.training.formation(formation.id).pipe(switchMap(f =>
          f.id === formation.id && f.statut === 'PUBLIEE' ? this.api.pourFormation(formation.id) : of([])))
      : this.api.pourFormation(formation.id);
    this.scenarios.charger(source.pipe(map(liste =>
      liste.filter(s => s.formationId === formation.id && (gestion || s.statut === 'PUBLIEE')))));
  }

  protected chargerExecutions(page: number, focus = false): void {
    const gestion = this.gestion();
    const id = this.selection()?.id;
    if (page < 0 || (gestion ? !this.peutGerer() || !id : !this.apprenant())) return;
    this.pageExecutions = page;
    const source = gestion ? this.api.resultatsFormation(id!, page, TAILLE) : this.api.monHistorique(page, TAILLE);
    this.executions.charger(source.pipe(map(p => ({
      ...p, content: p.content.filter(e => gestion ? e.formationId === id : e.apprenantUserId === this.auth.utilisateur()?.sub),
    }))), () => { if (focus) this.ciblerListe(); });
  }

  protected ouvrirScenario(resume: Resume | null): void {
    const formation = this.selection();
    const liste = this.scenarios.valeur();
    if (!formation || !liste || (resume && !liste.includes(resume))) return;
    if (!this.gestion()) {
      if (this.apprenant() && resume?.statut === 'PUBLIEE') {
        this.ouvrirExecution({ mode: 'demarrage', scenario: resume, formationTitre: formation.titre });
      }
      return;
    }
    if (!this.peutGerer()) return;
    const ref = this.dialog.open<void, ScenarioData, ScenarioDrawer>(ScenarioDrawer, {
      ...this.optionsTiroir(),
      data: {
        formationId: formation.id, formationTitre: formation.titre, resume,
        brouillonExistant: liste.some(r => r.id !== resume?.id && r.scenarioKey === resume?.scenarioKey && r.statut === 'BROUILLON'),
      },
    });
    const ecriture = ref.componentInstance?.ecriture;
    ref.closed.pipe(takeUntilDestroyed(this.destruction)).subscribe(() => {
      if (ecriture?.actualiserALaFermeture) {
        this.chargerScenarios();
        if (resume) this.ciblerListe();
      }
    });
  }

  protected ouvrirResultat(execution: Execution): void {
    if (!this.executions.valeur()?.content.includes(execution)) return;
    this.ouvrirExecution({ mode: this.gestion() ? 'gestion' : 'personnel', execution });
  }

  private ouvrirExecution(data: ExecutionData): void {
    if (data.mode === 'gestion' ? !this.peutGerer() : !this.apprenant()) return;
    const ref = this.dialog.open<'historique', ExecutionData, ExecutionDrawer>(ExecutionDrawer, {
      ...this.optionsTiroir(), data,
    });
    const ecriture = ref.componentInstance?.ecriture;
    ref.closed.pipe(takeUntilDestroyed(this.destruction)).subscribe(cible => {
      if (cible === 'historique') {
        this.resultats.set(true);
        this.chargerExecutions(0, true);
      } else if (ecriture?.actualiserALaFermeture) {
        this.chargerExecutions(data.mode === 'demarrage' ? 0 : this.pageExecutions, this.resultats());
      }
    });
  }

  private chargerEspace(): void {
    this.executions.vider();
    this.chargerFormations(0);
    if (!this.gestion() && this.apprenant()) this.chargerExecutions(0);
  }

  private ouvrirDepuisProgression(executionId: string): void {
    const learnerId = this.auth.utilisateur()?.sub;
    if (!learnerId || !this.apprenant()) return;
    this.api.execution(executionId).pipe(take(1)).subscribe({
      next: (execution) => {
        if (execution.id !== executionId || execution.apprenantUserId !== learnerId || execution.statut !== 'EN_COURS') return;
        this.ouvrirExecution({ mode: 'personnel', execution });
      },
      // L’API et les notifications communes présentent déjà les erreurs d’accès et de réseau.
      error: () => undefined,
    });
  }

  private optionsTiroir() {
    return {
      ariaLabelledBy: 'simulation-drawer-title', panelClass: 'training-drawer-panel',
      width: 'min(740px, 100vw)', maxWidth: '100vw', height: '100dvh', maxHeight: '100dvh',
      positionStrategy: this.overlay.position().global().right('0').top('0'),
      autoFocus: 'first-tabbable' as const, restoreFocus: true, backdropClass: 'dlg-fond',
    };
  }

  private ciblerListe(): void {
    afterNextRender(() => this.titreListe()?.nativeElement.focus(), { injector: this.injector });
  }

  private ciblerFormation(): void {
    afterNextRender(() => this.selecteur()?.nativeElement.focus(), { injector: this.injector });
  }
}
