import { HttpErrorResponse } from '@angular/common/http';
import { HttpContext } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { ERREUR_GEREE } from '../../../core/http/error.interceptor';
import { TrainingApi } from '../api/training.api';
import { FormationResponse, StatistiquesFormation, StatistiquesPointSerie, StatistiquesRequest, StatistiquesResponse, TrainingPageResponse } from '../data/training.models';
import { StatistiquesPage } from './statistiques-page';

const formation: StatistiquesFormation = {
  formationId: 'formation-a', titre: 'Premiers secours', statut: 'PUBLIEE', creeLe: '2026-06-10T10:00:00Z',
  sessions: { sessions: 2, sessionsSansInscrit: 0, placesOffertes: 20, inscriptionsRetenues: 15, tauxRemplissage: 75 },
  inscriptions: { inscriptions: 15, apprenantsDistincts: 12 },
  qcm: { tentatives: 10, reussies: 8, tauxReussite: 80, scoreMoyen: 82.5 },
  certifications: { delivreesSurPeriode: 4, validesALaDateDuCalcul: 7 },
  simulations: { demarrees: 6, terminees: 5, scoreMoyenTerminees: 64 },
};

const listeFormations: TrainingPageResponse<FormationResponse> = {
  content: [{ id: 'formation-a', titre: 'Premiers secours', prerequis: '', scenarioSimulation: null, niveauSimulation: null, statut: 'PUBLIEE', creeLe: formation.creeLe }],
  page: 0, size: 100, totalElements: 1, totalPages: 1, first: true, last: true,
};

const formationSansActivite: StatistiquesFormation = {
  ...formation,
  formationId: 'formation-sans-activite',
  titre: 'Formation sans activité',
  qcm: { tentatives: 0, reussies: 0, tauxReussite: null, scoreMoyen: null },
  certifications: { delivreesSurPeriode: 0, validesALaDateDuCalcul: 0 },
  simulations: { demarrees: 0, terminees: 0, scoreMoyenTerminees: null },
};

function reponse(overrides: Partial<StatistiquesResponse> = {}): StatistiquesResponse {
  return {
    perimetre: { portee: 'TOUTES_FORMATIONS', formationId: null },
    periode: { du: '2026-06-01', au: '2026-06-30', debutInclus: '2026-06-01T00:00:00Z', finExclue: '2026-07-01T00:00:00Z', nombreJours: 30, granularite: 'JOUR' },
    calculeLe: '2026-07-01T09:00:00Z',
    indicateurs: {
      formations: { total: 1, brouillons: 0, publiees: 1, archivees: 0, creeesSurPeriode: 1 },
      sessions: { sessions: 2, sessionsSansInscrit: 0, placesOffertes: 20, inscriptionsRetenues: 15, tauxRemplissage: 75 },
      inscriptions: { inscriptions: 15, apprenantsDistincts: 12 },
      qcm: { tentatives: 10, reussies: 8, tauxReussite: 80, scoreMoyen: 82.5 },
      certifications: { delivreesSurPeriode: 4, validesALaDateDuCalcul: 7 },
      simulations: { demarrees: 6, terminees: 5, scoreMoyenTerminees: 64 },
    },
    series: [
      {
        debut: '2026-06-01', fin: '2026-06-01', formationsCreees: 1, sessions: 1, placesOffertes: 10, inscriptionsRetenues: 8,
        tauxRemplissage: 80, inscriptions: 3, apprenantsDistincts: 3, tentativesQcm: 2, tentativesReussies: 1,
        tauxReussiteQcm: 50, scoreMoyenQcm: 70, certificationsDelivrees: 1, simulationsDemarrees: 1,
        simulationsTerminees: 1, scoreMoyenSimulationsTerminees: 60,
      },
      {
        debut: '2026-06-02', fin: '2026-06-02', formationsCreees: 0, sessions: 1, placesOffertes: 10, inscriptionsRetenues: 7,
        tauxRemplissage: 70, inscriptions: 0, apprenantsDistincts: 0, tentativesQcm: 0, tentativesReussies: 0,
        tauxReussiteQcm: null, scoreMoyenQcm: null, certificationsDelivrees: 3, simulationsDemarrees: 5,
        simulationsTerminees: 4, scoreMoyenSimulationsTerminees: 65,
      },
    ],
    formations: { content: [formation], page: 0, size: 20, totalElements: 1, totalPages: 1, first: true, last: true },
    ...overrides,
  };
}

