import { DatePipe, DecimalPipe } from '@angular/common';
import {
  afterNextRender, ChangeDetectionStrategy, Component, computed, DestroyRef, ElementRef, inject, Injector, signal, viewChild,
} from '@angular/core';
import { Dialog } from '@angular/cdk/dialog';
import { Overlay } from '@angular/cdk/overlay';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { EvaluationApi } from '../api/evaluation.api';
import { TrainingApi } from '../api/training.api';
import {
  EvaluationGestionResponse, EvaluationResponse, EvaluationResultatResponse, FormationResponse, InscriptionHistoriqueResponse, TrainingPageResponse,
} from '../data/training.models';
import { Confirm } from '../../../core/ui/confirm';
import { ToastService } from '../../../core/ui/toast.service';
import { formationParDefaut, libelleStatut } from '../shared/libelles';
import { quizErrorMessage } from './quiz-errors';
import { EvaluationCreateForm } from './evaluation-create-form';
import { EvaluationDetailData, EvaluationDetailDrawer } from './evaluation-detail-drawer';
import { QuizRunnerDialog } from './quiz-runner-dialog';

const PAGE_SIZE = 12;
type ModeQuiz = 'gestion' | 'apprenant';

@Component({
  selector: 'app-training-quiz-page',
  imports: [DatePipe, DecimalPipe, RouterLink, EvaluationCreateForm],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './quiz-page.html',
  styleUrl: './quiz-page.scss',
})
export class QuizPage {
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly formationsApi = inject(TrainingApi);
  private readonly evaluationsApi = inject(EvaluationApi);
  private readonly dialog = inject(Dialog);
  private readonly overlay = inject(Overlay);
  private readonly injector = inject(Injector);
  private readonly confirm = inject(Confirm);
  private readonly toast = inject(ToastService);
  protected readonly libelleStatut = libelleStatut;
  protected readonly edition = signal<EvaluationGestionResponse | null>(null);
  protected readonly actionEnCours = signal<string | null>(null);
  private readonly titreResultats = viewChild<ElementRef<HTMLElement>>('titreResultats');
  private requeteResultats?: Subscription;
  private formationDemandee: string | null = this.route.snapshot.queryParamMap.get('formationId');

  protected readonly peutGerer = computed(() => this.auth.hasRole('FORMATEUR') || this.auth.hasRole('ADMIN'));
  protected readonly estApprenant = computed(() => this.auth.hasRole('APPRENANT'));
  protected readonly mode = signal<ModeQuiz>(this.auth.hasRole('FORMATEUR') || this.auth.hasRole('ADMIN') ? 'gestion' : 'apprenant');

  protected readonly formationsGestion = signal<TrainingPageResponse<FormationResponse> | null>(null);
  protected readonly chargementFormationsGestion = signal(false);
  protected readonly erreurFormationsGestion = signal<string | null>(null);
  protected readonly formationGestionId = signal<string | null>(null);
  protected readonly evaluationsGestion = signal<EvaluationResponse[] | null>(null);
  protected readonly chargementEvaluationsGestion = signal(false);
  protected readonly erreurEvaluationsGestion = signal<string | null>(null);
  protected readonly afficherCreation = signal(false);

  protected readonly inscriptions = signal<TrainingPageResponse<InscriptionHistoriqueResponse> | null>(null);
  protected readonly chargementInscriptions = signal(false);
  protected readonly erreurInscriptions = signal<string | null>(null);
  protected readonly formationApprenantId = signal<string | null>(null);
  protected readonly evaluationsApprenant = signal<EvaluationResponse[] | null>(null);
  protected readonly chargementEvaluationsApprenant = signal(false);
  protected readonly erreurEvaluationsApprenant = signal<string | null>(null);
  protected readonly evaluationApprenantId = signal<string | null>(null);

  protected readonly selectionResultats = signal<{ evaluation: EvaluationResponse; numero: number } | null>(null);
  protected readonly resultats = signal<TrainingPageResponse<EvaluationResultatResponse> | null>(null);
  protected readonly chargementResultats = signal(false);
  protected readonly erreurResultats = signal<string | null>(null);

  protected readonly formationsInscrites = computed(() => {
    const uniques = new Map<string, InscriptionHistoriqueResponse>();
    for (const inscription of this.inscriptions()?.content ?? []) {
      const precedente = uniques.get(inscription.formationId);
      if (!precedente || (!precedente.formationTitre?.trim() && inscription.formationTitre?.trim())) {
        uniques.set(inscription.formationId, inscription);
      }
    }
    return [...uniques.values()];
  });

