import { CanActivateFn, Router } from '@angular/router';
import { TestBed } from '@angular/core/testing';
import { AuthService } from '../../../core/auth/auth.service';
import { TRAINING_ROUTES } from '../training.routes';

const children = TRAINING_ROUTES[0]!.children!;
const gestion = children.find((route) => route.path === 'gestion')!;
const gestionGuard = gestion.canActivate![0] as CanActivateFn;
const espaceApprenant = children.find((route) => route.path === 'mon-espace')!;
const espaceApprenantGuard = espaceApprenant.canActivate![0] as CanActivateFn;
const quiz = children.find((route) => route.path === 'quiz')!;
const quizGuard = quiz.canActivate![0] as CanActivateFn;
const deniedTree = { denied: true };

describe('Permissions des routes MS6', () => {
  async function verifier(guard: CanActivateFn, url: string, roles: string[]) {
    TestBed.resetTestingModule();
    const allowedRoles: string[] = [];
    const auth = {
      isAuthenticated: () => true,
      hasAnyRole: (allowed: readonly string[]) => { allowedRoles.push(...allowed); return allowed.some((role) => roles.includes(role)); },
      login: vi.fn(),
    };
    await TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: auth },
        { provide: Router, useValue: { createUrlTree: () => deniedTree } },
      ],
    });
    const result = TestBed.runInInjectionContext(() => guard({} as never, { url } as never));
    return { result, allowedRoles };
  }

  it('limite la route Gestion à FORMATEUR et ADMIN', async () => {
    const { result, allowedRoles } = await verifier(gestionGuard, '/formations/gestion', ['FORMATEUR']);
    expect(result).toBe(true);
    expect(allowedRoles).toEqual(['FORMATEUR', 'ADMIN']);
  });

  it.each([
    { roles: ['FORMATEUR'], nom: 'FORMATEUR' },
    { roles: ['ADMIN'], nom: 'ADMIN' },
    { roles: ['ADMIN', 'APPRENANT'], nom: 'ADMIN avec APPRENANT' },
  ])('autorise $nom', async ({ roles }) => {
    expect((await verifier(gestionGuard, '/formations/gestion', roles)).result).toBe(true);
  });

  it.each([
    { roles: ['APPRENANT'], nom: 'APPRENANT' },
    { roles: ['GESTIONNAIRE_RESSOURCES'], nom: 'GESTIONNAIRE_RESSOURCES' },
  ])('refuse $nom seul', async ({ roles }) => {
    expect((await verifier(gestionGuard, '/formations/gestion', roles)).result).toBe(deniedTree);
  });

  it('autorise un compte multi-rôles possédant FORMATEUR et garde GESTIONNAIRE_RESSOURCES en lecture seule', async () => {
    expect((await verifier(gestionGuard, '/formations/gestion', ['GESTIONNAIRE_RESSOURCES', 'FORMATEUR'])).result).toBe(true);
    TestBed.resetTestingModule();
    const catalogueRoles: string[] = [];
    const auth = { isAuthenticated: () => true, hasAnyRole: (roles: readonly string[]) => { catalogueRoles.push(...roles); return true; }, login: vi.fn() };
    await TestBed.configureTestingModule({ providers: [{ provide: AuthService, useValue: auth }, { provide: Router, useValue: { createUrlTree: () => deniedTree } }] });
    const catalogue = children.find((route) => route.path === 'catalogue')!;
    TestBed.runInInjectionContext(() => (catalogue.canActivate![0] as CanActivateFn)({} as never, { url: '/formations/catalogue' } as never));
    expect(catalogueRoles).toContain('GESTIONNAIRE_RESSOURCES');
    expect(catalogueRoles).toEqual(['FORMATEUR', 'APPRENANT', 'ADMIN', 'GESTIONNAIRE_RESSOURCES']);
  });

  it('limite Mon espace au rôle APPRENANT sans héritage automatique depuis ADMIN ou FORMATEUR', async () => {
    const learner = await verifier(espaceApprenantGuard, '/formations/mon-espace', ['APPRENANT']);
    expect(learner.result).toBe(true);
    expect(learner.allowedRoles).toEqual(['APPRENANT']);
    expect((await verifier(espaceApprenantGuard, '/formations/mon-espace', ['ADMIN'])).result).toBe(deniedTree);
    expect((await verifier(espaceApprenantGuard, '/formations/mon-espace', ['FORMATEUR'])).result).toBe(deniedTree);
    expect((await verifier(espaceApprenantGuard, '/formations/mon-espace', ['GESTIONNAIRE_RESSOURCES'])).result).toBe(deniedTree);
    expect((await verifier(espaceApprenantGuard, '/formations/mon-espace', ['ADMIN', 'APPRENANT'])).result).toBe(true);
    expect((await verifier(espaceApprenantGuard, '/formations/mon-espace', ['FORMATEUR', 'APPRENANT'])).result).toBe(true);
  });

  it('charge Simulations à la demande et exige FORMATEUR, ADMIN ou APPRENANT', async () => {
    const simulation = children.find(route => route.path === 'simulations')!;
    const guard = simulation.canActivate![0] as CanActivateFn;
    const url = '/formations/simulations';
    expect(simulation.loadComponent).toBeTypeOf('function');
    for (const roles of [['FORMATEUR'], ['ADMIN'], ['APPRENANT'], ['GESTIONNAIRE_RESSOURCES', 'FORMATEUR']]) {
      expect((await verifier(guard, url, roles)).result).toBe(true);
    }
    for (const roles of [['GESTIONNAIRE_RESSOURCES'], ['CITOYEN'], []]) {
      expect((await verifier(guard, url, roles)).result).toBe(deniedTree);
    }
  });

  it('réserve Certifications aux quatre rôles MS6', async () => {
    const route = children.find(r => r.path === 'certifications')!;
    const guard = route.canActivate![0] as CanActivateFn;
    const url = '/formations/certifications';
    for (const roles of [['FORMATEUR'], ['APPRENANT'], ['ADMIN'], ['GESTIONNAIRE_RESSOURCES'], ['CITOYEN', 'APPRENANT']]) {
      expect((await verifier(guard, url, roles)).result).toBe(true);
    }
    for (const roles of [['OPERATEUR'], ['CITOYEN'], ['AMBULANCIER'], ['COORDINATEUR_HOSPITALIER'], []]) {
      expect((await verifier(guard, url, roles)).result).toBe(deniedTree);
    }
  });

  it('limite Quiz aux rôles FORMATEUR, APPRENANT et ADMIN', async () => {
    expect(quiz.path).toBe('quiz');
    expect(quiz.loadComponent).toBeTypeOf('function');
    expect((await verifier(quizGuard, '/formations/quiz', ['FORMATEUR'])).result).toBe(true);
    expect((await verifier(quizGuard, '/formations/quiz', ['APPRENANT'])).result).toBe(true);
    expect((await verifier(quizGuard, '/formations/quiz', ['ADMIN'])).result).toBe(true);
    expect((await verifier(quizGuard, '/formations/quiz', ['GESTIONNAIRE_RESSOURCES'])).result).toBe(deniedTree);
  });

  it('accorde seulement les surfaces correspondant aux rôles réellement présents dans les comptes multirôles', async () => {
    expect((await verifier(quizGuard, '/formations/quiz', ['GESTIONNAIRE_RESSOURCES', 'FORMATEUR'])).result).toBe(true);
    expect((await verifier(quizGuard, '/formations/quiz', ['ADMIN', 'APPRENANT'])).result).toBe(true);
    const managerOnly = await verifier(quizGuard, '/formations/quiz', ['ADMIN']);
    expect(managerOnly.allowedRoles).toEqual(['FORMATEUR', 'APPRENANT', 'ADMIN']);
  });
});
