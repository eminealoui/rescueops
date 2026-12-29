import { Dialog } from '@angular/cdk/dialog';
import { Overlay } from '@angular/cdk/overlay';
import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { SimulationApi } from '../api/simulation.api';
import { TrainingApi } from '../api/training.api';
import {
  FormationResponse, InscriptionHistoriqueResponse, SimulationExecutionHistoriqueResponse,
  SimulationScenarioResumeResponse, TrainingPageResponse,
} from '../data/training.models';
import { ExecutionDrawer } from './execution-drawer';
import { ScenarioDrawer } from './scenario-drawer';
import { SimulationsPage } from './simulations-page';

const formation: FormationResponse = {
  id: 'formation-1', titre: 'Secourisme', prerequis: 'Aucun', scenarioSimulation: null, niveauSimulation: null,
  statut: 'PUBLIEE', creeLe: '2026-12-01T09:00:00Z',
};
const inscription: InscriptionHistoriqueResponse = {
  inscriptionId: 'inscription-1', sessionId: 'session-1', formationId: 'formation-1', formationTitre: 'Secourisme',
  prerequis: 'Aucun', dateDebut: '2026-12-10T09:00:00Z', capacite: 10, inscritLe: '2026-12-01T08:00:00Z',
};
const resume = (p: Partial<SimulationScenarioResumeResponse>): SimulationScenarioResumeResponse => ({
  id: 'revision-1', scenarioKey: 'scenario-1', formationId: 'formation-1', revision: 1, titre: 'Zone inondée',
  description: 'Sécuriser', niveau: 2, statut: 'PUBLIEE', publieLe: '2026-12-01T10:00:00Z', ...p,
});
const revisions = [
  resume({ id: 'revision-2', revision: 2, statut: 'BROUILLON', publieLe: null }),
  resume({}),
  resume({ id: 'revision-3', scenarioKey: 'scenario-2', titre: 'Incendie', statut: 'ARCHIVEE' }),
];
const execution = (p: Partial<SimulationExecutionHistoriqueResponse>): SimulationExecutionHistoriqueResponse => ({
  id: 'execution-1', scenarioRevisionId: 'revision-1', scenarioKey: 'scenario-1', revision: 1, formationId: 'formation-1',
  scenarioTitre: 'Zone inondée', apprenantUserId: 'apprenant-1', statut: 'TERMINEE', scoreSur100: 75,
  commenceeLe: '2026-12-02T09:00:00Z', termineeLe: '2026-12-02T09:05:00Z', reponses: [], ...p,
});
const page = <T>(content: T[], current = 0, total = content.length, size = 12): TrainingPageResponse<T> => {
  const totalPages = Math.ceil(total / size);
  return { content, page: current, size, totalElements: total, totalPages, first: current === 0, last: totalPages === 0 || current >= totalPages - 1 };
};

