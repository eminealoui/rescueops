import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { Confirm } from '../../../core/ui/confirm';
import { ToastService } from '../../../core/ui/toast.service';
import { SimulationApi } from '../api/simulation.api';
import { SimulationScenarioGestionResponse, SimulationScenarioResumeResponse } from '../data/training.models';
import { ScenarioData, ScenarioDrawer } from './scenario-drawer';

const complet: SimulationScenarioGestionResponse = {
  id: 'revision-1', scenarioKey: 'scenario-1', formationId: 'formation-1', revision: 1, titre: 'Zone inondée',
  description: null, niveau: null, statut: 'BROUILLON', creePar: 'formateur-1', creeLe: '2026-12-01T09:00:00Z', publieLe: null,
  situations: [{ id: 'situation-1', ordre: 1, titre: 'Arrivée', consigne: 'L’eau monte', pointsMax: 10, actions: [
    { id: 'action-1', ordre: 1, libelle: 'Évaluer', feedback: 'Bon choix', points: 10 },
    { id: 'action-2', ordre: 2, libelle: 'Entrer', feedback: 'Risque', points: 0 },
  ] }],
};
const resume = (r: SimulationScenarioGestionResponse): SimulationScenarioResumeResponse => ({
  id: r.id, scenarioKey: r.scenarioKey, formationId: r.formationId, revision: r.revision, titre: r.titre,
  description: r.description, niveau: r.niveau, statut: r.statut, publieLe: r.publieLe,
});
const publie: SimulationScenarioGestionResponse = { ...complet, statut: 'PUBLIEE', publieLe: '2026-12-01T10:00:00Z' };

