import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, Routes, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AuthService } from '../../core/auth/auth.service';
import { Role } from '../../core/auth/roles';
import { routes } from '../../app.routes';
import { Accueil } from './accueil';

@Component({ standalone: true, template: '<h1>Catalogue ciblé</h1>' })
class CatalogueCible {}

describe('Accueil — raccourci Formations', () => {
  async function ouvrir(roles: Role[]) {
    TestBed.resetTestingModule();
    const rolesActifs = signal<Role[]>(roles);
    const auth = {
      roles: rolesActifs,
      utilisateur: signal(null),
      isAuthenticated: () => true,
      hasAnyRole: (autorisés: readonly Role[]) => autorisés.some((role) => rolesActifs().includes(role)),
      login: vi.fn(),
    };
    const routeFormations = routes.flatMap((route) => route.children ?? []).find((route) => route.path === 'formations')!;
    const routesFormation = await (routeFormations.loadChildren as () => Promise<Routes>)();
    const coquilleFormation = routesFormation[0];
    const enfants = coquilleFormation.children?.map((route) =>
      route.path === 'catalogue'
        ? { ...route, loadComponent: undefined, component: CatalogueCible }
        : route,
    );
    const routeFormationsTest = {
      ...routeFormations,
      loadChildren: undefined,
      children: [{ ...coquilleFormation, children: enfants }],
    };

    await TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'accueil', component: Accueil },
          routeFormationsTest,
        ]),
        { provide: AuthService, useValue: auth },
      ],
    }).compileComponents();
    return RouterTestingHarness.create('/accueil');
  }

  it.each(['FORMATEUR', 'APPRENANT', 'ADMIN', 'GESTIONNAIRE_RESSOURCES'] as Role[])(
    'affiche le lien /formations au rôle %s', async (role) => {
      const harness = await ouvrir([role]);
      const lien = harness.routeNativeElement?.querySelector<HTMLAnchorElement>('a[href="/formations"]');

      expect(lien?.textContent).toContain('Formations');
    },
  );

  it('navigue depuis le raccourci jusqu’au Catalogue via la redirection du module', async () => {
    const harness = await ouvrir(['APPRENANT']);
    const lien = harness.routeNativeElement?.querySelector<HTMLAnchorElement>('a[href="/formations"]');

    expect(lien).not.toBeNull();
    lien!.click();
    await harness.fixture.whenStable();

    expect(TestBed.inject(Router).url).toBe('/formations/catalogue');
    expect(harness.routeNativeElement?.textContent).toContain('Catalogue ciblé');
  });

  it('conserve les autorisations des raccourcis non liés aux Formations', async () => {
    const gestionnaire = await ouvrir(['GESTIONNAIRE_RESSOURCES']);
    const liens = Array.from(gestionnaire.routeNativeElement?.querySelectorAll('a') ?? [], (lien) => lien.textContent ?? '');

    expect(liens.some((texte) => texte.includes('Formations'))).toBe(true);
    expect(liens.some((texte) => texte.includes('Ressources'))).toBe(true);
    expect(liens.some((texte) => texte.includes('Signaler une urgence'))).toBe(false);
    expect(liens.some((texte) => texte.includes('Utilisateurs'))).toBe(false);
  });
});
