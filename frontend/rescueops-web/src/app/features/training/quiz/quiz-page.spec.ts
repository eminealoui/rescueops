import { Dialog } from '@angular/cdk/dialog';
import { Overlay } from '@angular/cdk/overlay';
import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { Confirm } from '../../../core/ui/confirm';
import { AuthService } from '../../../core/auth/auth.service';
import { EvaluationApi } from '../api/evaluation.api';
import { TrainingApi } from '../api/training.api';
import {
  EvaluationResponse, EvaluationResultatResponse, FormationResponse, InscriptionHistoriqueResponse, TrainingPageResponse,
} from '../data/training.models';
import { QuizPage } from './quiz-page';

const formation: FormationResponse = {
  id: 'formation-a', titre: 'Secourisme avancé', prerequis: 'Initiation', scenarioSimulation: null,
  niveauSimulation: 2, statut: 'PUBLIEE', creeLe: '2026-12-01T09:00:00Z',
};
const evaluation: EvaluationResponse = {
  id: 'evaluation-a', formationId: formation.id, scoreMinimal: 70, creeLe: '2026-12-02T10:00:00Z',
  questions: [{ id: 'question-a', enonce: 'Quel geste ?', ordre: 1, options: [{ id: 'option-a', texte: 'Premier choix', ordre: 1 }, { id: 'option-b', texte: 'Second choix', ordre: 2 }] }],
};
const quatreQuestions: EvaluationResponse = {
  ...evaluation, id: 'evaluation-b', scoreMinimal: 75,
  questions: Array.from({ length: 4 }, (_, i) => ({ ...evaluation.questions[0], id: `question-${i + 1}`, ordre: i + 1 })),
};
const inscription: InscriptionHistoriqueResponse = {
  inscriptionId: 'inscription-a', sessionId: 'session-a', formationId: formation.id, formationTitre: formation.titre,
  prerequis: formation.prerequis, dateDebut: '2026-12-10T09:00:00Z', capacite: 20, inscritLe: '2026-12-01T08:00:00Z',
};
const page = <T>(content: T[], current = 0, total = content.length, size = 12): TrainingPageResponse<T> => {
  const totalPages = Math.ceil(total / size);
  return { content, page: current, size, totalElements: total, totalPages, first: current === 0, last: totalPages === 0 || current >= totalPages - 1 };
};

