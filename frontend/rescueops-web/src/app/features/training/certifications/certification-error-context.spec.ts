import { HttpContext, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { ToastService } from '../../../core/ui/toast.service';
import { ERREUR_GEREE, errorInterceptor } from '../../../core/http/error.interceptor';
import { CertificationApi } from '../api/certification.api';
import { EvaluationApi } from '../api/evaluation.api';
import { TrainingApi } from '../api/training.api';

describe('Erreurs gérées localement dans Certifications', () => {
  it('supprime le toast global doublon pour les appels affichés par les vues Certifications', () => {
    const toast = { danger: vi.fn(), ok: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { reconnecter: vi.fn(() => true) } },
        { provide: ToastService, useValue: toast },
      ],
    });
    const http = TestBed.inject(HttpTestingController);
    const training = TestBed.inject(TrainingApi);
    const evaluations = TestBed.inject(EvaluationApi);
    const certifications = TestBed.inject(CertificationApi);
    const context = new HttpContext().set(ERREUR_GEREE, true);

    training.formationsGestion(0, 12, context).subscribe({ error: () => {} });
    evaluations.pourFormation('formation-1', context).subscribe({ error: () => {} });
    evaluations.resultats('evaluation-1', 0, 10, context).subscribe({ error: () => {} });
    certifications.delivrer({ evaluationId: 'evaluation-1', titulaireUserId: 'user-1', valideJusquAu: '2027-12-05' }, context)
      .subscribe({ error: () => {} });
    certifications.certificationsValides('user-1', context).subscribe({ error: () => {} });
    certifications.mesCertifications(0, 12, context).subscribe({ error: () => {} });
    certifications.pourFormation('formation-1', 0, 12, context).subscribe({ error: () => {} });

    const demandes = [
      '/api/trainings/formations/gestion?page=0&size=12',
      '/api/trainings/formations/formation-1/evaluations',
      '/api/trainings/evaluations/evaluation-1/resultats?page=0&size=10',
      '/api/trainings/certifications',
      '/api/trainings/certifications/valides?userId=user-1',
      '/api/trainings/me/certifications?page=0&size=12',
      '/api/trainings/formations/formation-1/certifications?page=0&size=12',
    ];
    for (const url of demandes) {
      const request = http.expectOne(url);
      expect(request.request.context.get(ERREUR_GEREE)).toBe(true);
      request.flush({ detail: 'Date invalide' }, { status: 422, statusText: 'Unprocessable Entity' });
    }
    expect(toast.danger).not.toHaveBeenCalled();
    http.verify();
  });
});
