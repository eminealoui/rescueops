import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { AbstractControl, FormArray, FormControl, FormGroup, ReactiveFormsModule, ValidationErrors, ValidatorFn, Validators } from '@angular/forms';
import { EvaluationApi } from '../api/evaluation.api';
import { EvaluationCreateRequest, EvaluationOptionRequest, EvaluationResponse, FormationResponse } from '../data/training.models';
import { ToastService } from '../../../core/ui/toast.service';
import { quizErrorMessage } from './quiz-errors';

type OptionGroup = FormGroup<{ texte: FormControl<string>; correcte: FormControl<boolean> }>;
type QuestionGroup = FormGroup<{ enonce: FormControl<string>; options: FormArray<OptionGroup> }>;

const nonBlanc: ValidatorFn = (control: AbstractControl): ValidationErrors | null =>
  typeof control.value === 'string' && control.value.trim().length > 0 ? null : { nonBlanc: true };

const entier: ValidatorFn = (control: AbstractControl): ValidationErrors | null =>
  Number.isInteger(Number(control.value)) ? null : { entier: true };

const uneBonneReponse: ValidatorFn = (control: AbstractControl): ValidationErrors | null => {
  const options = control.get('options') as FormArray<OptionGroup> | null;
  return options?.controls.filter((option) => option.controls.correcte.value).length === 1
    ? null
    : { uneBonneReponse: true };
};

@Component({
  selector: 'app-training-evaluation-create-form',
  imports: [ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './evaluation-create-form.html',
  styleUrl: './evaluation-create-form.scss',
})
export class EvaluationCreateForm {
  readonly formation = input.required<FormationResponse>();
  readonly created = output<EvaluationResponse>();
  readonly annuler = output<void>();

  private readonly api = inject(EvaluationApi);
  private readonly toast = inject(ToastService);

  protected readonly enCours = signal(false);
  protected readonly erreur = signal<string | null>(null);
  protected readonly form = new FormGroup({
    scoreMinimal: new FormControl<number | null>(null, {
      validators: [Validators.required, Validators.min(0), Validators.max(100), entier],
    }),
    questions: new FormArray<QuestionGroup>([this.nouvelleQuestion()], { validators: [Validators.minLength(1)] }),
  });

  protected get questions(): FormArray<QuestionGroup> { return this.form.controls.questions; }

  protected options(question: QuestionGroup): FormArray<OptionGroup> { return question.controls.options; }

  protected ajouterQuestion(): void {
    if (this.enCours()) return;
    this.questions.push(this.nouvelleQuestion());
  }

  protected retirerQuestion(index: number): void {
    if (this.enCours() || this.questions.length <= 1) return;
    this.questions.removeAt(index);
  }

  protected ajouterOption(question: QuestionGroup): void {
    if (this.enCours()) return;
    this.options(question).push(this.nouvelleOption());
    question.updateValueAndValidity();
  }

  protected retirerOption(question: QuestionGroup, index: number): void {
    const options = this.options(question);
    if (this.enCours() || options.length <= 2) return;
    options.removeAt(index);
    question.updateValueAndValidity();
  }

  protected choisirBonneReponse(question: QuestionGroup, selectedIndex: number): void {
    this.options(question).controls.forEach((option, index) => {
      option.controls.correcte.setValue(index === selectedIndex, { emitEvent: false });
    });
    question.updateValueAndValidity();
  }

  protected soumettre(): void {
    this.form.markAllAsTouched();
    if (this.enCours() || this.form.invalid) return;

    const raw = this.form.getRawValue();
    const request: EvaluationCreateRequest = {
      scoreMinimal: Number(raw.scoreMinimal),
      questions: raw.questions.map((question) => ({
        enonce: question.enonce.trim(),
        options: question.options.map((option): EvaluationOptionRequest => ({ texte: option.texte.trim(), correcte: option.correcte })),
      })),
    };

    this.enCours.set(true);
    this.erreur.set(null);
    this.api.creer(this.formation().id, request).subscribe({
      next: (evaluation) => {
        this.enCours.set(false);
        this.toast.ok('Évaluation créée.');
        this.created.emit(evaluation);
        this.reinitialiser();
      },
      error: (error: unknown) => {
        this.enCours.set(false);
        this.erreur.set(quizErrorMessage(error, 'La création de l’évaluation a échoué.'));
      },
    });
  }

  private nouvelleQuestion(): QuestionGroup {
    return new FormGroup({
      enonce: new FormControl('', { nonNullable: true, validators: [Validators.required, nonBlanc, Validators.maxLength(1000)] }),
      options: new FormArray<OptionGroup>([this.nouvelleOption(), this.nouvelleOption()], { validators: [Validators.minLength(2)] }),
    }, { validators: [uneBonneReponse] });
  }

  private nouvelleOption(): OptionGroup {
    return new FormGroup({
      texte: new FormControl('', { nonNullable: true, validators: [Validators.required, nonBlanc, Validators.maxLength(500)] }),
      correcte: new FormControl(false, { nonNullable: true }),
    });
  }

  private reinitialiser(): void {
    this.form.controls.scoreMinimal.reset(null);
    this.questions.clear();
    this.questions.push(this.nouvelleQuestion());
    this.form.markAsPristine();
    this.form.markAsUntouched();
  }
}
