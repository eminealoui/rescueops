
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';

import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';

import {
  ActivatedRoute,
  RouterLink,
} from '@angular/router';

import {
  finalize,
  timer,
  Subscription,
} from 'rxjs';

import {
  takeUntilDestroyed
} from '@angular/core/rxjs-interop';

import { EmergencyApi } from '../../core/api/emergency.api';
import { ToastService } from '../../core/ui/toast.service';

import {
  Incident,
  LIBELLES_STATUT,
  LIBELLES_TYPE,
  LIBELLES_PRIORITE,
  LIBELLES_GRAVITE,
} from '../../core/api/emergency.models';

import { Qualification } from './qualification';
import { Doublons } from './doublons';
import { Historique } from './historique';
import { CarteIncident } from './ui/carte-incident';

@Component({
  selector: 'app-incident-detail',

  imports: [
    DatePipe,
    RouterLink,
    FormsModule,
    Qualification,
    Doublons,
    Historique,
    CarteIncident,
  ],

  changeDetection: ChangeDetectionStrategy.OnPush,

  template: `

    <div class="navigation">

      <a
        routerLink="/urgences/incidents"
        class="btn btn-outline">

        Retour aux incidents

      </a>

      <button
        type="button"
        class="btn btn-outline"
        [disabled]="
          chargement() ||
          rejetEnCours() ||
          clotureEnCours() ||
          incident()?.statut === 'SIGNALE'
        "
        (click)="charger()">

        Actualiser

      </button>

    </div>

    @if (incident(); as i) {

      <div class="eyebrow titre">
        Module 01 — Fiche incident
      </div>

      <div class="entete">

        <h1 class="page-title">
          {{ i.titre || 'Incident sans titre' }}
        </h1>

        <span
          class="statut"
          [attr.data-statut]="i.statut">

          {{ statuts[i.statut] }}

        </span>

      </div>

      <p class="mono aide">
        {{ i.id }}
      </p>

      @if (i.statut === 'VALIDE') {

        <div class="attente-affectation">

          <strong>
            En attente d'affectation
          </strong>

          <p>
            Cet incident a été validé.
            Son statut sera actualisé automatiquement
            après confirmation de l'affectation.
          </p>

          <small>
            Actualisation automatique toutes les 10 secondes.
          </small>

        </div>

      }

      <div class="grille">

        <!-- Informations générales -->

        <section class="card informations">

          <div class="eyebrow">
            01 — Signalement
          </div>

          <h2>Informations générales</h2>

          <div class="information">

            <small>Description</small>

            <p>{{ i.description }}</p>

          </div>

          <div class="information">

            <small>Type d'urgence</small>

            <strong>

              {{ i.type
                ? types[i.type]
                : 'Non classé' }}

            </strong>

          </div>

          <div class="information">

            <small>Adresse</small>

            <strong>

              {{ i.adresse || 'Non renseignée' }}

            </strong>

          </div>

          <div class="coordonnees">

            <div class="information">

              <small>Latitude</small>

              <span class="mono">

                {{ i.latitude ?? '—' }}

              </span>

            </div>

            <div class="information">

              <small>Longitude</small>

              <span class="mono">

                {{ i.longitude ?? '—' }}

              </span>

            </div>

          </div>

          <div class="information">

            <small>Nombre de victimes</small>

            <strong>

              {{ i.nombreVictimes ?? 'Inconnu' }}

            </strong>

          </div>

          <div class="information">

            <small>Date de déclaration</small>

            <strong>

              {{ i.creeLe | date:'dd/MM/yyyy HH:mm' }}

            </strong>

          </div>

          @if (i.traiteLe) {

            <div class="information">

              <small>Date de traitement</small>

              <strong>

                {{ i.traiteLe | date:'dd/MM/yyyy HH:mm' }}

              </strong>

            </div>

          }

        </section>

        <!-- État du traitement -->

        <section class="card informations">

          <div class="eyebrow">
            02 — Traitement
          </div>

          <h2>État du traitement</h2>

          <div class="information">

            <small>Statut actuel</small>

            <span
              class="statut"
              [attr.data-statut]="i.statut">

              {{ statuts[i.statut] }}

            </span>

          </div>

          <div class="information">

            <small>Niveau de gravité</small>

            <strong>

              {{ i.gravite
                ? gravites[i.gravite]
                : 'Non évaluée' }}

            </strong>

          </div>

          <div class="information">

            <small>Priorité finale</small>

            <span
              class="priorite"
              [attr.data-priorite]="i.priorite">

              {{ i.priorite
                ? priorites[i.priorite]
                : 'Non évaluée' }}

            </span>

          </div>

          <div class="score-zone">

            <small>Score de priorité</small>

            <div
              class="num score"
              [attr.data-priorite]="i.priorite">

              @if (i.scorePriorite !== null) {

                {{ i.scorePriorite }}/100

              } @else {

                —

              }

            </div>

            @if (i.scorePriorite !== null) {

              <div class="progression">

                <div
                  class="progression-valeur"
                  [attr.data-priorite]="i.priorite"
                  [style.width.%]="i.scorePriorite">

                </div>

              </div>

            }

          </div>

          @if (i.prioriteSuggeree) {

            <div class="information">

              <small>Priorité suggérée</small>

              <strong>

                {{ priorites[i.prioriteSuggeree] }}

              </strong>

            </div>

          }

          @if (i.dangerImmediat !== null) {

            <div class="information">

              <small>Danger immédiat</small>

              <strong>

                {{ i.dangerImmediat ? 'Oui' : 'Non' }}

              </strong>

            </div>

          }

          @if (i.personnesVulnerables !== null) {

            <div class="information">

              <small>Personnes vulnérables</small>

              <strong>

                {{ i.personnesVulnerables ? 'Oui' : 'Non' }}

              </strong>

            </div>

          }

          @if (i.explicationPriorite) {

            <div class="explication">

              <strong>
                Explication du score
              </strong>

              <p>{{ i.explicationPriorite }}</p>

            </div>

          }

          @if (i.motifAjustementPriorite) {

            <div class="explication">

              <strong>
                Justification de l'ajustement
              </strong>

              <p>{{ i.motifAjustementPriorite }}</p>

            </div>

          }

          @if (i.motifRejet) {

            <div class="message-rejet">

              <strong>Motif du rejet</strong>

              <p>{{ i.motifRejet }}</p>

            </div>

          }

          @if (i.statut === 'FUSIONNE') {

            <div class="explication">

              <strong>
                Incident fusionné
              </strong>

              <p>
                Ce signalement a été rattaché
                à un incident principal.
              </p>

              @if (i.incidentPrincipalId) {

                <a
                  class="btn btn-outline"
                  [routerLink]="[
                    '/urgences/incidents',
                    i.incidentPrincipalId
                  ]">

                  Consulter l'incident principal

                </a>

              }

              @if (i.motifFusion) {

                <p>

                  Motif : {{ i.motifFusion }}

                </p>

              }

              @if (i.fusionneLe) {

                <small>

                  Fusion effectuée le
                  {{ i.fusionneLe |
                     date:'dd/MM/yyyy HH:mm' }}

                </small>

              }

            </div>

          }

          @if (i.clotureLe) {

            <div class="information">

              <small>Date de clôture</small>

              <strong>

                {{ i.clotureLe |
                   date:'dd/MM/yyyy HH:mm' }}

              </strong>

            </div>

          }

        </section>

      </div>

      <!-- Localisation géographique -->

      @if (
        i.latitude !== null &&
        i.longitude !== null
      ) {

        <section class="card localisation">

          <div class="eyebrow">
            Localisation géographique
          </div>

          <h2>Position de l'incident</h2>

          <p>
            {{ i.adresse || 'Adresse non renseignée' }}
          </p>

          <app-carte-incident
            [latitude]="i.latitude"
            [longitude]="i.longitude"
            [modifiable]="false" />

        </section>

      }

      <!-- Détection intelligente des doublons -->

      @if (
        i.statut === 'SIGNALE' ||
        i.statut === 'VALIDE' ||
        i.statut === 'EN_COURS'
      ) {

        <app-doublons
          [incident]="i"
          (actualise)="charger()" />

      }

      <!-- Qualification et priorisation -->

      @if (i.statut === 'SIGNALE') {

        @if (!afficherRejet()) {

          <app-qualification
            [incident]="i"
            (actualise)="apresModification($event)" />

        }

        <!-- Rejet du signalement -->

        <section class="card rejet">

          <div class="eyebrow">
            Décision opérationnelle
          </div>

          <h2>Rejeter le signalement</h2>

          <p>
            Si le signalement est incorrect ou non confirmé,
            vous pouvez le rejeter en justifiant votre décision.
          </p>

          @if (!afficherRejet()) {

            <div>

              <button
                type="button"
                class="btn btn-danger"
                (click)="afficherRejet.set(true)">

                Rejeter l'incident

              </button>

            </div>

          } @else {

            <label for="motif-rejet">

              Motif du rejet *

            </label>

            <textarea
              id="motif-rejet"
              class="textarea"
              rows="3"
              maxlength="500"
              placeholder="Expliquez la raison du rejet..."
              [ngModel]="motifRejet()"
              (ngModelChange)="motifRejet.set($event)"
              [disabled]="rejetEnCours()">

            </textarea>

            <small class="aide">

              {{ motifRejet().length }}/500 caractères

            </small>

            <div class="actions">

              <button
                type="button"
                class="btn btn-outline"
                [disabled]="rejetEnCours()"
                (click)="annulerRejet()">

                Annuler

              </button>

              <button
                type="button"
                class="btn btn-danger"
                [disabled]="
                  rejetEnCours() ||
                  !motifRejet().trim()
                "
                (click)="rejeter()">

                {{ rejetEnCours()
                  ? 'Traitement en cours...'
                  : 'Confirmer le rejet' }}

              </button>

            </div>

          }

        </section>

      }

      <!-- Clôture de l'incident -->

      @if (i.statut === 'EN_COURS') {

        <section class="card cloture">

          <div class="eyebrow">
            Fin du traitement
          </div>

          <h2>Clôturer l'incident</h2>

          <p>
            Confirmez que le traitement de cet incident
            est terminé avant de procéder à sa clôture.
          </p>

          @if (!afficherCloture()) {

            <div>

              <button
                type="button"
                class="btn btn-primary"
                (click)="afficherCloture.set(true)">

                Clôturer l'incident

              </button>

            </div>

          } @else {

            <div class="confirmation-cloture">

              <strong>
                Confirmer la clôture ?
              </strong>

              <p>
                Cette action est définitive.
                L'incident ne pourra plus suivre
                une nouvelle transition de statut.
              </p>

              <div class="actions">

                <button
                  type="button"
                  class="btn btn-outline"
                  [disabled]="clotureEnCours()"
                  (click)="afficherCloture.set(false)">

                  Annuler

                </button>

                <button
                  type="button"
                  class="btn btn-primary"
                  [disabled]="clotureEnCours()"
                  (click)="cloturer()">

                  {{ clotureEnCours()
                    ? 'Clôture en cours...'
                    : 'Confirmer la clôture' }}

                </button>

              </div>

            </div>

          }

        </section>

      }

      @if (i.statut === 'CLOTURE') {

        <section class="card traitement-termine">

          <strong>Incident clôturé</strong>

          <p>
            Le traitement de cet incident est terminé.
            Toutes les actions restent disponibles
            dans l'historique.
          </p>

        </section>

      }

      <!-- Historique et traçabilité -->

      <app-historique
        [incidentId]="i.id"
        [revision]="revisionHistorique()" />

    } @else if (erreur()) {

      <div class="card message-erreur">

        <h2>Incident indisponible</h2>

        <p>
          Impossible de charger cet incident.
        </p>

        <button
          type="button"
          class="btn btn-outline"
          (click)="charger()">

          Réessayer

        </button>

      </div>

    } @else {

      <p class="chargement">

        Chargement de l'incident...

      </p>

    }

  `,

  styles: `

    .navigation {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }

    .titre {
      margin-top: 24px;
    }

    .entete {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 15px;
      flex-wrap: wrap;
    }

    .aide {
      color: var(--text-2);
      overflow-wrap: anywhere;
    }

    .grille {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 20px;
      margin-top: 24px;
    }

    .card {
      min-width: 0;
    }

    .card:hover {
      transform: none;
    }

    .informations {
      display: flex;
      flex-direction: column;
      gap: 18px;
      padding: 24px;
    }

    h2 {
      margin: 0;
      font-size: 21px;
      font-weight: 600;
    }

    p {
      margin: 0;
      overflow-wrap: anywhere;
      line-height: 1.6;
    }

    .information {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 5px;
    }

    .information small {
      color: var(--text-2);
      font-size: 12px;
    }

    .information strong {
      font-size: 14px;
      font-weight: 600;
      overflow-wrap: anywhere;
    }

    .coordonnees {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
    }

    .statut,
    .priorite {
      display: inline-block;
      padding: 6px 12px;
      border-radius: var(--radius-pill);
      font-size: 12px;
      font-weight: 600;
      background: var(--surface-2);
      color: var(--text);
    }

    .statut[data-statut="SIGNALE"],
    .priorite[data-priorite="HAUTE"] {
      background: var(--warn-soft);
      color: var(--text);
    }

    .statut[data-statut="VALIDE"],
    .statut[data-statut="CLOTURE"],
    .priorite[data-priorite="FAIBLE"] {
      background: var(--ok-soft);
      color: var(--ok);
    }

    .statut[data-statut="EN_COURS"],
    .priorite[data-priorite="MOYENNE"] {
      background: var(--brand-soft);
      color: var(--brand);
    }

    .statut[data-statut="REJETE"],
    .priorite[data-priorite="CRITIQUE"] {
      background: var(--danger-soft);
      color: var(--danger);
    }

    .statut[data-statut="FUSIONNE"] {
      background: var(--surface-2);
      color: var(--text-2);
      border: 1px solid var(--line);
    }

    .score-zone {
      padding: 18px;
      border: 1px solid var(--line);
      border-radius: var(--radius);
      background: var(--surface-2);
    }

    .score {
      font-size: 48px;
      line-height: 1.2;
      color: var(--brand);
    }

    .score[data-priorite="CRITIQUE"] {
      color: var(--danger);
    }

    .score[data-priorite="HAUTE"] {
      color: var(--warn);
    }

    .score[data-priorite="FAIBLE"] {
      color: var(--ok);
    }

    .progression {
      height: 9px;
      border-radius: var(--radius-pill);
      overflow: hidden;
      background: var(--line);
      margin-top: 10px;
    }

    .progression-valeur {
      height: 100%;
      background: var(--brand);
      transition: width var(--t);
    }

    .progression-valeur[data-priorite="CRITIQUE"] {
      background: var(--danger);
    }

    .progression-valeur[data-priorite="HAUTE"] {
      background: var(--warn);
    }

    .progression-valeur[data-priorite="FAIBLE"] {
      background: var(--ok);
    }

    .explication {
      background: var(--brand-soft);
      border-radius: var(--radius);
      padding: 15px;
      display: grid;
      gap: 10px;
      line-height: 1.6;
    }

    .explication a {
      justify-self: start;
    }

    .message-rejet {
      background: var(--danger-soft);
      color: var(--text);
      border: 1px solid var(--danger);
      border-radius: var(--radius);
      padding: 15px;
      display: grid;
      gap: 8px;
    }

    .rejet,
    .localisation,
    .cloture {
      margin-top: 24px;
      padding: 24px;
      display: grid;
      gap: 15px;
    }

    .rejet label {
      font-size: 13px;
      font-weight: 600;
    }

    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
    }

    .rejet textarea {
      width: 100%;
      box-sizing: border-box;
      resize: vertical;
    }

    .btn-danger {
      background: var(--danger);
      color: white;
    }

    .confirmation-cloture {
      padding: 18px;
      border: 1px solid var(--line);
      background: var(--surface-2);
      border-radius: var(--radius);
      display: grid;
      gap: 12px;
    }

    .attente-affectation {
      margin-top: 24px;
      padding: 18px;
      background: var(--brand-soft);
      border-left: 4px solid var(--brand);
      border-radius: var(--radius-sm);
      display: grid;
      gap: 8px;
    }

    .attente-affectation small {
      color: var(--text-2);
      font-size: 12px;
    }

    .traitement-termine {
      margin-top: 24px;
      padding: 20px;
      background: var(--ok-soft);
      border-left: 4px solid var(--ok);
      display: grid;
      gap: 10px;
    }

    .traitement-termine strong {
      color: var(--ok);
    }

    .message-erreur {
      margin-top: 24px;
      padding: 24px;
      display: grid;
      justify-items: start;
      gap: 15px;
    }

    .chargement {
      margin-top: 25px;
      color: var(--text-2);
    }

    button:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }

    @media (max-width: 750px) {

      .grille {
        grid-template-columns: 1fr;
      }

    }

    @media (max-width: 450px) {

      .coordonnees {
        grid-template-columns: 1fr;
      }

      .actions {
        flex-direction: column;
      }

      .navigation {
        flex-direction: column;
        align-items: stretch;
      }

    }

  `,
})
export class IncidentDetail {