describe('ScenarioDrawer', () => {
  let roles: string[];
  let api: Record<'detail' | 'creerBrouillon' | 'enregistrerBrouillon' | 'publier' | 'pourFormation', ReturnType<typeof vi.fn>>;
  let confirm: { demander: ReturnType<typeof vi.fn> };
  let toast: { ok: ReturnType<typeof vi.fn> };
  let ref: { close: ReturnType<typeof vi.fn> };
  let fixture: ComponentFixture<ScenarioDrawer>;

  beforeEach(() => {
    roles = ['FORMATEUR'];
    api = {
      detail: vi.fn(() => of(complet)),
      creerBrouillon: vi.fn(),
      enregistrerBrouillon: vi.fn(),
      publier: vi.fn(() => of({ ...complet, statut: 'PUBLIEE', publieLe: '2026-12-01T10:00:00Z' })),
      pourFormation: vi.fn(() => of([resume(publie)])),
    };
    confirm = { demander: vi.fn(() => of('')) };
    toast = { ok: vi.fn() };
    ref = { close: vi.fn() };
  });

  async function creer(data: Partial<ScenarioData>) {
    await TestBed.configureTestingModule({
      imports: [ScenarioDrawer],
      providers: [
        { provide: DIALOG_DATA, useValue: { formationId: 'formation-1', formationTitre: 'Secourisme', resume: null, brouillonExistant: false, ...data } },
        { provide: DialogRef, useValue: ref },
        { provide: AuthService, useValue: { hasRole: (r: string) => roles.includes(r) } },
        { provide: SimulationApi, useValue: api },
        { provide: Confirm, useValue: confirm },
        { provide: ToastService, useValue: toast },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(ScenarioDrawer);
    fixture.detectChanges();
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  const bouton = (el: HTMLElement, texte: string) =>
    Array.from(el.querySelectorAll<HTMLButtonElement>('button')).find(b => b.textContent?.trim() === texte);
  const enregistrerTitre = (el: HTMLElement, titre: string) => {
    const champ = el.querySelector<HTMLInputElement>('input[formcontrolname="titre"]')!;
    champ.value = titre;
    champ.dispatchEvent(new Event('input'));
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  };

  it('crée un brouillon dans la formation sélectionnée puis affiche la révision renvoyée', async () => {
    const cree = { ...complet, titre: 'Nouveau', situations: [] };
    api.creerBrouillon.mockReturnValue(of(cree));
    const el = await creer({});
    expect(el.textContent).toContain('Nouveau scénario');
    enregistrerTitre(el, 'Nouveau');
    expect(api.creerBrouillon).toHaveBeenCalledWith('formation-1', { titre: 'Nouveau', description: null, niveau: null, situations: [] });
    expect(toast.ok).toHaveBeenCalledWith('Brouillon enregistré.');
    expect(el.textContent).toContain('Aucune situation dans ce brouillon.');
    expect(el.textContent).toContain('Ajoutez une situation avant de publier.');
    expect(bouton(el, 'Publier')?.disabled).toBe(true);
  });

  it('affiche le détail 422 du backend sans bloquer la correction', async () => {
    api.creerBrouillon.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 422, error: { code: 'POINTS_ACTION_INCOHERENTS', detail: 'Points incohérents.' } })));
    const el = await creer({});
    enregistrerTitre(el, 'Nouveau');
    expect(el.textContent).toContain('Points incohérents.');
    expect(bouton(el, 'Enregistrer le brouillon')?.disabled).toBe(false);
  });

  it('modifie un brouillon par PUT sur la clé du scénario après avoir vérifié qu’il n’a pas changé', async () => {
    api.enregistrerBrouillon.mockReturnValue(of({ ...complet, titre: 'Renommé' }));
    const el = await creer({ resume: resume(complet) });
    expect(api.detail).toHaveBeenCalledWith('revision-1');
    expect(el.textContent).toContain('Bon choix');
    expect(el.textContent).toContain('10 pts');
    bouton(el, 'Modifier le brouillon')!.click();
    fixture.detectChanges();
    enregistrerTitre(el, 'Renommé');
    expect(api.detail).toHaveBeenCalledTimes(2);
    expect(api.enregistrerBrouillon).toHaveBeenCalledWith('scenario-1', expect.objectContaining({ titre: 'Renommé' }));
    expect(toast.ok).toHaveBeenCalledWith('Brouillon enregistré.');
  });

  it('publie après confirmation et vérification, puis passe la révision en lecture seule', async () => {
    const el = await creer({ resume: resume(complet) });
    bouton(el, 'Publier')!.click();
    fixture.detectChanges();
    expect(confirm.demander).toHaveBeenCalledWith(expect.objectContaining({ action: 'Publier' }));
    expect(api.publier).toHaveBeenCalledWith('scenario-1');
    expect(toast.ok).toHaveBeenCalledWith('Révision publiée.');
    expect(el.textContent).toContain('Publiée');
  });

  it('signale un cycle et empêche la publication avant l’envoi au serveur', async () => {
    const boucle: SimulationScenarioGestionResponse = {
      ...complet,
      situations: [{ ...complet.situations[0], actions: [
        { ...complet.situations[0].actions[0], transitionType: 'SITUATION', situationCibleOrdre: 1 },
        { ...complet.situations[0].actions[1], transitionType: 'FIN', situationCibleOrdre: null },
      ] }],
    };
    api.detail.mockReturnValue(of(boucle));
    const el = await creer({ resume: resume(boucle) });
    expect(el.textContent).toContain('Le parcours contient une boucle');
    expect(bouton(el, 'Publier')?.disabled).toBe(true);
    bouton(el, 'Publier')!.click();
    expect(api.publier).not.toHaveBeenCalled();
  });

  it('n’envoie pas la publication si la confirmation est annulée', async () => {
    confirm.demander.mockReturnValue(of(null));
    const el = await creer({ resume: resume(complet) });
    bouton(el, 'Publier')!.click();
    expect(api.publier).not.toHaveBeenCalled();
  });

  it('bloque après un conflit 409 et propose de recharger les révisions', async () => {
    api.publier.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409, error: { code: 'PUBLICATION_CONCURRENTE' } })));
    const el = await creer({ resume: resume(complet) });
    bouton(el, 'Publier')!.click();
    fixture.detectChanges();
    expect(el.textContent).toContain('Conflit avec une opération récente');
    bouton(el, 'Recharger les révisions')!.click();
    expect(ref.close).toHaveBeenCalled();
    expect(fixture.componentInstance.ecriture.actualiserALaFermeture).toBe(true);
  });

  it('ouvre une nouvelle révision depuis une publication, via le PUT, sans modifier la révision publiée', async () => {
    api.detail.mockReturnValue(of(publie));
    api.enregistrerBrouillon.mockReturnValue(of({ ...complet, id: 'revision-2', revision: 2 }));
    const el = await creer({ resume: resume(publie) });
    expect(el.textContent).toContain('Cette révision est en lecture seule.');
    bouton(el, 'Créer une nouvelle révision')!.click();
    fixture.detectChanges();
    expect(el.textContent).toContain('Vous partez d’une copie de la révision 1');
    enregistrerTitre(el, 'Zone inondée');
    expect(api.pourFormation).toHaveBeenCalledWith('formation-1');
    expect(api.enregistrerBrouillon).toHaveBeenCalledWith('scenario-1', expect.objectContaining({ titre: 'Zone inondée' }));
    expect(el.textContent).toContain('Brouillon');
  });

  it('n’offre pas de nouvelle révision quand un brouillon existe déjà pour le scénario', async () => {
    api.detail.mockReturnValue(of(publie));
    const el = await creer({ resume: resume(publie), brouillonExistant: true });
    expect(el.textContent).toContain('Un brouillon existe déjà');
    expect(bouton(el, 'Créer une nouvelle révision')).toBeUndefined();
  });

  it('refuse un DTO apprenant ou une révision différente de celle demandée', async () => {
    api.detail.mockReturnValue(of({ ...complet, id: 'autre' }));
    const el = await creer({ resume: resume(complet) });
    expect(el.textContent).toContain('Réponse inattendue');
    expect(bouton(el, 'Publier')).toBeUndefined();
  });

  it('ne charge rien et refuse la gestion pour un compte sans rôle FORMATEUR/ADMIN', async () => {
    roles = ['APPRENANT'];
    const el = await creer({ resume: resume(complet) });
    expect(api.detail).not.toHaveBeenCalled();
    expect(el.textContent).toContain('Votre compte ne permet pas de gérer les scénarios.');
  });
});
