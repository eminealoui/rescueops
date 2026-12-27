import { ChangeDetectionStrategy, Component, inject, output, signal } from '@angular/core';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, ValidationErrors, ValidatorFn, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { TrainingApi } from '../api/training.api';
import { FormationRequest, FormationResponse } from '../data/training.models';
import { ToastService } from '../../../core/ui/toast.service';

const nonBlanc: ValidatorFn = (control: AbstractControl): ValidationErrors | null =>
  typeof control.value === 'string' && control.value.trim().length > 0 ? null : { nonBlanc: true };

const entierOuVide: ValidatorFn = (control: AbstractControl): ValidationErrors | null => {
  if (control.value === null || control.value === '') return null;
  return Number.isInteger(Number(control.value)) ? null : { entier: true };
};

@Component({
  selector: 'app-training-formation-create-form',
  imports: [ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form class="card create-form" [formGroup]="form" (ngSubmit)="soumettre()" aria-labelledby="create-title" novalidate>
      <div class="form-head">
        <div><div class="eyebrow">Nouvelle formation</div><h3 id="create-title">Créer un brouillon</h3></div>
        <button type="button" class="btn btn-outline" (click)="annuler.emit()">Fermer</button>
      </div>
      <p class="help">Le backend crée cette formation au statut BROUILLON. La publication reste une action distincte.</p>
      <div class="fields">
        <div class="field">
          <label for="training-title">Titre <span class="help-inline">facultatif, 255 caractères maximum</span></label>
          <input id="training-title" class="input" type="text" maxlength="255" formControlName="titre" />
          @if (form.controls.titre.touched && form.controls.titre.hasError('maxlength')) { <small class="field-error">255 caractères maximum.</small> }
        </div>
        <div class="field">
          <label for="training-prerequisites">Prérequis</label>
          <textarea id="training-prerequisites" class="input" rows="3" maxlength="500" formControlName="prerequis" required></textarea>
          <small class="help-inline">Champ requis, 500 caractères maximum.</small>
          @if (form.controls.prerequis.touched && (form.controls.prerequis.hasError('nonBlanc') || form.controls.prerequis.hasError('required'))) { <small class="field-error">Saisissez un prérequis non vide.</small> }
          @if (form.controls.prerequis.touched && form.controls.prerequis.hasError('maxlength')) { <small class="field-error">500 caractères maximum.</small> }
        </div>
        <div class="field">
          <label for="training-scenario">Scénario de simulation <span class="help-inline">facultatif</span></label>
          <textarea id="training-scenario" class="input" rows="3" formControlName="scenarioSimulation"></textarea>
        </div>
        <div class="field">
          <label for="training-level">Niveau de simulation <span class="help-inline">facultatif</span></label>
          <input id="training-level" class="input" type="number" step="1" formControlName="niveauSimulation" />
          @if (form.controls.niveauSimulation.touched && form.controls.niveauSimulation.hasError('entier')) { <small class="field-error">Saisissez un nombre entier.</small> }
        </div>
      </div>
      @if (erreur()) { <p class="error-message" role="alert">La création a échoué. Le détail de l’API est présenté par les notifications communes.</p> }
      <div class="actions">
        <button class="btn btn-primary" type="submit" [disabled]="enCours()" [attr.aria-busy]="enCours()">
          {{ enCours() ? 'Création en cours…' : 'Créer le brouillon' }}
        </button>
      </div>
    </form>
  `,
  styles: `
    :host { display: block; }
    .create-form { display: grid; gap: 16px; }
    .form-head, .actions { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
    h3 { margin-top: 4px; font-size: 18px; font-weight: 500; }
    .help, .help-inline { color: var(--text-2); font-size: var(--fs-small); }
    .fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
    .field { display: grid; align-content: start; gap: 6px; min-width: 0; }
    label { font-size: 12px; font-weight: 600; }
    .help-inline { font-weight: 400; }
    textarea.input { resize: vertical; min-height: 82px; }
    .field-error, .error-message { color: var(--danger); font-size: 12px; }
    .actions { justify-content: flex-end; }
    .btn:disabled { opacity: 1; color: var(--text-2); background: var(--surface-2); border: 1px solid var(--line-2); cursor: not-allowed; box-shadow: none; transform: none; }
    @media (max-width: 600px) { .fields { grid-template-columns: minmax(0, 1fr); } .form-head { align-items: flex-start; } }
  `,
})
export class FormationCreateForm {
  readonly created = output<FormationResponse>();
  readonly annuler = output<void>();
  private readonly api = inject(TrainingApi);
  private readonly toast = inject(ToastService);
  protected readonly enCours = signal(false);
  protected readonly erreur = signal(false);
  protected readonly form = new FormGroup({
    titre: new FormControl<string | null>(null, { validators: [Validators.maxLength(255)] }),
    prerequis: new FormControl('', { nonNullable: true, validators: [Validators.required, nonBlanc, Validators.maxLength(500)] }),
    scenarioSimulation: new FormControl<string | null>(null),
    niveauSimulation: new FormControl<number | null>(null, { validators: [entierOuVide] }),
  });

  protected soumettre(): void {
    this.form.markAllAsTouched();
    if (!this.form.valid || this.enCours()) return;
    const valeur = this.form.getRawValue();
    const request: FormationRequest = {
      titre: valeur.titre === '' ? null : valeur.titre,
      prerequis: valeur.prerequis.trim(),
      scenarioSimulation: valeur.scenarioSimulation === '' ? null : valeur.scenarioSimulation,
      niveauSimulation: valeur.niveauSimulation === null ? null : Number(valeur.niveauSimulation),
    };
    this.enCours.set(true);
    this.erreur.set(false);
    this.api.creerFormation(request).subscribe({
      next: (formation) => {
        this.enCours.set(false);
        this.toast.ok('Formation créée en brouillon.');
        this.created.emit(formation);
        this.form.reset({ titre: null, prerequis: '', scenarioSimulation: null, niveauSimulation: null });
      },
      error: (error: unknown) => {
        this.enCours.set(false);
        this.erreur.set(true);
        if (error instanceof HttpErrorResponse) this.form.markAllAsTouched();
      },
    });
  }
}
