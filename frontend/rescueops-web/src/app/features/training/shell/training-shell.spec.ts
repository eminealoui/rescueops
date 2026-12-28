import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { TrainingShell } from './training-shell';

describe('TrainingShell par rôle', () => {
  async function creer(roles: string[]) {
    TestBed.resetTestingModule();
    const auth = { hasAnyRole: (allowed: readonly string[]) => allowed.some((role) => roles.includes(role)) };
    await TestBed.configureTestingModule({ imports: [TrainingShell], providers: [provideRouter([]), { provide: AuthService, useValue: auth }] }).compileComponents();
    const fixture = TestBed.createComponent(TrainingShell);
    fixture.detectChanges();
    return fixture;
  }

  it('limite GESTIONNAIRE_RESSOURCES au catalogue et aux certifications', async () => {
    const f = await creer(['GESTIONNAIRE_RESSOURCES']);
    const text = f.nativeElement.querySelector('nav').textContent as string;
    expect(text).toContain('Catalogue');
    expect(text).toContain('Certifications');
    expect(text).not.toContain('Gestion');
    expect(text).not.toContain('Quiz');
    expect(f.nativeElement.querySelector('a[href$="/certifications"]')?.textContent).toContain('Certifications');
    expect(f.nativeElement.querySelectorAll('nav a')).toHaveLength(2);
  });

  it('active Gestion uniquement avec FORMATEUR ou ADMIN, sans l’ajouter à APPRENANT', async () => {
    expect((await creer(['FORMATEUR'])).nativeElement.querySelector('nav').textContent).toContain('Gestion');
    const admin = (await creer(['ADMIN'])).nativeElement.querySelector('nav').textContent as string;
    expect(admin).toContain('Gestion');
    expect(admin).toContain('Statistiques');
    expect(admin).not.toContain('Mon espace');
    expect((await creer(['APPRENANT'])).nativeElement.querySelector('nav').textContent).not.toContain('Gestion');
    expect((await creer(['APPRENANT'])).nativeElement.querySelector('nav').textContent).not.toContain('Statistiques');
    expect((await creer(['GESTIONNAIRE_RESSOURCES'])).nativeElement.querySelector('nav').textContent).not.toContain('Statistiques');
  });

  it('active Quiz uniquement pour FORMATEUR, APPRENANT ou ADMIN', async () => {
    for (const role of ['FORMATEUR', 'APPRENANT', 'ADMIN']) {
      const nav = (await creer([role])).nativeElement.querySelector('nav') as HTMLElement;
      expect(Array.from(nav.querySelectorAll('a')).some((link) => link.textContent?.trim() === 'Quiz')).toBe(true);
    }
    const resources = (await creer(['GESTIONNAIRE_RESSOURCES'])).nativeElement.querySelector('nav') as HTMLElement;
    expect(Array.from(resources.querySelectorAll('a')).some((link) => link.textContent?.includes('Quiz'))).toBe(false);
  });

  it('affiche Mon espace uniquement aux comptes qui possèdent le rôle APPRENANT', async () => {
    const learner = (await creer(['APPRENANT'])).nativeElement.querySelector('nav') as HTMLElement;
    expect(Array.from(learner.querySelectorAll('a')).some((link) => link.textContent?.includes('Mon espace'))).toBe(true);
    expect((await creer(['ADMIN'])).nativeElement.querySelector('nav').textContent).not.toContain('Mon espace');
    expect((await creer(['FORMATEUR'])).nativeElement.querySelector('nav').textContent).not.toContain('Mon espace');
    expect((await creer(['GESTIONNAIRE_RESSOURCES'])).nativeElement.querySelector('nav').textContent).not.toContain('Mon espace');
  });

  it('un compte multi-rôles voit les seules zones correspondant à ses rôles déclarés', async () => {
    const f = await creer(['ADMIN', 'APPRENANT']);
    const text = f.nativeElement.querySelector('nav').textContent as string;
    expect(text).toContain('Gestion');
    expect(text).toContain('Statistiques');
    expect(text).toContain('Mon espace');
    const trainerLearner = (await creer(['FORMATEUR', 'APPRENANT'])).nativeElement.querySelector('nav').textContent as string;
    expect(trainerLearner).toContain('Gestion');
    expect(trainerLearner).toContain('Mon espace');
  });

  it('rend les huit espaces accessibles au compte formateur et apprenant', async () => {
    const f = await creer(['FORMATEUR', 'APPRENANT']);
    const nav = f.nativeElement.querySelector('nav') as HTMLElement;
    expect(nav.getAttribute('aria-label')).toBe('Espaces de formation');
    expect(nav.getAttribute('tabindex')).toBe('0');
    expect(Array.from(nav.querySelectorAll('a'), lien => lien.textContent?.trim())).toEqual([
      'Catalogue', 'Gestion', 'Statistiques', 'Mon espace', 'Progression', 'Quiz', 'Simulations', 'Certifications',
    ]);
    expect(nav.querySelector('[aria-disabled="true"]')).toBeNull();
  });

  it('réserve l’espace formateur et apprenant aux rôles autorisés', async () => {
    for (const role of ['FORMATEUR', 'ADMIN', 'APPRENANT']) {
      const nav = (await creer([role])).nativeElement.querySelector('nav') as HTMLElement;
      expect(nav.querySelector('a[href$="/progression"]')?.textContent).toContain('Progression');
    }
    expect((await creer(['GESTIONNAIRE_RESSOURCES'])).nativeElement.querySelector('nav a[href$="/progression"]')).toBeNull();
  });

  it('active le lien Certifications uniquement pour les quatre rôles autorisés', async () => {
    for (const role of ['APPRENANT', 'ADMIN', 'FORMATEUR', 'GESTIONNAIRE_RESSOURCES']) {
      const nav = (await creer([role])).nativeElement.querySelector('nav') as HTMLElement;
      expect(nav.querySelector('a[href$="/certifications"]')?.textContent).toContain('Certifications');
    }
    expect((await creer(['CITOYEN'])).nativeElement.textContent).not.toContain('Certifications');
  });

  it('active le lien Simulations seulement pour les rôles BF-18, y compris en compte multirôle', async () => {
    for (const roles of [['FORMATEUR'], ['ADMIN'], ['APPRENANT'], ['GESTIONNAIRE_RESSOURCES', 'APPRENANT']]) {
      const nav = (await creer(roles)).nativeElement.querySelector('nav') as HTMLElement;
      expect(nav.querySelector('a[href$="/simulations"]')?.textContent).toContain('Simulations');
    }
    expect((await creer(['GESTIONNAIRE_RESSOURCES'])).nativeElement.textContent).not.toContain('Simulations');
  });
});
