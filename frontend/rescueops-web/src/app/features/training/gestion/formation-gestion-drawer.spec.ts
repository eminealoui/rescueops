import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { TestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { Confirm } from '../../../core/ui/confirm';
import { ToastService } from '../../../core/ui/toast.service';
import { TrainingApi } from '../api/training.api';
import { FormationResponse, SessionFormationResponse } from '../data/training.models';
import { FormationGestionDrawer } from './formation-gestion-drawer';

const formation: FormationResponse = { id: 'formation-a', titre: 'Sécurité civile', prerequis: 'Secourisme', scenarioSimulation: null, niveauSimulation: 1, statut: 'BROUILLON', creeLe: '2026-12-05T09:00:00Z' };
const session: SessionFormationResponse = { id: 'session-a', formationId: formation.id, dateDebut: '2099-12-10T08:00:00Z', capacite: 12, inscrits: 3, placesRestantes: 9 };

describe('FormationGestionDrawer', () => {
  let api: { formation: ReturnType<typeof vi.fn>; sessions: ReturnType<typeof vi.fn>; session: ReturnType<typeof vi.fn>; creerSession: ReturnType<typeof vi.fn>; modifierSession: ReturnType<typeof vi.fn>; annulerSession: ReturnType<typeof vi.fn> };
  let demander: ReturnType<typeof vi.fn>;
  let toast: { ok: ReturnType<typeof vi.fn> };

  async function creer() {
    api = {
      formation: vi.fn(() => of(formation)), sessions: vi.fn(() => of([session])),
      session: vi.fn(() => of(session)), creerSession: vi.fn(() => of({ ...session, id: 'session-b' })),
      modifierSession: vi.fn(() => of(session)), annulerSession: vi.fn(() => of(session)),
    };
    toast = { ok: vi.fn() };
    demander = vi.fn(() => of(''));
    await TestBed.configureTestingModule({
      imports: [FormationGestionDrawer],
      providers: [
        { provide: DIALOG_DATA, useValue: { formation } }, { provide: DialogRef, useValue: { close: vi.fn() } },
        { provide: TrainingApi, useValue: api }, { provide: ToastService, useValue: toast },
        { provide: Confirm, useValue: { demander } },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(FormationGestionDrawer);
    fixture.detectChanges();
    return fixture;
  }

  it('charge le détail de formation et les sessions avec capacité et places restantes', async () => {
    const f = await creer();
    expect(api.formation).toHaveBeenCalledWith(formation.id);
    expect(api.sessions).toHaveBeenCalledWith(formation.id);
    expect((f.nativeElement.textContent as string)).toContain('3 inscrit(s)');
    expect((f.nativeElement.textContent as string)).toContain('9 place(s) restante(s) / 12');
  });

  it('appelle le point de détail pour une session sélectionnée', async () => {
    const f = await creer();
    const component = f.componentInstance as unknown as { chargerDetailSession(id: string): void };
    component.chargerDetailSession(session.id);
    f.detectChanges();
    expect(api.session).toHaveBeenCalledTimes(1);
    expect(api.session).toHaveBeenCalledWith(session.id);
    expect((f.nativeElement.textContent as string)).toContain('Détail de la session');
  });

  it('propose de réessayer quand le détail de session répond 404', async () => {
    const f = await creer();
    api.session.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 404 })));
    const component = f.componentInstance as unknown as { chargerDetailSession(id: string): void };
    component.chargerDetailSession(session.id);
    f.detectChanges();
    expect((f.nativeElement.textContent as string)).toContain('Réessayer le détail');
  });

  it('valide la capacité, convertit la date locale en UTC, crée puis rafraîchit les sessions', async () => {
    const f = await creer();
    const component = f.componentInstance as unknown as { sessionForm: { controls: { dateDebut: { setValue(v: string): void }; capacite: { setValue(v: number | null): void } }; invalid: boolean }; creerSession(): void };
    component.sessionForm.controls.dateDebut.setValue('2099-12-10T09:30');
    component.sessionForm.controls.capacite.setValue(14);
    component.creerSession();
    const expected = new Date(2099, 11, 10, 9, 30).toISOString();
    expect(api.creerSession).toHaveBeenCalledWith(formation.id, { dateDebut: expected, capacite: 14, dateFin: null, lieu: null });
    expect(toast.ok).toHaveBeenCalledWith('Session créée.');
    expect(api.sessions).toHaveBeenCalledTimes(2);
  });

  it('refuse une capacité nulle, négative ou décimale sans appeler l’API', async () => {
    const f = await creer();
    const component = f.componentInstance as unknown as { sessionForm: { controls: { dateDebut: { setValue(v: string): void }; capacite: { setValue(v: number | null): void } }; invalid: boolean }; creerSession(): void };
    component.sessionForm.controls.dateDebut.setValue('2099-12-10T09:30');
    for (const value of [0, -1, 1.5]) {
      component.sessionForm.controls.capacite.setValue(value);
      expect(component.sessionForm.invalid).toBe(true);
      component.creerSession();
    }
    expect(api.creerSession).not.toHaveBeenCalled();
  });

  it.each([400, 401, 403])('réactive le formulaire après une erreur de création HTTP %i', async (status) => {
    const f = await creer();
    const component = f.componentInstance as unknown as { sessionForm: { controls: { dateDebut: { setValue(v: string): void }; capacite: { setValue(v: number | null): void } } }; creerSession(): void; creationEnCours(): boolean; erreurCreation(): boolean };
    api.creerSession.mockReturnValue(throwError(() => new HttpErrorResponse({ status })));
    component.sessionForm.controls.dateDebut.setValue('2099-12-10T09:30');
    component.sessionForm.controls.capacite.setValue(4);
    component.creerSession();
    expect(component.creationEnCours()).toBe(false);
    expect(component.erreurCreation()).toBe(true);
  });

  it('bloque une double soumission pendant qu’une création de session est en attente', async () => {
    const f = await creer();
    const component = f.componentInstance as unknown as { sessionForm: { controls: { dateDebut: { setValue(v: string): void }; capacite: { setValue(v: number | null): void } } }; creerSession(): void; creationEnCours(): boolean };
    api.creerSession.mockReturnValue(new Subject<SessionFormationResponse>());
    component.sessionForm.controls.dateDebut.setValue('2099-12-10T09:30');
    component.sessionForm.controls.capacite.setValue(4);
    component.creerSession(); component.creerSession();
    expect(api.creerSession).toHaveBeenCalledTimes(1);
    expect(component.creationEnCours()).toBe(true);
  });

  it('refuse une date passée et une fin antérieure au début', async () => {
    const f = await creer();
    const component = f.componentInstance;
    component['sessionForm'].setValue({ dateDebut: '2020-01-10T09:30', dateFin: '', lieu: '', capacite: 4 });
    component['creerSession']();
    component['sessionForm'].setValue({ dateDebut: '2099-12-10T09:30', dateFin: '2099-12-10T08:30', lieu: '', capacite: 4 });
    component['creerSession']();
    expect(api.creerSession).not.toHaveBeenCalled();
  });

  it('préremplit puis enregistre la modification d’une session', async () => {
    const f = await creer();
    const component = f.componentInstance;
    component['modifierSession'](session);
    f.detectChanges();
    expect(f.nativeElement.textContent).toContain('Modifier la session');
    component['sessionForm'].patchValue({ lieu: ' Salle A ', capacite: 20 });
    component['creerSession']();
    expect(api.modifierSession).toHaveBeenCalledWith(session.id, { dateDebut: '2099-12-10T08:00:00.000Z', capacite: 20, dateFin: null, lieu: 'Salle A' });
    expect(api.creerSession).not.toHaveBeenCalled();
    expect(component['sessionEditee']()).toBeNull();
  });

  it('annule une session seulement après confirmation', async () => {
    const f = await creer();
    demander.mockReturnValueOnce(of(null));
    f.componentInstance['annulerSession'](session);
    expect(api.annulerSession).not.toHaveBeenCalled();
    f.componentInstance['annulerSession'](session);
    expect(api.annulerSession).toHaveBeenCalledWith(session.id);
    expect(toast.ok).toHaveBeenCalledWith('Session annulée.');
  });
});