describe('QuizPage', () => {
  let roles: string[];
  let training: { formationsGestion: ReturnType<typeof vi.fn>; mesInscriptions: ReturnType<typeof vi.fn> };
  let evaluationApi: { pourFormation: ReturnType<typeof vi.fn>; resultats: ReturnType<typeof vi.fn>; gestion: ReturnType<typeof vi.fn>; changerActivation: ReturnType<typeof vi.fn> };
  let dialog: { open: ReturnType<typeof vi.fn> };
  let fixture: ComponentFixture<QuizPage>;
  let requestedFormationId: string | null;

  beforeEach(async () => {
    roles = ['FORMATEUR'];
    requestedFormationId = null;
    training = {
      formationsGestion: vi.fn(() => of(page([formation]))),
      mesInscriptions: vi.fn(() => of(page([inscription]))),
    };
    evaluationApi = {
      pourFormation: vi.fn(() => of([evaluation])),
      resultats: vi.fn(() => of(page<EvaluationResultatResponse>([]))),
      gestion: vi.fn(() => of({ id: evaluation.id, formationId: formation.id, scoreMinimal: 70, tentativesMax: null, active: true, nombreTentatives: 1, questions: [] })),
      changerActivation: vi.fn(() => of({})),
    };
    dialog = { open: vi.fn(() => ({ closed: of(undefined) })) };
    await TestBed.configureTestingModule({
      imports: [QuizPage],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: { get: (key: string) => key === 'formationId' ? requestedFormationId : null } } } },
        { provide: AuthService, useValue: { hasRole: (role: string) => roles.includes(role) } },
        { provide: TrainingApi, useValue: training },
        { provide: EvaluationApi, useValue: evaluationApi },
        { provide: Dialog, useValue: dialog },
        { provide: Confirm, useValue: { demander: vi.fn(() => of('')) } },
        { provide: Overlay, useValue: { position: () => ({ global: () => ({ right: () => ({ top: () => ({}) }) }) }) } },
      ],
    }).compileComponents();
  });

  function creer(): ComponentFixture<QuizPage> {
    fixture = TestBed.createComponent(QuizPage);
    fixture.detectChanges();
    return fixture;
  }

  it('charge les formations de gestion de manière paginée puis les QCM de la formation sélectionnée', () => {
    const f = creer();
    expect(training.formationsGestion).toHaveBeenCalledWith(0, 12);
    expect(training.mesInscriptions).not.toHaveBeenCalled();
    expect(evaluationApi.pourFormation).toHaveBeenCalledWith(formation.id);
    expect(f.nativeElement.textContent).toContain('Secourisme avancé');
    expect(f.nativeElement.textContent).toContain('1 question');
    expect(f.nativeElement.textContent).toContain('70 / 100');
    expect(f.nativeElement.textContent).toContain('Consulter le QCM');
    expect(f.nativeElement.textContent).toContain('Voir les résultats');
    expect(f.nativeElement.textContent).not.toContain('Passer cette évaluation');
  });

  it('ouvre le QCM demandé depuis la progression même si la formation est sur une page d’inscriptions suivante', () => {
    roles = ['APPRENANT'];
    requestedFormationId = 'formation-b';
    const secondeInscription: InscriptionHistoriqueResponse = {
      ...inscription, inscriptionId: 'inscription-b', formationId: 'formation-b', formationTitre: 'Coordination',
    };
    training.mesInscriptions.mockReturnValueOnce(of(page([inscription], 0, 13, 12)))
      .mockReturnValueOnce(of(page([secondeInscription], 1, 13, 12)));
    const f = creer();
    expect(training.mesInscriptions).toHaveBeenNthCalledWith(1, 0, 12);
    expect(training.mesInscriptions).toHaveBeenNthCalledWith(2, 1, 12);
    expect(evaluationApi.pourFormation).toHaveBeenCalledWith('formation-b');
    expect((f.nativeElement as HTMLElement).querySelector<HTMLSelectElement>('#quiz-learner-formation')?.value).toBe('formation-b');
  });

  it('charge les résultats uniquement à la demande et suit la pagination serveur', () => {
    const row: EvaluationResultatResponse = {
      id: 'attempt-a', evaluationId: evaluation.id, apprenantUserId: 'learner-uuid',
      scoreSur100: 87.5, reussie: true, soumiseLe: '2026-12-03T11:00:00Z', apprenantDisplayName: 'Amina Diallo',
    };
    evaluationApi.resultats.mockReturnValue(of(page([row], 0, 25, 12)));
    const f = creer();
    expect(evaluationApi.resultats).not.toHaveBeenCalled();
    const button = Array.from(f.nativeElement.querySelectorAll('.evaluation-card button')).find((node) => (node as HTMLElement).textContent?.includes('résultats')) as HTMLButtonElement;
    button.click(); f.detectChanges();
    expect(evaluationApi.resultats).toHaveBeenCalledWith(evaluation.id, 0, 12);
    expect(f.nativeElement.querySelector('.results-grid').textContent).toContain('87.50');
    expect(f.nativeElement.textContent).toContain('Amina Diallo');
    expect(f.nativeElement.textContent).not.toContain('learner-uuid');
    expect(f.nativeElement.querySelector('.results-section .pagination .page-summary').textContent).toContain('25 tentative(s)');

    evaluationApi.resultats.mockReturnValueOnce(of(page([row], 1, 25, 12)));
    (f.nativeElement.querySelector('.results-section .pagination button:last-child') as HTMLButtonElement).click();
    expect(evaluationApi.resultats).toHaveBeenLastCalledWith(evaluation.id, 1, 12);
  });

  it('identifie le QCM de quatre questions et place le focus sur ses résultats, même si les dates sont identiques', async () => {
    evaluationApi.pourFormation.mockReturnValue(of([{ ...evaluation, scoreMinimal: 100 }, quatreQuestions]));
    const f = creer();
    const root: HTMLElement = f.nativeElement;
    const buttons = root.querySelectorAll<HTMLButtonElement>('.evaluation-card .card-actions [data-action="resultats"]');
    buttons[1].click();
    f.detectChanges();
    await f.whenStable();

    expect(evaluationApi.resultats).toHaveBeenCalledWith(quatreQuestions.id, 0, 12);
    expect(Array.from(root.querySelectorAll('.indicator .value'), el => el.textContent)).toEqual(['1', '2', '4', '75 / 100']);
    expect(root.querySelector('.evaluation-card[aria-current="true"]')).toBe(buttons[1].closest('article'));
    expect(root.querySelector('.selected-evaluation')?.textContent).toContain('4 questions · seuil 75 / 100');
    const titre = root.querySelector<HTMLElement>('#quiz-results-title')!;
    expect(titre.textContent).toContain('du QCM 2');
    expect(buttons[1].getAttribute('aria-controls')).toBe(root.querySelector('.results-section')?.id);
    expect(document.activeElement).toBe(titre);
    expect(root.querySelector('.results-section')?.textContent).toContain('Aucune tentative');

    const scroll = vi.fn();
    titre.scrollIntoView = scroll;
    buttons[0].click();
    f.detectChanges();
    await f.whenStable();
    expect(scroll).toHaveBeenCalled();
    expect(titre.textContent).toContain('du QCM 1');
    expect(root.querySelector('.evaluation-card[aria-current="true"]')).toBe(buttons[0].closest('article'));
    expect(root.querySelector('.selected-evaluation')?.textContent).toContain('1 question · seuil 100 / 100');
  });

  it('conserve les résultats du dernier QCM cliqué si la première réponse arrive en retard', () => {
    const lente = new Subject<TrainingPageResponse<EvaluationResultatResponse>>();
    const tentative: EvaluationResultatResponse = {
      id: 'tentative-b', evaluationId: quatreQuestions.id, apprenantUserId: 'apprenant-b',
      scoreSur100: 75, reussie: true, soumiseLe: '2026-12-03T11:00:00Z', apprenantDisplayName: 'Karim Ben Ali',
    };
    evaluationApi.pourFormation.mockReturnValue(of([evaluation, quatreQuestions]));
    evaluationApi.resultats.mockReturnValueOnce(lente).mockReturnValueOnce(of(page([tentative])));
    const f = creer();
    const root: HTMLElement = f.nativeElement;
    const buttons = root.querySelectorAll<HTMLButtonElement>('.evaluation-card .card-actions [data-action="resultats"]');
    buttons[0].click();
    f.detectChanges();
    expect(root.querySelector('.results-section')?.getAttribute('aria-busy')).toBe('true');
    buttons[1].click();
    f.detectChanges();
    lente.next(page([]));
    f.detectChanges();

    expect(root.querySelector('.result-card')?.textContent).toContain('Karim Ben Ali');
    expect(root.querySelector('.results-section')?.getAttribute('aria-busy')).toBe('false');
    expect(lente.observed).toBe(false);
  });

  it('annule les résultats en cours et retire la sélection lorsque la formation change', () => {
    const autreFormation = { ...formation, id: 'formation-b', titre: 'Premiers secours' };
    training.formationsGestion.mockReturnValue(of(page([formation, autreFormation])));
    evaluationApi.pourFormation.mockReturnValueOnce(of([evaluation, quatreQuestions])).mockReturnValueOnce(of([]));
    const attente = new Subject<TrainingPageResponse<EvaluationResultatResponse>>();
    evaluationApi.resultats.mockReturnValue(attente);
    const f = creer();
    const root: HTMLElement = f.nativeElement;
    root.querySelector<HTMLButtonElement>('.evaluation-card:last-child .card-actions [data-action="resultats"]')!.click();
    f.detectChanges();
    expect(attente.observed).toBe(true);

    const choix = root.querySelector<HTMLSelectElement>('#quiz-management-formation')!;
    choix.value = autreFormation.id;
    choix.dispatchEvent(new Event('change'));
    f.detectChanges();
    expect(attente.observed).toBe(false);
    expect(root.querySelector('.results-section')).toBeNull();
    expect(root.querySelector('.evaluation-card[aria-current]')).toBeNull();
    expect(root.textContent).toContain('Aucun QCM');
  });

  it('utilise les inscriptions personnelles de l’APPRENANT et n’envoie aucun userId', () => {
    roles = ['APPRENANT'];
    const f = creer();
    expect(training.mesInscriptions).toHaveBeenCalledWith(0, 12);
    expect(training.formationsGestion).not.toHaveBeenCalled();
    expect(evaluationApi.pourFormation).toHaveBeenCalledWith(formation.id);
    expect(f.nativeElement.textContent).toContain('Vos évaluations accessibles');
    expect(f.nativeElement.textContent).toContain('Passer cette évaluation');
    expect(f.nativeElement.textContent).toContain('Consulter mon historique');
    const start = Array.from(f.nativeElement.querySelectorAll('.evaluation-card button')).find((node) => (node as HTMLElement).textContent?.includes('Passer')) as HTMLButtonElement;
    start.click();
    expect(dialog.open).toHaveBeenCalled();
    expect(dialog.open.mock.calls[0]![1]).toMatchObject({ data: { evaluationId: evaluation.id }, restoreFocus: true });
    expect(training.mesInscriptions.mock.calls[0]).toEqual([0, 12]);
  });

  it('ne donne pas à ADMIN seul les actions ou données du rôle APPRENANT', () => {
    roles = ['ADMIN'];
    const f = creer();
    expect(training.formationsGestion).toHaveBeenCalledWith(0, 12);
    expect(training.mesInscriptions).not.toHaveBeenCalled();
    expect(f.nativeElement.textContent).not.toContain('Passer cette évaluation');
    expect(f.nativeElement.textContent).not.toContain('Vos évaluations accessibles');
  });

  it('expose les deux parcours si le compte possède réellement les rôles FORMATEUR et APPRENANT', () => {
    roles = ['FORMATEUR', 'APPRENANT'];
    const f = creer();
    expect(training.formationsGestion).toHaveBeenCalledWith(0, 12);
    expect(training.mesInscriptions).toHaveBeenCalledWith(0, 12);
    const learnerTab = Array.from(f.nativeElement.querySelectorAll('.mode-switch button')).find((node) => (node as HTMLElement).textContent?.includes('Passer')) as HTMLButtonElement;
    learnerTab.click(); f.detectChanges();
    expect(f.nativeElement.textContent).toContain('Vos évaluations accessibles');
    expect(f.nativeElement.textContent).toContain('Passer cette évaluation');
  });

  it('affiche les états vides et les erreurs d’accès avec une nouvelle tentative', () => {
    roles = ['APPRENANT'];
    training.mesInscriptions.mockReturnValueOnce(of(page([])));
    const f = creer();
    expect(f.nativeElement.textContent).toContain('Aucune inscription');

    training.mesInscriptions.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 403 })));
    const instance = f.componentInstance as unknown as { chargerInscriptions(page: number): void };
    instance.chargerInscriptions(0); f.detectChanges();
    expect(f.nativeElement.querySelector('[role="alert"]')).not.toBeNull();
    expect(f.nativeElement.textContent).toContain('Réessayer');
  });

  it('ne modifie pas un QCM déjà passé et permet de le désactiver', () => {
    const f = creer();
    const bouton = (texte: string) => Array.from<HTMLButtonElement>(f.nativeElement.querySelectorAll('.evaluation-card button')).find((b) => b.textContent?.trim() === texte)!;
    bouton('Modifier').click(); f.detectChanges();
    expect(f.nativeElement.querySelector('app-training-evaluation-create-form')).toBeNull();
    bouton('Désactiver').click();
    expect(evaluationApi.changerActivation).toHaveBeenCalledWith(evaluation.id, false);
  });

  it('bloque le QCM quand l’apprenant n’a plus de tentative', () => {
    roles = ['APPRENANT'];
    requestedFormationId = formation.id;
    evaluationApi.pourFormation.mockReturnValue(of([{ ...evaluation, tentativesMax: 2, tentativesRestantes: 0 }]));
    const f = creer();
    f.detectChanges();
    expect(f.nativeElement.textContent).toContain('0 tentative(s) restante(s) sur 2');
    expect((f.nativeElement.querySelector('.evaluation-card .btn-primary') as HTMLButtonElement).disabled).toBe(true);
  });

  it('ouvre la première formation publiée et l’affiche réellement dans la liste', () => {
    const archivee: FormationResponse = { ...formation, id: 'formation-z', titre: 'Ancienne', statut: 'ARCHIVEE' };
    training.formationsGestion.mockReturnValue(of(page([archivee, formation])));
    const f = creer();
    expect(evaluationApi.pourFormation).toHaveBeenCalledWith(formation.id);
    expect((f.nativeElement.querySelector('#quiz-management-formation') as HTMLSelectElement).value).toBe(formation.id);
  });
});
