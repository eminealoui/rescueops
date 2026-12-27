import { ActivatedRouteSnapshot, CanActivateFn, Router, RouterStateSnapshot, UrlTree, provideRouter } from '@angular/router';
import { TestBed } from '@angular/core/testing';
import { AuthService } from '../../core/auth/auth.service';
import { routes } from '../../app.routes';
import { CertificationVerificationPage } from './certifications/certification-verification-page';

const QR_URL = '/verification/certifications/123e4567-e89b-12d3-a456-426614174000';
const shell = routes.find((route) => route.path === '' && route.children);
const verificationRoute = shell?.children?.find((route) => route.path === 'verification/certifications/:id');
const guard = verificationRoute?.canActivate?.[0] as CanActivateFn;

describe('Route racine de vérification des certificats', () => {
  let authenticated: boolean;
  let roles: string[];
  let auth: { isAuthenticated: ReturnType<typeof vi.fn>; hasAnyRole: ReturnType<typeof vi.fn>; login: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    authenticated = true;
    roles = ['APPRENANT'];
    auth = {
      isAuthenticated: vi.fn(() => authenticated),
      hasAnyRole: vi.fn((autorisés: readonly string[]) => autorisés.some((role) => roles.includes(role))),
      login: vi.fn(),
    };
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: AuthService, useValue: auth }] });
  });

  function activer(url = QR_URL): boolean | UrlTree {
    return TestBed.runInInjectionContext(() => guard({} as ActivatedRouteSnapshot, { url } as RouterStateSnapshot)) as unknown as boolean | UrlTree;
  }

  it('déclare exactement l’URL racine du QR et charge la page à la demande', async () => {
    expect(verificationRoute?.path).toBe('verification/certifications/:id');
    expect(verificationRoute?.title).toBe('Vérification de certification · RescueOps');
    expect(verificationRoute?.canActivate).toHaveLength(1);
    expect(await (verificationRoute?.loadComponent as () => Promise<unknown>)()).toBe(CertificationVerificationPage);
  });

  it('autorise APPRENANT, ADMIN et GESTIONNAIRE_RESSOURCES, y compris en multirôle', () => {
    for (const rôles of [['APPRENANT'], ['ADMIN'], ['GESTIONNAIRE_RESSOURCES'], ['FORMATEUR', 'APPRENANT']]) {
      roles = rôles;
      expect(activer()).toBe(true);
    }
  });

  it('refuse FORMATEUR seul sans modifier les guards des autres routes', () => {
    roles = ['FORMATEUR'];
    const resultat = activer();
    expect(resultat instanceof UrlTree && TestBed.inject(Router).serializeUrl(resultat)).toBe('/acces-refuse');
  });

  it('transmet à Keycloak l’URL QR complète pour le retour après connexion', () => {
    authenticated = false;
    expect(activer()).toBe(false);
    expect(auth.login).toHaveBeenCalledOnce();
    expect(auth.login).toHaveBeenCalledWith(QR_URL);
  });
});
