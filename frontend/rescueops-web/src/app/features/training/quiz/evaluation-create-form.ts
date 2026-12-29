import { ChangeDetectionStrategy, Component, OnInit, inject, input, output, signal } from '@angular/core';
import { AbstractControl, FormArray, FormControl, FormGroup, ReactiveFormsModule, ValidationErrors, ValidatorFn, Validators } from '@angular/forms';
import { Observable } from 'rxjs';
import { EvaluationApi } from '../api/evaluation.api';
import { EvaluationCreateRequest, EvaluationGestionResponse, EvaluationOptionRequest, EvaluationQuestionRequest, EvaluationResponse, FormationResponse } from '../data/training.models';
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
export class EvaluationCreateForm implements OnInit {
  readonly formation = input.required<FormationResponse>();
  /** QCM à modifier; absent pour une création. */
  readonly edition = input<EvaluationGestionResponse | null>(null);
  readonly created = output<EvaluationResponse | EvaluationGestionResponse>();
  readonly annuler = output<void>();

  private readonly api = inject(EvaluationApi);
  private readonly toast = inject(ToastService);

  protected readonly enCours = signal(false);
  protected readonly erreur = signal<string | null>(null);
  protected readonly form = new FormGroup({
    scoreMinimal: new FormControl<number | null>(null, {
      validators: [Validators.required, Validators.min(1), Validators.max(100), entier],
    }),
    tentativesMax: new FormControl<number | null>(null, { validators: [Validators.min(1), Validators.max(100), entier] }),
    questions: new FormArray<QuestionGroup>([this.nouvelleQuestion()], { validators: [Validators.minLength(1)] }),
  });

  ngOnInit(): void {
    const edition = this.edition();
    if (!edition) return;
    this.form.controls.scoreMinimal.setValue(edition.scoreMinimal);
    this.form.controls.tentativesMax.setValue(edition.tentativesMax);
    this.questions.clear();
    for (const question of edition.questions) this.questions.push(this.nouvelleQuestion(question));
  }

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
      tentativesMax: raw.tentativesMax ? Number(raw.tentativesMax) : null,
      questions: raw.questions.map((question) => ({
        enonce: question.enonce.trim(),
        options: question.options.map((option): EvaluationOptionRequest => ({ texte: option.texte.trim(), correcte: option.correcte })),
      })),
    };

    this.enCours.set(true);
    this.erreur.set(null);
    const edition = this.edition();
    const requete: Observable<EvaluationResponse | EvaluationGestionResponse> = edition
      ? this.api.modifier(edition.id, request) : this.api.creer(this.formation().id, request);
    requete.subscribe({
      next: (evaluation) => {
        this.enCours.set(false);
        this.toast.ok(edition ? 'QCM modifié.' : 'QCM créé.');
        this.created.emit(evaluation);
        if (!edition) this.reinitialiser();
      },
      error: (error: unknown) => {
        this.enCours.set(false);
        this.erreur.set(quizErrorMessage(error, 'L’enregistrement du QCM a échoué.'));
      },
    });
  }

  private nouvelleQuestion(source?: EvaluationQuestionRequest): QuestionGroup {
    return new FormGroup({
      enonce: new FormControl(source?.enonce ?? '', { nonNullable: true, validators: [Validators.required, nonBlanc, Validators.maxLength(1000)] }),
      options: new FormArray<OptionGroup>(
        source ? source.options.map((option) => this.nouvelleOption(option)) : [this.nouvelleOption(), this.nouvelleOption()], { validators: [Validators.minLength(2)] }),
    }, { validators: [uneBonneReponse] });
  }

  private nouvelleOption(source?: EvaluationOptionRequest): OptionGroup {
    return new FormGroup({
      texte: new FormControl(source?.texte ?? '', { nonNullable: true, validators: [Validators.required, nonBlanc, Validators.maxLength(500)] }),
      correcte: new FormControl(source?.correcte ?? false, { nonNullable: true }),
    });
  }

  private reinitialiser(): void {
    this.form.controls.scoreMinimal.reset(null);
    this.form.controls.tentativesMax.reset(null);
    this.questions.clear();
    this.questions.push(this.nouvelleQuestion());
    this.form.markAsPristine();
    this.form.markAsUntouched();
  }
}
