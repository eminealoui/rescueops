import { Dialog } from '@angular/cdk/dialog';
import { OverlayContainer } from '@angular/cdk/overlay';
import { Component, inject } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { ToastService } from '../../../core/ui/toast.service';
import { FormationResponse } from '../data/training.models';
import { TrainingApi } from '../api/training.api';
import { FormationDetailDrawer } from './formation-detail-drawer';

const formation: FormationResponse = {
  id: 'formation-a', titre: 'Sécurité civile', prerequis: 'Aucun prérequis', scenarioSimulation: null,
  niveauSimulation: null, statut: 'PUBLIEE', creeLe: '2026-11-01T09:00:00Z',
};

@Component({
  standalone: true,
  template: '<button type="button" (click)="ouvrir()">Ouvrir le détail</button>',
})
class DialogTestHost {
  private readonly dialog = inject(Dialog);

  ouvrir(): void {
    this.dialog.open<boolean, { formation: FormationResponse }, FormationDetailDrawer>(FormationDetailDrawer, {
      data: { formation },
      ariaLabelledBy: 'training-drawer-title',
      autoFocus: 'first-tabbable',
      restoreFocus: true,
    });
  }
}

describe('Accessibilité du tiroir Catalogue', () => {
  let overlay: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DialogTestHost],
      providers: [
        { provide: TrainingApi, useValue: { formation: () => of(formation), sessions: () => of([]), mesInscriptions: () => of({ content: [], page: 0, size: 100, totalElements: 0, totalPages: 0, first: true, last: true }) } },
        { provide: AuthService, useValue: { hasRole: () => false } },
        { provide: ToastService, useValue: { ok: vi.fn() } },
      ],
    }).compileComponents();
    overlay = TestBed.inject(OverlayContainer).getContainerElement();
  });

  it('place le focus dans le tiroir, ferme avec Échap et rend le focus au déclencheur', async () => {
    const fixture = TestBed.createComponent(DialogTestHost);
    fixture.detectChanges();
    const trigger = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    trigger.focus();
    trigger.click();
    fixture.detectChanges();
    await fixture.whenStable();

    const drawer = overlay.querySelector('.drawer') as HTMLElement;
    expect(drawer).not.toBeNull();
    expect(overlay.querySelector('#training-drawer-title')?.textContent).toContain('Sécurité civile');
    expect(overlay.contains(document.activeElement)).toBe(true);

    drawer.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, which: 27, bubbles: true }));
    fixture.detectChanges();
    await fixture.whenStable();
    expect(overlay.querySelector('.drawer')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });
});
