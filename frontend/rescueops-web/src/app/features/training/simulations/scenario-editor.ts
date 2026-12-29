import {
  afterNextRender, ChangeDetectionStrategy, Component, computed, DestroyRef, ElementRef, inject, Injector, input, OnInit,
  output, signal,
} from '@angular/core';
import { AbstractControl, FormArray, FormControl, FormGroup, ReactiveFormsModule, ValidatorFn, Validators } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  SimulationActionGestionResponse, SimulationActionRequest, SimulationScenarioGestionResponse, SimulationScenarioRequest,
  SimulationSituationGestionResponse, SimulationSituationRequest, SimulationTransitionType,
} from '../data/training.models';
import { obstacleParcours } from './simulation-parcours';

const nonBlanc: ValidatorFn = champ => champ.value?.trim() ? null : { vide: true };
const entier: ValidatorFn = champ => champ.value == null || Number.isInteger(champ.value) ? null : { entier: true };

function texte(maximum: number, valeur = '') {
  return new FormControl(valeur, { nonNullable: true, validators: [nonBlanc, Validators.maxLength(maximum)] });
}

function points(minimum: number, valeur?: number) {
  return new FormControl(valeur ?? null, [Validators.required, entier, Validators.min(minimum), Validators.max(100)]);
}

function nouvelleAction(
  action?: SimulationActionRequest | SimulationActionGestionResponse,
  cleCible: string | null = null,
) {
  return new FormGroup({
    libelle: texte(500, action?.libelle),
    feedback: texte(1000, action?.feedback),
    points: points(0, action?.points),
    transitionType: new FormControl<SimulationTransitionType>(action?.transitionType ?? 'SUIVANTE', { nonNullable: true }),
    situationCibleCle: new FormControl<string | null>(cleCible),
  });
}

function nouvelleSituation(
  situation?: SimulationSituationRequest | SimulationSituationGestionResponse,
  cle = '',
  cibles: readonly (string | null)[] = [],
) {
  const pointsMax = points(1, situation?.pointsMax);
  const actions = new FormArray((situation?.actions ?? []).map((action, index) => nouvelleAction(action, cibles[index] ?? null)));
  return new FormGroup({
    cle: new FormControl(cle, { nonNullable: true }),
    titre: texte(150, situation?.titre),
    consigne: texte(2000, situation?.consigne),
    pointsMax, actions,
  }, {
    validators: () => actions.controls.some(action => depasse(action.controls.points, pointsMax)) ? { depassement: true } : null,
  });
}

function depasse(valeur: FormControl<number | null>, maximum: FormControl<number | null>): boolean {
  return valeur.value != null && maximum.value != null && valeur.value > maximum.value;
}

type ActionForm = ReturnType<typeof nouvelleAction>;
type SituationForm = ReturnType<typeof nouvelleSituation>;

interface ActionApercue {
  cle: string;
  libelle: string;
  transition: SimulationTransitionType;
  destination: string;
  cibleCle: string | null;
  referenceInvalide: boolean;
}

