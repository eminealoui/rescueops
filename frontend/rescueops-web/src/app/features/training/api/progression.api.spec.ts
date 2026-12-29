import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { ProgressionApi } from './progression.api';

describe('ProgressionApi', () => {
  let api: ProgressionApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(ProgressionApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lit la progression personnelle paginée', () => {
    api.maProgression(2, 10).subscribe();
    const request = http.expectOne(`${environment.apiBase}/trainings/me/progression?page=2&size=10`);
    expect(request.request.method).toBe('GET');
    request.flush({ content: [], page: 2, size: 10, totalElements: 0, totalPages: 0, first: false, last: true });
  });

  it('encode l’identifiant de formation et demande les apprenants de la page', () => {
    api.progressionFormation('formation / A', 1, 50).subscribe();
    const request = http.expectOne(`${environment.apiBase}/trainings/formations/formation%20%2F%20A/progression?page=1&size=50`);
    expect(request.request.method).toBe('GET');
    request.flush({ content: [], page: 1, size: 50, totalElements: 0, totalPages: 0, first: false, last: true });
  });
});
