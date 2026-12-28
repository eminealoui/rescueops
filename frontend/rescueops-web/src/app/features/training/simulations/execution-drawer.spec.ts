import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpContext, HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { ERREUR_GEREE } from '../../../core/http/error.interceptor';
import { Confirm } from '../../../core/ui/confirm';
import { SimulationApi } from '../api/simulation.api';
import {
  SimulationExecutionHistoriqueResponse, SimulationExecutionProgressResponse, SimulationScenarioApprenantResponse,
  SimulationScenarioGestionResponse, SimulationScenarioResumeResponse, SimulationSituationApprenantResponse,
} from '../data/training.models';
import { ExecutionData, ExecutionDrawer } from './execution-drawer';

const s1: SimulationSituationApprenantResponse = { id: 'situation-1', ordre: 1, titre: 'Arrivée', consigne: 'L’eau monte', actions: [
  { id: 'action-1', ordre: 1, libelle: 'Évaluer le courant' }, { id: 'action-2', ordre: 2, libelle: 'Entrer' },
] };
const s2: SimulationSituationApprenantResponse = { id: 'situation-2', ordre: 2, titre: 'Victime', consigne: 'Une victime appelle', actions: [
  { id: 'action-3', ordre: 1, libelle: 'Rassurer' }, { id: 'action-4', ordre: 2, libelle: 'Ignorer' },
] };
const scenario: SimulationScenarioResumeResponse = {
  id: 'revision-1', scenarioKey: 'scenario-1', formationId: 'formation-1', revision: 1, titre: 'Zone inondée',
  description: 'Sécuriser les lieux', niveau: 2, statut: 'PUBLIEE', publieLe: '2026-12-01T10:00:00Z',
};
const progression = (p: Partial<SimulationExecutionProgressResponse>): SimulationExecutionProgressResponse => ({
  executionId: 'execution-1', scenarioRevisionId: 'revision-1', statut: 'EN_COURS', situationCourante: s1,
  pointsObtenusPourEtapePrecedente: null, feedbackEtapePrecedente: null, scoreSur100: null,
  commenceeLe: '2026-12-02T09:00:00Z', termineeLe: null, ...p,
});
const execution: SimulationExecutionHistoriqueResponse = {
  id: 'execution-1', scenarioRevisionId: 'revision-1', scenarioKey: 'scenario-1', revision: 1, formationId: 'formation-1',
  scenarioTitre: 'Zone inondée', apprenantUserId: 'apprenant-1', statut: 'EN_COURS', scoreSur100: null,
  commenceeLe: '2026-12-02T09:00:00Z', termineeLe: null,
  reponses: [{ situationId: 'situation-1', situationTitre: 'Arrivée', actionId: 'action-1', actionChoisie: 'Évaluer le courant',
    pointsObtenus: 10, feedback: 'Bon choix', repondueLe: '2026-12-02T09:01:00Z' }],
};
const revisionV1: SimulationScenarioApprenantResponse = {
  id: 'revision-1', scenarioKey: 'scenario-1', revision: 1, titre: 'Zone inondée', description: null,
  niveau: 2, situations: [s1, s2],
};
const revisionGestion: SimulationScenarioGestionResponse = {
  id: 'revision-1', scenarioKey: 'scenario-1', formationId: 'formation-1', revision: 1, titre: 'Zone inondée', description: null,
  niveau: 2, statut: 'PUBLIEE', creePar: 'formateur-1', creeLe: '2026-12-01T09:00:00Z', publieLe: '2026-12-01T10:00:00Z',
  situations: [s1, s2].map(s => ({ ...s, pointsMax: 10, actions: s.actions.map(a => ({ ...a, feedback: 'Secret ' + a.id, points: 10 })) })),
};

