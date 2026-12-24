import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormArray, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ResourceApi } from '../../core/api/resource.api';
import { Competence, Creneau, Equipe, EquipeRequest, FonctionMembre, LIB_COMPETENCE, LIB_FONCTION, Membre } from '../../core/api/resource.models';
import { options, versChampDate, versIso } from './ressources.logic';

const STYLES = `
  .dlg { background: var(--surface); color: var(--text); border: 1px solid var(--line); border-radius: var(--radius); padding: 22px;
         box-shadow: var(--shadow-deep); width: min(540px, calc(100vw - 32px)); max-height: calc(100vh - 32px); overflow: auto; display: grid; gap: 14px; }
  .dlg > *, .rang > * { min-width: 0; }
  h2 { font-size: 18px; font-weight: 600; }
  fieldset { border: 0; padding: 0; margin: 0; display: grid; gap: 8px; }
  legend { font-size: var(--fs-small); font-weight: 600; color: var(--text-2); padding: 0; margin-bottom: 6px; }
  .choix { display: flex; flex-wrap: wrap; gap: 6px 14px; }
  .choix label { display: inline-flex; gap: 6px; align-items: center; }
  .rang { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 150px) auto; gap: 8px; align-items: end; }
  .mini { padding: 6px 12px; font-size: 12px; justify-self: start; }
  .actions { display: flex; justify-content: flex-end; gap: 10px; }
  .garde { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 8px 0; border-bottom: 1px solid var(--line); }
  .vide { color: var(--text-3); }
  @media (max-width: 480px) { .rang { grid-template-columns: 1fr; } }
`;

