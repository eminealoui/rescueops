import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { TrainingPageResponse } from '../data/training.models';

@Component({
  selector: 'app-training-pagination',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (page().totalPages > 1) {
      <nav [attr.aria-label]="libelle()">
        <button type="button" class="btn btn-outline" [disabled]="page().first" (click)="changer.emit(page().page - 1)">Page précédente</button>
        <span class="mono" aria-live="polite">Page {{ page().page + 1 }} sur {{ page().totalPages }}</span>
        <button type="button" class="btn btn-outline" [disabled]="page().last" (click)="changer.emit(page().page + 1)">Page suivante</button>
      </nav>
    }
  `,
  styles: `
    nav { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-top: 16px; }
    span { color: var(--text-2); font-size: var(--fs-small); }
    button:focus-visible { outline: 2px solid var(--brand); outline-offset: 3px; }
    button:disabled { opacity: 1; color: var(--text-2); background: var(--surface-2); border-color: var(--line-2); }
    @media (max-width: 560px) {
      nav { flex-direction: column; align-items: stretch; text-align: center; gap: 8px; }
      button { justify-content: center; }
    }
  `,
})
export class TrainingPagination {
  readonly page = input.required<TrainingPageResponse<unknown>>();
  readonly libelle = input.required<string>();
  readonly changer = output<number>();
}
