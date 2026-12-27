import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { DatePipe } from '@angular/common';
import { EvaluationResponse } from '../data/training.models';

@Component({
  selector: 'app-training-evaluation-detail-drawer',
  imports: [DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <aside class="drawer" aria-labelledby="evaluation-drawer-title">
      <header class="drawer-head">
        <div><div class="eyebrow">Détail du QCM</div><h2 id="evaluation-drawer-title">Évaluation du {{ evaluation.creeLe | date: 'd MMM y · HH:mm' }}</h2></div>
        <button type="button" class="close" aria-label="Fermer le détail du QCM" (click)="fermer()">×</button>
      </header>

      <dl class="facts">
        <div><dt>Questions</dt><dd>{{ questions().length }}</dd></div>
        <div><dt>Seuil de réussite</dt><dd>{{ evaluation.scoreMinimal === null ? 'Non renseigné' : evaluation.scoreMinimal + ' / 100' }}</dd></div>
        <div><dt>Créée le</dt><dd><time class="mono" [attr.datetime]="evaluation.creeLe">{{ evaluation.creeLe | date: 'd MMM y · HH:mm' }}</time></dd></div>
      </dl>

      <section class="question-list" aria-label="Questions et propositions">
        @for (question of questions(); track question.id; let index = $index) {
          <article class="card question-card">
            <div class="eyebrow">Question {{ index + 1 }}</div>
            <h3>{{ question.enonce }}</h3>
            <ol>
              @for (option of question.options; track option.id) { <li>{{ option.texte }}</li> }
            </ol>
          </article>
        }
      </section>

      <details class="technical-reference">
        <summary>Références techniques</summary>
        <dl class="technical-identifiers">
          <div><dt>Évaluation</dt><dd><code class="mono">{{ evaluation.id }}</code></dd></div>
          <div><dt>Formation</dt><dd><code class="mono">{{ evaluation.formationId }}</code></dd></div>
        </dl>
      </details>
    </aside>
  `,
  styles: `
    :host { display: block; width: min(620px, 100vw); height: 100vh; max-height: 100vh; }
    .drawer { display: flex; flex-direction: column; gap: 20px; width: 100%; height: 100%; overflow-y: auto; padding: 26px 24px 32px;
      color: var(--text); background: var(--surface); border-left: 1px solid var(--line); box-shadow: var(--shadow-deep); animation: entrer var(--t-slow) var(--ease) both; }
    @keyframes entrer { from { opacity: .7; transform: translateX(24px); } to { opacity: 1; transform: translateX(0); } }
    .drawer-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 14px; }
    h2 { margin-top: 4px; font-size: 21px; font-weight: 500; overflow-wrap: anywhere; }
    .close { flex: none; width: 38px; height: 38px; border: 1px solid var(--line); border-radius: 50%; background: var(--surface-2); color: var(--text); font-size: 22px; cursor: pointer; }
    .facts { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; padding: 14px; border: 1px solid var(--line); border-radius: var(--radius); background: var(--surface-2); }
    .facts div { min-width: 0; }
    dt { color: var(--text-2); font-size: 11px; }
    dd { margin: 4px 0 0; overflow-wrap: anywhere; }
    .mono { color: var(--text-2); font-size: 12px; }
    .question-list { display: grid; gap: 12px; }
    .question-card { display: grid; gap: 9px; }
    h3 { font-size: 15px; font-weight: 600; white-space: pre-line; overflow-wrap: anywhere; }
    ol { display: grid; gap: 6px; padding-left: 22px; color: var(--text-2); }
    li { overflow-wrap: anywhere; }
    .technical-reference { padding-top: 12px; border-top: 1px solid var(--line); }
    summary { width: fit-content; color: var(--brand); cursor: pointer; }
    .technical-identifiers { display: grid; gap: 8px; margin-top: 12px; }
    .technical-identifiers dd { overflow-wrap: anywhere; word-break: break-word; }
    .technical-identifiers code { color: var(--text-2); font-size: 11px; }
    :host-context([data-theme="dark"]) .close { color: var(--text); }
    @media (max-width: 560px) { .drawer { padding: 20px 16px 26px; } .facts { grid-template-columns: 1fr; } }
    @media (prefers-reduced-motion: reduce) { .drawer { animation: none; } }
  `,
})
export class EvaluationDetailDrawer {
  protected readonly evaluation = inject<EvaluationResponse>(DIALOG_DATA);
  private readonly dialogRef = inject<DialogRef<void>>(DialogRef);
  protected readonly questions = computed(() => [...this.evaluation.questions].sort((a, b) => a.ordre - b.ordre));

  protected fermer(): void { this.dialogRef.close(); }
}
