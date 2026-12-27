import { Dialog } from '@angular/cdk/dialog';
import { OverlayContainer } from '@angular/cdk/overlay';
import { Component, inject } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { SimulationApi } from '../api/simulation.api';
import { TrainingApi } from '../api/training.api';
import { InscriptionHistoriqueResponse, SessionFormationResponse, SimulationExecutionHistoriqueResponse } from '../data/training.models';
import { HistoriqueDetailData, LearnerHistoryDetailDrawer } from './learner-history-detail-drawer';

const inscription: InscriptionHistoriqueResponse = {
  inscriptionId: 'inscription-a', sessionId: 'session-a', formationId: 'formation-a', formationTitre: 'BF-17',
  prerequis: '', dateDebut: '2026-12-10T09:00:00Z', capacite: 18, inscritLe: '2026-12-01T08:00:00Z',
};
const session: SessionFormationResponse = {
  id: 'session-a', formationId: 'formation-a', dateDebut: '2026-12-10T09:00:00Z', capacite: 18, inscrits: 6, placesRestantes: 12,
};
const execution: SimulationExecutionHistoriqueResponse = {
  id: 'execution-a', scenarioRevisionId: 'revision-a', scenarioKey: 'scenario-a', revision: 2,
  formationId: 'formation-a', scenarioTitre: 'Gestion de crise', apprenantUserId: 'learner-a', statut: 'TERMINEE',
  scoreSur100: 82.35, commenceeLe: '2026-12-02T09:00:00Z', termineeLe: '2026-12-02T09:15:00Z',
  reponses: [{ situationId: 'situation-a', situationTitre: 'Première situation', actionId: 'action-a', actionChoisie: 'Alerter le responsable', pointsObtenus: 4, feedback: 'Le responsable est informé.', repondueLe: '2026-12-02T09:05:00Z' }],
};

@Component({ standalone: true, template: '<button type="button" (click)="ouvrirInscription()">Détail session</button><button type="button" (click)="ouvrirSimulation()">Détail simulation</button>' })
class DrawerTestHost {
  private readonly dialog = inject(Dialog);

  ouvrirInscription(): void { this.ouvrir({ type: 'inscription', inscription }); }
  ouvrirSimulation(): void { this.ouvrir({ type: 'simulation', execution }); }

  private ouvrir(data: HistoriqueDetailData): void {
    this.dialog.open<void, HistoriqueDetailData, LearnerHistoryDetailDrawer>(LearnerHistoryDetailDrawer, {
      data, ariaLabelledBy: 'training-history-drawer-title', autoFocus: 'first-tabbable', restoreFocus: true,
      width: 'min(620px, 100vw)', maxWidth: '100vw', height: '100vh', maxHeight: '100vh',
    });
  }
}

describe('LearnerHistoryDetailDrawer', () => {
  it('charge le détail de session autorisé, ferme avec Échap et restaure le focus', async () => {
    await TestBed.configureTestingModule({
      imports: [DrawerTestHost],
      providers: [
        provideRouter([]),
        { provide: TrainingApi, useValue: { session: vi.fn(() => of(session)) } },
        { provide: SimulationApi, useValue: { execution: vi.fn(() => of(execution)) } },
      ],
    }).compileComponents();
    const overlay = TestBed.inject(OverlayContainer).getContainerElement();
    const fixture = TestBed.createComponent(DrawerTestHost);
    fixture.detectChanges();
    const trigger = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    trigger.focus(); trigger.click(); fixture.detectChanges(); await fixture.whenStable();
    expect(overlay.querySelector('[role="dialog"]')?.textContent).toContain('12');
    expect(overlay.querySelector('[role="dialog"]')?.textContent).toContain('Détail de la session');
    expect(overlay.querySelector('.technical-reference')?.hasAttribute('open')).toBe(false);
    expect(Array.from(overlay.querySelectorAll('.uuid-value')).map((node) => node.textContent?.trim())).toEqual(['inscription-a', 'session-a', 'formation-a']);
    expect(overlay.contains(document.activeElement)).toBe(true);
    const drawer = overlay.querySelector('[role="dialog"]') as HTMLElement;
    drawer.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, which: 27, bubbles: true }));
    fixture.detectChanges(); await fixture.whenStable();
    expect(overlay.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('présente uniquement les détails réellement retournés de sa propre exécution historique', async () => {
    await TestBed.configureTestingModule({
      imports: [DrawerTestHost],
      providers: [
        provideRouter([]),
        { provide: TrainingApi, useValue: { session: vi.fn(() => of(session)) } },
        { provide: SimulationApi, useValue: { execution: vi.fn(() => of(execution)) } },
      ],
    }).compileComponents();
    const overlay = TestBed.inject(OverlayContainer).getContainerElement();
    const fixture = TestBed.createComponent(DrawerTestHost);
    fixture.detectChanges();
    (fixture.nativeElement.querySelectorAll('button')[1] as HTMLButtonElement).click();
    fixture.detectChanges(); await fixture.whenStable();
    const text = overlay.querySelector('[role="dialog"]')?.textContent ?? '';
    expect(text).toContain('Gestion de crise');
    expect(text).toContain('82.35');
    expect(text).toContain('Alerter le responsable');
    expect(text).toContain('Le responsable est informé.');
    expect(text).not.toContain('learner-a');
    expect(overlay.querySelector('.technical-reference')?.hasAttribute('open')).toBe(false);
    expect(Array.from(overlay.querySelectorAll('.uuid-value')).map((node) => node.textContent?.trim())).toContain('execution-a');
  });
});
