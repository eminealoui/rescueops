import { TestBed } from '@angular/core/testing';
import { Router, UrlTree, provideRouter } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { CertificationsPage } from './certifications/certifications-page';
import { SimulationsPage } from './simulations/simulations-page';
import { TRAINING_ROUTES } from './training.routes';
import { StatistiquesPage } from './statistiques/statistiques-page';
import { ProgressionPage } from './suivi/progression-page';

describe('TRAINING_ROUTES', () => {
  const enfants = TRAINING_ROUTES[0].children ?? [];

  it('déclare la route Simulations lazy et gardée, alignée sur l’onglet de la coquille', async () => {
    const simulations = enfants.find(r => r.path === 'simulations');
    expect(simulations?.canActivate?.length).toBe(1);
    expect(simulations?.title).toBe('Simulations · RescueOps');
    const composant = await (simulations?.loadComponent as () => Promise<unknown>)();
    expect(composant).toBe(SimulationsPage);
  });

  it('charge le suivi pédagogique à la demande derrière le guard FORMATEUR/ADMIN/APPRENANT', async () => {
    const route = enfants.find(r => r.path === 'progression');
    expect(route?.canActivate?.length).toBe(1);
    expect(route?.title).toBe('Suivi pédagogique · RescueOps');
    expect(await (route?.loadComponent as () => Promise<unknown>)()).toBe(ProgressionPage);
  });

  it('charge les certifications à la demande derrière un guard', async () => {
    const route = enfants.find(r => r.path === 'certifications');
    expect(route?.canActivate?.length).toBe(1);
    expect(route?.title).toBe('Certifications · RescueOps');
    expect(await (route?.loadComponent as () => Promise<unknown>)()).toBe(CertificationsPage);
  });

  it('charge les statistiques à la demande derrière le guard FORMATEUR/ADMIN', async () => {
    const route = enfants.find((r) => r.path === 'statistiques');
    expect(route?.canActivate?.length).toBe(1);
    expect(route?.title).toBe('Statistiques des formations · RescueOps');
    expect(await (route?.loadComponent as () => Promise<unknown>)()).toBe(StatistiquesPage);

    let roles: string[] = [];
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: {
          isAuthenticated: () => true,
          hasAnyRole: (allowed: readonly string[]) => allowed.some((role) => roles.includes(role)),
        } },
      ],
    });
    const guard = route?.canActivate?.[0] as (route: never, state: never) => boolean | UrlTree;
    const verifier = () => TestBed.runInInjectionContext(() => guard({} as never, { url: '/formations/statistiques' } as never));
    for (const selection of [['FORMATEUR'], ['ADMIN'], ['FORMATEUR', 'APPRENANT']]) {
      roles = selection;
      expect(verifier()).toBe(true);
    }
    roles = ['APPRENANT'];
    const refus = verifier();
    expect(refus instanceof UrlTree && TestBed.inject(Router).serializeUrl(refus)).toBe('/acces-refuse');
    roles = ['GESTIONNAIRE_RESSOURCES'];
    expect(verifier() instanceof UrlTree).toBe(true);
  });
});
