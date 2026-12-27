import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormControl, FormRecord, ReactiveFormsModule, Validators } from '@angular/forms';
import { Carte, PointCarte } from '../hospital/ui/carte';
import { tonStatut } from './ressources.logic';

/** Étiquette colorée d'un statut du module. */
@Component({
  selector: 'app-statut-ressource',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span [class]="'tag t-' + ton()">{{ libelle() }}</span>`,
  styles: `
    .t-ok { background: var(--ok-soft); color: var(--ok); }
    .t-warn { background: var(--warn-soft); color: var(--text); }
    .t-warn::before { background: var(--warn); }
    .t-danger { background: var(--danger-soft); color: var(--danger); }
    .t-neutre { background: var(--surface-2); color: var(--text-2); }
  `,
})
export class StatutRessource {
  readonly statut = input.required<Parameters<typeof tonStatut>[0]>();
  readonly libelle = input.required<string>();
  protected readonly ton = computed(() => tonStatut(this.statut()));
}

export interface Champ {
  cle: string;
  libelle: string;
  type?: 'text' | 'textarea' | 'select' | 'datetime-local';
  valeur?: string | null;
  requis?: boolean;
  max?: number;
  aide?: string;
  options?: { valeur: string; libelle: string }[];
}

export interface FormulaireData {
  titre: string;
  action: string;
  champs: Champ[];
  /** Si défini (null = pas encore placé) : une carte cliquable complète le formulaire. */
  position?: { lat: number; lon: number } | null;
}

export interface Saisie {
  valeurs: Record<string, string>;
  position: { lat: number; lon: number } | null;
}

/** Boîte de saisie décrite par une liste de champs : une seule implémentation pour tous les écrans du module. */
@Component({
  selector: 'app-formulaire-dialog',
  imports: [ReactiveFormsModule, Carte],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form class="dlg" role="dialog" aria-labelledby="f-titre" [formGroup]="form" (ngSubmit)="valider()" novalidate>
      <h2 id="f-titre">{{ data.titre }}</h2>
      @for (c of data.champs; track c.cle) {
        <div class="field">
          <label [for]="'f-' + c.cle">{{ c.libelle }}</label>
          @switch (c.type) {
            @case ('select') {
              <select [id]="'f-' + c.cle" class="select" [formControlName]="c.cle">
                @for (o of c.options; track o.valeur) { <option [value]="o.valeur">{{ o.libelle }}</option> }
              </select>
            }
            @case ('textarea') { <textarea [id]="'f-' + c.cle" class="textarea" rows="3" [formControlName]="c.cle"></textarea> }
            @default { <input [id]="'f-' + c.cle" class="input" [type]="c.type ?? 'text'" [formControlName]="c.cle" /> }
          }
          @if (c.aide) { <span class="aide">{{ c.aide }}</span> }
          @if (form.controls[c.cle]!.touched && form.controls[c.cle]!.invalid) {
            <span class="field-error">{{ form.controls[c.cle]!.hasError('maxlength') ? 'Au plus ' + c.max + ' caractères.' : 'Champ obligatoire.' }}</span>
          }
        </div>
      }
      @if (data.position !== undefined) {
        <div class="field">
          <span class="aide">Position sur la carte : cliquez pour la placer. Elle sert à calculer les distances du dispatching.</span>
          <app-carte class="carte" [points]="points()" [cliquable]="true" (clic)="position.set($event)" libelle="Position de l'ambulance" />
        </div>
      }
      <div class="actions">
        <button type="button" class="btn btn-outline" (click)="ref.close()">Annuler</button>
        <button type="submit" class="btn btn-primary">{{ data.action }}</button>
      </div>
    </form>
  `,
  styles: `
    .dlg { background: var(--surface); color: var(--text); border: 1px solid var(--line); border-radius: var(--radius); padding: 22px;
           box-shadow: var(--shadow-deep); width: min(500px, calc(100vw - 32px)); max-height: calc(100vh - 32px); overflow: auto; display: grid; gap: 12px; }
    h2 { font-size: 18px; font-weight: 600; }
    .aide { font-size: 12px; color: var(--text-2); }
    .carte { height: 200px; border-radius: var(--radius-sm); border: 1px solid var(--line); }
    .actions { display: flex; justify-content: flex-end; gap: 10px; }
  `,
})
export class FormulaireDialog {
  protected readonly data = inject<FormulaireData>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<Saisie>>(DialogRef);
  protected readonly form = new FormRecord<FormControl<string>>({});
  protected readonly position = signal(this.data.position ?? null);
  protected readonly points = computed<PointCarte[]>(() => {
    const p = this.position();
    return p ? [{ ...p, type: 'choix', libelle: 'Position' }] : [];
  });

  constructor() {
    for (const c of this.data.champs) {
      const regles = [...(c.requis ? [Validators.required, Validators.pattern(/\S/)] : []), ...(c.max ? [Validators.maxLength(c.max)] : [])];
      this.form.addControl(c.cle, new FormControl(c.valeur ?? '', { nonNullable: true, validators: regles }));
    }
  }

  protected valider(): void {
    if (this.form.invalid) return this.form.markAllAsTouched();
    const valeurs = Object.fromEntries(Object.entries(this.form.getRawValue()).map(([k, v]) => [k, v.trim()]));
    this.ref.close({ valeurs, position: this.position() });
  }
}
