import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { DatePipe, DecimalPipe } from '@angular/common';
import { HttpContext, HttpErrorResponse } from '@angular/common/http';
import { afterNextRender, ChangeDetectionStrategy, Component, computed, ElementRef, inject, Injector, signal, viewChild } from '@angular/core';
import { catchError, map, of, throwError } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { ERREUR_GEREE } from '../../../core/http/error.interceptor';
import { SimulationApi } from '../api/simulation.api';
import {
  SimulationExecutionHistoriqueResponse as Execution, SimulationExecutionProgressResponse as Progression,
  SimulationScenarioResumeResponse as Resume, SimulationSituationApprenantResponse as Situation,
} from '../data/training.models';
import { progressionValide, situationApprenant, situationDeReprise } from './simulation-parcours';
import { EcritureSimulation, LectureSimulation } from './simulation-requetes';

export type ExecutionData =
  | { mode: 'demarrage'; scenario: Resume; formationTitre: string }
  | { mode: 'personnel' | 'gestion'; execution: Execution };

@Component({
  selector: 'app-execution-drawer',
  imports: [DatePipe, DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './execution-drawer.html',
  styleUrls: ['./simulation-drawer.scss', './execution-drawer.scss'],
})
export class ExecutionDrawer {
  private readonly api = inject(SimulationApi);
  private readonly auth = inject(AuthService);
  private readonly injector = inject(Injector);
  private readonly contenu = viewChild.required<ElementRef<HTMLElement>>('contenu');
  protected readonly ref = inject<DialogRef<'historique'>>(DialogRef);
  protected readonly data = inject<ExecutionData>(DIALOG_DATA);
  protected readonly personnel = this.data.mode !== 'gestion';
  protected readonly titre = this.data.mode === 'demarrage' ? this.data.scenario.titre : this.data.execution.scenarioTitre;
  protected readonly revisionId = this.data.mode === 'demarrage' ? this.data.scenario.id : this.data.execution.scenarioRevisionId;
  protected readonly autorise = computed(() => {
    if (this.data.mode === 'gestion') return this.auth.hasRole('ADMIN') || this.auth.hasRole('FORMATEUR');
    return this.auth.hasRole('APPRENANT') && (this.data.mode === 'demarrage'
      ? this.data.scenario.statut === 'PUBLIEE' : this.proprietaire(this.data.execution));
  });
  protected readonly historique = new LectureSimulation<Execution>();
  protected readonly reprise = new LectureSimulation<Situation | null>();
  protected readonly vue = signal<'presentation' | 'parcours' | 'historique'>(
    this.data.mode === 'demarrage' ? 'presentation' : 'historique');
  protected readonly situation = signal<Situation | null>(null);
  protected readonly choix = signal<string | null>(null);
  protected readonly progression = signal<Progression | null>(null);
  private readonly executionId = signal(this.data.mode === 'demarrage' ? null : this.data.execution.id);
  protected readonly parcoursLabel = computed(() => {
    const ordre = this.situation()?.ordre;
    return Number.isInteger(ordre) && ordre! > 0 ? 'Étape ' + ordre + ' · parcours adaptatif' : 'Parcours adaptatif';
  });
  protected readonly reponsesDejaEnregistrees = computed(() => {
    const execution = this.historique.valeur();
    return execution?.statut === 'EN_COURS' ? execution.reponses.length : 0;
  });
  readonly ecriture = new EcritureSimulation();

  constructor() {
    if (this.data.mode !== 'demarrage') this.consulter();
  }

  protected demarrer(): void {
    if (!this.autorise() || this.data.mode !== 'demarrage' || this.vue() !== 'presentation') return;
    this.ecriture.lancer({
      confirmation: {
        titre: 'Démarrer la simulation ?',
        texte: 'Une nouvelle tentative sera enregistrée dans votre historique. Chaque choix validé est définitif.',
        action: 'Démarrer',
      },
      envoyer: () => this.api.demarrer(this.revisionId),
      valide: retour => progressionValide(retour, this.revisionId),
      succes: retour => this.avancer(retour),
    });
  }

  protected repondre(): void {
    const executionId = this.executionId();
    const situation = this.situation();
    const actionId = this.choix();
    if (!this.autorise() || !this.personnel || this.vue() !== 'parcours' || !executionId
      || !situation || !actionId || !situation.actions.some(a => a.id === actionId)) return;
    this.ecriture.lancer({
      envoyer: () => this.api.repondre(executionId, { situationId: situation.id, actionId }),
      valide: retour => progressionValide(retour, this.revisionId, { executionId, situation }),
      succes: retour => this.avancer(retour),
    });
  }

  protected consulter(): void {
    const id = this.executionId();
    if (!id || !this.autorise() || this.ecriture.attente()) return;
    this.vue.set('historique');
    this.reprise.vider();
    this.situation.set(null);
    if (this.progression()?.statut !== 'TERMINEE') this.progression.set(null);
    this.choix.set(null);
    const contexte = new HttpContext().set(ERREUR_GEREE, true);
    this.historique.charger(this.api.execution(id, contexte).pipe(map(execution => {
      if (execution?.id !== id || execution.scenarioRevisionId !== this.revisionId
        || (this.personnel && !this.proprietaire(execution)) || !Array.isArray(execution.reponses)) {
        throw new Error('Exécution inattendue');
      }
      return execution;
    })), () => {
      this.ecriture.reinitialiser();
      this.recentrer();
    });
  }

  protected reprendre(): void {
    const execution = this.historique.valeur();
    if (!this.autorise() || !this.personnel || !execution || !this.proprietaire(execution)
      || this.vue() !== 'historique' || execution.statut !== 'EN_COURS' || this.reprise.attente()) return;
    this.reprise.charger(this.api.scenarioDeReprise(execution.id).pipe(
      map(revision => {
        const courante = situationDeReprise(execution, revision);
        if (!courante) throw new Error('Révision incompatible avec les réponses enregistrées');
        return courante;
      }),
      catchError((erreur: unknown) => {
        // La tentative a pu se terminer dans un autre onglet depuis l'ouverture du tiroir.
        if (erreur instanceof HttpErrorResponse && erreur.status === 409 && erreur.error?.code === 'EXECUTION_TERMINEE') {
          return of(null);
        }
        return throwError(() => erreur);
      }),
    ), courante => {
      if (!courante) {
        this.ecriture.actualiserALaFermeture = true;
        this.consulter();
        return;
      }
      this.situation.set(courante);
      this.vue.set('parcours');
      this.recentrer();
    });
  }

  private proprietaire(execution: Execution): boolean {
    return !!execution.apprenantUserId && execution.apprenantUserId === this.auth.utilisateur()?.sub;
  }

  private avancer(retour: Progression): void {
    this.executionId.set(retour.executionId);
    this.choix.set(null);
    this.historique.vider();
    this.progression.set(retour);
    if (retour.statut === 'TERMINEE') {
      this.situation.set(null);
      this.consulter();
      return;
    }
    this.situation.set(retour.situationCourante ? situationApprenant(retour.situationCourante) : null);
    this.vue.set('parcours');
    this.recentrer();
  }

  private recentrer(): void {
    afterNextRender(() => {
      const zone = this.contenu().nativeElement;
      zone.scrollTop = 0;
      (zone.querySelector<HTMLElement>('[data-etape]') ?? zone).focus({ preventScroll: true });
    }, { injector: this.injector });
  }
}
