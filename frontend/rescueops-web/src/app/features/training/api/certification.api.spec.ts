import { HttpContext, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { CertificationApi } from './certification.api';

describe('CertificationApi', () => {
  let api: CertificationApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(CertificationApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('couvre les quatre contrats de délivrance et de consultation', () => {
    const create = { evaluationId: 'evaluation-id', titulaireUserId: 'user-id', valideJusquAu: '2027-12-05' };
    api.delivrer(create).subscribe();
    const delivery = http.expectOne('/api/trainings/certifications');
    expect(delivery.request.method).toBe('POST');
    expect(delivery.request.body).toEqual(create);
    delivery.flush({});

    api.certificationsValides('user-id').subscribe();
    const valid = http.expectOne((req) => req.url === '/api/trainings/certifications/valides');
    expect(valid.request.params.get('userId')).toBe('user-id');
    valid.flush([]);

    api.mesCertifications(0, 100).subscribe();
    const mine = http.expectOne((req) => req.url === '/api/trainings/me/certifications');
    expect([mine.request.params.get('page'), mine.request.params.get('size')]).toEqual(['0', '100']);
    expect(mine.request.params.keys().sort()).toEqual(['page', 'size']);
    mine.flush({ content: [], page: 0, size: 100, totalElements: 0, totalPages: 0, first: true, last: true });

    api.pourFormation('formation-id', 3, 15).subscribe();
    const formation = http.expectOne((req) => req.url === '/api/trainings/formations/formation-id/certifications');
    expect([formation.request.params.get('page'), formation.request.params.get('size')]).toEqual(['3', '15']);
    formation.flush({ content: [], page: 3, size: 15, totalElements: 0, totalPages: 0, first: false, last: true });
  });

  it('télécharge le PDF du titulaire comme Blob avec le contrat exact', () => {
    const context = new HttpContext();
    let reçu: Blob | undefined;
    api.telechargerPdf('cert-id', context).subscribe((pdf) => reçu = pdf);
    const request = http.expectOne('/api/trainings/me/certifications/cert-id/pdf');
    expect(request.request.method).toBe('GET');
    expect(request.request.responseType).toBe('blob');
    expect(request.request.context).toBe(context);
    const pdf = new Blob(['%PDF-1.7'], { type: 'application/pdf' });
    request.flush(pdf);
    expect(reçu).toBe(pdf);
  });

  it('appelle le GET de vérification authentifiée et retourne le DTO minimal', () => {
    const context = new HttpContext();
    let reçu: unknown;
    api.verifier('cert-id', context).subscribe((resultat) => reçu = resultat);
    const request = http.expectOne('/api/trainings/certifications/cert-id/verification');
    expect(request.request.method).toBe('GET');
    expect(request.request.context).toBe(context);
    const dto = {
      certificationId: 'cert-id', titulaire: 'Ada Martin', formation: 'Premiers secours',
      dateDelivrance: '2026-12-01T10:00:00Z', valideJusquAu: '2027-12-01', valide: true,
    };
    request.flush(dto);
    expect(reçu).toEqual(dto);
  });

  it('révoque avec un motif et vérifie par numéro', () => {
    api.revoquer('cert-id', 'Erreur').subscribe();
    const revocation = http.expectOne({ method: 'POST', url: '/api/trainings/certifications/cert-id/revoquer' });
    expect(revocation.request.body).toEqual({ motif: 'Erreur' });
    revocation.flush({});
    api.verifierNumero('CERT-2026-00001').subscribe();
    const verification = http.expectOne((req) => req.url === '/api/trainings/certifications/verification');
    expect(verification.request.params.get('numero')).toBe('CERT-2026-00001');
    verification.flush({});
  });
});
