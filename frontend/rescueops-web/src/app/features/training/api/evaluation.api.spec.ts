import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { EvaluationApi } from './evaluation.api';

describe('EvaluationApi', () => {
  let api: EvaluationApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(EvaluationApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('couvre les six contrats de QCM et leurs DTO respectifs', () => {
    const create = { scoreMinimal: 70, questions: [{ enonce: 'Question', options: [{ texte: 'A', correcte: true }, { texte: 'B', correcte: false }] }] };
    api.creer('formation-id', create).subscribe();
    const createRequest = http.expectOne('/api/trainings/formations/formation-id/evaluations');
    expect(createRequest.request.body).toEqual(create);
    createRequest.flush({});

    api.pourFormation('formation-id').subscribe();
    http.expectOne('/api/trainings/formations/formation-id/evaluations').flush([]);

    api.detail('evaluation-id').subscribe();
    http.expectOne('/api/trainings/evaluations/evaluation-id').flush({});

    const answers = { reponses: [{ questionId: 'question-id', optionId: 'option-id' }] };
    api.passer('evaluation-id', answers).subscribe();
    const pass = http.expectOne('/api/trainings/evaluations/evaluation-id/passer');
    expect(pass.request.body).toEqual(answers);
    pass.flush({});

    api.mesTentatives(1, 25).subscribe();
    const mine = http.expectOne((req) => req.url === '/api/trainings/me/evaluations');
    expect([mine.request.params.get('page'), mine.request.params.get('size')]).toEqual(['1', '25']);
    expect(mine.request.params.keys().sort()).toEqual(['page', 'size']);
    mine.flush({ content: [], page: 1, size: 25, totalElements: 0, totalPages: 0, first: false, last: true });

    api.resultats('evaluation-id', 0, 20).subscribe();
    const results = http.expectOne((req) => req.url === '/api/trainings/evaluations/evaluation-id/resultats');
    expect([results.request.params.get('page'), results.request.params.get('size')]).toEqual(['0', '20']);
    results.flush({ content: [], page: 0, size: 20, totalElements: 0, totalPages: 0, first: true, last: true });
  });

  it('couvre la gestion, la modification et l’activation d’un QCM', () => {
    const base = '/api/trainings/evaluations/evaluation-id';
    api.gestion('evaluation-id').subscribe();
    http.expectOne(`${base}/gestion`).flush({});
    const corps = { scoreMinimal: 60, tentativesMax: 2, questions: [] };
    api.modifier('evaluation-id', corps).subscribe();
    const modification = http.expectOne(base);
    expect([modification.request.method, modification.request.body]).toEqual(['PUT', corps]);
    modification.flush({});
    api.changerActivation('evaluation-id', false).subscribe();
    http.expectOne({ method: 'POST', url: `${base}/desactiver` }).flush({});
    api.changerActivation('evaluation-id', true).subscribe();
    http.expectOne({ method: 'POST', url: `${base}/activer` }).flush({});
  });
});
