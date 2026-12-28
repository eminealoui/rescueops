import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AdministrationDispatch } from './administration';
import { NouvelleAffectation } from './nouvelle-affectation';
import { Recommandations } from './recommandations';

describe('formulaires du dispatch', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    http = TestBed.inject(HttpTestingController);
  });

  function afficher<T>(composant: Type<T>) {
    const fixture = TestBed.createComponent(composant);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    const choisir = (id: string, valeur: string) => {
      const liste = page.querySelector<HTMLSelectElement>(`#${id}`)!;
      liste.value = valeur;
      liste.dispatchEvent(new Event('change'));
      fixture.detectChanges();
    };
    const options = (id: string) => [...page.querySelectorAll<HTMLOptionElement>(`#${id} option`)];
    return { fixture, page, choisir, options };
  }

  /** Répond aux deux lectures de la liste d'incidents : validés, puis en cours. */
  function repondreIncidents(valides: object[]): void {
    const lecture = (statut: string) => http.expectOne((r) => r.url === '/api/emergencies' && r.params.get('statut') === statut);
    lecture('VALIDE').flush({ content: valides });
    lecture('EN_COURS').flush({ content: [] });
  }

  const ambulances = [
    { ambulance: { id: 'amb-1', immatriculation: '123TU5677', type: 'TRANSPORT' }, disponible: true, motifs: [] },
    { ambulance: { id: 'amb-2', immatriculation: '9TU1', type: 'SECOURS' }, disponible: false, motifs: [{ code: 'X', message: 'En mission' }] },
  ];
  const incident = { id: 'inc-1', titre: 'Accident', adresse: 'Lac 1', priorite: 'HAUTE', latitude: 36.85, longitude: 10.19 };

  it('la nouvelle affectation propose les vraies ressources et n’invente aucun identifiant', () => {
    const { fixture, page, choisir, options } = afficher(NouvelleAffectation);
    repondreIncidents([incident]);
    http.expectOne('/api/resources/disponibilites').flush(ambulances);
    fixture.detectChanges();

    expect(page.querySelector<HTMLSelectElement>('#incident')!.value).toBe('');
    expect(options('incident')[1].textContent).toContain('Accident · priorité haute · Lac 1');
    expect(options('ressource').map((o) => o.disabled)).toEqual([false, false, true]);
    expect(options('ressource')[2].textContent).toContain('En mission');

    page.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    fixture.detectChanges();
    http.expectNone('/api/dispatch/affectations');
    expect(page.textContent).toContain('Choisissez un incident.');
    expect(page.textContent).toContain('Choisissez une ambulance.');

    choisir('incident', 'inc-1');
    choisir('ressource', 'amb-1');
    page.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    expect(http.expectOne('/api/dispatch/affectations').request.body).toEqual({
      incidentId: 'inc-1',
      ressourceId: 'amb-1',
      typeRessource: 'AMBULANCE',
      score: 0.85,
    });
  });

  it('le calcul utilise l’incident choisi et sa position', () => {
    const { fixture, page, choisir } = afficher(Recommandations);
    repondreIncidents([incident]);
    fixture.detectChanges();

    choisir('incident', 'inc-1');
    page.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    expect(http.expectOne('/api/dispatch/recommandations/calculer').request.body).toEqual({
      incidentId: 'inc-1',
      latitudeIncident: 36.85,
      longitudeIncident: 10.19,
      typeRessource: null,
    });
  });

  it('la modification propose les vraies ambulances et écarte une ressource inventée', () => {
    const { fixture, page, choisir, options } = afficher(AdministrationDispatch);
    http.expectOne('/api/dispatch/admin/statistiques').flush({ scoreMoyen: null });
    http.expectOne('/api/dispatch/affectations').flush([{ id: 50, incidentId: 'inc-1', ressourceId: 'inventee', statut: 'PROPOSEE', score: 0.85 }]);
    http.expectOne('/api/dispatch/admin/recommandations').flush([]);
    http.expectOne('/api/resources/disponibilites').flush(ambulances);
    fixture.detectChanges();

    [...page.querySelectorAll('button')].find((b) => b.textContent!.trim() === 'Modifier')!.click();
    fixture.detectChanges();
    expect(page.querySelector<HTMLSelectElement>('#ressource')!.value).toBe('');
    expect(options('ressource').map((o) => o.disabled)).toEqual([false, false, true]);

    choisir('ressource', 'amb-1');
    page.querySelector<HTMLButtonElement>('form button[type=submit]')!.click();
    const appel = http.expectOne('/api/dispatch/admin/affectations/50');
    expect(appel.request.method).toBe('PUT');
    expect(appel.request.body).toEqual({ ressourceId: 'amb-1', typeRessource: 'AMBULANCE', justification: null });
  });

  it('sans incident validé, l’écran renvoie vers Urgences', () => {
    const { fixture, page } = afficher(Recommandations);
    repondreIncidents([]);
    fixture.detectChanges();

    expect(page.textContent).toContain('Aucun incident validé');
    expect(page.querySelector('app-choix-incident a')!.getAttribute('href')).toBe('/urgences/incidents');
  });
});
