import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { HttpContext } from '@angular/common/http';
import { ERREUR_GEREE } from '../../../core/http/error.interceptor';
import { TrainingApi } from './training.api';

describe('TrainingApi', () => {
  let api: TrainingApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(TrainingApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('couvre les dix contrats formations, sessions et inscriptions', () => {
    api.formationsPubliees().subscribe();
    http.expectOne('/api/trainings/formations').flush([]);

    api.creerFormation({ prerequis: 'Premiers secours' }).subscribe();
    const create = http.expectOne('/api/trainings/formations');
    expect(create.request.method).toBe('POST');
    expect(create.request.body).toEqual({ prerequis: 'Premiers secours' });
    create.flush({});

    api.formation('formation-id').subscribe();
    http.expectOne('/api/trainings/formations/formation-id').flush({});

    api.publierFormation('formation-id').subscribe();
    const publish = http.expectOne('/api/trainings/formations/formation-id/publier');
    expect(publish.request.body).toBeNull();
    publish.flush({});

    api.creerSession('formation-id', { dateDebut: '2026-12-10T08:00:00Z', capacite: 18 }).subscribe();
    const createSession = http.expectOne('/api/trainings/formations/formation-id/sessions');
    expect(createSession.request.body).toEqual({ dateDebut: '2026-12-10T08:00:00Z', capacite: 18 });
    createSession.flush({});

    api.sessions('formation-id').subscribe();
    http.expectOne('/api/trainings/formations/formation-id/sessions').flush([]);

    api.session('session-id').subscribe();
    http.expectOne('/api/trainings/sessions/session-id').flush({});

    api.inscrire('session-id').subscribe();
    const enrollment = http.expectOne('/api/trainings/sessions/session-id/inscriptions');
    expect(enrollment.request.method).toBe('POST');
    expect(enrollment.request.body).toBeNull();
    enrollment.flush({});

    api.formationsGestion(2, 50).subscribe();
    const management = http.expectOne((req) => req.url === '/api/trainings/formations/gestion');
    expect([management.request.params.get('page'), management.request.params.get('size')]).toEqual(['2', '50']);
    management.flush({ content: [], page: 2, size: 50, totalElements: 0, totalPages: 0, first: false, last: true });

    api.mesInscriptions(0, 100).subscribe();
    const mine = http.expectOne((req) => req.url === '/api/trainings/me/inscriptions');
    expect([mine.request.params.get('page'), mine.request.params.get('size')]).toEqual(['0', '100']);
    expect(mine.request.params.keys().sort()).toEqual(['page', 'size']);
    mine.flush({ content: [], page: 0, size: 100, totalElements: 0, totalPages: 0, first: true, last: true });
  });

  it('encode le contrat statistique, le filtre facultatif et la pagination', () => {
    const context = new HttpContext().set(ERREUR_GEREE, true);
    api.statistiques({ du: '2026-06-01', au: '2026-06-30', formationId: 'formation-id', page: 2, size: 20 }, context).subscribe();
    const filtered = http.expectOne((req) => req.url === '/api/trainings/statistiques');
    expect(filtered.request.method).toBe('GET');
    expect(filtered.request.context.get(ERREUR_GEREE)).toBe(true);
    expect(filtered.request.params.keys().sort()).toEqual(['au', 'du', 'formationId', 'page', 'size']);
    expect([
      filtered.request.params.get('du'), filtered.request.params.get('au'),
      filtered.request.params.get('formationId'), filtered.request.params.get('page'),
      filtered.request.params.get('size'),
    ]).toEqual(['2026-06-01', '2026-06-30', 'formation-id', '2', '20']);
    filtered.flush({} as never);

    api.statistiques({ du: '2026-06-01', au: '2026-06-30', page: 0, size: 20 }).subscribe();
    const all = http.expectOne((req) => req.url === '/api/trainings/statistiques');
    expect(all.request.params.keys().sort()).toEqual(['au', 'du', 'page', 'size']);
    expect(all.request.params.has('formationId')).toBe(false);
    all.flush({} as never);
  });

  it('couvre la modification, l’archivage, l’annulation et la désinscription', () => {
    const formation = { titre: 'T', prerequis: 'P', prerequisFormationId: null };
    api.modifierFormation('f', formation).subscribe();
    const modification = http.expectOne({ method: 'PUT', url: '/api/trainings/formations/f' });
    expect(modification.request.body).toEqual(formation);
    modification.flush({});
    api.archiverFormation('f').subscribe();
    http.expectOne({ method: 'POST', url: '/api/trainings/formations/f/archiver' }).flush({});
    api.modifierSession('s', { dateDebut: '2099-01-01T09:00:00Z', capacite: 3 }).subscribe();
    http.expectOne({ method: 'PUT', url: '/api/trainings/sessions/s' }).flush({});
    api.annulerSession('s').subscribe();
    http.expectOne({ method: 'POST', url: '/api/trainings/sessions/s/annuler' }).flush({});
    api.desinscrire('s').subscribe();
    http.expectOne({ method: 'DELETE', url: '/api/trainings/sessions/s/inscriptions/me' }).flush(null);
  });
});
