import {
  afterNextRender, ChangeDetectionStrategy, Component, ElementRef, inject, Injector, input, OnInit, output, signal,
} from '@angular/core';
import { AbstractControl, FormArray, FormControl, FormGroup, ReactiveFormsModule, ValidatorFn, Validators } from '@angular/forms';
import {
  SimulationActionRequest, SimulationScenarioGestionResponse, SimulationScenarioRequest, SimulationSituationRequest,
} from '../data/training.models';

const nonBlanc: ValidatorFn = champ => champ.value?.trim() ? null : { vide: true };
const entier: ValidatorFn = champ => champ.value == null || Number.isInteger(champ.value) ? null : { entier: true };

function texte(maximum: number, valeur = '') {
  return new FormControl(valeur, { nonNullable: true, validators: [nonBlanc, Validators.maxLength(maximum)] });
}

function points(minimum: number, valeur?: number) {
  return new FormControl(valeur ?? null, [Validators.required, entier, Validators.min(minimum), Validators.max(100)]);
}

function nouvelleAction(action?: SimulationActionRequest) {
  return new FormGroup({
    libelle: texte(500, action?.libelle),
    feedback: texte(1000, action?.feedback),
    points: points(0, action?.points),
  });
}

function nouvelleSituation(situation?: SimulationSituationRequest) {
  const pointsMax = points(1, situation?.pointsMax);
  const actions = new FormArray((situation?.actions ?? []).map(nouvelleAction));
  return new FormGroup({
    titre: texte(150, situation?.titre),
    consigne: texte(2000, situation?.consigne),
    pointsMax, actions,
  }, {
    validators: () => actions.controls.some(a => depasse(a.controls.points, pointsMax)) ? { depassement: true } : null,
  });
}

function depasse(valeur: FormControl<number | null>, maximum: FormControl<number | null>): boolean {
  return valeur.value != null && maximum.value != null && valeur.value > maximum.value;
}

@Component({
  selector: 'app-scenario-editor',
  imports: [ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './scenario-editor.html',
  styleUrl: './scenario-editor.scss',
})
export class ScenarioEditor implements OnInit {
  readonly source = input<SimulationScenarioGestionResponse | null>(null);
  readonly desactive = input(false);
  readonly enregistrer = output<SimulationScenarioRequest>();
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  protected readonly invalide = signal(false);
  protected readonly depasse = depasse;
  protected readonly situations = new FormArray<ReturnType<typeof nouvelleSituation>>([]);
  protected readonly form = new FormGroup({
    titre: texte(150),
    description: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(1000)] }),
    niveau: new FormControl<number | null>(null, [entier, Validators.min(-2147483648), Validators.max(2147483647)]),
    situations: this.situations,
  });

  ngOnInit(): void {
    const source = this.source();
    if (!source) return;
    this.form.patchValue({ titre: source.titre, description: source.description ?? '', niveau: source.niveau });
    for (const situation of source.situations) this.situations.push(nouvelleSituation(situation));
  }

  protected erreur(champ: AbstractControl): boolean {
    return champ.invalid && champ.touched;
  }

  protected ajouterSituation(): void {
    this.situations.push(nouvelleSituation());
    this.cibler('#situation-' + (this.situations.length - 1));
  }

  protected ajouterAction(index: number): void {
    const actions = this.situations.at(index).controls.actions;
    actions.push(nouvelleAction());
    this.cibler('#action-' + index + '-' + (actions.length - 1));
  }

  protected retirer<T extends AbstractControl>(liste: FormArray<T>, index: number, cible: string): void {
    liste.removeAt(index);
    this.cibler(cible);
  }

  protected deplacer<T extends AbstractControl>(liste: FormArray<T>, index: number, vers: number, cible: string): void {
    if (vers < 0 || vers >= liste.length) return;
    const controle = liste.at(index) as T;
    liste.removeAt(index);
    liste.insert(vers, controle);
    this.cibler(cible + vers);
  }

  protected soumettre(): void {
    if (this.desactive()) return;
    this.form.markAllAsTouched();
    this.invalide.set(this.form.invalid);
    if (this.form.invalid) {
      this.cibler('[aria-invalid="true"]');
      return;
    }
    const { titre, description, niveau, situations } = this.form.getRawValue();
    this.enregistrer.emit({
      titre: titre.trim(), description: description.trim() || null, niveau,
      situations: situations.map(s => ({
        titre: s.titre.trim(), consigne: s.consigne.trim(), pointsMax: s.pointsMax!,
        actions: s.actions.map(a => ({ libelle: a.libelle.trim(), feedback: a.feedback.trim(), points: a.points! })),
      })),
    });
  }

  private cibler(selecteur: string): void {
    afterNextRender(() => this.element.nativeElement.querySelector<HTMLElement>(selecteur)?.focus(), { injector: this.injector });
  }
}
