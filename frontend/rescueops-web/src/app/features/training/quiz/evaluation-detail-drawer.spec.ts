import { Dialog } from '@angular/cdk/dialog';
import { OverlayContainer } from '@angular/cdk/overlay';
import { Component, inject } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { EvaluationResponse } from '../data/training.models';
import { EvaluationDetailDrawer } from './evaluation-detail-drawer';

const evaluation: EvaluationResponse = {
  id: 'evaluation-uuid', formationId: 'formation-uuid', scoreMinimal: 70, creeLe: '2026-12-02T10:00:00Z',
  questions: [{ id: 'question-uuid', enonce: 'Question de sécurité ?', ordre: 1, options: [{ id: 'option-1', texte: 'Choix A', ordre: 1 }, { id: 'option-2', texte: 'Choix B', ordre: 2 }] }],
};

@Component({ standalone: true, template: '<button type="button" (click)="ouvrir()">Consulter le QCM</button>' })
class DetailTestHost {
  private readonly dialog = inject(Dialog);
  ouvrir(): void {
    this.dialog.open<void, EvaluationResponse, EvaluationDetailDrawer>(EvaluationDetailDrawer, {
      data: evaluation, ariaLabelledBy: 'evaluation-drawer-title', autoFocus: 'first-tabbable', restoreFocus: true,
    });
  }
}

describe('Tiroir de détail du QCM', () => {
  it('présente les options sans corrigé, ferme avec Échap et restaure le focus', async () => {
    await TestBed.configureTestingModule({ imports: [DetailTestHost] }).compileComponents();
    const overlay = TestBed.inject(OverlayContainer).getContainerElement();
    const fixture = TestBed.createComponent(DetailTestHost);
    fixture.detectChanges();
    const trigger = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    trigger.focus(); trigger.click(); fixture.detectChanges(); await fixture.whenStable();

    const drawer = overlay.querySelector('.drawer') as HTMLElement;
    expect(drawer).not.toBeNull();
    expect(drawer.textContent).toContain('Choix A');
    expect(drawer.textContent).not.toContain('correcte');
    expect(overlay.contains(document.activeElement)).toBe(true);
    drawer.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, which: 27, bubbles: true }));
    fixture.detectChanges(); await fixture.whenStable();
    expect(overlay.querySelector('.drawer')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });
});
