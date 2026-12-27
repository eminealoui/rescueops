import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { RouterLink } from '@angular/router';
import { take } from 'rxjs';
import { Confirm } from '../../../core/ui/confirm';
import { ToastService } from '../../../core/ui/toast.service';
import { EvaluationApi } from '../api/evaluation.api';
import { EvaluationAnswerRequest, EvaluationAttemptResponse, EvaluationResponse } from '../data/training.models';
import { quizErrorMessage, quizPostResultUncertain } from './quiz-errors';

export interface QuizRunnerDialogData { evaluationId: string; }

@Component({
  selector: 'app-training-quiz-runner-dialog',
  imports: [DatePipe, DecimalPipe, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './quiz-runner-dialog.html',
  styleUrl: './quiz-runner-dialog.scss',
})
export class QuizRunnerDialog {
  private readonly data = inject<QuizRunnerDialogData>(DIALOG_DATA);
  private readonly dialogRef = inject<DialogRef<boolean>>(DialogRef);
  private readonly api = inject(EvaluationApi);
  private readonly confirm = inject(Confirm);
  private readonly toast = inject(ToastService);

  protected readonly evaluation = signal<EvaluationResponse | null>(null);
  protected readonly chargement = signal(true);
  protected readonly erreurChargement = signal<string | null>(null);
  protected readonly erreurSoumission = signal<string | null>(null);
  protected readonly reponseIncertaine = signal(false);
  protected readonly confirmationOuverte = signal(false);
  protected readonly soumissionEnCours = signal(false);
  protected readonly resultat = signal<EvaluationAttemptResponse | null>(null);
  protected readonly indexQuestion = signal(0);
  protected readonly choix = signal<Readonly<Record<string, string>>>({});

  protected readonly questions = computed(() => [...(this.evaluation()?.questions ?? [])].sort((a, b) => a.ordre - b.ordre));
  protected readonly questionCourante = computed(() => this.questions()[this.indexQuestion()] ?? null);
  protected readonly nombreRepondues = computed(() => Object.keys(this.choix()).length);
  protected readonly toutesRepondues = computed(() => this.questions().length > 0 && this.nombreRepondues() === this.questions().length);
  protected readonly verrouille = computed(() => this.confirmationOuverte() || this.soumissionEnCours() || this.resultat() !== null || this.reponseIncertaine());

  constructor() { this.charger(); }

  protected charger(): void {
    this.chargement.set(true);
    this.erreurChargement.set(null);
    this.api.detail(this.data.evaluationId).subscribe({
      next: (evaluation) => { this.evaluation.set(evaluation); this.chargement.set(false); },
      error: (error: unknown) => {
        this.erreurChargement.set(quizErrorMessage(error, 'Le QCM n’a pas pu être chargé.'));
        this.chargement.set(false);
      },
    });
  }

  protected choisir(questionId: string, optionId: string): void {
    if (this.verrouille() || !this.questions().some((question) => question.id === questionId)) return;
    this.choix.update((current) => ({ ...current, [questionId]: optionId }));
  }

  protected optionChoisie(questionId: string, optionId: string): boolean { return this.choix()[questionId] === optionId; }

  protected allerA(index: number): void {
    if (this.verrouille() || index < 0 || index >= this.questions().length) return;
    this.indexQuestion.set(index);
  }

  protected precedent(): void { this.allerA(this.indexQuestion() - 1); }
  protected suivant(): void { this.allerA(this.indexQuestion() + 1); }

  protected confirmerSoumission(): void {
    if (!this.toutesRepondues() || this.verrouille()) return;
    this.confirmationOuverte.set(true);
    this.confirm.demander({
      titre: 'Envoyer vos réponses ?',
      texte: 'Cette tentative sera enregistrée définitivement. Vérifiez vos choix avant de confirmer.',
      action: 'Soumettre le QCM',
    }).pipe(take(1)).subscribe({
      next: (confirmation) => {
        this.confirmationOuverte.set(false);
        if (confirmation !== null) this.envoyer();
      },
      error: () => this.confirmationOuverte.set(false),
    });
  }

  protected fermer(): void { this.dialogRef.close(this.resultat() !== null); }

  private envoyer(): void {
    const evaluation = this.evaluation();
    if (!evaluation || !this.toutesRepondues() || this.soumissionEnCours() || this.resultat() || this.reponseIncertaine()) return;
    const request: EvaluationAnswerRequest = {
      reponses: this.questions().map((question) => ({ questionId: question.id, optionId: this.choix()[question.id]! })),
    };

    this.soumissionEnCours.set(true);
    this.erreurSoumission.set(null);
    this.api.passer(evaluation.id, request).subscribe({
      next: (resultat) => {
        this.soumissionEnCours.set(false);
        this.resultat.set(resultat);
        this.toast.ok('Tentative enregistrée.');
      },
      error: (error: unknown) => {
        this.soumissionEnCours.set(false);
        this.erreurSoumission.set(quizErrorMessage(error, 'La soumission du QCM a échoué.'));
        if (quizPostResultUncertain(error)) this.reponseIncertaine.set(true);
      },
    });
  }
}
