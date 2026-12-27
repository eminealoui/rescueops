import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { ToastService } from '../../../core/ui/toast.service';
import { InscriptionHistoriqueResponse, SessionFormationResponse } from '../data/training.models';
import { TrainingApi } from '../api/training.api';
import { FormationDetailData, FormationDetailDrawer } from './formation-detail-drawer';

const formationData: FormationDetailData = {
  formation: {
    id: 'formation-a', titre: 'Sécurité civile', prerequis: 'Aucun prérequis', scenarioSimulation: null,
    niveauSimulation: null, statut: 'PUBLIEE', creeLe: '2026-11-01T09:00:00Z',
  },
};
const session: SessionFormationResponse = {
  id: 'session-a', formationId: 'formation-a', dateDebut: '2026-12-10T08:00:00Z', capacite: 18, inscrits: 3, placesRestantes: 15,
};
const page = (content: InscriptionHistoriqueResponse[] = []) => ({
  content, page: 0, size: 100, totalElements: content.length, totalPages: content.length ? 1 : 0, first: true, last: true,
});

describe('FormationDetailDrawer', () => {
  let api: {
    formation: ReturnType<typeof vi.fn>;
    sessions: ReturnType<typeof vi.fn>;
    mesInscriptions: ReturnType<typeof vi.fn>;
    inscrire: ReturnType<typeof vi.fn>;
  };
  let auth: { hasRole: ReturnType<typeof vi.fn> };
  let toast: { ok: ReturnType<typeof vi.fn> };

  async function creer(roleApprenant: boolean, inscrits: InscriptionHistoriqueResponse[] = [], sessions: SessionFormationResponse[] = [session]) {
    api = {
      formation: vi.fn(() => of(formationData.formation)),
      sessions: vi.fn(() => of(sessions)),
      mesInscriptions: vi.fn(() => of(page(inscrits))),
      inscrire: vi.fn(() => of({ id: 'inscription-a', sessionId: session.id, apprenantUserId: 'apprenant-a', inscritLe: '2026-12-05T09:00:00Z' })),
    };
    auth = { hasRole: vi.fn((role: string) => role === 'APPRENANT' && roleApprenant) };
    toast = { ok: vi.fn() };
    await TestBed.configureTestingModule({
      imports: [FormationDetailDrawer],
      providers: [
        { provide: DIALOG_DATA, useValue: formationData },
        { provide: DialogRef, useValue: { close: vi.fn() } },
        { provide: TrainingApi, useValue: api },
        { provide: AuthService, useValue: auth },
        { provide: ToastService, useValue: toast },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(FormationDetailDrawer);
    fixture.detectChanges();
    return fixture;
  }

  it('charge les sessions et les inscriptions personnelles uniquement pour APPRENANT', async () => {
    const fixture = await creer(true);
    expect(api.formation).toHaveBeenCalledWith('formation-a');
    expect(api.sessions).toHaveBeenCalledWith('formation-a');
    expect(api.mesInscriptions).toHaveBeenCalledWith(0, 100);
    expect((fixture.nativeElement.textContent as string)).toContain('Sessions de la formation');
    expect((fixture.nativeElement.textContent as string)).toContain('3 inscrits');
  });

  it('ne suppose pas que ADMIN possède le rôle APPRENANT', async () => {
    const fixture = await creer(false);
    expect(api.mesInscriptions).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('.enroll')).toBeNull();
    expect((fixture.nativeElement.textContent as string)).toContain('réservée au rôle APPRENANT');
  });

  it('reconnaît une inscription existante et empêche sa nouvelle soumission', async () => {
    const inscription: InscriptionHistoriqueResponse = {
      inscriptionId: 'inscription-a', sessionId: session.id, formationId: session.formationId,
      formationTitre: 'Sécurité civile', prerequis: 'Aucun prérequis', dateDebut: session.dateDebut,
      capacite: session.capacite, inscritLe: '2026-12-01T09:00:00Z',
    };
    const fixture = await creer(true, [inscription]);
    expect((fixture.nativeElement.textContent as string)).toContain('Vous êtes inscrit');
    expect(fixture.nativeElement.querySelector('.enroll')).toBeNull();
    expect(api.inscrire).not.toHaveBeenCalled();
  });

  it('désactive les inscriptions sur une session complète', async () => {
    const full: SessionFormationResponse = { ...session, placesRestantes: 0, inscrits: 18 };
    const fixture = await creer(true, [], [full]);
    const button = fixture.nativeElement.querySelector('.enroll') as HTMLButtonElement;
    expect(button.disabled).toBe(true);
  });

  it('bloque un double clic tant que la première inscription est en attente', async () => {
    const pending = new Subject<{ id: string; sessionId: string; apprenantUserId: string; inscritLe: string }>();
    const fixture = await creer(true);
    api.inscrire.mockReturnValue(pending);
    const button = fixture.nativeElement.querySelector('.enroll') as HTMLButtonElement;
    button.click();
    fixture.detectChanges();
    button.click();
    expect(api.inscrire).toHaveBeenCalledTimes(1);
    expect((fixture.nativeElement.querySelector('.enroll') as HTMLButtonElement).disabled).toBe(true);
    pending.next({ id: 'inscription-a', sessionId: session.id, apprenantUserId: 'apprenant-a', inscritLe: '2026-12-05T09:00:00Z' });
    pending.complete();
    fixture.detectChanges();
    expect(toast.ok).toHaveBeenCalledWith('Inscription confirmée.');
    expect(api.sessions).toHaveBeenCalledTimes(2);
  });

  it('rafraîchit la disponibilité et les inscriptions après un conflit 409', async () => {
    const fixture = await creer(true);
    api.inscrire.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409, error: { code: 'SESSION_COMPLETE' } })));
    (fixture.nativeElement.querySelector('.enroll') as HTMLButtonElement).click();
    expect(api.sessions).toHaveBeenCalledTimes(2);
    expect(api.mesInscriptions).toHaveBeenCalledTimes(2);
  });
});
