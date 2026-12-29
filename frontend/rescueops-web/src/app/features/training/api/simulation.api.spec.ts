import { HttpContext, provideHttpClient } from '@angular/common/http';
import { ERREUR_GEREE } from '../../../core/http/error.interceptor';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { SimulationScenarioRequest } from '../data/training.models';
import { SimulationApi } from './simulation.api';

describe('SimulationApi', () => {
  let api: SimulationApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(SimulationApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('demande la reprise par le seul identifiant de tentative, avec gestion locale des refus', () => {
    api.scenarioDeReprise('execution-id').subscribe();
    const reprise = http.expectOne({
      method: 'GET',
      url: '/api/trainings/simulations/executions/execution-id/reprise',
    });
    expect(reprise.request.body).toBeNull();
    expect(reprise.request.context.get(ERREUR_GEREE)).toBe(true);
    reprise.flush({ id: 'revision-1', revision: 1, situations: [] });
  });

  it('couvre les contrats BF-18 et maintient séparées les lectures apprenant/gestion', () => {
    const scenario = { titre: 'Première réponse', situations: [] };
    api.creerBrouillon('formation-id', scenario).subscribe();
    const create = http.expectOne('/api/trainings/formations/formation-id/simulations');
    expect(create.request.body).toEqual(scenario);
    create.flush({});

    api.enregistrerBrouillon('scenario-key', scenario).subscribe();
    const update = http.expectOne('/api/trainings/simulations/scenario-key/brouillon');
    expect(update.request.method).toBe('PUT');
    update.flush({});

    api.publier('scenario-key').subscribe();
    const publish = http.expectOne('/api/trainings/simulations/scenario-key/publier');
    expect(publish.request.body).toBeNull();
    publish.flush({});

    api.pourFormation('formation-id').subscribe();
    const list = http.expectOne('/api/trainings/formations/formation-id/simulations');
    expect(list.request.context.get(ERREUR_GEREE)).toBe(true);
    list.flush([]);

    api.detail('revision-id').subscribe();
    const detail = http.expectOne('/api/trainings/simulations/revision-id');
    expect(detail.request.context.get(ERREUR_GEREE)).toBe(true);
    detail.flush({});

    api.demarrer('revision-id').subscribe();
    const start = http.expectOne('/api/trainings/simulations/revision-id/executions');
    expect(start.request.body).toBeNull();
    start.flush({});

    const answer = { situationId: 'situation-id', actionId: 'action-id' };
    api.repondre('execution-id', answer).subscribe();
    const respond = http.expectOne('/api/trainings/simulations/executions/execution-id/reponses');
    expect(respond.request.body).toEqual(answer);
    respond.flush({});

    api.execution('execution-id').subscribe();
    const execution = http.expectOne('/api/trainings/simulations/executions/execution-id');
    expect(execution.request.context.get(ERREUR_GEREE)).toBe(false);
    execution.flush({});

    api.execution('execution-id', new HttpContext().set(ERREUR_GEREE, true)).subscribe();
    const managed = http.expectOne('/api/trainings/simulations/executions/execution-id');
    expect(managed.request.context.get(ERREUR_GEREE)).toBe(true);
    managed.flush({});

    api.monHistorique(0, 100).subscribe();
    const mine = http.expectOne((req) => req.url === '/api/trainings/me/simulations');
    expect([mine.request.params.get('page'), mine.request.params.get('size')]).toEqual(['0', '100']);
    expect(mine.request.params.keys().sort()).toEqual(['page', 'size']);
    mine.flush({ content: [], page: 0, size: 100, totalElements: 0, totalPages: 0, first: true, last: true });

    api.resultatsFormation('formation-id', 1, 30).subscribe();
    const results = http.expectOne((req) => req.url === '/api/trainings/formations/formation-id/simulations/executions');
    expect([results.request.params.get('page'), results.request.params.get('size')]).toEqual(['1', '30']);
    results.flush({ content: [], page: 1, size: 30, totalElements: 0, totalPages: 0, first: false, last: true });
  });

  it('transmet les transitions conditionnelles et leurs cibles dans le corps de gestion', () => {
    const scenario: SimulationScenarioRequest = {
      titre: 'Zone inondée',
      situations: [{ titre: 'Arrivée', consigne: 'Évaluer', pointsMax: 10, actions: [
        { libelle: 'Orienter', feedback: 'Bonne décision', points: 8, transitionType: 'SITUATION', situationCibleOrdre: 3 },
        { libelle: 'Terminer', feedback: 'Fin anticipée', points: 3, transitionType: 'FIN', situationCibleOrdre: null },
      ] }],
    };
    api.creerBrouillon('formation-id', scenario).subscribe();
    const create = http.expectOne('/api/trainings/formations/formation-id/simulations');
    expect(create.request.body.situations[0].actions.map((action: { transitionType: string; situationCibleOrdre: number | null }) => [
      action.transitionType, action.situationCibleOrdre,
    ])).toEqual([['SITUATION', 3], ['FIN', null]]);
    create.flush({});
  });
});
