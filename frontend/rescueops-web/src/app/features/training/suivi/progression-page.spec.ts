import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { ProgressionApi } from '../api/progression.api';
import { TrainingApi } from '../api/training.api';
import {
  EtapeProgressionResponse, FormationResponse, ProgressionFormationResponse, SuiviApprenantResponse,
  TrainingPageResponse,
} from '../data/training.models';
import { ProgressionPage } from './progression-page';

const formation: FormationResponse = {
  id: 'formation-1', titre: 'Coordination des interventions', prerequis: 'Premiers secours', scenarioSimulation: null,
  niveauSimulation: 2, statut: 'PUBLIEE', creeLe: '2026-12-01T09:00:00Z',
};

const page = <T>(content: T[], total = content.length, current = 0, size = 20): TrainingPageResponse<T> => {
  const totalPages = Math.ceil(total / size);
  return { content, page: current, size, totalElements: total, totalPages, first: current === 0, last: totalPages === 0 || current >= totalPages - 1 };
};

const qcm: EtapeProgressionResponse = {
  id: 'evaluation-1', type: 'EVALUATION', numero: 1, titre: 'QCM 1', statut: 'TERMINEE', tentatives: 2,
  meilleurScoreSur100: 80, dernierScoreSur100: 60, reussie: false, derniereActivite: '2026-12-02T12:00:00Z', executionEnCoursId: null,
};
const simulation: EtapeProgressionResponse = {
  id: 'scenario-1', type: 'SIMULATION', numero: 1, titre: 'Coordonner les renforts', statut: 'EN_COURS', tentatives: 1,
  meilleurScoreSur100: null, dernierScoreSur100: null, reussie: null, derniereActivite: '2026-12-02T13:00:00Z', executionEnCoursId: 'execution-1',
};

const progress = (steps: EtapeProgressionResponse[] = [qcm, simulation]): ProgressionFormationResponse => ({
  formationId: formation.id, formationTitre: formation.titre, prerequis: formation.prerequis,
  inscriptions: [{ sessionId: 'session-1', dateDebut: '2027-01-10T09:00:00Z', inscritLe: '2026-12-01T09:00:00Z' }],
  etapesAccomplies: steps.filter((step) => step.statut === 'TERMINEE').length,
  etapesApplicables: steps.length, progressionPourcent: steps.length ? 50 : null, etapes: steps,
  certifications: [{ evaluationId: 'evaluation-1', numeroEvaluation: 1, statut: 'A_DELIVRER', certificationId: null, valideJusquAu: null }],
});

describe('ProgressionPage', () => {
  let roles: string[];
  let training: { formationsGestion: ReturnType<typeof vi.fn> };
  let api: { maProgression: ReturnType<typeof vi.fn>; progressionFormation: ReturnType<typeof vi.fn> };
  let fixture: ComponentFixture<ProgressionPage>;

  beforeEach(async () => {
    roles = ['APPRENANT'];
    training = { formationsGestion: vi.fn(() => of(page([formation]))) };
    api = {
      maProgression: vi.fn(() => of(page([progress()]))),
      progressionFormation: vi.fn(() => of(page([
        { apprenantUserId: 'learner-1', apprenantDisplayName: 'Amina Diallo', progression: progress() },
      ]))),
    };
    await TestBed.configureTestingModule({
      imports: [ProgressionPage],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { hasRole: (role: string) => roles.includes(role) } },
        { provide: TrainingApi, useValue: training },
        { provide: ProgressionApi, useValue: api },
      ],
    }).compileComponents();
  });

  function creer(): HTMLElement {
    fixture = TestBed.createComponent(ProgressionPage);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('présente les étapes, résultats, inscription, condition de certification et reprise renvoyés par le serveur', () => {
    const element = creer();
    expect(api.maProgression).toHaveBeenCalledWith(0, 20);
    expect(element.textContent).toContain('Coordination des interventions');
    expect(element.textContent).toContain('Inscrit');
    expect(element.textContent).toContain('50%');
    expect(element.textContent).toContain('meilleur résultat 80/100');
    expect(element.textContent).toContain('seuil non atteint');
    expect(element.textContent).toContain('Réussite acquise · délivrance à effectuer');
    const resume = element.querySelector<HTMLAnchorElement>('a.simulation-resume');
    expect(resume?.textContent).toContain('Reprendre');
    expect(resume?.getAttribute('href')).toContain('executionId=execution-1');
  });

  it('ne fabrique pas de pourcentage lorsqu’aucune étape pédagogique ne s’applique', () => {
    api.maProgression.mockReturnValueOnce(of(page([progress([])])));
    const element = creer();
    expect(element.textContent).toContain('Progression non calculable');
    expect(element.textContent).toContain('Aucune étape applicable');
    expect(element.querySelector('[role="progressbar"]')).toBeNull();
    expect(element.textContent).not.toContain('0%');
  });

  it('charge les formations autorisées et filtre les apprenants selon leur avancement', () => {
    roles = ['FORMATEUR'];
    const learnerInProgress: SuiviApprenantResponse = {
      apprenantUserId: 'learner-1', apprenantDisplayName: 'Amina Diallo', progression: progress(),
    };
    const learnerNoSteps: SuiviApprenantResponse = {
      apprenantUserId: 'learner-2', apprenantDisplayName: null, progression: progress([]),
    };
    api.progressionFormation.mockReturnValueOnce(of(page([learnerInProgress, learnerNoSteps])));
    const element = creer();
    expect(training.formationsGestion).toHaveBeenCalledWith(0, 100);
    expect(api.progressionFormation).toHaveBeenCalledWith('formation-1', 0, 100);
    expect(element.textContent).toContain('Amina Diallo');
    expect(element.textContent).toContain('Identité indisponible');
    const filter = element.querySelector<HTMLSelectElement>('#progression-etat')!;
    filter.value = 'SANS_ETAPE';
    filter.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(element.textContent).not.toContain('Amina Diallo');
    expect(element.textContent).toContain('Identité indisponible');
    expect(element.textContent).toContain('1 affiché');
  });

  it('présente un état de chargement en erreur et permet la nouvelle tentative', () => {
    api.maProgression.mockReturnValueOnce(throwError(() => new Error('offline'))).mockReturnValue(of(page([])));
    const element = creer();
    expect(element.querySelector('[role="alert"]')?.textContent).toContain('n’a pas pu être chargée');
    const retry = Array.from(element.querySelectorAll('button')).find((button) => button.textContent?.includes('Réessayer'))!;
    retry.click();
    fixture.detectChanges();
    expect(api.maProgression).toHaveBeenCalledTimes(2);
    expect(element.textContent).toContain('Aucune inscription');
  });

  it('affiche le dernier jour de validité tel qu’il est enregistré', () => {
    api.maProgression.mockReturnValue(of(page([{
      ...progress(),
      certifications: [{ evaluationId: 'evaluation-1', numeroEvaluation: 1, statut: 'VALIDE', certificationId: 'c-1', valideJusquAu: '2028-12-28' }],
    } as ProgressionFormationResponse])));
    expect(creer().textContent).toMatch(/28 d[ée]c\S* 2028/i);
  });
});