describe('ExecutionDrawer', () => {
  let roles: string[];
  let api: Record<'demarrer' | 'repondre' | 'execution' | 'detail' | 'scenarioDeReprise', ReturnType<typeof vi.fn>>;
  let confirm: { demander: ReturnType<typeof vi.fn> };
  let ref: { close: ReturnType<typeof vi.fn> };
  let fixture: ComponentFixture<ExecutionDrawer>;

  beforeEach(() => {
    roles = ['APPRENANT'];
    api = {
      demarrer: vi.fn(() => of(progression({}))),
      repondre: vi.fn(),
      execution: vi.fn(() => of(execution)),
      detail: vi.fn(() => of(revisionGestion)),
      scenarioDeReprise: vi.fn(() => of(revisionV1)),
    };
    confirm = { demander: vi.fn(() => of('')) };
    ref = { close: vi.fn() };
  });

  async function creer(data: ExecutionData) {
    await TestBed.configureTestingModule({
      imports: [ExecutionDrawer],
      providers: [
        { provide: DIALOG_DATA, useValue: data },
        { provide: DialogRef, useValue: ref },
        { provide: AuthService, useValue: { hasRole: (r: string) => roles.includes(r), utilisateur: () => ({ sub: 'apprenant-1' }) } },
        { provide: SimulationApi, useValue: api },
        { provide: Confirm, useValue: confirm },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(ExecutionDrawer);
    fixture.detectChanges();
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  const bouton = (el: HTMLElement, texte: string) =>
    Array.from(el.querySelectorAll<HTMLButtonElement>('button')).find(b => b.textContent?.trim() === texte);
  const choisir = (el: HTMLElement, actionId: string) => {
    const radio = el.querySelector<HTMLInputElement>(`input[type="radio"][value="${actionId}"]`)!;
    radio.checked = true;
    radio.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  };

  it('déroule une tentative complète : démarrage confirmé, choix, feedback serveur puis score final serveur', async () => {
    const el = await creer({ mode: 'demarrage', scenario, formationTitre: 'Secourisme' });
    expect(el.textContent).toContain('Sécuriser les lieux');
    bouton(el, 'Démarrer')!.click();
    fixture.detectChanges();
    expect(confirm.demander).toHaveBeenCalledWith(expect.objectContaining({ action: 'Démarrer' }));
    expect(api.demarrer).toHaveBeenCalledWith('revision-1');
    expect(el.textContent).toContain('L’eau monte');
    expect(el.textContent).not.toContain('pts');
    expect(bouton(el, 'Valider mon choix')?.disabled).toBe(true);

    api.repondre.mockReturnValueOnce(of(progression({ situationCourante: s2, pointsObtenusPourEtapePrecedente: 10, feedbackEtapePrecedente: 'Bon choix' })));
    choisir(el, 'action-1');
    bouton(el, 'Valider mon choix')!.click();
    fixture.detectChanges();
    expect(api.repondre).toHaveBeenCalledWith('execution-1', { situationId: 'situation-1', actionId: 'action-1' });
    expect(el.textContent).toContain('Retour sur votre choix · 10 pts');
    expect(el.textContent).toContain('Bon choix');
    expect(el.textContent).toContain('Une victime appelle');

    api.repondre.mockReturnValueOnce(of(progression({
      statut: 'TERMINEE', situationCourante: null, pointsObtenusPourEtapePrecedente: 0, feedbackEtapePrecedente: 'Non',
      scoreSur100: 50, termineeLe: '2026-12-02T09:05:00Z',
    })));
    api.execution.mockReturnValueOnce(of({
      ...execution,
      statut: 'TERMINEE',
      scoreSur100: 50,
      termineeLe: '2026-12-02T09:05:00Z',
      reponses: [...execution.reponses, {
        situationId: 'situation-2', situationTitre: 'Victime', actionId: 'action-4', actionChoisie: 'Ignorer',
        pointsObtenus: 0, feedback: 'Non', repondueLe: '2026-12-02T09:05:00Z',
      }],
    }));
    choisir(el, 'action-4');
    bouton(el, 'Valider mon choix')!.click();
    fixture.detectChanges();
    expect(api.repondre).toHaveBeenLastCalledWith('execution-1', { situationId: 'situation-2', actionId: 'action-4' });
    expect(el.textContent).toContain('Simulation terminée');
    expect(el.textContent).toContain('50.00');
    expect(el.textContent).toContain('Parcours réellement effectué');
    expect(el.textContent).toContain('Évaluer le courant');
    expect(el.textContent).toContain('Ignorer');
    expect(el.textContent).toContain('Non');
    bouton(el, 'Mon historique')!.click();
    expect(ref.close).toHaveBeenCalledWith('historique');
  });

  it('affiche le refus métier 422 au démarrage sans bloquer un nouvel essai', async () => {
    api.demarrer.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 422, error: { code: 'INSCRIPTION_REQUISE', detail: 'L’apprenant doit être inscrit à une session de cette formation.' } })));
    const el = await creer({ mode: 'demarrage', scenario, formationTitre: 'Secourisme' });
    bouton(el, 'Démarrer')!.click();
    fixture.detectChanges();
    expect(el.textContent).toContain('L’apprenant doit être inscrit');
    expect(bouton(el, 'Démarrer')).toBeDefined();
  });

  it('bloque après une réponse 409 et vérifie l’exécution enregistrée au lieu de renvoyer le choix', async () => {
    api.repondre.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409, error: { code: 'REPONSE_DEJA_SOUMISE' } })));
    const el = await creer({ mode: 'demarrage', scenario, formationTitre: 'Secourisme' });
    bouton(el, 'Démarrer')!.click();
    fixture.detectChanges();
    choisir(el, 'action-1');
    bouton(el, 'Valider mon choix')!.click();
    fixture.detectChanges();
    expect(el.textContent).toContain('Conflit avec une opération récente');
    expect(bouton(el, 'Valider mon choix')).toBeUndefined();
    bouton(el, 'Vérifier l’exécution')!.click();
    fixture.detectChanges();
    expect(api.execution).toHaveBeenCalledWith('execution-1', expect.any(HttpContext));
    expect(api.repondre).toHaveBeenCalledTimes(1);
    expect(el.textContent).toContain('Décisions déjà enregistrées');
  });

  it('rejette une progression serveur incohérente au lieu d’afficher une étape locale', async () => {
    api.demarrer.mockReturnValue(of(progression({ scenarioRevisionId: 'autre' })));
    const el = await creer({ mode: 'demarrage', scenario, formationTitre: 'Secourisme' });
    bouton(el, 'Démarrer')!.click();
    fixture.detectChanges();
    expect(el.textContent).toContain('ne confirme pas l’enregistrement');
    expect(el.textContent).not.toContain('L’eau monte');
  });

  it('consulte son exécution en cours avec erreur gérée localement et reprend à l’étape suivante sans révéler le corrigé', async () => {
    api.scenarioDeReprise.mockReturnValue(of(revisionGestion));
    const el = await creer({ mode: 'personnel', execution });
    const contexte = api.execution.mock.calls[0][1] as HttpContext;
    expect(contexte.get(ERREUR_GEREE)).toBe(true);
    expect(el.textContent).toContain('Décisions déjà enregistrées');
    expect(el.textContent).toContain('Évaluer le courant');
    bouton(el, 'Reprendre')!.click();
    fixture.detectChanges();
    expect(api.scenarioDeReprise).toHaveBeenCalledWith('execution-1');
    expect(el.textContent).toContain('Une victime appelle');
    expect(el.textContent).not.toContain('Secret');
  });

  it('reprend V1 archivée après publication de V2 et termine la même tentative sans rejouer la première réponse', async () => {
    api.detail.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 404 })));
    const el = await creer({ mode: 'personnel', execution });
    expect(el.textContent).toContain('Évaluer le courant');
    bouton(el, 'Reprendre')!.click();
    fixture.detectChanges();
    expect(api.scenarioDeReprise).toHaveBeenCalledWith(execution.id);
    expect(api.detail).not.toHaveBeenCalled();
    expect(api.demarrer).not.toHaveBeenCalled();
    expect(api.repondre).not.toHaveBeenCalled();
    expect(el.textContent).toContain('Une victime appelle');
    expect(el.querySelector('input[value="action-1"]')).toBeNull();
    expect(el.textContent).not.toContain('pts');

    api.execution.mockReturnValueOnce(of({
      ...execution,
      statut: 'TERMINEE',
      scoreSur100: 100,
      termineeLe: '2026-12-02T09:05:00Z',
      reponses: [...execution.reponses, {
        situationId: s2.id, situationTitre: s2.titre, actionId: 'action-3', actionChoisie: 'Rassurer',
        pointsObtenus: 10, feedback: 'Bien', repondueLe: '2026-12-02T09:05:00Z',
      }],
    }));

    api.repondre.mockReturnValueOnce(of(progression({
      statut: 'TERMINEE', situationCourante: null, pointsObtenusPourEtapePrecedente: 10,
      feedbackEtapePrecedente: 'Bien', scoreSur100: 100, termineeLe: '2026-12-02T09:05:00Z',
    })));
    choisir(el, 'action-3');
    bouton(el, 'Valider mon choix')!.click();
    fixture.detectChanges();
    expect(api.repondre).toHaveBeenCalledTimes(1);
    expect(api.repondre).toHaveBeenCalledWith(execution.id, { situationId: s2.id, actionId: 'action-3' });
    expect(el.textContent).toContain('Simulation terminée');
  });

  it('refuse de substituer V2 à V1 même si les étapes semblent identiques', async () => {
    api.scenarioDeReprise.mockReturnValue(of({ ...revisionV1, id: 'revision-2', revision: 2 }));
    const el = await creer({ mode: 'personnel', execution });
    bouton(el, 'Reprendre')!.click();
    fixture.detectChanges();
    expect(el.textContent).toContain('Reprise impossible');
    expect(el.querySelector('input[type="radio"]')).toBeNull();
    expect(api.demarrer).not.toHaveBeenCalled();
  });

  it('relit le résultat si la tentative a été terminée dans un autre onglet avant la reprise', async () => {
    const el = await creer({ mode: 'personnel', execution });
    api.scenarioDeReprise.mockReturnValue(throwError(() => new HttpErrorResponse({
      status: 409, error: { code: 'EXECUTION_TERMINEE' },
    })));
    api.execution.mockReturnValue(of({
      ...execution, statut: 'TERMINEE', scoreSur100: 75, termineeLe: '2026-12-02T09:05:00Z',
    }));
    bouton(el, 'Reprendre')!.click();
    fixture.detectChanges();
    expect(api.execution).toHaveBeenCalledTimes(2);
    expect(api.scenarioDeReprise).toHaveBeenCalledTimes(1);
    expect(el.textContent).toContain('Score final');
    expect(el.textContent).toContain('75.00');
    expect(el.textContent).not.toContain('Reprendre');
    expect(el.textContent).not.toContain('Réessayer la reprise');
    expect(fixture.componentInstance.ecriture.actualiserALaFermeture).toBe(true);
    expect(api.demarrer).not.toHaveBeenCalled();
    expect(api.repondre).not.toHaveBeenCalled();
  });

  it('reprend une tentative sans réponse au premier choix, une seule fois même en compte multirôle', async () => {
    roles = ['FORMATEUR', 'APPRENANT'];
    const debut = { ...execution, reponses: [] };
    api.execution.mockReturnValue(of(debut));
    const attente = new Subject<SimulationScenarioApprenantResponse>();
    api.scenarioDeReprise.mockReturnValue(attente);
    const el = await creer({ mode: 'personnel', execution: debut });
    const reprendre = bouton(el, 'Reprendre')!;
    reprendre.click();
    reprendre.click();
    fixture.detectChanges();
    expect(reprendre.disabled).toBe(true);
    expect(api.scenarioDeReprise).toHaveBeenCalledTimes(1);
    attente.next(revisionV1);
    attente.complete();
    fixture.detectChanges();
    expect(el.textContent).toContain('L’eau monte');
    expect(el.querySelector('input:checked')).toBeNull();
    expect(bouton(el, 'Valider mon choix')?.disabled).toBe(true);
    expect(api.detail).not.toHaveBeenCalled();
    expect(api.demarrer).not.toHaveBeenCalled();
    expect(api.repondre).not.toHaveBeenCalled();
  });

  it('reprend une étape choisie par embranchement, même si elle n’est pas la situation auteur suivante', async () => {
    const reponse = execution.reponses[0];
    const cible: SimulationSituationApprenantResponse = {
      ...s2, id: 'situation-3', ordre: 2, titre: 'Coordonner les renforts',
      consigne: 'Les renforts sont disponibles.',
      actions: [{ id: 'action-5', ordre: 1, libelle: 'Demander du renfort' }, { id: 'action-6', ordre: 2, libelle: 'Attendre' }],
    };
    api.execution.mockReturnValue(of({ ...execution, reponses: [reponse] }));
    api.scenarioDeReprise.mockReturnValue(of({ ...revisionV1, situations: [s1, cible] }));
    const el = await creer({ mode: 'personnel', execution });
    bouton(el, 'Reprendre')!.click();
    fixture.detectChanges();
    expect(el.textContent).toContain('Coordonner les renforts');
    expect(el.textContent).not.toContain('Une victime appelle');
    expect(el.textContent).not.toContain('Secret');
    expect(api.repondre).not.toHaveBeenCalled();
  });

  it('affiche la transition reçue du serveur sans reconstruire la destination par ordre local', async () => {
    const el = await creer({ mode: 'demarrage', scenario, formationTitre: 'Secourisme' });
    bouton(el, 'Démarrer')!.click();
    fixture.detectChanges();
    const cible: SimulationSituationApprenantResponse = {
      ...s2, id: 'situation-3', ordre: 2, titre: 'Coordonner les renforts',
      consigne: 'Les renforts sont disponibles.',
      actions: [{ id: 'action-5', ordre: 1, libelle: 'Demander du renfort' }, { id: 'action-6', ordre: 2, libelle: 'Attendre' }],
    };
    api.repondre.mockReturnValueOnce(of(progression({
      situationCourante: cible, pointsObtenusPourEtapePrecedente: 10, feedbackEtapePrecedente: 'Bonne coordination.',
    })));
    choisir(el, 'action-1');
    bouton(el, 'Valider mon choix')!.click();
    fixture.detectChanges();
    expect(el.textContent).toContain('Coordonner les renforts');
    expect(el.textContent).not.toContain('Une victime appelle');
    expect(el.textContent).toContain('Bonne coordination.');
  });

  it('respecte le refus 403 de reprise sans lecture de la révision ni nouvelle tentative', async () => {
    api.scenarioDeReprise.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 403 })));
    const el = await creer({ mode: 'personnel', execution });
    bouton(el, 'Reprendre')!.click();
    fixture.detectChanges();
    expect(el.textContent).toContain('Votre compte n’a pas accès à cette ressource.');
    expect(el.querySelector('input[type="radio"]')).toBeNull();
    expect(api.detail).not.toHaveBeenCalled();
    expect(api.demarrer).not.toHaveBeenCalled();
    expect(api.repondre).not.toHaveBeenCalled();
  });

  it('signale une reprise impossible si la révision ne correspond plus aux réponses', async () => {
    api.scenarioDeReprise.mockReturnValue(of({ ...revisionV1, situations: [s2] }));
    const el = await creer({ mode: 'personnel', execution });
    bouton(el, 'Reprendre')!.click();
    fixture.detectChanges();
    expect(el.textContent).toContain('Reprise impossible');
    expect(bouton(el, 'Réessayer la reprise')).toBeDefined();
  });

  it('refuse d’afficher l’exécution d’un autre apprenant renvoyée en mode personnel', async () => {
    api.execution.mockReturnValue(of({ ...execution, apprenantUserId: 'autre' }));
    const el = await creer({ mode: 'personnel', execution: { ...execution } });
    expect(el.textContent).toContain('Réponse inattendue');
    expect(el.textContent).not.toContain('Réponses enregistrées');
    expect(bouton(el, 'Reprendre')).toBeUndefined();
    expect(api.scenarioDeReprise).not.toHaveBeenCalled();
  });

  it('montre au formateur le détail et les points obtenus, sans action de reprise ni de réponse', async () => {
    roles = ['FORMATEUR'];
    api.execution.mockReturnValue(of({ ...execution, apprenantUserId: 'apprenant-2', apprenantDisplayName: 'Amina Diallo' }));
    const el = await creer({ mode: 'gestion', execution: { ...execution, apprenantUserId: 'apprenant-2', apprenantDisplayName: 'Amina Diallo' } });
    expect(el.textContent).toContain('10 pts');
    expect(el.textContent).toContain('Amina Diallo');
    expect(el.textContent).not.toContain('apprenant-2');
    expect(bouton(el, 'Reprendre')).toBeUndefined();
    expect(el.querySelector('input[type="radio"]')).toBeNull();
  });

  it('interdit le démarrage à un compte sans rôle APPRENANT', async () => {
    roles = ['FORMATEUR'];
    const el = await creer({ mode: 'demarrage', scenario, formationTitre: 'Secourisme' });
    expect(el.textContent).toContain('Votre compte ne permet pas');
    expect(bouton(el, 'Démarrer')).toBeUndefined();
  });
});
