import { Dialog } from '@angular/cdk/dialog';
import { OverlayContainer } from '@angular/cdk/overlay';
import { Component, inject } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { Confirm } from '../../../core/ui/confirm';
import { ToastService } from '../../../core/ui/toast.service';
import { CertificationApi } from '../api/certification.api';
import { EvaluationApi } from '../api/evaluation.api';
import { TrainingApi } from '../api/training.api';
import { CertificationResponse, FormationResponse, TrainingPageResponse } from '../data/training.models';
import { CertificationsPage } from './certifications-page';

const formation: FormationResponse = {
  id: 'formation-focus', titre: 'Secourisme', prerequis: 'Aucun', scenarioSimulation: null,
  niveauSimulation: null, statut: 'PUBLIEE', creeLe: '2026-12-01T10:00:00Z',
};
const page = <T>(content: T[]): TrainingPageResponse<T> => ({
  content, page: 0, size: 12, totalElements: content.length, totalPages: content.length ? 1 : 0,
  first: true, last: true,
});

@Component({ standalone: true, imports: [CertificationsPage], template: '<app-certifications-page />' })
class CertificationsTestHost {}

describe('Accessibilité du tiroir Certifications', () => {
  it('place le focus dans le tiroir, ferme avec Échap et le rend au déclencheur', async () => {
    await TestBed.configureTestingModule({
      imports: [CertificationsTestHost],
      providers: [
        { provide: AuthService, useValue: { hasRole: (role: string) => role === 'FORMATEUR', hasAnyRole: (roles: string[]) => roles.includes('FORMATEUR'), utilisateur: () => ({ sub: 'user-1' }) } },
        { provide: TrainingApi, useValue: { formationsGestion: () => of(page([formation])), formationsPubliees: () => of([formation]) } },
        { provide: CertificationApi, useValue: {
          pourFormation: () => of(page<CertificationResponse>([])), mesCertifications: () => of(page<CertificationResponse>([])),
          certificationsValides: () => of([]), delivrer: () => of(null),
        } },
        { provide: EvaluationApi, useValue: { pourFormation: () => of([]), resultats: () => of(page([])) } },
        { provide: Confirm, useValue: { demander: () => of(null) } },
        { provide: ToastService, useValue: { ok: vi.fn(), danger: vi.fn() } },
      ],
    }).compileComponents();

    const overlay = TestBed.inject(OverlayContainer).getContainerElement();
    const fixture = TestBed.createComponent(CertificationsTestHost);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const declencheur = fixture.nativeElement.querySelector('button.btn-primary') as HTMLButtonElement;
    expect(declencheur).toBeTruthy();
    declencheur.focus();
    declencheur.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const tiroir = overlay.querySelector('app-delivrance-drawer');
    const conteneur = overlay.querySelector('.cdk-dialog-container') as HTMLElement;
    expect(tiroir).not.toBeNull();
    expect(overlay.contains(document.activeElement)).toBe(true);
    expect(document.activeElement).not.toBe(declencheur);

    conteneur.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, which: 27, bubbles: true }));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(overlay.querySelector('app-delivrance-drawer')).toBeNull();
    expect(document.activeElement).toBe(declencheur);
  });
});