  protected readonly formationChoisieGestion = computed(() =>
    this.formationsGestion()?.content.find((formation) => formation.id === this.formationGestionId()) ?? null,
  );
  protected readonly formationChoisieApprenant = computed(() =>
    this.formationsInscrites().find((inscription) => inscription.formationId === this.formationApprenantId()) ?? null,
  );
  protected readonly evaluationChoisie = computed(() => {
    if (this.mode() === 'gestion') return this.selectionResultats()?.evaluation ?? this.evaluationsGestion()?.[0] ?? null;
    return this.evaluationsApprenant()?.find((evaluation) => evaluation.id === this.evaluationApprenantId()) ?? null;
  });

  protected readonly indicateurs = computed(() => {
    const management = this.mode() === 'gestion';
    const totalFormations = management ? this.formationsGestion()?.totalElements : this.inscriptions()?.totalElements;
    const liste = management ? this.evaluationsGestion() : this.evaluationsApprenant();
    const evaluation = this.evaluationChoisie();
    return [
      { titre: management ? 'Formations' : 'Inscriptions', valeur: totalFormations ?? '—', detail: 'au total' },
      { titre: 'QCM', valeur: liste?.length ?? '—', detail: 'dans la formation sélectionnée' },
      { titre: 'Questions', valeur: evaluation?.questions.length ?? '—', detail: 'dans le QCM sélectionné' },
      { titre: 'Seuil', valeur: evaluation?.scoreMinimal === null || evaluation?.scoreMinimal === undefined ? '—' : `${evaluation.scoreMinimal} / 100`, detail: 'score minimal de réussite' },
    ];
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.requeteResultats?.unsubscribe());
    if (this.peutGerer()) this.chargerFormationsGestion(0);
    if (this.estApprenant()) this.chargerInscriptions(0);
  }

  protected changerMode(mode: ModeQuiz): void {
    if (mode === 'gestion' && !this.peutGerer()) return;
    if (mode === 'apprenant' && !this.estApprenant()) return;
    this.mode.set(mode);
  }

  protected chargerFormationsGestion(page: number): void {
    if (!this.peutGerer()) return;
    this.viderResultats();
    this.chargementFormationsGestion.set(true);
    this.erreurFormationsGestion.set(null);
    this.formationsApi.formationsGestion(page, PAGE_SIZE).subscribe({
      next: (response) => {
        this.formationsGestion.set(response);
        const selected = formationParDefaut(response.content) ?? null;
        this.formationGestionId.set(selected?.id ?? null);
        this.afficherCreation.set(false);
        this.chargementFormationsGestion.set(false);
        if (selected) this.chargerEvaluationsGestion(selected.id);
        else this.evaluationsGestion.set([]);
      },
      error: (error: unknown) => {
        this.chargementFormationsGestion.set(false);
        this.erreurFormationsGestion.set(quizErrorMessage(error, 'Les formations de gestion n’ont pas pu être chargées.'));
      },
    });
  }

  protected selectionnerFormationGestion(event: Event): void {
    const id = (event.target as HTMLSelectElement).value;
    this.selectionnerFormationGestionId(id);
  }

  protected selectionnerFormationGestionId(id: string): void {
    if (!id || !this.formationsGestion()?.content.some((formation) => formation.id === id)) return;
    this.formationGestionId.set(id);
    this.fermerCreation();
    this.chargerEvaluationsGestion(id);
  }

  protected pageGestionPrecedente(): void {
    const page = this.formationsGestion();
    if (page && !page.first) this.chargerFormationsGestion(Math.max(0, page.page - 1));
  }

  protected pageGestionSuivante(): void {
    const page = this.formationsGestion();
    if (page && !page.last) this.chargerFormationsGestion(page.page + 1);
  }

  protected chargerInscriptions(page: number): void {
    if (!this.estApprenant()) return;
    this.chargementInscriptions.set(true);
    this.erreurInscriptions.set(null);
    this.formationsApi.mesInscriptions(page, PAGE_SIZE).subscribe({
      next: (response) => {
        this.inscriptions.set(response);
        const uniques = this.uniqueFormations(response.content);
        const hadRequestedFormation = this.formationDemandee !== null;
        const requested = this.formationDemandee
          ? uniques.find((inscription) => inscription.formationId === this.formationDemandee) ?? null
          : null;
        if (this.formationDemandee && !requested && !response.last) {
          this.chargerInscriptions(page + 1);
          return;
        }
        const selected = requested ?? (hadRequestedFormation ? null : uniques[0] ?? null);
        this.formationDemandee = null;
        this.formationApprenantId.set(selected?.formationId ?? null);
        this.chargementInscriptions.set(false);
        if (selected) this.chargerEvaluationsApprenant(selected.formationId);
        else {
          this.evaluationsApprenant.set([]);
          this.evaluationApprenantId.set(null);
        }
      },
      error: (error: unknown) => {
        this.chargementInscriptions.set(false);
        this.erreurInscriptions.set(quizErrorMessage(error, 'Vos inscriptions n’ont pas pu être chargées.'));
      },
    });
  }