  private readonly api = inject(EmergencyApi);
  private readonly route = inject(ActivatedRoute);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly incident =
    signal<Incident | null>(null);

  protected readonly erreur = signal(false);
  protected readonly chargement = signal(false);

  protected readonly afficherRejet = signal(false);
  protected readonly motifRejet = signal('');
  protected readonly rejetEnCours = signal(false);

  protected readonly afficherCloture = signal(false);
  protected readonly clotureEnCours = signal(false);

  protected readonly revisionHistorique = signal(0);

  protected readonly types = LIBELLES_TYPE;
  protected readonly statuts = LIBELLES_STATUT;
  protected readonly priorites = LIBELLES_PRIORITE;
  protected readonly gravites = LIBELLES_GRAVITE;

  private actualisationEnCours = false;

  private requeteDetail?: Subscription;
  private requeteActualisation?: Subscription;

  constructor() {

    // Charger un incident lors du changement de route.

    this.route.paramMap
      .pipe(
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(() => {

        this.charger();

      });

    // Vérifier automatiquement le statut.

    timer(10000, 10000)
      .pipe(
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(() => {

        this.actualiserStatut();

      });

  }

  // Charger les informations de l'incident.

  protected charger(): void {

    const id = this.route.snapshot.paramMap.get('id');

    this.requeteDetail?.unsubscribe();
    this.requeteActualisation?.unsubscribe();

    this.erreur.set(false);
    this.incident.set(null);

    this.afficherRejet.set(false);
    this.motifRejet.set('');

    this.afficherCloture.set(false);

    if (!id) {

      this.erreur.set(true);
      return;

    }

    this.chargement.set(true);

    this.requeteDetail = this.api.detail(id)
      .pipe(

        takeUntilDestroyed(this.destroyRef),

        finalize(() => {
          this.chargement.set(false);
        })

      )
      .subscribe({

        next: resultat => {

          if (
            this.route.snapshot.paramMap.get('id')
            === id
          ) {

            this.incident.set(resultat);

            this.revisionHistorique.update(
              v => v + 1
            );

          }

        },

        error: () => {

          if (
            this.route.snapshot.paramMap.get('id')
            === id
          ) {

            this.erreur.set(true);

          }

        },

      });

  }

  // Actualisation après une modification.

  protected apresModification(
    resultat: Incident
  ): void {

    if (
      this.route.snapshot.paramMap.get('id')
      !== resultat.id
    ) {
      return;
    }

    this.incident.set(resultat);

    this.afficherRejet.set(false);
    this.motifRejet.set('');
    this.afficherCloture.set(false);

    this.revisionHistorique.update(
      v => v + 1
    );

  }

  // Annuler le formulaire de rejet.

  protected annulerRejet(): void {

    if (this.rejetEnCours()) {
      return;
    }

    this.afficherRejet.set(false);
    this.motifRejet.set('');

  }

  // Rejeter un incident.

  protected rejeter(): void {

    const incident = this.incident();
    const motif = this.motifRejet().trim();

    if (
      !incident ||
      incident.statut !== 'SIGNALE' ||
      this.rejetEnCours()
    ) {
      return;
    }

    if (!motif || motif.length > 500) {

      this.toast.danger(
        'Veuillez renseigner un motif valide.'
      );

      return;

    }

    this.rejetEnCours.set(true);

    this.api.rejeter(
      incident.id,
      motif
    )
    .pipe(

      takeUntilDestroyed(this.destroyRef),

      finalize(() => {

        this.rejetEnCours.set(false);

      })

    )
    .subscribe({

      next: resultat => {

        this.apresModification(resultat);

        this.toast.ok(
          'Le signalement a été rejeté.'
        );

      },

      error: () => {
        // Gestion par l'intercepteur HTTP commun.
      },

    });

  }

  // Clôturer un incident en cours.

  protected cloturer(): void {

    const incident = this.incident();

    if (
      !incident ||
      incident.statut !== 'EN_COURS' ||
      this.clotureEnCours()
    ) {
      return;
    }

    this.clotureEnCours.set(true);

    this.api.cloturer(incident.id)
      .pipe(

        takeUntilDestroyed(this.destroyRef),

        finalize(() => {

          this.clotureEnCours.set(false);

        })

      )
      .subscribe({

        next: resultat => {

          this.apresModification(resultat);

          this.toast.ok(
            'Incident clôturé avec succès.'
          );

        },

        error: () => {
          // Gestion par l'intercepteur HTTP commun.
        },

      });

  }

  // Actualiser le statut après un événement RabbitMQ.

  private actualiserStatut(): void {

    const incident = this.incident();

    if (
      !incident ||
      this.chargement() ||
      this.actualisationEnCours ||
      this.rejetEnCours() ||
      this.clotureEnCours() ||
      incident.statut !== 'VALIDE'
    ) {
      return;
    }

    this.actualisationEnCours = true;

    this.requeteActualisation =
      this.api.detail(incident.id)
      .pipe(

        takeUntilDestroyed(this.destroyRef),

        finalize(() => {

          this.actualisationEnCours = false;

        })

      )
      .subscribe({

        next: resultat => {

          const actuel = this.incident();

          if (
            actuel?.id !== resultat.id ||
            actuel.statut !== 'VALIDE'
          ) {
            return;
          }

          if (
            actuel.statut !== resultat.statut
          ) {

            this.apresModification(resultat);

            this.toast.info(
              'Le statut de l’incident a été actualisé.'
            );

          }

        },

        error: () => {
          // Gestion par l'intercepteur HTTP commun.
        },

      });

  }

}