describe('SimulationsPage', () => {
  let roles: string[];
  let training: Record<'formationsGestion' | 'mesInscriptions' | 'formation', ReturnType<typeof vi.fn>>;
  let api: Record<'pourFormation' | 'resultatsFormation' | 'monHistorique' | 'execution', ReturnType<typeof vi.fn>>;
  let resumeExecutionId: string | null;
  let dialog: { open: ReturnType<typeof vi.fn> };
  let fixture: ComponentFixture<SimulationsPage>;

  beforeEach(async () => {
    roles = ['FORMATEUR'];
    resumeExecutionId = null;
    training = {
      formationsGestion: vi.fn(() => of(page([formation]))),
      mesInscriptions: vi.fn(() => of(page([inscription, { ...inscription, inscriptionId: 'inscription-2', sessionId: 'session-2' }]))),
      formation: vi.fn(() => of(formation)),
    };
    api = {
      pourFormation: vi.fn(() => of(revisions)),
      resultatsFormation: vi.fn(() => of(page([execution({ apprenantUserId: 'apprenant-9', apprenantDisplayName: 'Amina Diallo' })]))),
      monHistorique: vi.fn(() => of(page([execution({}), execution({ id: 'execution-x', apprenantUserId: 'autre' })]))),
      execution: vi.fn(() => of(execution({ id: 'execution-1', statut: 'EN_COURS', scoreSur100: null }))),
    };
    dialog = { open: vi.fn(() => ({ closed: of(undefined) })) };
    await TestBed.configureTestingModule({
      imports: [SimulationsPage],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: { get: (key: string) => key === 'executionId' ? resumeExecutionId : null } } } },
        { provide: AuthService, useValue: { hasRole: (r: string) => roles.includes(r), utilisateur: () => ({ sub: 'apprenant-1' }) } },
        { provide: TrainingApi, useValue: training },
        { provide: SimulationApi, useValue: api },
        { provide: Dialog, useValue: dialog },
        { provide: Overlay, useValue: { position: () => ({ global: () => ({ right: () => ({ top: () => ({}) }) }) }) } },
      ],
    }).compileComponents();
  });

  function creer() {
    fixture = TestBed.createComponent(SimulationsPage);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }
  const bouton = (el: HTMLElement, texte: string) =>
    Array.from(el.querySelectorAll<HTMLButtonElement>('button')).find(b => b.textContent?.replace(/\s+/g, ' ').trim().startsWith(texte));

  it('formateur : charge ses formations, toutes les révisions groupées par scénario et les résultats de la formation', () => {
    const el = creer();
    expect(training.formationsGestion).toHaveBeenCalledWith(0, 12);
    expect(training.mesInscriptions).not.toHaveBeenCalled();
    expect(api.pourFormation).toHaveBeenCalledWith('formation-1');
    expect(api.resultatsFormation).toHaveBeenCalledWith('formation-1', 0, 12);
    expect(api.monHistorique).not.toHaveBeenCalled();
    expect(el.querySelectorAll('article.item').length).toBe(2);
    expect(el.textContent).toContain('Révision 2');
    expect(el.textContent).toContain('Brouillon');
    expect(el.textContent).toContain('Archivée');
    expect(el.querySelector('[aria-label="Choisir l’espace de simulation"]')).toBeNull();
  });

  it('formateur : ouvre le tiroir de création et celui d’une révision avec le contexte de brouillon existant', () => {
    const el = creer();
    bouton(el, 'Créer un scénario')!.click();
    expect(dialog.open).toHaveBeenLastCalledWith(ScenarioDrawer, expect.objectContaining({
      data: expect.objectContaining({ formationId: 'formation-1', resume: null, brouillonExistant: false }),
    }));
    const ouvrir = Array.from(el.querySelectorAll<HTMLButtonElement>('button')).filter(b => b.textContent?.includes('révision 1'))[0];
    ouvrir.click();
    expect(dialog.open).toHaveBeenLastCalledWith(ScenarioDrawer, expect.objectContaining({
      data: expect.objectContaining({ resume: revisions[1], brouillonExistant: true }),
    }));
  });

  it('formateur : affiche les résultats de la formation avec le nom de l’apprenant et le score serveur', () => {
    const el = creer();
    bouton(el, 'Résultats')!.click();
    fixture.detectChanges();
    expect(el.textContent).toContain('Exécutions de la formation');
    expect(el.textContent).toContain('75.00');
    expect(el.textContent).toContain('Amina Diallo');
    expect(el.textContent).not.toContain('apprenant-9');
    bouton(el, 'Voir le détail')!.click();
    expect(dialog.open).toHaveBeenLastCalledWith(ExecutionDrawer, expect.objectContaining({
      data: expect.objectContaining({ mode: 'gestion' }),
    }));
  });

  it('formateur : pagine les formations côté serveur', () => {
    training.formationsGestion.mockReturnValue(of(page([formation], 0, 30)));
    const el = creer();
    bouton(el, 'Page suivante')!.click();
    expect(training.formationsGestion).toHaveBeenLastCalledWith(1, 12);
  });

  it('apprenant : part de ses inscriptions dédoublonnées, ne propose que les scénarios publiés et démarre via le tiroir', () => {
    roles = ['APPRENANT'];
    const el = creer();
    expect(training.mesInscriptions).toHaveBeenCalledWith(0, 12);
    expect(training.formationsGestion).not.toHaveBeenCalled();
    expect(api.monHistorique).toHaveBeenCalledWith(0, 12);
    expect(api.resultatsFormation).not.toHaveBeenCalled();
    expect(el.querySelectorAll('#simulation-formation option').length).toBe(1);
    expect(el.textContent).not.toContain('Brouillon');
    expect(el.textContent).not.toContain('Incendie');
    expect(bouton(el, 'Créer un scénario')).toBeUndefined();
    bouton(el, 'Découvrir')!.click();
    expect(dialog.open).toHaveBeenLastCalledWith(ExecutionDrawer, expect.objectContaining({
      data: { mode: 'demarrage', scenario: revisions[1], formationTitre: 'Secourisme' },
    }));
  });

  it('apprenant : affiche uniquement son historique, et y bascule après fermeture du tiroir', () => {
    roles = ['APPRENANT'];
    dialog.open.mockReturnValue({ closed: of('historique') });
    const el = creer();
    bouton(el, 'Découvrir')!.click();
    fixture.detectChanges();
    expect(api.monHistorique).toHaveBeenCalledTimes(2);
    expect(el.textContent).toContain('Mon historique');
    expect(el.querySelectorAll('article.item').length).toBe(1);
    expect(el.textContent).not.toContain('Apprenant ·');
  });

  it('apprenant : ouvre directement la reprise demandée par le suivi après vérification serveur du propriétaire', () => {
    roles = ['APPRENANT'];
    resumeExecutionId = 'execution-1';
    const el = creer();
    expect(api.execution).toHaveBeenCalledWith('execution-1');
    expect(dialog.open).toHaveBeenCalledWith(ExecutionDrawer, expect.objectContaining({
      data: expect.objectContaining({ mode: 'personnel', execution: expect.objectContaining({ id: 'execution-1', statut: 'EN_COURS' }) }),
    }));
    expect(el.textContent).toContain('Simulations');
  });

  it('apprenant : refuse côté interface une reprise dont l’exécution ne lui appartient pas', () => {
    roles = ['APPRENANT'];
    resumeExecutionId = 'execution-foreign';
    api.execution.mockReturnValue(of(execution({ id: 'execution-foreign', apprenantUserId: 'another-learner', statut: 'EN_COURS' })));
    creer();
    expect(api.execution).toHaveBeenCalledWith('execution-foreign');
    expect(dialog.open).not.toHaveBeenCalledWith(ExecutionDrawer, expect.anything());
  });

  it('apprenant : signale l’erreur de chargement des scénarios et permet de réessayer', () => {
    roles = ['APPRENANT'];
    api.pourFormation.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 403 })));
    const el = creer();
    expect(el.textContent).toContain('Votre compte n’a pas accès à cette ressource.');
    bouton(el, 'Réessayer')!.click();
    fixture.detectChanges();
    expect(api.pourFormation).toHaveBeenCalledTimes(2);
    expect(el.textContent).toContain('Zone inondée');
  });

  it('compte multirôle : bascule en espace apprenant en filtrant les révisions de gestion et les formations non publiées', () => {
    roles = ['FORMATEUR', 'APPRENANT'];
    const el = creer();
    expect(el.querySelector('[aria-label="Choisir l’espace de simulation"]')).not.toBeNull();
    bouton(el, 'Espace apprenant')!.click();
    fixture.detectChanges();
    expect(training.formation).toHaveBeenCalledWith('formation-1');
    expect(el.textContent).not.toContain('Brouillon');
    expect(el.querySelectorAll('article.item').length).toBe(1);

    training.formation.mockReturnValue(of({ ...formation, statut: 'BROUILLON' }));
    api.pourFormation.mockClear();
    bouton(el, 'Gestion des simulations')!.click();
    bouton(el, 'Espace apprenant')!.click();
    fixture.detectChanges();
    expect(api.pourFormation).toHaveBeenCalledTimes(1);
    expect(el.textContent).toContain('Aucune simulation publiée accessible');
  });

  it('refuse l’écran à un compte sans rôle BF-18', () => {
    roles = ['GESTIONNAIRE_RESSOURCES'];
    const el = creer();
    expect(el.textContent).toContain('Votre compte ne permet pas d’accéder au simulateur.');
    expect(training.formationsGestion).not.toHaveBeenCalled();
    expect(training.mesInscriptions).not.toHaveBeenCalled();
  });
});