  protected selectionnerFormationApprenant(event: Event): void {
    const id = (event.target as HTMLSelectElement).value;
    this.selectionnerFormationApprenantId(id);
  }

  protected selectionnerFormationApprenantId(id: string): void {
    if (!id || !this.formationsInscrites().some((inscription) => inscription.formationId === id)) return;
    this.formationApprenantId.set(id);
    this.chargerEvaluationsApprenant(id);
  }

  protected pageInscriptionsPrecedente(): void {
    const page = this.inscriptions();
    if (page && !page.first) this.chargerInscriptions(Math.max(0, page.page - 1));
  }

  protected pageInscriptionsSuivante(): void {
    const page = this.inscriptions();
    if (page && !page.last) this.chargerInscriptions(page.page + 1);
  }

  protected ouvrirDetail(evaluation: EvaluationResponse): void {
    if (this.mode() !== 'gestion') { this.afficherDetail(evaluation); return; }
    this.evaluationsApi.gestion(evaluation.id).subscribe({
      next: (gestion) => this.afficherDetail({ ...evaluation, corrige: gestion.questions }),
      error: () => this.afficherDetail(evaluation),
    });
  }

  protected modifier(evaluation: EvaluationResponse): void {
    if (!this.peutGerer() || this.actionEnCours()) return;
    this.actionEnCours.set(evaluation.id);
    this.evaluationsApi.gestion(evaluation.id).subscribe({
      next: (gestion) => {
        this.actionEnCours.set(null);
        if (gestion.nombreTentatives > 0) {
          this.toast.info('Ce QCM a déjà été passé. Désactivez-le et créez-en un nouveau pour changer son contenu.');
          return;
        }
        this.afficherCreation.set(false);
        this.edition.set(gestion);
      },
      error: () => this.actionEnCours.set(null),
    });
  }

  protected changerActivation(evaluation: EvaluationResponse): void {
    if (!this.peutGerer() || this.actionEnCours()) return;
    const activer = evaluation.active === false;
    this.confirm.demander(activer
      ? { titre: 'Réactiver ce QCM ?', texte: 'Les apprenants inscrits pourront de nouveau le passer.', action: 'Réactiver' }
      : { titre: 'Désactiver ce QCM ?', texte: 'Les apprenants ne pourront plus le passer. Les résultats déjà obtenus sont conservés.', action: 'Désactiver' },
    ).subscribe((reponse) => {
      if (reponse === null) return;
      this.actionEnCours.set(evaluation.id);
      this.evaluationsApi.changerActivation(evaluation.id, activer).subscribe({
        next: () => {
          this.actionEnCours.set(null);
          this.toast.ok(activer ? 'QCM réactivé.' : 'QCM désactivé.');
          this.apresCreation();
        },
        error: () => this.actionEnCours.set(null),
      });
    });
  }

  protected peutPasser(evaluation: EvaluationResponse): boolean {
    return evaluation.questions.length > 0 && evaluation.tentativesRestantes !== 0;
  }

  protected libelleTentatives(evaluation: EvaluationResponse): string {
    if (evaluation.questions.length === 0) return 'Inscrivez-vous à une session ouverte pour passer ce QCM.';
    if (evaluation.tentativesMax == null || evaluation.tentativesRestantes == null) return 'Tentatives illimitées';
    return `${evaluation.tentativesRestantes} tentative(s) restante(s) sur ${evaluation.tentativesMax}`;
  }

  private afficherDetail(evaluation: EvaluationDetailData): void {
    this.dialog.open<void, EvaluationDetailData, EvaluationDetailDrawer>(EvaluationDetailDrawer, {
      data: evaluation,
      ariaLabelledBy: 'evaluation-drawer-title',
      panelClass: 'training-drawer-panel',
      width: 'min(620px, 100vw)', maxWidth: '100vw', height: '100vh', maxHeight: '100vh',
      positionStrategy: this.overlay.position().global().right('0').top('0'),
      autoFocus: 'first-tabbable', restoreFocus: true, backdropClass: 'dlg-fond',
    });
  }

  protected passer(evaluation: EvaluationResponse): void {
    if (!this.estApprenant()) return;
    const ref = this.dialog.open<boolean, { evaluationId: string }, QuizRunnerDialog>(QuizRunnerDialog, {
      data: { evaluationId: evaluation.id },
      ariaLabelledBy: 'runner-title',
      panelClass: 'training-drawer-panel',
      width: 'min(760px, 100vw)', maxWidth: '100vw', height: '100vh', maxHeight: '100vh',
      positionStrategy: this.overlay.position().global().right('0').top('0'),
      autoFocus: 'first-tabbable', restoreFocus: true, backdropClass: 'dlg-fond',
    });
    if (evaluation.tentativesMax != null) {
      ref?.closed.subscribe(() => {
        const formationId = this.formationApprenantId();
        if (formationId) this.chargerEvaluationsApprenant(formationId);
      });
    }
  }