interface SituationApercue {
  cle: string;
  ordre: number;
  titre: string;
  consigne: string;
  actions: ActionApercue[];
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
  private readonly destroyRef = inject(DestroyRef);
  private prochainCle = 0;
  protected readonly invalide = signal(false);
  protected readonly erreurTransition = signal(false);
  protected readonly formVersion = signal(0);
  protected readonly previewCle = signal<string | null>(null);
  protected readonly previewTermine = signal(false);
  protected readonly depasse = depasse;
  protected readonly situations = new FormArray<SituationForm>([]);
  protected readonly form = new FormGroup({
    titre: texte(150),
    description: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(1000)] }),
    niveau: new FormControl<number | null>(null, [entier, Validators.min(-2147483648), Validators.max(2147483647)]),
    situations: this.situations,
  });

  protected readonly graphe = computed<SituationApercue[]>(() => {
    this.formVersion();
    const entrees = this.situations.controls.map((situation, index) => ({
      cle: situation.controls.cle.value,
      ordre: index + 1,
      titre: situation.controls.titre.value.trim() || 'Situation ' + (index + 1),
      consigne: situation.controls.consigne.value,
      actions: situation.controls.actions.controls,
    }));
    const indexParCle = new Map(entrees.map((situation, index) => [situation.cle, index]));
    return entrees.map((situation, index) => ({
      cle: situation.cle,
      ordre: situation.ordre,
      titre: situation.titre,
      consigne: situation.consigne,
      actions: situation.actions.map((action, actionIndex) => {
        const transition = action.controls.transitionType.value;
        const cibleCle = action.controls.situationCibleCle.value;
        const indexCible = cibleCle == null ? undefined : indexParCle.get(cibleCle);
        const referenceInvalide = transition === 'SITUATION' && indexCible === undefined;
        const destination = transition === 'FIN' ? 'Fin du parcours'
          : transition === 'SUIVANTE' ? index + 1 < entrees.length
            ? 'Situation ' + (index + 2) + ' · ' + entrees[index + 1].titre : 'Fin du parcours'
            : indexCible === undefined ? 'Destination à choisir'
              : 'Situation ' + (indexCible + 1) + ' · ' + entrees[indexCible].titre;
        return {
          cle: situation.cle + '-action-' + actionIndex,
          libelle: action.controls.libelle.value.trim() || 'Action ' + (actionIndex + 1),
          transition, destination, cibleCle, referenceInvalide,
        };
      }),
    }));
  });

  protected readonly obstacle = computed(() => {
    const graph = this.graphe();
    if (!graph.length) return null;
    const cleOrdre = new Map(graph.map(situation => [situation.cle, situation.ordre]));
    return obstacleParcours(graph.map((situation, index) => {
      const source = this.situations.at(index);
      return {
        ordre: situation.ordre,
        pointsMax: source.controls.pointsMax.value ?? 0,
        actions: source.controls.actions.controls.map((action, actionIndex) => {
          const cleCible = action.controls.situationCibleCle.value;
          return {
            id: situation.cle + '-action-' + actionIndex,
            ordre: actionIndex + 1,
            libelle: action.controls.libelle.value,
            feedback: action.controls.feedback.value,
            points: action.controls.points.value ?? -1,
            transitionType: action.controls.transitionType.value,
            situationCibleOrdre: cleCible == null ? null : cleOrdre.get(cleCible) ?? 0,
          };
        }),
      };
    }));
  });

  protected readonly situationApercue = computed(() => {
    const graph = this.graphe();
    if (this.previewTermine()) return null;
    return graph.find(situation => situation.cle === this.previewCle()) ?? graph[0] ?? null;
  });

  constructor() {
    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.formVersion.update(value => value + 1);
      this.erreurTransition.set(false);
    });
  }

  ngOnInit(): void {
    const source = this.source();
    if (!source) return;
    this.form.patchValue({ titre: source.titre, description: source.description ?? '', niveau: source.niveau });
    const cibles = source.situations.map(() => this.nouvelleCle());
    source.situations.forEach((situation, index) => {
      const actionCibles = situation.actions.map(action => {
        const ordre = action.situationCibleOrdre;
        return ordre == null ? null : cibles[ordre - 1] ?? 'reference-invalide-' + ordre;
      });
      this.situations.push(nouvelleSituation(situation, cibles[index], actionCibles));
    });
    this.previewCle.set(cibles[0] ?? null);
    this.formVersion.update(value => value + 1);
  }

  protected erreur(champ: AbstractControl): boolean {
    return champ.invalid && champ.touched;
  }

  protected ajouterSituation(): void {
    this.situations.push(nouvelleSituation(undefined, this.nouvelleCle()));
    this.previewTermine.set(false);
    this.cibler('#situation-' + (this.situations.length - 1));
  }

  protected ajouterAction(index: number): void {
    const actions = this.situations.at(index).controls.actions;
    actions.push(nouvelleAction());
    this.cibler('#action-' + index + '-' + (actions.length - 1));
  }

  protected retirer<T extends AbstractControl>(liste: FormArray<T>, index: number, cible: string, situation = false): void {
    liste.removeAt(index);
    if (situation) this.previewTermine.set(false);
    this.cibler(cible);
  }

  protected deplacer<T extends AbstractControl>(liste: FormArray<T>, index: number, vers: number, cible: string, situation = false): void {
    if (vers < 0 || vers >= liste.length) return;
    const controle = liste.at(index) as T;
    liste.removeAt(index);
    liste.insert(vers, controle);
    if (situation) this.previewTermine.set(false);
    this.cibler(cible + vers);
  }

  protected transitionChange(action: ActionForm): void {
    if (action.controls.transitionType.value !== 'SITUATION') action.controls.situationCibleCle.setValue(null);
  }

  protected cibleInvalide(action: ActionForm): boolean {
    const cle = action.controls.situationCibleCle.value;
    return action.controls.transitionType.value === 'SITUATION'
      && (cle == null || !this.situations.controls.some(situation => situation.controls.cle.value === cle));
  }

  protected apercevoir(action: ActionApercue): void {
    if (action.transition === 'FIN') {
      this.previewCle.set(null);
      this.previewTermine.set(true);
    } else if (action.transition === 'SUIVANTE') {
      const actuelle = this.situationApercue();
      const suivante = actuelle ? this.graphe()[actuelle.ordre] : undefined;
      if (suivante) this.previewCle.set(suivante.cle);
      else { this.previewCle.set(null); this.previewTermine.set(true); }
    } else if (!action.referenceInvalide && action.cibleCle) {
      this.previewCle.set(action.cibleCle);
    }
  }

  protected recommencerApercu(): void {
    this.previewTermine.set(false);
    this.previewCle.set(this.graphe()[0]?.cle ?? null);
  }

  protected soumettre(): void {
    if (this.desactive()) return;
    this.form.markAllAsTouched();
    const cibleInvalide = this.situations.controls.some(situation =>
      situation.controls.actions.controls.some(action => this.cibleInvalide(action)
        || (action.controls.transitionType.value !== 'SITUATION' && action.controls.situationCibleCle.value != null)));
    this.erreurTransition.set(cibleInvalide);
    this.invalide.set(this.form.invalid || cibleInvalide);
    if (this.form.invalid || cibleInvalide) {
      this.cibler(cibleInvalide ? 'select[aria-invalid="true"]' : '[aria-invalid="true"]');
      return;
    }

    const { titre, description, niveau } = this.form.getRawValue();
    const ordreParCle = new Map(this.situations.controls.map((situation, index) => [situation.controls.cle.value, index + 1]));
    this.enregistrer.emit({
      titre: titre.trim(), description: description.trim() || null, niveau,
      situations: this.situations.controls.map(situation => ({
        titre: situation.controls.titre.value.trim(),
        consigne: situation.controls.consigne.value.trim(),
        pointsMax: situation.controls.pointsMax.value!,
        actions: situation.controls.actions.controls.map(action => {
          const transitionType = action.controls.transitionType.value;
          const cibleCle = action.controls.situationCibleCle.value;
          return {
            libelle: action.controls.libelle.value.trim(),
            feedback: action.controls.feedback.value.trim(),
            points: action.controls.points.value!,
            transitionType,
            situationCibleOrdre: transitionType === 'SITUATION' ? ordreParCle.get(cibleCle!)! : null,
          };
        }),
      })),
    });
  }

  private nouvelleCle(): string {
    return 'situation-local-' + (++this.prochainCle);
  }

  private cibler(selecteur: string): void {
    afterNextRender(() => this.element.nativeElement.querySelector<HTMLElement>(selecteur)?.focus(), { injector: this.injector });
  }
}