function serieHebdomadaireComplete(): StatistiquesPointSerie[] {
  const debut = Date.UTC(2025, 0, 1);
  const finInclusive = Date.UTC(2026, 0, 1);
  const jour = 86_400_000;
  const modele = reponse().series[0];
  return Array.from({ length: 53 }, (_, index) => {
    const debutPoint = debut + index * 7 * jour;
    const finPoint = Math.min(debut + (index + 1) * 7 * jour - jour, finInclusive);
    return {
      ...modele,
      debut: new Date(debutPoint).toISOString().slice(0, 10),
      fin: new Date(finPoint).toISOString().slice(0, 10),
      inscriptions: index + 1,
    };
  });
}

describe('StatistiquesPage', () => {
  let api: {
    statistiques: ReturnType<typeof vi.fn>;
    formationsGestion: ReturnType<typeof vi.fn>;
  };
  let fixture: ComponentFixture<StatistiquesPage>;

  async function creer(data = reponse()) {
    api = {
      statistiques: vi.fn(() => of(data)),
      formationsGestion: vi.fn(() => of(listeFormations)),
    };
    await TestBed.configureTestingModule({
      imports: [StatistiquesPage],
      providers: [{ provide: TrainingApi, useValue: api }],
    }).compileComponents();
    fixture = TestBed.createComponent(StatistiquesPage);
    fixture.detectChanges();
    return fixture;
  }

  it('charge les 30 jours UTC par défaut, affiche les indicateurs réels et distingue score et taux', async () => {
    const f = await creer();
    const now = new Date().toISOString().slice(0, 10);
    const debut = new Date(`${now}T00:00:00Z`);
    debut.setUTCDate(debut.getUTCDate() - 29);
    expect(api.formationsGestion.mock.calls[0]?.slice(0, 2)).toEqual([0, 100]);
    expect((api.formationsGestion.mock.calls[0]?.[2] as HttpContext).get(ERREUR_GEREE)).toBe(true);
    expect(api.statistiques).toHaveBeenCalledOnce();
    expect(api.statistiques.mock.calls[0]?.[0]).toEqual({ du: debut.toISOString().slice(0, 10), au: now, page: 0, size: 20 });
    expect((api.statistiques.mock.calls[0]?.[1] as HttpContext).get(ERREUR_GEREE)).toBe(true);
    const text = f.nativeElement.textContent as string;
    expect(text).toContain('Toutes les formations');
    expect(text).toContain('15');
    expect(text).toContain('82,5 / 100');
    expect(text).toContain('80 %');
    expect(text).toContain('Performances pédagogiques');
    expect(text).toContain('Répartition des formations');
    expect(text).toContain('Places et inscriptions');
    expect(text).toContain('Délivrées sur la période');
    expect(text).toContain('Stock valide au 01 juil.');
    expect(f.nativeElement.querySelectorAll('.graphique-svg .point-svg')).toHaveLength(2);
    expect(f.nativeElement.querySelector('.graphique-svg-defilement')?.getAttribute('tabindex')).toBe('0');
    expect(f.nativeElement.querySelector('.point-svg')?.getAttribute('aria-label')).toContain('Inscriptions : 3');
    expect(f.nativeElement.querySelectorAll('.point-svg').item(1).getAttribute('aria-label')).toContain('Inscriptions : 0');
    expect(f.nativeElement.querySelector('.graphique-svg .etiquette-axe')?.textContent).toBeTruthy();
    expect(f.nativeElement.querySelector('.graphique-svg .barre-zero')).not.toBeNull();
    expect(f.nativeElement.querySelector('.certifications-graphique')?.textContent).toContain('Délivrées sur période');
    const rangees = f.nativeElement.querySelectorAll('.graphiques-rangee');
    expect(rangees).toHaveLength(2);
    expect(rangees.item(0).querySelectorAll('h2').item(0).textContent).toContain('Répartition');
    expect(rangees.item(0).querySelectorAll('h2').item(1).textContent).toContain('Places et inscriptions');
    expect(rangees.item(1).querySelectorAll('h2').item(0).textContent).toContain('Performances');
    expect(rangees.item(1).querySelectorAll('h2').item(1).textContent).toContain('Certifications');
    expect(f.nativeElement.querySelector('table thead th:nth-last-child(2)')?.textContent).toContain('sur la période');
    expect(f.nativeElement.querySelector('table thead th:last-child')?.textContent).toContain('date du calcul');
    expect(f.nativeElement.querySelector('table tbody tr')?.textContent).toContain('Premiers secours');
  });

  it('affiche tous les intervalles API sur 366 jours avec des repères de dates espacés', async () => {
    const series = serieHebdomadaireComplete();
    const f = await creer(reponse({
      periode: {
        du: '2025-01-01', au: '2026-01-01', debutInclus: '2025-01-01T00:00:00Z',
        finExclue: '2026-01-02T00:00:00Z', nombreJours: 366, granularite: 'SEMAINE',
      },
      series,
    }));
    const points = f.nativeElement.querySelectorAll('.graphique-svg .point-svg');
    const reperes = [...f.nativeElement.querySelectorAll('.etiquette-date-svg')]
      .map((element) => element.textContent?.trim())
      .filter(Boolean);

    expect(points).toHaveLength(53);
    expect(f.nativeElement.textContent).toContain('53 intervalles API');
    expect(points.item(0).getAttribute('aria-label')).toContain('Inscriptions : 1');
    expect(points.item(52).getAttribute('aria-label')).toContain('Inscriptions : 53');
    expect(reperes.length).toBeGreaterThan(0);
    expect(reperes.length).toBeLessThanOrEqual(8);
  });

  it('limite les graphiques par formation à cinq puis permet l’affichage complet accessible', async () => {
    const formations = Array.from({ length: 7 }, (_, index): StatistiquesFormation => ({
      ...formation,
      formationId: `formation-${index + 1}`,
      titre: `Formation ${index + 1}`,
      certifications: { delivreesSurPeriode: index + 1, validesALaDateDuCalcul: index + 2 },
    }));
    const f = await creer(reponse({
      indicateurs: {
        ...reponse().indicateurs,
        formations: { total: 7, brouillons: 0, publiees: 7, archivees: 0, creeesSurPeriode: 0 },
      },
      formations: { content: formations, page: 0, size: 20, totalElements: 7, totalPages: 1, first: true, last: true },
    }));

    const performances = f.nativeElement.querySelector('#performances-panel') as HTMLElement;
    const certifications = f.nativeElement.querySelector('#certifications-panel') as HTMLElement;
    const action = f.nativeElement.querySelector('.bouton-graphique') as HTMLButtonElement;
    expect(performances.querySelectorAll('.formation-graphique')).toHaveLength(5);
    expect(certifications.querySelectorAll('.formation-graphique')).toHaveLength(5);
    expect(performances.textContent).toContain('5 affichées sur 7');
    expect(action.textContent).toContain('Afficher toutes les formations');
    expect(action.getAttribute('aria-expanded')).toBe('false');

    action.click();
    f.detectChanges();
    expect(performances.querySelectorAll('.formation-graphique')).toHaveLength(7);
    expect(certifications.querySelectorAll('.formation-graphique')).toHaveLength(7);
    expect(action.textContent).toContain('Réduire à cinq formations');
    expect(action.getAttribute('aria-expanded')).toBe('true');
    expect(f.nativeElement.querySelectorAll('tbody tr')).toHaveLength(7);
  });

  it('distingue une valeur nulle d’un zéro dans la série', async () => {
    const f = await creer();
    const page = f.componentInstance as unknown as { indicateurChoisi: { setValue(value: string): void } };
    page.indicateurChoisi.setValue('tauxReussiteQcm');
    f.detectChanges();
    const points = f.nativeElement.querySelectorAll('.graphique-svg .point-svg');

    expect(points.item(0).getAttribute('aria-label')).toContain('50 %');
    expect(points.item(1).querySelector('.barre-svg')?.classList.contains('barre-nulle')).toBe(true);
    expect(points.item(1).getAttribute('aria-label')).toContain('donnée non calculable');
    page.indicateurChoisi.setValue('formationsCreees');
    f.detectChanges();
    const pointsAvecZero = f.nativeElement.querySelectorAll('.graphique-svg .point-svg');
    expect(pointsAvecZero.item(1).querySelector('.barre-svg')?.classList.contains('barre-zero')).toBe(true);
  });

  it('rend les intervalles à zéro même quand aucune activité ne figure dans la période', async () => {
    const data = reponse({
      series: reponse().series.map((point) => ({ ...point, inscriptions: 0 })),
    });
    const f = await creer(data);
    expect(f.nativeElement.textContent).toContain('Aucune activité enregistrée pour cet indicateur pendant cette période.');
    expect(f.nativeElement.querySelectorAll('.graphique-svg .barre-zero')).toHaveLength(2);
    expect(f.nativeElement.querySelectorAll('.graphique-svg .barre-nulle')).toHaveLength(0);
  });

  it('expose la valeur exacte du point au focus clavier', async () => {
    const f = await creer();
    const point = f.nativeElement.querySelector('.point-svg') as SVGGElement;
    point.focus();
    f.detectChanges();
    expect(f.nativeElement.querySelector('.info-bulle-graphique')?.textContent).toContain('Inscriptions : 3');
    point.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
    f.detectChanges();
    expect(f.nativeElement.querySelector('.info-bulle-graphique')?.textContent).toContain('Inscriptions : 0');
    expect(f.nativeElement.querySelectorAll('.point-svg[tabindex="0"]')).toHaveLength(1);
  });

  it('masque les formations inactives uniquement dans les graphiques, sans changer les totaux ni le tableau', async () => {
    const data = reponse({
      indicateurs: {
        ...reponse().indicateurs,
        formations: { total: 2, brouillons: 1, publiees: 1, archivees: 0, creeesSurPeriode: 2 },
      },
      formations: {
        content: [formation, formationSansActivite], page: 0, size: 20,
        totalElements: 2, totalPages: 1, first: true, last: true,
      },
    });
    const f = await creer(data);
    const appelsAvantMasquage = api.statistiques.mock.calls.length;
    const toggle = f.nativeElement.querySelector('.controle-graphiques input') as HTMLInputElement;
    toggle.checked = true;
    toggle.dispatchEvent(new Event('change'));
    f.detectChanges();

    const performances = f.nativeElement.querySelector('#performances-titre')?.closest('section');
    const certifications = f.nativeElement.querySelector('#certifications-titre')?.closest('section');
    expect(performances?.querySelectorAll('.formation-graphique')).toHaveLength(1);
    expect(certifications?.querySelectorAll('.formation-graphique')).toHaveLength(1);
    expect(f.nativeElement.querySelectorAll('tbody tr')).toHaveLength(2);
    expect(f.nativeElement.querySelector('.detail .aide')?.textContent).toContain('2 formations');
    expect(f.nativeElement.querySelector('.indicateur .valeur')?.textContent).toContain('2');
    expect(f.nativeElement.querySelector('tbody')?.textContent).toContain('Formation sans activité');
    expect(api.statistiques).toHaveBeenCalledTimes(appelsAvantMasquage);
    expect(f.nativeElement.textContent).toContain('Graphiques par formation · page 1.');
  });

  it('applique les raccourcis de période en dates UTC inclusives', async () => {
    const f = await creer();
    const now = new Date().toISOString().slice(0, 10);
    for (const jours of [7, 30, 90, 365]) {
      const button = [...f.nativeElement.querySelectorAll('.raccourci')]
        .find((element) => element.textContent?.trim() === `${jours} jours`) as HTMLButtonElement;
      button.click();
      f.detectChanges();
      const debut = new Date(`${now}T00:00:00Z`);
      debut.setUTCDate(debut.getUTCDate() - jours + 1);
      expect(api.statistiques.mock.calls.at(-1)?.[0]).toEqual({
        du: debut.toISOString().slice(0, 10), au: now, page: 0, size: 20,
      });
    }
  });

  it('applique les dates et le filtre de formation sans perdre la pagination par défaut', async () => {
    const f = await creer();
    const page = f.componentInstance as unknown as {
      du: { setValue(value: string): void };
      au: { setValue(value: string): void };
      formationId: { setValue(value: string): void };
      appliquerFiltres(): void;
      choisirFormation(id: string): void;
    };
    page.du.setValue('2026-05-01');
    page.au.setValue('2026-05-30');
    page.formationId.setValue('formation-a');
    page.choisirFormation('formation-a');
    page.appliquerFiltres();
    f.detectChanges();
    expect(api.statistiques.mock.calls.at(-1)?.[0]).toEqual({ du: '2026-05-01', au: '2026-05-30', formationId: 'formation-a', page: 0, size: 20 });
    expect((f.nativeElement.textContent as string)).toContain('Formation sélectionnée : Premiers secours');
  });

  it.each([
    ['dates inversées', '2026-06-10', '2026-06-09', 'La date de début doit précéder ou égaler la date de fin.'],
    ['plus de 366 jours', '2025-01-01', '2026-01-02', 'La période ne peut pas dépasser 366 jours.'],
    ['date impossible', '2026-02-31', '2026-03-01', 'Saisissez une date de début et une date de fin valides.'],
  ])('bloque localement le filtre avec %s', async (_cas, du, au, attendu) => {
    const f = await creer();
    const page = f.componentInstance as unknown as {
      du: { setValue(value: string): void };
      au: { setValue(value: string): void };
      appliquerFiltres(): void;
    };
    page.du.setValue(du);
    page.au.setValue(au);
    page.appliquerFiltres();
    f.detectChanges();
    expect(api.statistiques).toHaveBeenCalledTimes(1);
    expect(f.nativeElement.querySelector('[role="alert"]')?.textContent).toContain(attendu);
  });

  it('accepte la borne inclusive exacte de 366 jours', async () => {
    const f = await creer();
    const page = f.componentInstance as unknown as {
      du: { setValue(value: string): void };
      au: { setValue(value: string): void };
      appliquerFiltres(): void;
    };
    page.du.setValue('2025-01-01');
    page.au.setValue('2026-01-01');
    page.appliquerFiltres();
    f.detectChanges();
    expect(api.statistiques).toHaveBeenCalledTimes(2);
    expect(api.statistiques.mock.calls.at(-1)?.[0]).toEqual({ du: '2025-01-01', au: '2026-01-01', page: 0, size: 20 });
    expect(f.nativeElement.querySelector('[role="alert"]')).toBeNull();
  });

  it('demande la page suivante au serveur et garde les totaux paginés', async () => {
    const firstPage = reponse({ formations: { content: [formation], page: 0, size: 20, totalElements: 21, totalPages: 2, first: true, last: false } });
    const second: StatistiquesFormation = { ...formation, formationId: 'formation-b', titre: 'Incendie' };
    api = { statistiques: vi.fn(() => of(firstPage)), formationsGestion: vi.fn(() => of(listeFormations)) };
    await TestBed.configureTestingModule({ imports: [StatistiquesPage], providers: [{ provide: TrainingApi, useValue: api }] }).compileComponents();
    fixture = TestBed.createComponent(StatistiquesPage);
    fixture.detectChanges();
    api.statistiques.mockReturnValueOnce(of(reponse({
      formations: { content: [second], page: 1, size: 20, totalElements: 21, totalPages: 2, first: false, last: true },
    })));
    const page = fixture.componentInstance as unknown as { changerPage(number: number): void };
    page.changerPage(1);
    fixture.detectChanges();
    expect(api.statistiques.mock.calls.at(-1)?.[0]).toEqual({ du: expect.any(String), au: expect.any(String), page: 1, size: 20 });
    expect((fixture.nativeElement.textContent as string)).toContain('21 formations dans ce résultat.');
    expect((fixture.nativeElement.textContent as string)).toContain('Incendie');
    expect((fixture.nativeElement.textContent as string)).toContain('Page 2 sur 2');
  });

  it('ne fabrique pas de taux ni de détail quand les dénominateurs et résultats sont absents', async () => {
    const data = reponse({
      indicateurs: {
        formations: { total: 0, brouillons: 0, publiees: 0, archivees: 0, creeesSurPeriode: 0 },
        sessions: { sessions: 0, sessionsSansInscrit: 0, placesOffertes: 0, inscriptionsRetenues: 0, tauxRemplissage: null },
        inscriptions: { inscriptions: 0, apprenantsDistincts: 0 },
        qcm: { tentatives: 0, reussies: 0, tauxReussite: null, scoreMoyen: null },
        certifications: { delivreesSurPeriode: 0, validesALaDateDuCalcul: 0 },
        simulations: { demarrees: 0, terminees: 0, scoreMoyenTerminees: null },
      },
      series: [{
        debut: '2026-06-01', fin: '2026-06-01', formationsCreees: 0, sessions: 0, placesOffertes: 0,
        inscriptionsRetenues: 0, tauxRemplissage: null, inscriptions: 0, apprenantsDistincts: 0,
        tentativesQcm: 0, tentativesReussies: 0, tauxReussiteQcm: null, scoreMoyenQcm: null,
        certificationsDelivrees: 0, simulationsDemarrees: 0, simulationsTerminees: 0, scoreMoyenSimulationsTerminees: null,
      }],
      formations: { content: [], page: 0, size: 20, totalElements: 0, totalPages: 0, first: true, last: true },
    });
    const f = await creer(data);
    const page = f.componentInstance as unknown as { indicateurChoisi: { setValue(value: string): void } };
    page.indicateurChoisi.setValue('tauxReussiteQcm');
    f.detectChanges();
    const text = f.nativeElement.textContent as string;
    expect(text).toContain('Aucune formation dans ce périmètre.');
    expect(text).toContain('Aucune valeur calculable pour cet indicateur et cette période.');
    expect(text).toContain('Aucune formation sur cette page.');
    expect(text).toContain('—');
    expect(text).not.toContain('NaN');
  });

  it('annonce le chargement, expose l’erreur API et permet une nouvelle tentative', async () => {
    const pending = new Subject<StatistiquesResponse>();
    api = {
      statistiques: vi.fn(() => pending),
      formationsGestion: vi.fn(() => of(listeFormations)),
    };
    await TestBed.configureTestingModule({ imports: [StatistiquesPage], providers: [{ provide: TrainingApi, useValue: api }] }).compileComponents();
    fixture = TestBed.createComponent(StatistiquesPage);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="status"]')?.textContent).toContain('Chargement des statistiques');
    pending.error(new HttpErrorResponse({ status: 500 }));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent).toContain('Les statistiques n’ont pas pu être chargées');
    api.statistiques.mockReturnValueOnce(of(reponse()));
    (fixture.nativeElement.querySelector('[role="alert"] button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(api.statistiques).toHaveBeenCalledTimes(2);
    expect(fixture.nativeElement.querySelector('[role="alert"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('h1')?.textContent).toContain('Statistiques');
  });
});
