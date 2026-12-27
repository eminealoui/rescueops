import { Dialog } from '@angular/cdk/dialog';
import { OverlayContainer } from '@angular/cdk/overlay';
import { Component, inject } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { ToastService } from '../../../core/ui/toast.service';
import { TrainingApi } from '../api/training.api';
import { FormationResponse } from '../data/training.models';
import { FormationGestionDrawer } from './formation-gestion-drawer';

const formation: FormationResponse = { id: 'formation-a', titre: 'Sécurité civile', prerequis: 'Secourisme', scenarioSimulation: null, niveauSimulation: null, statut: 'BROUILLON', creeLe: '2026-12-05T09:00:00Z' };

@Component({ standalone: true, template: '<button type="button" (click)="ouvrir()">Ouvrir les sessions</button>' })
class DrawerTestHost {
  private readonly dialog = inject(Dialog);
  ouvrir(): void {
    this.dialog.open<void, { formation: FormationResponse }, FormationGestionDrawer>(FormationGestionDrawer, {
      data: { formation }, ariaLabelledBy: 'training-drawer-title', autoFocus: 'first-tabbable', restoreFocus: true,
      width: 'min(620px, 100vw)', maxWidth: '100vw', height: '100vh', maxHeight: '100vh',
    });
  }
}

describe('Accessibilité du tiroir Gestion', () => {
  it('place le focus dans le tiroir, ferme avec Échap et le rend au déclencheur', async () => {
    await TestBed.configureTestingModule({
      imports: [DrawerTestHost],
      providers: [
        provideRouter([]),
        { provide: TrainingApi, useValue: { formation: () => of(formation), sessions: () => of([]), session: () => of(null), creerSession: () => of(null) } },
        { provide: ToastService, useValue: { ok: vi.fn() } },
      ],
    }).compileComponents();
    const overlay = TestBed.inject(OverlayContainer).getContainerElement();
    const fixture = TestBed.createComponent(DrawerTestHost);
    fixture.detectChanges();
    const trigger = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    trigger.focus(); trigger.click(); fixture.detectChanges(); await fixture.whenStable();
    const drawer = overlay.querySelector('.drawer') as HTMLElement;
    expect(drawer).not.toBeNull();
    expect(overlay.contains(document.activeElement)).toBe(true);
    drawer.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, which: 27, bubbles: true }));
    fixture.detectChanges(); await fixture.whenStable();
    expect(overlay.querySelector('.drawer')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });
});
