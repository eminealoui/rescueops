import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { AuthService } from '../../../core/auth/auth.service';
import { ToastService } from '../../../core/ui/toast.service';
import { Confirm } from '../../../core/ui/confirm';
import { TrainingApi } from '../api/training.api';
import { sessionCommencee } from '../shared/libelles';
import { FormationResponse, InscriptionHistoriqueResponse, SessionFormationResponse } from '../data/training.models';

export interface FormationDetailData {
  formation: FormationResponse;
}

@Component({
  selector: 'app-formation-detail-drawer',
  imports: [DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <aside class="drawer" aria-labelledby="training-drawer-title">
      <header class="drawer-head">
        <div>
          <div class="eyebrow">Détail de la formation</div>
          <h2 id="training-drawer-title">{{ titre() }}</h2>
        </div>
        <button type="button" class="close" aria-label="Fermer le détail" (click)="fermer()">×</button>
      </header>

      <section class="description" aria-label="Présentation">
        <h3>Prérequis</h3>
          <p>{{ formation().prerequis }}</p>
        @if (formation().prerequisFormationTitre) {
          <p><strong>Certification exigée :</strong> {{ formation().prerequisFormationTitre }}</p>
        }
        @if (formation().niveauSimulation !== null) {
          <span class="chip-static">Niveau de simulation {{ formation().niveauSimulation }}</span>
        }
        @if (formation().scenarioSimulation) {
          <div class="scenario">
            <h3>Scénario de simulation</h3>
            <p>{{ formation().scenarioSimulation }}</p>
          </div>
        }
      </section>

      <section class="sessions" aria-labelledby="sessions-title">
        <div class="sessions-title">
          <div>
            <div class="eyebrow">Inscriptions et capacités</div>
            <h3 id="sessions-title">Sessions de la formation</h3>
          </div>
          @if (actualisation()) { <span class="mono maj" role="status">Actualisation…</span> }
        </div>

        @if (chargementSessions()) {
          <div class="state" role="status" aria-live="polite">Chargement des sessions…</div>
        } @else if (sessions().length === 0) {
          <div class="state">Aucune session n’est associée à cette formation.</div>
        } @else {
          <div class="session-list">
            @for (session of sessions(); track session.id) {
              <article class="session card">
                <div class="session-top">
                  <div>
                    <div class="eyebrow">Début</div>
                    <time class="date mono" [attr.datetime]="session.dateDebut">{{ session.dateDebut | date: 'EEE d MMM y · HH:mm' }}</time>
                  </div>
                  @if (session.annuleeLe) {
                    <span class="tag tag-danger">Annulée</span>
                  } @else if (commencee(session)) {
                    <span class="tag">Commencée</span>
                  } @else if (session.placesRestantes === 0) {
                    <span class="tag tag-danger">Complète</span>
                  } @else {
                    <span class="tag tag-ok">{{ session.placesRestantes }} place{{ session.placesRestantes === 1 ? '' : 's' }}</span>
                  }
                </div>
                @if (session.dateFin) { <p class="hint">Fin : {{ session.dateFin | date: 'EEE d MMM y · HH:mm' }}</p> }
                @if (session.lieu) { <p class="hint">Lieu : {{ session.lieu }}</p> }
                <div class="capacity">
                  <span>{{ session.inscrits }} inscrit{{ session.inscrits === 1 ? '' : 's' }}</span>
                  <span>Capacité {{ session.capacite }}</span>
                </div>

                @if (isApprenant()) {
                  @if (estInscrit(session.id)) {
                    <span class="tag tag-ok status">Vous êtes inscrit</span>
                    @if (ouverte(session)) {
                      <button type="button" class="btn btn-outline unenroll" [disabled]="inscriptionEnCours(session.id)" (click)="desinscrire(session)">Se désinscrire</button>
                    }
                  } @else if (ouverte(session)) {
                    <button type="button" class="btn btn-primary enroll" [disabled]="session.placesRestantes === 0 || inscriptionEnCours(session.id)"
                            [attr.aria-busy]="inscriptionEnCours(session.id)" (click)="inscrire(session)">
                      @if (inscriptionEnCours(session.id)) { Inscription en cours… } @else { S’inscrire }
                    </button>
                  }
                } @else {
                  <p class="hint">L’inscription est réservée aux apprenants.</p>
                }
              </article>
            }
          </div>
        }
        @if (inscriptionsPartielles()) {
          <p class="hint">Seules vos 100 inscriptions les plus récentes sont prises en compte ici.</p>
        }
      </section>
    </aside>
  `,
  styles: `
    :host { display: block; width: min(560px, 100vw); height: 100vh; max-height: 100vh; }
    .drawer { display: flex; flex-direction: column; gap: 22px; width: 100%; height: 100%; overflow-y: auto; padding: 26px 24px 32px;
              color: var(--text); background: var(--surface); border-left: 1px solid var(--line); box-shadow: var(--shadow-deep);
              animation: entrer var(--t-slow) var(--ease) both; }
    @keyframes entrer { from { opacity: .7; transform: translateX(24px); } to { opacity: 1; transform: translateX(0); } }
    .drawer-head, .sessions-title, .session-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 14px; }
    .drawer-head h2 { margin-top: 4px; font-size: 22px; font-weight: 500; overflow-wrap: anywhere; }
    .close { flex: none; width: 38px; height: 38px; border: 1px solid var(--line); border-radius: 50%; background: var(--surface-2); color: var(--text);
             font-size: 22px; line-height: 1; cursor: pointer; transition: background var(--t-fast) var(--ease); }
    .close:hover { background: var(--brand-soft); }
    .description { display: grid; gap: 8px; padding-bottom: 18px; border-bottom: 1px solid var(--line); }
    h3 { font-size: 15px; font-weight: 600; }
    .description p, .scenario p { color: var(--text-2); white-space: pre-line; overflow-wrap: anywhere; }
    .tag-ok { color: var(--text); }
    .tag-ok::before { background: var(--ok); }
    .chip-static { justify-self: start; border: 1px solid var(--line); border-radius: var(--radius-pill); background: var(--surface-2); padding: 4px 10px; color: var(--text-2); font-size: 11.5px; }
    .tag-danger { color: var(--text); }
    .tag-danger::before { background: var(--danger); }
    .scenario { display: grid; gap: 5px; margin-top: 5px; }
    .sessions { display: grid; align-content: start; gap: 12px; }
    .sessions-title { align-items: flex-end; }
    .sessions-title h3 { margin-top: 3px; font-size: 18px; }
    .maj { color: var(--text-2); font-size: 10px; }
    .session-list { display: grid; gap: 10px; }
    .session { display: grid; gap: 12px; padding: 15px; }
    .session:hover { transform: none; box-shadow: none; }
    .date { display: block; margin-top: 4px; font-size: 12px; font-weight: 500; }
    .capacity { display: flex; justify-content: space-between; gap: 10px; color: var(--text-2); font-size: 12px; }
    .enroll, .unenroll { justify-content: center; width: 100%; }
    .status { justify-self: start; }
    .hint { color: var(--text-2); font-size: 12px; }
    .state { padding: 18px; color: var(--text-2); text-align: center; }
    @media (max-width: 560px) {
      :host { width: 100%; max-width: 100%; }
      .drawer { padding: 20px 16px 26px; }
      .capacity { flex-wrap: wrap; }
    }
    .btn:disabled { opacity: 1; color: var(--text-2); background: var(--surface-2); border: 1px solid var(--line-2); cursor: not-allowed; box-shadow: none; transform: none; }
  `,
})
export class FormationDetailDrawer {
  protected readonly data = inject<FormationDetailData>(DIALOG_DATA);
  private readonly ref = inject<DialogRef<boolean>>(DialogRef);
  private readonly api = inject(TrainingApi);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(Confirm);
  protected readonly commencee = sessionCommencee;

  protected readonly sessions = signal<SessionFormationResponse[]>([]);
  protected readonly formation = signal(this.data.formation);
  protected readonly sessionIdsInscrits = signal<ReadonlySet<string>>(new Set());
  protected readonly chargementSessions = signal(true);
  protected readonly actualisation = signal(false);
  protected readonly inscriptionsPartielles = signal(false);
  protected readonly enCours = signal<ReadonlySet<string>>(new Set());
  protected readonly isApprenant = computed(() => this.auth.hasRole('APPRENANT'));
  protected readonly titre = computed(() => this.data.formation.titre?.trim() || 'Formation sans titre');

  constructor() {
    this.chargerFormation();
    this.chargerSessions(true);
    if (this.isApprenant()) this.chargerInscriptions();
  }

  protected fermer(): void {
    this.ref.close(false);
  }

  private chargerFormation(): void {
    this.api.formation(this.data.formation.id).subscribe({
      next: (formation) => this.formation.set(formation),
      error: () => {},
    });
  }

  protected estInscrit(sessionId: string): boolean {
    return this.sessionIdsInscrits().has(sessionId);
  }

  protected inscriptionEnCours(sessionId: string): boolean {
    return this.enCours().has(sessionId);
  }

  protected ouverte(session: SessionFormationResponse): boolean {
    return !session.annuleeLe && !sessionCommencee(session);
  }

  protected desinscrire(session: SessionFormationResponse): void {
    if (!this.estInscrit(session.id) || this.inscriptionEnCours(session.id)) return;
    this.confirm.demander({
      titre: 'Se désinscrire de cette session ?',
      texte: 'Votre place sera libérée pour un autre apprenant.',
      action: 'Se désinscrire',
    }).subscribe((reponse) => {
      if (reponse === null) return;
      this.enCours.update((current) => new Set(current).add(session.id));
      this.actualisation.set(true);
      this.api.desinscrire(session.id).subscribe({
        next: () => {
          this.sessionIdsInscrits.update((current) => new Set([...current].filter((id) => id !== session.id)));
          this.toast.ok('Désinscription enregistrée.');
          this.rafraichirApresInscription(session.id);
        },
        error: () => { this.retirerEnCours(session.id); this.rafraichirApresConflit(); },
      });
    });
  }

  protected inscrire(session: SessionFormationResponse): void {
    if (!this.isApprenant() || !this.ouverte(session) || session.placesRestantes <= 0 || this.estInscrit(session.id) || this.inscriptionEnCours(session.id)) return;
    this.enCours.update((current) => new Set(current).add(session.id));
    this.actualisation.set(true);
    this.api.inscrire(session.id).subscribe({
      next: (inscription) => {
        this.sessionIdsInscrits.update((current) => new Set(current).add(inscription.sessionId));
        this.toast.ok('Inscription confirmée.');
        this.rafraichirApresInscription(session.id);
      },
      error: (error: unknown) => {
        this.retirerEnCours(session.id);
        this.actualisation.set(false);
        if (error instanceof HttpErrorResponse && error.status === 409) this.rafraichirApresConflit();
      },
    });
  }

  private chargerSessions(initial: boolean): void {
    if (initial) this.chargementSessions.set(true);
    this.api.sessions(this.data.formation.id).subscribe({
      next: (sessions) => {
        this.sessions.set(sessions);
        this.chargementSessions.set(false);
        this.actualisation.set(false);
      },
      error: () => {
        this.chargementSessions.set(false);
        this.actualisation.set(false);
      },
    });
  }

  private chargerInscriptions(): void {
    this.api.mesInscriptions(0, 100).subscribe({
      next: (page) => {
        this.sessionIdsInscrits.set(new Set(page.content.map((inscription: InscriptionHistoriqueResponse) => inscription.sessionId)));
        this.inscriptionsPartielles.set(page.totalElements > page.content.length);
      },
      error: () => this.inscriptionsPartielles.set(false),
    });
  }

  private rafraichirApresInscription(sessionId: string): void {
    this.api.sessions(this.data.formation.id).subscribe({
      next: (sessions) => {
        this.sessions.set(sessions);
        this.chargerInscriptions();
        this.retirerEnCours(sessionId);
        this.actualisation.set(false);
      },
      error: () => {
        this.retirerEnCours(sessionId);
        this.actualisation.set(false);
      },
    });
  }

  private rafraichirApresConflit(): void {
    this.actualisation.set(true);
    this.chargerSessions(false);
    if (this.isApprenant()) this.chargerInscriptions();
  }

  private retirerEnCours(sessionId: string): void {
    this.enCours.update((current) => {
      const copy = new Set(current);
      copy.delete(sessionId);
      return copy;
    });
  }
}
