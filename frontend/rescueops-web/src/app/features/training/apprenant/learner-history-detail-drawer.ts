import { DatePipe, DecimalPipe } from '@angular/common';
import { DialogRef, DIALOG_DATA } from '@angular/cdk/dialog';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { SimulationApi } from '../api/simulation.api';
import { TrainingApi } from '../api/training.api';
import { InscriptionHistoriqueResponse, SessionFormationResponse, SimulationExecutionHistoriqueResponse } from '../data/training.models';

export type HistoriqueDetailData =
  | { type: 'inscription'; inscription: InscriptionHistoriqueResponse }
  | { type: 'simulation'; execution: SimulationExecutionHistoriqueResponse };

@Component({
  selector: 'app-training-learner-history-detail-drawer',
  imports: [DatePipe, DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <aside class="drawer" role="dialog" aria-modal="true" aria-labelledby="training-history-drawer-title">
      <header class="drawer-head">
        <div><div class="eyebrow">Historique personnel</div><h2 id="training-history-drawer-title">{{ data.type === 'inscription' ? 'Détail de la session' : 'Détail de la simulation' }}</h2></div>
        <button type="button" class="close" aria-label="Fermer le détail" (click)="fermer()">×</button>
      </header>

      @if (chargement()) {
        <div class="card state" role="status" aria-live="polite">Chargement du détail…</div>
      } @else if (erreur()) {
        <div class="card state" role="alert"><p>Le détail n’a pas pu être chargé. Le message de l’API est présenté par la notification commune.</p><button type="button" class="btn btn-outline" (click)="charger()">Réessayer</button></div>
      } @else if (data.type === 'inscription') {
        @if (session(); as detail) {
        <section class="detail-body" aria-label="Détail de l’inscription">
          <h3>{{ titreFormation(data.inscription.formationTitre) }}</h3>
          @if (data.inscription.prerequis.trim()) { <p class="secondary"><span class="label">Prérequis</span>{{ data.inscription.prerequis }}</p> }
          <dl class="facts">
            <div><dt>Début de session</dt><dd><time class="mono" [attr.datetime]="detail.dateDebut">{{ detail.dateDebut | date: 'EEE d MMM y · HH:mm' }}</time></dd></div>
            <div><dt>Inscrit le</dt><dd><time class="mono" [attr.datetime]="data.inscription.inscritLe">{{ data.inscription.inscritLe | date: 'EEE d MMM y · HH:mm' }}</time></dd></div>
            <div><dt>Capacité</dt><dd>{{ detail.capacite }}</dd></div>
            <div><dt>Inscrits</dt><dd>{{ detail.inscrits }}</dd></div>
            <div><dt>Places restantes</dt><dd>{{ detail.placesRestantes }}</dd></div>
          </dl>
          <details class="technical-reference">
            <summary>Références techniques</summary>
            <dl class="technical-identifiers">
              <div><dt>Inscription</dt><dd><code class="mono uuid-value">{{ data.inscription.inscriptionId }}</code></dd></div>
              <div><dt>Session</dt><dd><code class="mono uuid-value">{{ detail.id }}</code></dd></div>
              <div><dt>Formation</dt><dd><code class="mono uuid-value">{{ data.inscription.formationId }}</code></dd></div>
            </dl>
          </details>
        </section>
        }
      } @else {
        @if (execution(); as detail) {
        <section class="detail-body" aria-label="Détail de l’exécution de simulation">
          <div class="status-row"><span class="tag" [class.tag-ok]="detail.statut === 'TERMINEE'" [class.tag-warn]="detail.statut === 'EN_COURS'">{{ detail.statut === 'TERMINEE' ? 'TERMINÉE' : 'EN COURS' }}</span><span class="mono revision">Révision {{ detail.revision }}</span></div>
          <h3>{{ detail.scenarioTitre }}</h3>
          <dl class="facts">
            <div><dt>Commencée le</dt><dd><time class="mono" [attr.datetime]="detail.commenceeLe">{{ detail.commenceeLe | date: 'EEE d MMM y · HH:mm' }}</time></dd></div>
            @if (detail.termineeLe) { <div><dt>Terminée le</dt><dd><time class="mono" [attr.datetime]="detail.termineeLe">{{ detail.termineeLe | date: 'EEE d MMM y · HH:mm' }}</time></dd></div> }
          </dl>
          <details class="technical-reference">
            <summary>Références techniques</summary>
            <dl class="technical-identifiers">
              <div><dt>Exécution</dt><dd><code class="mono uuid-value">{{ detail.id }}</code></dd></div>
              <div><dt>Scénario</dt><dd><code class="mono uuid-value">{{ detail.scenarioKey }}</code></dd></div>
              <div><dt>Révision</dt><dd><code class="mono uuid-value">{{ detail.scenarioRevisionId }}</code></dd></div>
              <div><dt>Formation</dt><dd><code class="mono uuid-value">{{ detail.formationId }}</code></dd></div>
            </dl>
          </details>
          <div class="score-row"><span class="label">Score retourné</span>
            @if (detail.scoreSur100 !== null) { <span class="num score">{{ detail.scoreSur100 | number: '1.2-2' }}<small>/100</small></span> }
            @else { <span class="mono secondary">—</span> }
          </div>
          @if (detail.reponses.length > 0) {
            <section class="answers" aria-labelledby="answers-title"><h4 id="answers-title">Réponses enregistrées</h4>
              @for (reponse of detail.reponses; track reponse.actionId) {
                <article class="card answer-card">
                  <div class="eyebrow">{{ reponse.situationTitre }}</div>
                  <p><span class="label">Action choisie</span>{{ reponse.actionChoisie }}</p>
                  <p><span class="label">Points obtenus</span>{{ reponse.pointsObtenus }}</p>
                  <p class="secondary"><span class="label">Retour associé</span>{{ reponse.feedback }}</p>
                  <time class="mono answer-date" [attr.datetime]="reponse.repondueLe">{{ reponse.repondueLe | date: 'd MMM y · HH:mm' }}</time>
                </article>
              }
            </section>
          }
        </section>
        }
      }
    </aside>
  `,
  styles: `
    :host { display: block; width: min(620px, 100vw); height: 100vh; max-height: 100vh; }
    .drawer { display: flex; flex-direction: column; gap: 22px; width: 100%; height: 100%; overflow-y: auto; padding: 26px 24px 32px; color: var(--text); background: var(--surface); border-left: 1px solid var(--line); box-shadow: var(--shadow-deep); animation: entrer var(--t-slow) var(--ease) both; }
    @keyframes entrer { from { opacity: .7; transform: translateX(24px); } to { opacity: 1; transform: translateX(0); } }
    .drawer-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 14px; }
    .drawer-head h2 { margin-top: 4px; font-size: 22px; font-weight: 500; overflow-wrap: anywhere; }
    .close { flex: none; width: 38px; height: 38px; border: 1px solid var(--line); border-radius: 50%; background: var(--surface-2); color: var(--text); font-size: 22px; line-height: 1; cursor: pointer; transition: background var(--t-fast) var(--ease); }
    .close:hover { background: var(--brand-soft); }
    .detail-body { display: grid; align-content: start; gap: 14px; }
    h3 { font-size: 18px; font-weight: 600; overflow-wrap: anywhere; }
    .secondary { color: var(--text-2); white-space: pre-line; overflow-wrap: anywhere; }
    .label, .facts dt { display: block; color: var(--text-2); font-size: var(--fs-small); font-weight: 600; }
    .facts { display: grid; gap: 10px; margin: 0; }
    .facts > div { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr); gap: 8px; min-width: 0; }
    .facts dd { margin: 0; text-align: right; overflow-wrap: anywhere; }
    .technical-reference { border-top: 1px solid var(--line); padding-top: 9px; color: var(--text-2); font-size: 12px; }
    .technical-reference summary { width: fit-content; cursor: pointer; color: var(--text-2); }
    .technical-reference summary:focus-visible { outline: 2px solid var(--brand); outline-offset: 3px; border-radius: var(--radius-sm); }
    .technical-identifiers { display: grid; gap: 8px; margin: 10px 0 0; }
    .technical-identifiers > div { display: grid; grid-template-columns: minmax(72px, .6fr) minmax(0, 1.4fr); align-items: start; gap: 8px; min-width: 0; }
    .technical-identifiers dt { color: var(--text-3); font-size: 11px; }
    .technical-identifiers dd { margin: 0; min-width: 0; }
    .uuid-value { display: block; color: var(--text-2); font-size: 11px; overflow-wrap: anywhere; user-select: all; -webkit-user-select: all; }
    .status-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
    .tag-ok { color: var(--text); }
    .tag-ok::before { background: var(--ok); }
    .tag-warn { color: var(--text); }
    .tag-warn::before { background: var(--warn); }
    .revision, .answer-date { color: var(--text-2); font-size: 11px; }
    .score-row { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding-top: 12px; border-top: 1px dashed var(--line); }
    .score { font-size: 32px; }
    .score small { margin-left: 4px; font: 500 12px var(--font-ui); color: var(--text-2); }
    .answers { display: grid; gap: 10px; padding-top: 12px; border-top: 1px solid var(--line); }
    .answers h4 { font-size: 16px; font-weight: 500; }
    .answer-card { display: grid; gap: 8px; }
    .answer-card:hover { transform: none; box-shadow: none; }
    .answer-card p { overflow-wrap: anywhere; }
    .state { display: grid; justify-items: center; gap: 10px; padding: 18px; color: var(--text-2); text-align: center; }
    .state:hover { transform: none; box-shadow: none; }
    @media (max-width: 620px) { :host { width: 100%; max-width: 100%; } .drawer { padding: 20px 16px 26px; } .facts > div { grid-template-columns: minmax(0, 1fr); gap: 2px; } .facts dd { text-align: left; } .technical-identifiers > div { grid-template-columns: minmax(0, 1fr); gap: 2px; } }
    @media (prefers-reduced-motion: reduce) { .drawer { animation: none; } }
  `,
})
export class LearnerHistoryDetailDrawer {
  protected readonly data = inject<HistoriqueDetailData>(DIALOG_DATA);
  private readonly ref = inject<DialogRef<void>>(DialogRef);
  private readonly trainingApi = inject(TrainingApi);
  private readonly simulationApi = inject(SimulationApi);
  protected readonly session = signal<SessionFormationResponse | null>(null);
  protected readonly execution = signal<SimulationExecutionHistoriqueResponse | null>(null);
  protected readonly chargement = signal(false);
  protected readonly erreur = signal(false);

  constructor() { this.charger(); }

  protected fermer(): void { this.ref.close(); }

  protected charger(): void {
    this.chargement.set(true);
    this.erreur.set(false);
    if (this.data.type === 'inscription') {
      this.trainingApi.session(this.data.inscription.sessionId).subscribe({
        next: (detail) => { this.session.set(detail); this.chargement.set(false); },
        error: () => { this.erreur.set(true); this.chargement.set(false); },
      });
      return;
    }
    this.simulationApi.execution(this.data.execution.id).subscribe({
      next: (detail) => { this.execution.set(detail); this.chargement.set(false); },
      error: () => { this.erreur.set(true); this.chargement.set(false); },
    });
  }

  protected titreFormation(titre: string | null): string {
    return titre?.trim() || 'Titre non renseigné';
  }
}
