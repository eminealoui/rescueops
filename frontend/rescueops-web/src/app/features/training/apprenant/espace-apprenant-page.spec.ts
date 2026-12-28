import { HttpContext, HttpErrorResponse } from '@angular/common/http';
import { Dialog } from '@angular/cdk/dialog';
import { Overlay } from '@angular/cdk/overlay';
import { ComponentFixture } from '@angular/core/testing';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { Confirm } from '../../../core/ui/confirm';
import { AuthService } from '../../../core/auth/auth.service';
import { ERREUR_GEREE } from '../../../core/http/error.interceptor';
import { CertificationApi } from '../api/certification.api';
import { EvaluationApi } from '../api/evaluation.api';
import { SimulationApi } from '../api/simulation.api';
import { TrainingApi } from '../api/training.api';
import { TrainingPageResponse } from '../data/training.models';
import { EspaceApprenantPage } from './espace-apprenant-page';

function page<T>(content: T[] = [], current = 0, total = content.length, size = 10): TrainingPageResponse<T> {
  const totalPages = Math.ceil(total / size);
  return { content, page: current, size, totalElements: total, totalPages, first: current === 0, last: totalPages === 0 || current >= totalPages - 1 };
}

describe('EspaceApprenantPage', () => {
  let auth: { hasRole: ReturnType<typeof vi.fn> };
  let training: { desinscrire: ReturnType<typeof vi.fn>; mesInscriptions: ReturnType<typeof vi.fn>; session: ReturnType<typeof vi.fn> };
  let evaluation: { mesTentatives: ReturnType<typeof vi.fn> };
  let certification: { mesCertifications: ReturnType<typeof vi.fn>; telechargerPdf: ReturnType<typeof vi.fn> };
  let simulation: { monHistorique: ReturnType<typeof vi.fn>; execution: ReturnType<typeof vi.fn> };
  let dialog: { open: ReturnType<typeof vi.fn> };
  let fixture: ComponentFixture<EspaceApprenantPage>;

  beforeEach(async () => {
    auth = { hasRole: vi.fn((role: string) => role === 'APPRENANT' || role === 'FORMATEUR') };
    training = {
      desinscrire: vi.fn(() => of(undefined)),
      mesInscriptions: vi.fn(() => of(page())),
      session: vi.fn(() => of(null)),
    };
    evaluation = { mesTentatives: vi.fn(() => of(page())) };
    certification = {
      mesCertifications: vi.fn(() => of(page())),
      telechargerPdf: vi.fn(() => of(new Blob(['%PDF-1.7'], { type: 'application/pdf' }))),
    };
    simulation = { monHistorique: vi.fn(() => of(page())), execution: vi.fn(() => of(null)) };
    dialog = { open: vi.fn() };

    await TestBed.configureTestingModule({
      imports: [EspaceApprenantPage],
      providers: [
        { provide: AuthService, useValue: auth },
        { provide: TrainingApi, useValue: training },
        { provide: EvaluationApi, useValue: evaluation },
        { provide: CertificationApi, useValue: certification },
        { provide: SimulationApi, useValue: simulation },
        { provide: Dialog, useValue: dialog },
        { provide: Confirm, useValue: { demander: vi.fn(() => of('')) } },
        { provide: Overlay, useValue: { position: () => ({ global: () => ({ right: () => ({ top: () => ({}) }) }) }) } },
      ],
    }).compileComponents();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  function creer() {
    fixture = TestBed.createComponent(EspaceApprenantPage);
    fixture.detectChanges();
    return fixture;
  }

  function onglet(id: string): HTMLButtonElement {
    return fixture.nativeElement.querySelector(`#onglet-espace-${id}`) as HTMLButtonElement;
  }

  it('charge séparément les quatre historiques avec une première page bornée, sans transmettre userId', () => {
    creer();
    expect(training.mesInscriptions).toHaveBeenCalledWith(0, 10);
    expect(evaluation.mesTentatives).toHaveBeenCalledWith(0, 10);
    expect(certification.mesCertifications).toHaveBeenCalledWith(0, 10);
    expect(simulation.monHistorique).toHaveBeenCalledWith(0, 10);
    for (const spy of [training.mesInscriptions, evaluation.mesTentatives, certification.mesCertifications, simulation.monHistorique]) {
      expect(spy.mock.calls[0]).toEqual([0, 10]);
    }
  });

  it('télécharge le PDF personnel via Blob, utilise un nom sûr et libère son URL objet', () => {
    const pdf = new Blob(['%PDF-1.7'], { type: 'application/pdf' });
    const id = '123e4567-e89b-12d3-a456-426614174000';
    certification.mesCertifications.mockReturnValue(of(page([{
      id, evaluationId: 'evaluation-id', formationId: 'formation-id', titulaireUserId: 'learner-id',
      dateDelivrance: '2026-12-04T10:00:00Z', valideJusquAu: '2027-12-04', valide: true,
    }])));
    certification.telechargerPdf.mockReturnValue(of(pdf));
    const createUrl = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:rescueops-certificat');
    const revokeUrl = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      expect(this.download).toBe(`certificat-rescueops-${id}.pdf`);
      expect(this.href).toBe('blob:rescueops-certificat');
    });
    creer();
    vi.useFakeTimers();

    (fixture.nativeElement.querySelector('.certification-pdf-button') as HTMLButtonElement).click();

    expect(certification.telechargerPdf.mock.calls[0]?.[0]).toBe(id);
    const contexte = certification.telechargerPdf.mock.calls[0]?.[1] as HttpContext;
    expect(contexte.get(ERREUR_GEREE)).toBe(true);
    expect(createUrl).toHaveBeenCalledWith(pdf);
    expect(click).toHaveBeenCalledOnce();
    expect(revokeUrl).not.toHaveBeenCalled();
    vi.runOnlyPendingTimers();
    expect(revokeUrl).toHaveBeenCalledWith('blob:rescueops-certificat');
    vi.useRealTimers();
  });

  it('affiche une seule erreur maîtrisée si le téléchargement est indisponible', () => {
    certification.mesCertifications.mockReturnValue(of(page([{
      id: '123e4567-e89b-12d3-a456-426614174000', evaluationId: 'evaluation-id', formationId: 'formation-id',
      titulaireUserId: 'learner-id', dateDelivrance: '2026-12-04T10:00:00Z', valideJusquAu: '2027-12-04', valide: true,
    }])));
    certification.telechargerPdf.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 503 })));
    creer();
    (fixture.nativeElement.querySelector('.certification-pdf-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent).toContain('momentanément indisponible');
    const contexte = certification.telechargerPdf.mock.calls[0]?.[1] as HttpContext;
    expect(contexte.get(ERREUR_GEREE)).toBe(true);
  });

  it('ne déclenche pas le téléchargement si APPRENANT est retiré avant le clic', () => {
    certification.mesCertifications.mockReturnValue(of(page([{
      id: '123e4567-e89b-12d3-a456-426614174000', evaluationId: 'evaluation-id', formationId: 'formation-id',
      titulaireUserId: 'learner-id', dateDelivrance: '2026-12-04T10:00:00Z', valideJusquAu: '2027-12-04', valide: true,
    }])));
    creer();
    auth.hasRole.mockReturnValue(false);
    (fixture.nativeElement.querySelector('.certification-pdf-button') as HTMLButtonElement).click();
    expect(certification.telechargerPdf).not.toHaveBeenCalled();
  });

  it('affiche les champs retournés, les statuts et les scores sans les recalculer', () => {
    training.mesInscriptions.mockReturnValue(of(page([{
      inscriptionId: 'inscription-1', sessionId: 'session-1', formationId: 'formation-1', formationTitre: null,
      prerequis: '', dateDebut: '2026-12-10T09:00:00Z', capacite: 18, inscritLe: '2026-12-01T08:00:00Z',
    }])));
    evaluation.mesTentatives.mockReturnValue(of(page([{
      id: 'attempt-1', evaluationId: 'evaluation-1', formationId: 'formation-1', formationTitre: 'BF-17',
      scoreMinimal: 70, scoreSur100: 85.5, reussie: true, soumiseLe: '2026-12-03T11:00:00Z',
    }])));
    certification.mesCertifications.mockReturnValue(of(page([{
      id: 'certification-1', evaluationId: 'evaluation-1', formationId: 'formation-1', titulaireUserId: 'learner-1',
      dateDelivrance: '2026-12-04T10:00:00Z', valideJusquAu: '2027-12-04', valide: false, formationTitre: 'BF-17',
    }, {
      id: 'certification-2', evaluationId: 'evaluation-2', formationId: 'formation-unknown', titulaireUserId: 'learner-1',
      dateDelivrance: '2026-12-05T10:00:00Z', valideJusquAu: '2027-12-05', valide: true,
    }])));
    simulation.monHistorique.mockReturnValue(of(page([{
      id: 'execution-1', scenarioRevisionId: 'revision-1', scenarioKey: 'scenario-1', revision: 2,
      formationId: 'formation-1', scenarioTitre: 'Gestion de crise', apprenantUserId: 'learner-1', statut: 'TERMINEE',
      scoreSur100: 82.35, commenceeLe: '2026-12-02T09:00:00Z', termineeLe: '2026-12-02T09:15:00Z', reponses: [],
    }, {
      id: 'execution-2', scenarioRevisionId: 'revision-2', scenarioKey: 'scenario-2', revision: 1,
      formationId: 'formation-2', scenarioTitre: 'Exercice en cours', apprenantUserId: 'learner-1', statut: 'EN_COURS',
      scoreSur100: null, commenceeLe: '2026-12-05T09:00:00Z', termineeLe: null, reponses: [],
    }])));

    creer();
    expect(fixture.nativeElement.textContent).toContain('Titre non renseigné');
    expect(fixture.nativeElement.querySelectorAll('.indicator .num')[0]?.textContent?.trim()).toBe('1');
    const inscriptionPanel = fixture.nativeElement.querySelector('#panneau-espace-inscriptions') as HTMLElement;
    expect(inscriptionPanel.querySelector('.record-head')?.textContent ?? '').not.toContain('inscription-1');

    onglet('evaluations').click(); fixture.detectChanges();
    const evaluationPanel = fixture.nativeElement.querySelector('#panneau-espace-evaluations') as HTMLElement;
    expect(evaluationPanel.textContent).toContain('85.50');
    expect(evaluationPanel.textContent).toContain('Réussie');

    onglet('certifications').click(); fixture.detectChanges();
    const certificationPanel = fixture.nativeElement.querySelector('#panneau-espace-certifications') as HTMLElement;
    expect(certificationPanel.textContent).toContain('Expirée');
    expect(certificationPanel.querySelector('.record-card h4')?.textContent).toContain('BF-17');
    expect(Array.from(certificationPanel.querySelectorAll('.record-card h4')).map((node) => node.textContent?.trim())).toContain('Titre non renseigné');

    onglet('simulations').click(); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#panneau-espace-simulations').textContent).toContain('82.35');
    expect(fixture.nativeElement.querySelector('#panneau-espace-simulations').textContent).toContain('Terminée');
    expect(fixture.nativeElement.querySelector('#panneau-espace-simulations').textContent).toContain('En cours');
    expect(fixture.nativeElement.querySelector('#panneau-espace-simulations .score-unavailable').textContent).toBe('—');
    expect(fixture.nativeElement.textContent).not.toContain('learner-1');
  });

  it('garde une pagination serveur indépendante pour chaque historique', () => {
    training.mesInscriptions.mockImplementation((requestedPage: number, size: number) => of(page(
      [{ inscriptionId: `inscription-${requestedPage + 1}`, sessionId: 'session-1', formationId: 'formation-1', formationTitre: 'BF-16', prerequis: '', dateDebut: '2026-12-10T09:00:00Z', capacite: 18, inscritLe: '2026-12-01T08:00:00Z' }],
      requestedPage, 11, size,
    )));
    creer();
    const next = fixture.nativeElement.querySelector('#panneau-espace-inscriptions .pagination button:last-child') as HTMLButtonElement;
    next.click(); fixture.detectChanges();
    expect(training.mesInscriptions).toHaveBeenNthCalledWith(2, 1, 10);
    expect(fixture.nativeElement.querySelector('#panneau-espace-inscriptions .page-summary').textContent).toContain('Page 2 sur 2');
    expect(evaluation.mesTentatives).toHaveBeenCalledTimes(1);
    expect(certification.mesCertifications).toHaveBeenCalledTimes(1);
    expect(simulation.monHistorique).toHaveBeenCalledTimes(1);
  });

  it('isole un échec HTTP, permet de réessayer et rend les listes vides explicitement', () => {
    let attempts = 0;
    evaluation.mesTentatives.mockImplementation(() => {
      attempts += 1;
      return attempts === 1 ? throwError(() => new HttpErrorResponse({ status: 403 })) : of(page());
    });
    creer();
    onglet('evaluations').click(); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#panneau-espace-evaluations [role="alert"]')).not.toBeNull();
    (fixture.nativeElement.querySelector('#panneau-espace-evaluations button') as HTMLButtonElement).click(); fixture.detectChanges();
    expect(evaluation.mesTentatives).toHaveBeenCalledTimes(2);
    expect(fixture.nativeElement.querySelector('#panneau-espace-evaluations .empty-state').textContent).toContain('Aucune tentative');
    expect(fixture.nativeElement.querySelectorAll('.empty-state').length).toBe(4);
  });

  it('gère les onglets au clavier et conserve leurs panneaux accessibles dans le DOM', () => {
    creer();
    const first = onglet('inscriptions');
    first.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); fixture.detectChanges();
    expect(onglet('evaluations').getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(onglet('evaluations'));
    for (const id of ['inscriptions', 'evaluations', 'certifications', 'simulations']) {
      expect(fixture.nativeElement.querySelector(`#panneau-espace-${id}`)).not.toBeNull();
    }
  });

  it('fait défiler la barre horizontale jusqu’à l’onglet actif atteint au clavier', () => {
    creer();
    const tablist = fixture.nativeElement.querySelector('[role="tablist"]') as HTMLElement;
    const dernier = onglet('simulations');
    const rect = (left: number, right: number) => ({ left, right, top: 0, bottom: 40, width: right - left, height: 40, x: left, y: 0, toJSON: () => ({}) }) as DOMRect;
    vi.spyOn(tablist, 'getBoundingClientRect').mockReturnValue(rect(0, 100));
    vi.spyOn(dernier, 'getBoundingClientRect').mockReturnValue(rect(150, 250));
    onglet('inscriptions').dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true })); fixture.detectChanges();
    expect(document.activeElement).toBe(dernier);
    expect(tablist.scrollLeft).toBe(150);
  });

  it('ne charge aucune donnée si le compte ne possède pas APPRENANT', () => {
    auth.hasRole.mockReturnValue(false);
    creer();
    expect(training.mesInscriptions).not.toHaveBeenCalled();
    expect(evaluation.mesTentatives).not.toHaveBeenCalled();
    expect(certification.mesCertifications).not.toHaveBeenCalled();
    expect(simulation.monHistorique).not.toHaveBeenCalled();
  });

  it('ouvre les détails uniquement avec les identifiants retournés par les historiques', () => {
    training.mesInscriptions.mockReturnValue(of(page([{
      inscriptionId: 'inscription-1', sessionId: 'session-a', formationId: 'formation-a', formationTitre: 'BF-17',
      prerequis: '', dateDebut: '2026-12-10T09:00:00Z', capacite: 18, inscritLe: '2026-12-01T08:00:00Z',
    }])));
    creer();
    (fixture.nativeElement.querySelector('.detail-action') as HTMLButtonElement).click();
    expect(dialog.open).toHaveBeenCalled();
    expect(dialog.open.mock.calls[0]?.[1]?.data).toEqual(expect.objectContaining({ type: 'inscription', inscription: expect.objectContaining({ sessionId: 'session-a' }) }));
  });

  it('affiche le titre et le numéro fournis avec la certification', () => {
    training.mesInscriptions.mockReturnValue(of(page([{
      inscriptionId: 'inscription-a', sessionId: 'session-a', formationId: 'formation-a', formationTitre: 'Formation réelle depuis inscription',
      prerequis: '', dateDebut: '2026-12-10T09:00:00Z', capacite: 18, inscritLe: '2026-12-01T08:00:00Z',
    }])));
    evaluation.mesTentatives.mockReturnValue(of(page([{
      id: 'attempt-a', evaluationId: 'evaluation-a', formationId: 'formation-a', formationTitre: null,
      scoreMinimal: 70, scoreSur100: 80, reussie: true, soumiseLe: '2026-12-03T11:00:00Z',
    }])));
    certification.mesCertifications.mockReturnValue(of(page([{
      id: 'certificate-a', evaluationId: 'evaluation-a', formationId: 'formation-a', titulaireUserId: 'learner-a',
      dateDelivrance: '2026-12-04T10:00:00Z', valideJusquAu: '2027-12-04', valide: true, formationTitre: 'Formation réelle', numero: 'CERT-2026-00007',
    }])));
    creer();
    onglet('certifications').click(); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#panneau-espace-certifications .record-card h4').textContent).toContain('Formation réelle');
    expect(fixture.nativeElement.querySelector('#panneau-espace-certifications').textContent).toContain('CERT-2026-00007');
    expect(training.mesInscriptions).toHaveBeenCalledTimes(1);
    expect(evaluation.mesTentatives).toHaveBeenCalledTimes(1);
  });

  it('permet de quitter une session à venir, mais ni une session annulée ni une session passée', () => {
    const base = {
      inscriptionId: 'a', sessionId: 'session-a', formationId: 'formation-a', formationTitre: 'Secourisme',
      prerequis: '', dateDebut: '2099-12-10T09:00:00Z', capacite: 18, inscritLe: '2026-12-01T08:00:00Z', lieu: 'Salle B',
    };
    training.mesInscriptions.mockReturnValue(of(page([
      base, { ...base, inscriptionId: 'b', sessionAnnuleeLe: '2026-12-02T08:00:00Z' },
      { ...base, inscriptionId: 'c', dateDebut: '2020-01-01T09:00:00Z' },
    ])));
    creer();
    const panneau = fixture.nativeElement.querySelector('#panneau-espace-inscriptions') as HTMLElement;
    expect(panneau.textContent).toContain('Session annulée');
    expect(panneau.textContent).toContain('Salle B');
    const boutons = Array.from(panneau.querySelectorAll('button')).filter((b) => b.textContent?.trim() === 'Se désinscrire');
    expect(boutons).toHaveLength(1);
    boutons[0].click();
    expect(training.desinscrire).toHaveBeenCalledWith('session-a');
    expect(training.mesInscriptions).toHaveBeenCalledTimes(2);
  });
});