/** Création ou modification d'une équipe : nom, compétences et membres. */
@Component({
  selector: 'app-equipe-dialog',
  imports: [ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: STYLES,
  template: `
    <form class="dlg" role="dialog" aria-labelledby="e-titre" [formGroup]="form" (ngSubmit)="valider()" novalidate>
      <h2 id="e-titre">{{ data ? 'Modifier ' + data.nom : 'Nouvelle équipe' }}</h2>
      <div class="field"><label for="e-nom">Nom</label><input id="e-nom" class="input" formControlName="nom" /></div>
      <fieldset>
        <legend>Compétences</legend>
        <div class="choix">
          @for (c of competences; track c.valeur) {
            <label><input type="checkbox" [checked]="choisies().includes($any(c.valeur))" (change)="basculer($any(c.valeur))" /> {{ c.libelle }}</label>
          }
        </div>
      </fieldset>
      <fieldset formArrayName="membres">
        <legend>Membres</legend>
        @for (m of form.controls.membres.controls; track m; let i = $index) {
          <div class="rang" [formGroupName]="i">
            <input class="input" formControlName="nom" [attr.aria-label]="'Nom du membre ' + (i + 1)" placeholder="Nom et prénom" />
            <select class="select" formControlName="fonction" [attr.aria-label]="'Fonction du membre ' + (i + 1)">
              @for (f of fonctions; track f.valeur) { <option [value]="f.valeur">{{ f.libelle }}</option> }
            </select>
            <button type="button" class="btn btn-outline mini" (click)="form.controls.membres.removeAt(i)">Retirer</button>
          </div>
        }
        @if (form.controls.membres.length < 10) {
          <button type="button" class="btn btn-outline mini" (click)="ajouter()">+ Membre</button>
        }
      </fieldset>
      <div class="field">
        <label for="e-chef">Identifiant Keycloak du chef (facultatif)</label>
        <input id="e-chef" class="input" formControlName="chefUserId" />
      </div>
      @if (form.invalid && form.touched) { <span class="field-error">Le nom de l'équipe et celui de chaque membre sont obligatoires (100 caractères au plus).</span> }
      <div class="actions">
        <button type="button" class="btn btn-outline" (click)="ref.close()">Annuler</button>
        <button type="submit" class="btn btn-primary">Enregistrer</button>
      </div>
    </form>
  `,
})
export class EquipeDialog {
  protected readonly data = inject<Equipe | null>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<EquipeRequest>>(DialogRef);
  protected readonly competences = options(LIB_COMPETENCE);
  protected readonly fonctions = options(LIB_FONCTION);
  protected readonly choisies = signal<Competence[]>(this.data?.competences ?? ['PREMIERS_SECOURS']);
  protected readonly form = new FormGroup({
    nom: new FormControl(this.data?.nom ?? '', { nonNullable: true, validators: [Validators.required, Validators.pattern(/\S/), Validators.maxLength(100)] }),
    chefUserId: new FormControl(this.data?.chefUserId ?? '', { nonNullable: true, validators: [Validators.maxLength(36)] }),
    membres: new FormArray((this.data?.membres ?? []).map(champsMembre)),
  });

  protected ajouter(): void {
    this.form.controls.membres.push(champsMembre({ nom: '', fonction: 'AMBULANCIER' }));
  }

  protected basculer(c: Competence): void {
    this.choisies.update((l) => (l.includes(c) ? l.filter((x) => x !== c) : [...l, c]));
  }

  protected valider(): void {
    if (this.form.invalid) return this.form.markAllAsTouched();
    const v = this.form.getRawValue();
    this.ref.close({ nom: v.nom.trim(), chefUserId: v.chefUserId.trim() || null, competences: this.choisies(), membres: v.membres });
  }
}

function champsMembre(m: Membre) {
  return new FormGroup({
    nom: new FormControl(m.nom, { nonNullable: true, validators: [Validators.required, Validators.pattern(/\S/), Validators.maxLength(100)] }),
    fonction: new FormControl<FonctionMembre>(m.fonction, { nonNullable: true }),
  });
}

/** Planning de garde d'une équipe : créneaux en cours et à venir. */
@Component({
  selector: 'app-planning-dialog',
  imports: [ReactiveFormsModule, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: STYLES,
  template: `
    <div class="dlg" role="dialog" aria-labelledby="p-titre">
      <h2 id="p-titre">Planning de {{ equipe.nom }}</h2>
      <div>
        @for (c of creneaux(); track c.id) {
          <div class="garde">
            <span class="mono">{{ c.debut | date: 'dd/MM/yyyy HH:mm' }} → {{ c.fin | date: 'dd/MM/yyyy HH:mm' }}</span>
            <button type="button" class="btn btn-outline mini" (click)="supprimer(c)">Supprimer</button>
          </div>
        } @empty { <p class="vide">Aucune garde prévue : l'équipe n'est pas mobilisable.</p> }
      </div>
      <form [formGroup]="form" (ngSubmit)="ajouter()" novalidate>
        <fieldset>
          <legend>Ajouter une garde (24 heures au plus)</legend>
          <div class="field"><label for="p-debut">Début</label><input id="p-debut" class="input" type="datetime-local" formControlName="debut" /></div>
          <div class="field"><label for="p-fin">Fin</label><input id="p-fin" class="input" type="datetime-local" formControlName="fin" /></div>
          @if (form.invalid) { <span class="field-error">Indiquez le début et la fin.</span> }
        </fieldset>
        <div class="actions">
          <button type="button" class="btn btn-outline" (click)="ref.close()">Fermer</button>
          <button type="submit" class="btn btn-primary" [disabled]="form.invalid">Ajouter</button>
        </div>
      </form>
    </div>
  `,
})
export class PlanningDialog {
  private readonly api = inject(ResourceApi);
  protected readonly equipe = inject<Equipe>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<void>>(DialogRef);
  protected readonly creneaux = signal<Creneau[]>([]);
  protected readonly form = new FormGroup({
    debut: new FormControl(versChampDate(new Date()), { nonNullable: true, validators: [Validators.required] }),
    fin: new FormControl(versChampDate(new Date(Date.now() + 12 * 3_600_000)), { nonNullable: true, validators: [Validators.required] }),
  });

  constructor() {
    this.charger();
  }

  protected ajouter(): void {
    const debut = versIso(this.form.value.debut ?? ''), fin = versIso(this.form.value.fin ?? '');
    if (debut && fin) this.api.ajouterCreneau(this.equipe.id, debut, fin).subscribe(() => this.charger());
  }

  protected supprimer(c: Creneau): void {
    this.api.supprimerCreneau(c.id).subscribe(() => this.charger());
  }

  private charger(): void {
    this.api.planning(this.equipe.id).subscribe((l) => this.creneaux.set(l));
  }
}
