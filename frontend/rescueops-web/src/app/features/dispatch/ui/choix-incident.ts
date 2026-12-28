import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { EmergencyApi } from '../../../core/api/emergency.api';
import { Incident, LIBELLES_PRIORITE } from '../../../core/api/emergency.models';

/** Choix de l'incident parmi ceux auxquels ms-dispatch accepte d'affecter une ressource : validés ou en cours. */
@Component({
  selector: 'app-choix-incident',
  imports: [ReactiveFormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    /* Une adresse longue ne doit pas élargir le formulaire. */
    :host { display: block; min-width: 0; }
    .field { grid-template-columns: minmax(0, 1fr); }
    .aide { font-size: 11.5px; color: var(--text-3); }
    .erreur-txt { font-size: 11.5px; color: var(--danger); font-weight: 500; }
    a { text-decoration: underline; }
  `,
  template: `
    <div class="field">
      <label for="incident">Incident</label>
      <select id="incident" class="select" [formControl]="controle()" (change)="signaler($any($event.target).value)">
        <option value="">Choisir un incident validé</option>
        @for (i of incidents(); track i.id) {
          <option [value]="i.id">{{ libelle(i) }}</option>
        }
      </select>
      @if (enErreur()) {
        <span class="erreur-txt">La liste des incidents n'a pas pu être chargée. Rechargez la page.</span>
      } @else if (incidents()?.length === 0) {
        <span class="erreur-txt">Aucun incident validé. <a routerLink="/urgences/incidents">Validez-en un dans Urgences</a>.</span>
      } @else if (invalide()) {
        <span class="erreur-txt">Choisissez un incident.</span>
      } @else {
        <span class="aide">Votre incident n'est pas dans la liste ? <a routerLink="/urgences/incidents">Validez-le d'abord dans Urgences</a>.</span>
      }
    </div>
  `,
})
export class ChoixIncident {
  readonly controle = input.required<FormControl<string>>();
  /** Vrai si le formulaire a été envoyé sans incident : le parent le transmet, car un FormControl n'est pas un signal. */
  readonly invalide = input(false);
  readonly choisi = output<Incident | null>();

  protected readonly incidents = signal<Incident[] | null>(null);
  protected readonly enErreur = signal(false);

  constructor() {
    const api = inject(EmergencyApi);
    forkJoin([api.lister('VALIDE', null, '', 0, 100), api.lister('EN_COURS', null, '', 0, 100)])
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: ([valides, enCours]) => this.incidents.set([...valides.content, ...enCours.content]),
        error: () => this.enErreur.set(true),
      });
  }

  protected signaler(id: string): void {
    this.choisi.emit(this.incidents()?.find((i) => i.id === id) ?? null);
  }

  protected libelle(i: Incident): string {
    const priorite = i.priorite ? `priorité ${LIBELLES_PRIORITE[i.priorite].toLowerCase()}` : null;
    return [i.titre || 'Sans titre', priorite, i.adresse].filter(Boolean).join(' · ');
  }
}
