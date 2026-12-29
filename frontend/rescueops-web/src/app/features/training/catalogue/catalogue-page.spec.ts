import { Dialog } from '@angular/cdk/dialog';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { ToastService } from '../../../core/ui/toast.service';
import { FormationResponse } from '../data/training.models';
import { TrainingApi } from '../api/training.api';
import { CataloguePage } from './catalogue-page';

const formations: FormationResponse[] = [
  {
    id: 'formation-a', titre: 'Sécurité civile', prerequis: 'Aucun prérequis', scenarioSimulation: 'Accueil et orientation',
    niveauSimulation: 2, statut: 'PUBLIEE', creeLe: '2026-11-01T09:00:00Z',
  },
  {
    id: 'formation-b', titre: 'Premiers gestes', prerequis: 'Sécurité civile', scenarioSimulation: null,
    niveauSimulation: null, statut: 'PUBLIEE', creeLe: '2026-11-02T09:00:00Z',
  },
];

describe('CataloguePage', () => {
  let api: { formationsPubliees: ReturnType<typeof vi.fn> };
  let dialog: { open: ReturnType<typeof vi.fn> };
  let fixture: ComponentFixture<CataloguePage>;

  beforeEach(async () => {
    api = { formationsPubliees: vi.fn(() => of(formations)) };
    dialog = { open: vi.fn(() => ({ closed: of(false) })) };
    await TestBed.configureTestingModule({
      imports: [CataloguePage],
      providers: [
        { provide: TrainingApi, useValue: api },
        { provide: Dialog, useValue: dialog },
        { provide: AuthService, useValue: { hasRole: () => false } },
        { provide: ToastService, useValue: { ok: vi.fn() } },
      ],
    }).compileComponents();
  });

  function creerPage(): void {
    fixture = TestBed.createComponent(CataloguePage);
    fixture.detectChanges();
  }

  it('affiche le catalogue et des indicateurs calculés depuis la réponse API', () => {
    creerPage();
    const texte = fixture.nativeElement.textContent as string;
    expect(texte).toContain('MODULE 06 · FORMATIONS');
    expect(texte).toContain('Sécurité civile');
    expect(texte).toContain('Aucun prérequis');
    expect(texte).toContain('Niveau de simulation 2');
    expect(texte).toContain('2');
    expect(texte).toContain('1');
    expect(api.formationsPubliees).toHaveBeenCalledOnce();
  });

  it('filtre localement titre et prérequis, sans transformer les données API', () => {
    creerPage();
    const component = fixture.componentInstance as unknown as { recherche: { setValue(value: string): void }; niveauChoisi: { setValue(value: string): void } };
    component.recherche.setValue('SECURITE');
    fixture.detectChanges();
    let texte = fixture.nativeElement.textContent as string;
    expect(texte).toContain('Sécurité civile');
    expect(texte).toContain('Premiers gestes');

    component.niveauChoisi.setValue('2');
    fixture.detectChanges();
    texte = fixture.nativeElement.textContent as string;
    expect(texte).toContain('Sécurité civile');
    expect(texte).not.toContain('Premiers gestes');
  });

  it('ouvre le détail avec la formation exacte renvoyée par le backend', () => {
    creerPage();
    const bouton = fixture.nativeElement.querySelector('button[aria-label="Consulter Sécurité civile"]') as HTMLButtonElement;
    bouton.click();
    expect(dialog.open).toHaveBeenCalledOnce();
    expect(dialog.open.mock.calls[0]?.[1].data).toEqual({ formation: formations[0] });
  });

  it('présente un état vide distinct après un chargement réussi sans formation', async () => {
    api.formationsPubliees.mockReturnValue(of([]));
    creerPage();
    expect((fixture.nativeElement.textContent as string)).toContain('Aucune formation publiée');
  });

  it('présente une erreur récupérable puis relance le chargement', () => {
    api.formationsPubliees
      .mockReturnValueOnce(throwError(() => new Error('indisponible')))
      .mockReturnValueOnce(of(formations));
    creerPage();
    expect((fixture.nativeElement.textContent as string)).toContain('Le catalogue n’a pas pu être chargé');
    const retry = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    retry.click();
    fixture.detectChanges();
    expect(api.formationsPubliees).toHaveBeenCalledTimes(2);
    expect((fixture.nativeElement.textContent as string)).toContain('Sécurité civile');
  });
});
