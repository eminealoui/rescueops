import { DatePipe } from '@angular/common';
import { DialogRef, DIALOG_DATA } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, ValidationErrors, ValidatorFn, Validators } from '@angular/forms';
import { TrainingApi } from '../api/training.api';
import { FormationResponse, SessionFormationRequest, SessionFormationResponse } from '../data/training.models';
import { ToastService } from '../../../core/ui/toast.service';
import { Confirm } from '../../../core/ui/confirm';
import { libelleStatut, sessionCommencee } from '../shared/libelles';
import { dateLocaleVersInstant, instantVersDateLocale } from './local-date-time';

export interface FormationGestionDrawerData {
  formation: FormationResponse;
}

const dateLocaleValide: ValidatorFn = (control: AbstractControl): ValidationErrors | null =>
  !control.value || dateLocaleVersInstant(String(control.value)) !== null ? null : { dateLocale: true };
const dateFuture: ValidatorFn = (control: AbstractControl): ValidationErrors | null => {
  const instant = control.value ? dateLocaleVersInstant(String(control.value)) : null;
  return instant && new Date(instant).getTime() <= Date.now() ? { passee: true } : null;
};
const finApresDebut: ValidatorFn = (control: AbstractControl): ValidationErrors | null => {
  const debut = dateLocaleVersInstant(String(control.get('dateDebut')?.value ?? ''));
  const fin = dateLocaleVersInstant(String(control.get('dateFin')?.value ?? ''));
  return debut && fin && fin <= debut ? { ordre: true } : null;
};
const capaciteEntierePositive: ValidatorFn = (control: AbstractControl): ValidationErrors | null => {
  if (control.value === null || control.value === '') return null;
  const value = Number(control.value);
  return Number.isInteger(value) && value >= 1 ? null : { capacite: true };
};