  protected ouvrirResultats(evaluation: EvaluationResponse, numero: number): void {
    if (!this.peutGerer()) return;
    const selection = { evaluation, numero };
    this.selectionResultats.set(selection);
    this.resultats.set(null);
    this.chargerResultats(evaluation.id, 0);

    afterNextRender(() => {
      const titre = this.titreResultats()?.nativeElement;
      if (!titre || this.selectionResultats() !== selection) return;
      titre.focus({ preventScroll: true });
      titre.scrollIntoView?.({ block: 'start', behavior: 'instant' });
    }, { injector: this.injector });
  }

  protected chargerResultatsPage(page: number): void {
    const evaluation = this.selectionResultats()?.evaluation;
    if (evaluation) this.chargerResultats(evaluation.id, page);
  }

  protected resumeQcm(evaluation: EvaluationResponse): string {
    const nombre = evaluation.questions.length;
    const seuil = evaluation.scoreMinimal === null ? 'non renseigné' : `${evaluation.scoreMinimal} / 100`;
    return `${nombre} question${nombre === 1 ? '' : 's'} · seuil ${seuil}`;
  }

  protected fermerCreation(): void { this.afficherCreation.set(false); this.edition.set(null); }

  protected apresCreation(): void {
    this.edition.set(null);
    const formationId = this.formationGestionId();
    if (formationId) this.chargerEvaluationsGestion(formationId);
  }

  protected titreFormation(titre: string | null | undefined): string {
    return titre?.trim() || 'Formation sans titre';
  }

  protected basculerCreation(): void {
    this.edition.set(null);
    if (this.peutGerer() && this.formationChoisieGestion()) this.afficherCreation.update((value) => !value);
  }

  private chargerEvaluationsGestion(formationId: string): void {
    if (!this.peutGerer()) return;
    this.evaluationsGestion.set(null);
    this.chargementEvaluationsGestion.set(true);
    this.erreurEvaluationsGestion.set(null);
    this.viderResultats();
    this.evaluationsApi.pourFormation(formationId).subscribe({
      next: (evaluations) => {
        this.evaluationsGestion.set(evaluations);
        this.chargementEvaluationsGestion.set(false);
      },
      error: (error: unknown) => {
        this.chargementEvaluationsGestion.set(false);
        this.erreurEvaluationsGestion.set(quizErrorMessage(error, 'Les évaluations de cette formation n’ont pas pu être chargées.'));
      },
    });
  }

  private chargerEvaluationsApprenant(formationId: string): void {
    if (!this.estApprenant() || !this.inscriptions()?.content.some((inscription) => inscription.formationId === formationId)) return;
    this.evaluationsApprenant.set(null);
    this.evaluationApprenantId.set(null);
    this.chargementEvaluationsApprenant.set(true);
    this.erreurEvaluationsApprenant.set(null);
    this.evaluationsApi.pourFormation(formationId).subscribe({
      next: (evaluations) => {
        this.evaluationsApprenant.set(evaluations);
        this.evaluationApprenantId.set(evaluations[0]?.id ?? null);
        this.chargementEvaluationsApprenant.set(false);
      },
      error: (error: unknown) => {
        this.chargementEvaluationsApprenant.set(false);
        this.erreurEvaluationsApprenant.set(quizErrorMessage(error, 'Les évaluations ne sont pas disponibles pour cette formation.'));
      },
    });
  }

  private chargerResultats(evaluationId: string, page: number): void {
    this.requeteResultats?.unsubscribe();
    this.chargementResultats.set(true);
    this.erreurResultats.set(null);
    this.requeteResultats = this.evaluationsApi.resultats(evaluationId, page, PAGE_SIZE).subscribe({
      next: (response) => { this.resultats.set(response); this.chargementResultats.set(false); },
      error: (error: unknown) => {
        this.chargementResultats.set(false);
        this.erreurResultats.set(quizErrorMessage(error, 'Les résultats de cette évaluation n’ont pas pu être chargés.'));
      },
    });
  }

  private viderResultats(): void {
    this.requeteResultats?.unsubscribe();
    this.chargementResultats.set(false);
    this.selectionResultats.set(null);
    this.resultats.set(null);
    this.erreurResultats.set(null);
  }

  private uniqueFormations(inscriptions: InscriptionHistoriqueResponse[]): InscriptionHistoriqueResponse[] {
    const uniques = new Map<string, InscriptionHistoriqueResponse>();
    for (const inscription of inscriptions) {
      const precedente = uniques.get(inscription.formationId);
      if (!precedente || (!precedente.formationTitre?.trim() && inscription.formationTitre?.trim())) {
        uniques.set(inscription.formationId, inscription);
      }
    }
    return [...uniques.values()];
  }
}
