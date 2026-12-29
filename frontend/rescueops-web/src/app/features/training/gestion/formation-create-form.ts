import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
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
        <div><div class="eyebrow">{{ formation() ? 'Modification' : 'Nouvelle formation' }}</div><h3 id="create-title">{{ formation() ? 'Modifier la formation' : 'Créer un brouillon' }}</h3></div>
        <button type="button" class="btn btn-outline" (click)="annuler.emit()">Fermer</button>
      </div>
      @if (!formation()) { <p class="help">La formation reste un brouillon, visible de vous seul, jusqu’à sa publication.</p> }
      <div class="fields">
        <div class="field">
          <label for="training-title">Titre <span class="help-inline">nécessaire pour publier</span></label>
          <input id="training-title" class="input" type="text" maxlength="255" formControlName="titre" />
          @if (form.controls.titre.touched && form.controls.titre.hasError('maxlength')) { <small class="field-error">255 caractères maximum.</small> }
          @if (titreManquant()) { <small class="field-error">Une formation publiée doit garder un titre.</small> }
        </div>
        <div class="field">
          <label for="training-prerequisites">Prérequis</label>
          <textarea id="training-prerequisites" class="input" rows="3" maxlength="500" formControlName="prerequis" required></textarea>
          <small class="help-inline">Champ requis, 500 caractères maximum.</small>
          @if (form.controls.prerequis.touched && (form.controls.prerequis.hasError('nonBlanc') || form.controls.prerequis.hasError('required'))) { <small class="field-error">Saisissez un prérequis non vide.</small> }
          @if (form.controls.prerequis.touched && form.controls.prerequis.hasError('maxlength')) { <small class="field-error">500 caractères maximum.</small> }
        </div>
        <div class="field">
          <label for="training-required">Certification exigée <span class="help-inline">facultatif</span></label>
          <select id="training-required" class="input" formControlName="prerequisFormationId">
            <option [ngValue]="null">Aucune</option>
            @for (choix of prerequisPossibles(); track choix.id) { <option [ngValue]="choix.id">{{ choix.titre }}</option> }
          </select>
          <small class="help-inline">L’inscription demandera une certification valide de cette formation.</small>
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
      @if (erreur()) { <p class="error-message" role="alert">L’enregistrement a échoué. Vérifiez les informations puis réessayez.</p> }
      <div class="actions">
        <button class="btn btn-primary" type="submit" [disabled]="enCours()" [attr.aria-busy]="enCours()">
          {{ enCours() ? 'Enregistrement…' : formation() ? 'Enregistrer' : 'Créer le brouillon' }}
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
export class FormationCreateForm implements OnInit {
  /** Formation à modifier; absente pour une création. */
  readonly formation = input<FormationResponse | null>(null);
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
    prerequisFormationId: new FormControl<string | null>(null),
  });
  protected readonly titreManquant = signal(false);
  private readonly publiees = signal<{ id: string; titre: string }[]>([]);
  protected readonly prerequisPossibles = computed(() => {
    const formation = this.formation();
    const choix = this.publiees().filter((f) => f.id !== formation?.id);
    const actuel = formation?.prerequisFormationId;
    // Un prérequis archivé depuis reste affiché, sinon l'enregistrement semblerait le retirer.
    return actuel && !choix.some((f) => f.id === actuel)
      ? [{ id: actuel, titre: formation?.prerequisFormationTitre ?? 'Formation actuelle' }, ...choix] : choix;
  });

  ngOnInit(): void {
    const f = this.formation();
    if (f) {
      this.form.setValue({
        titre: f.titre, prerequis: f.prerequis, scenarioSimulation: f.scenarioSimulation,
        niveauSimulation: f.niveauSimulation, prerequisFormationId: f.prerequisFormationId ?? null,
      });
    }
    this.api.formationsPubliees().subscribe({
      next: (formations) => this.publiees.set(formations.map((x) => ({ id: x.id, titre: x.titre?.trim() || 'Formation sans titre' }))),
      error: () => {},
    });
  }

  protected soumettre(): void {
    this.form.markAllAsTouched();
    if (!this.form.valid || this.enCours()) return;
    const valeur = this.form.getRawValue();
    const formation = this.formation();
    this.titreManquant.set(formation?.statut === 'PUBLIEE' && !valeur.titre?.trim());
    if (this.titreManquant()) return;
    const request: FormationRequest = {
      titre: valeur.titre === '' ? null : valeur.titre,
      prerequis: valeur.prerequis.trim(),
      scenarioSimulation: valeur.scenarioSimulation === '' ? null : valeur.scenarioSimulation,
      niveauSimulation: valeur.niveauSimulation === null ? null : Number(valeur.niveauSimulation),
      prerequisFormationId: valeur.prerequisFormationId,
    };
    this.enCours.set(true);
    this.erreur.set(false);
    const requete = formation ? this.api.modifierFormation(formation.id, request) : this.api.creerFormation(request);
    requete.subscribe({
      next: (enregistree) => {
        this.enCours.set(false);
        this.toast.ok(formation ? 'Formation modifiée.' : 'Formation créée en brouillon.');
        this.created.emit(enregistree);
        if (!formation) this.form.reset({ titre: null, prerequis: '', scenarioSimulation: null, niveauSimulation: null, prerequisFormationId: null });
      },
      error: (error: unknown) => {
        this.enCours.set(false);
        this.erreur.set(true);
        if (error instanceof HttpErrorResponse) this.form.markAllAsTouched();
      },
    });
  }
}