@Component({
  selector: 'app-training-formation-gestion-drawer',
  imports: [DatePipe, ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <aside class="drawer" role="dialog" aria-modal="true" aria-labelledby="training-drawer-title">
      <header class="drawer-head">
        <div><div class="eyebrow">Gestion de la formation</div><h2 id="training-drawer-title">{{ titre() }}</h2></div>
        <button type="button" class="close" aria-label="Fermer le détail" (click)="fermer()">×</button>
      </header>

      @if (chargementFormation()) {
        <p class="state" role="status">Chargement des détails…</p>
      } @else if (erreurFormation()) {
        <div class="card state" role="alert"><p>Les détails n’ont pas pu être chargés.</p><button type="button" class="btn btn-outline" (click)="chargerFormation()">Réessayer</button></div>
      } @else {
        <section class="description" aria-label="Informations de la formation">
          <div class="status-row"><span class="tag" [class.tag-ok]="formation().statut === 'PUBLIEE'" [class.tag-warn]="formation().statut === 'BROUILLON'" [class.tag-danger]="formation().statut === 'ARCHIVEE'">{{ libelleStatut(formation().statut) }}</span>
            @if (formation().niveauSimulation !== null) { <span class="chip-static">Niveau {{ formation().niveauSimulation }}</span> }
          </div>
          <div><span class="label">Prérequis</span><p>{{ formation().prerequis }}</p></div>
          @if (formation().scenarioSimulation) { <div><span class="label">Scénario de simulation</span><p>{{ formation().scenarioSimulation }}</p></div> }
          <span class="mono created">Créée le {{ formation().creeLe | date: 'dd/MM/yyyy HH:mm' }}</span>
        </section>
      }

      <section class="sessions" aria-labelledby="sessions-title">
        <div class="sessions-head"><div><div class="eyebrow">Planification</div><h3 id="sessions-title">Sessions de formation</h3></div>
          <button type="button" class="btn btn-outline" (click)="chargerSessions()" [disabled]="chargementSessions()">Actualiser</button>
        </div>
        @if (chargementSessions()) { <p class="state" role="status">Chargement des sessions…</p> }
        @else if (erreurSessions()) {
          <div class="card state" role="alert"><p>Les sessions n’ont pas pu être chargées.</p><button type="button" class="btn btn-outline" (click)="chargerSessions()">Réessayer</button></div>
        } @else if (sessions().length === 0) { <div class="card state">Aucune session pour cette formation.</div> }
        @else {
          <div class="session-list">
            @for (session of sessions(); track session.id) {
              <article class="card session-card">
                <div class="session-top"><div><span class="label">Début</span><time class="mono date" [attr.datetime]="session.dateDebut">{{ session.dateDebut | date: 'dd/MM/yyyy HH:mm' }}</time></div>
                  <button type="button" class="btn btn-outline" (click)="chargerDetailSession(session.id)" [disabled]="sessionDetailEnCours() === session.id">Détails</button>
                </div>
                @if (session.dateFin) { <p class="help">Fin : {{ session.dateFin | date: 'dd/MM/yyyy HH:mm' }}</p> }
                @if (session.lieu) { <p class="help">Lieu : {{ session.lieu }}</p> }
                <div class="capacity"><span>{{ session.inscrits }} inscrit(s)</span><span>{{ session.placesRestantes }} place(s) restante(s) / {{ session.capacite }}</span></div>
                @if (session.annuleeLe) { <span class="tag tag-danger">Annulée</span> }
                @else if (commencee(session)) { <span class="tag">Commencée</span> }
                @else {
                  <div class="session-actions">
                    <button type="button" class="btn btn-outline" (click)="modifierSession(session)">Modifier</button>
                    <button type="button" class="btn btn-outline" (click)="annulerSession(session)" [disabled]="annulationEnCours() === session.id">Annuler la session</button>
                  </div>
                }
                @if (sessionDetailEnCours() === session.id) { <p class="help" role="status">Chargement du détail…</p> }
                @if (detailSession()?.id === session.id) {
                  <div class="session-detail" aria-live="polite"><span class="label">Détail de la session</span><span class="mono">{{ detailSession()!.dateDebut | date: 'dd/MM/yyyy HH:mm' }}</span><span>{{ detailSession()!.inscrits }} inscrit(s) · {{ detailSession()!.placesRestantes }} place(s) restante(s)</span></div>
                }
                @if (erreurDetailSession() === session.id) { <button type="button" class="btn btn-outline" (click)="chargerDetailSession(session.id)">Réessayer le détail</button> }
              </article>
            }
          </div>
        }
      </section>

      <section class="create-session" aria-labelledby="create-session-title">
        <div class="eyebrow">{{ sessionEditee() ? 'Modification' : 'Nouvelle session' }}</div><h3 id="create-session-title" #titreSession tabindex="-1">{{ sessionEditee() ? 'Modifier la session' : 'Ajouter une session' }}</h3>
        <p class="help">Indiquez les heures de votre fuseau horaire.</p>
        <form [formGroup]="sessionForm" (ngSubmit)="creerSession()" novalidate>
          <div class="field"><label for="session-start">Date et heure de début</label><input id="session-start" class="input" type="datetime-local" formControlName="dateDebut" required />
            @if (sessionForm.controls.dateDebut.touched && sessionForm.controls.dateDebut.hasError('required')) { <small class="field-error">Ce champ est requis.</small> }
            @if (sessionForm.controls.dateDebut.touched && sessionForm.controls.dateDebut.hasError('dateLocale')) { <small class="field-error">Cette date n’existe pas.</small> }
            @if (sessionForm.controls.dateDebut.touched && sessionForm.controls.dateDebut.hasError('passee')) { <small class="field-error">Choisissez une date à venir.</small> }
          </div>
          <div class="field"><label for="session-end">Fin <span class="help">facultatif</span></label><input id="session-end" class="input" type="datetime-local" formControlName="dateFin" />
            @if (sessionForm.controls.dateFin.touched && sessionForm.hasError('ordre')) { <small class="field-error">La fin doit suivre le début.</small> }
            @if (sessionForm.controls.dateFin.touched && sessionForm.controls.dateFin.hasError('dateLocale')) { <small class="field-error">Cette date n’existe pas.</small> }
          </div>
          <div class="field"><label for="session-place">Lieu <span class="help">facultatif</span></label><input id="session-place" class="input" type="text" maxlength="255" formControlName="lieu" /></div>
          <div class="field"><label for="session-capacity">Capacité</label><input id="session-capacity" class="input" type="number" step="1" min="1" formControlName="capacite" required />
            <small class="help">Nombre entier supérieur ou égal à 1.</small>
            @if (sessionForm.controls.capacite.touched && sessionForm.controls.capacite.invalid) { <small class="field-error">Saisissez une capacité entière d’au moins 1.</small> }
          </div>
          @if (erreurCreation()) { <p class="error-message" role="alert">L’enregistrement a échoué. Vérifiez les informations puis réessayez.</p> }
          <div class="session-actions form-actions">
          <button class="btn btn-primary" type="submit" [disabled]="creationEnCours()" [attr.aria-busy]="creationEnCours()">{{ creationEnCours() ? 'Enregistrement…' : sessionEditee() ? 'Enregistrer' : 'Créer la session' }}</button>
          @if (sessionEditee()) { <button class="btn btn-outline" type="button" (click)="quitterModification()">Abandonner</button> }
          </div>
        </form>
      </section>
    </aside>
  `,
  styles: `
    :host { display: block; width: min(620px, 100vw); height: 100vh; max-height: 100vh; }
    .drawer { display: flex; flex-direction: column; gap: 22px; width: 100%; height: 100%; overflow-y: auto; padding: 26px 24px 32px;
      color: var(--text); background: var(--surface); border-left: 1px solid var(--line); box-shadow: var(--shadow-deep); animation: entrer var(--t-slow) var(--ease) both; }
    @keyframes entrer { from { opacity: .7; transform: translateX(24px); } to { opacity: 1; transform: translateX(0); } }
    .drawer-head, .sessions-head, .session-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 14px; }
    .drawer-head h2 { margin-top: 4px; font-size: 22px; font-weight: 500; overflow-wrap: anywhere; }
    .close { flex: none; width: 38px; height: 38px; border: 1px solid var(--line); border-radius: 50%; background: var(--surface-2); color: var(--text); font-size: 22px; cursor: pointer; transition: background var(--t-fast) var(--ease); }
    .close:hover { background: var(--brand-soft); }
    h3 { margin-top: 4px; font-size: 18px; font-weight: 500; }
    .description, .sessions, .create-session { display: grid; gap: 13px; }
    .description { padding-bottom: 18px; border-bottom: 1px solid var(--line); }
    .description p { color: var(--text-2); white-space: pre-line; overflow-wrap: anywhere; }
    .status-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .label { display: block; margin-bottom: 3px; color: var(--text-2); font-size: var(--fs-small); font-weight: 600; }
    .chip-static { border: 1px solid var(--line); border-radius: var(--radius-pill); background: var(--surface-2); padding: 4px 10px; color: var(--text-2); font-size: 11.5px; }
    .created, .date { color: var(--text-2); font-size: 12px; }
    .tag-ok { color: var(--text); }
    .tag-ok::before { background: var(--ok); }
    .tag-danger { color: var(--text); }
    .tag-danger::before { background: var(--danger); }
    .sessions-head { align-items: flex-end; }
    .session-list { display: grid; gap: 10px; }
    .session-card { display: grid; gap: 12px; }
    .session-card:hover { transform: none; box-shadow: none; }
    .session-actions { display: flex; gap: 8px; flex-wrap: wrap; }
    .capacity { display: flex; justify-content: space-between; gap: 10px; color: var(--text-2); font-size: 12px; flex-wrap: wrap; }
    .session-detail { display: grid; gap: 4px; padding-top: 10px; border-top: 1px solid var(--line); color: var(--text-2); font-size: 12px; }
    .create-session { padding-top: 18px; border-top: 1px solid var(--line); }
    .create-session form { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: start; gap: 12px; }
    .field { display: grid; align-content: start; gap: 6px; min-width: 0; }
    label { font-size: 12px; font-weight: 600; }
    .help { color: var(--text-2); font-size: 12px; }
    .field-error, .error-message { color: var(--danger); font-size: 12px; }
    .form-actions { grid-column: 1 / -1; }
    .state { display: grid; justify-items: center; gap: 10px; padding: 18px; color: var(--text-2); text-align: center; }
    .state:hover { transform: none; box-shadow: none; }
    .btn:disabled { opacity: 1; color: var(--text-2); background: var(--surface-2); border: 1px solid var(--line-2); cursor: not-allowed; box-shadow: none; transform: none; }
    @media (max-width: 620px) { :host { width: 100%; max-width: 100%; } .drawer { padding: 20px 16px 26px; } .create-session form { grid-template-columns: minmax(0, 1fr); } }
    @media (prefers-reduced-motion: reduce) { .drawer { animation: none; } }
  `,
})
export class FormationGestionDrawer {
  private readonly data = inject<FormationGestionDrawerData>(DIALOG_DATA);
  private readonly ref = inject<DialogRef<void>>(DialogRef);
  private readonly api = inject(TrainingApi);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(Confirm);
  private readonly titreSession = viewChild<ElementRef<HTMLElement>>('titreSession');
  protected readonly libelleStatut = libelleStatut;
  protected readonly commencee = sessionCommencee;
  protected readonly sessionEditee = signal<SessionFormationResponse | null>(null);
  protected readonly annulationEnCours = signal<string | null>(null);
  protected readonly formation = signal(this.data.formation);
  protected readonly titre = signal(this.data.formation.titre?.trim() || 'Formation sans titre');
  protected readonly sessions = signal<SessionFormationResponse[]>([]);
  protected readonly detailSession = signal<SessionFormationResponse | null>(null);
  protected readonly sessionDetailEnCours = signal<string | null>(null);
  protected readonly erreurDetailSession = signal<string | null>(null);
  protected readonly chargementFormation = signal(true);
  protected readonly erreurFormation = signal(false);
  protected readonly chargementSessions = signal(true);
  protected readonly erreurSessions = signal(false);
  protected readonly creationEnCours = signal(false);
  protected readonly erreurCreation = signal(false);
  protected readonly sessionForm = new FormGroup({
    dateDebut: new FormControl('', { nonNullable: true, validators: [Validators.required, dateLocaleValide, dateFuture] }),
    dateFin: new FormControl('', { nonNullable: true, validators: [dateLocaleValide] }),
    lieu: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(255)] }),
    capacite: new FormControl<number | null>(null, { validators: [Validators.required, Validators.min(1), capaciteEntierePositive] }),
  }, { validators: [finApresDebut] });

  constructor() {
    this.chargerFormation();
    this.chargerSessions();
  }

  protected fermer(): void { this.ref.close(); }

  protected chargerFormation(): void {
    this.chargementFormation.set(true);
    this.erreurFormation.set(false);
    this.api.formation(this.data.formation.id).subscribe({
      next: (formation) => { this.formation.set(formation); this.titre.set(formation.titre?.trim() || 'Formation sans titre'); this.chargementFormation.set(false); },
      error: () => { this.chargementFormation.set(false); this.erreurFormation.set(true); },
    });
  }

  protected chargerSessions(): void {
    this.chargementSessions.set(true);
    this.erreurSessions.set(false);
    this.api.sessions(this.data.formation.id).subscribe({
      next: (sessions) => { this.sessions.set(sessions); this.chargementSessions.set(false); },
      error: () => { this.chargementSessions.set(false); this.erreurSessions.set(true); },
    });
  }

  protected chargerDetailSession(id: string): void {
    if (this.sessionDetailEnCours() === id) return;
    this.sessionDetailEnCours.set(id);
    this.erreurDetailSession.set(null);
    this.api.session(id).subscribe({
      next: (session) => { this.detailSession.set(session); this.sessionDetailEnCours.set(null); },
      error: () => { this.sessionDetailEnCours.set(null); this.erreurDetailSession.set(id); },
    });
  }

  protected modifierSession(session: SessionFormationResponse): void {
    this.sessionEditee.set(session);
    this.erreurCreation.set(false);
    this.sessionForm.reset({
      dateDebut: instantVersDateLocale(session.dateDebut), dateFin: instantVersDateLocale(session.dateFin),
      lieu: session.lieu ?? '', capacite: session.capacite,
    });
    const titre = this.titreSession()?.nativeElement;
    titre?.focus({ preventScroll: true });
    titre?.scrollIntoView?.({ block: 'start' });
  }

  protected quitterModification(): void {
    this.sessionEditee.set(null);
    this.erreurCreation.set(false);
    this.sessionForm.reset({ dateDebut: '', dateFin: '', lieu: '', capacite: null });
  }

  protected annulerSession(session: SessionFormationResponse): void {
    this.confirm.demander({
      titre: 'Annuler cette session ?',
      texte: session.inscrits > 0
        ? `${session.inscrits} apprenant(s) inscrit(s) verront que la session est annulée. Cette action est définitive.`
        : 'La session restera visible comme annulée. Cette action est définitive.',
      action: 'Annuler la session',
      danger: true,
    }).subscribe((reponse) => {
      if (reponse === null) return;
      this.annulationEnCours.set(session.id);
      this.api.annulerSession(session.id).subscribe({
        next: () => {
          this.annulationEnCours.set(null);
          this.toast.ok('Session annulée.');
          if (this.sessionEditee()?.id === session.id) this.quitterModification();
          this.chargerSessions();
        },
        error: () => { this.annulationEnCours.set(null); this.chargerSessions(); },
      });
    });
  }

  protected creerSession(): void {
    this.sessionForm.markAllAsTouched();
    if (!this.sessionForm.valid || this.creationEnCours()) return;
    const valeur = this.sessionForm.getRawValue();
    const dateDebut = dateLocaleVersInstant(valeur.dateDebut);
    if (!dateDebut || valeur.capacite === null) return;
    const request: SessionFormationRequest = {
      dateDebut, capacite: Number(valeur.capacite),
      dateFin: dateLocaleVersInstant(valeur.dateFin), lieu: valeur.lieu.trim() || null,
    };
    const editee = this.sessionEditee();
    this.creationEnCours.set(true);
    this.erreurCreation.set(false);
    const requete = editee ? this.api.modifierSession(editee.id, request) : this.api.creerSession(this.data.formation.id, request);
    requete.subscribe({
      next: () => {
        this.creationEnCours.set(false);
        this.quitterModification();
        this.toast.ok(editee ? 'Session modifiée.' : 'Session créée.');
        this.chargerSessions();
      },
      error: (error: unknown) => {
        this.creationEnCours.set(false);
        this.erreurCreation.set(true);
        if (error instanceof HttpErrorResponse) this.sessionForm.markAllAsTouched();
      },
    });
  }
}
