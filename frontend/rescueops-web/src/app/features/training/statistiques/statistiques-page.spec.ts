import { HttpErrorResponse } from '@angular/common/http';
import { HttpContext } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { ERREUR_GEREE } from '../../../core/http/error.interceptor';
import { TrainingApi } from '../api/training.api';
import { FormationResponse, StatistiquesFormation, StatistiquesPointSerie, StatistiquesRequest, StatistiquesResponse, TrainingPageResponse } from '../data/training.models';
import { StatistiquesPage } from './statistiques-page';

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', class ResizeObserverTestDouble {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => ({
    measureText: (text: string) => ({ width: text.length * 7 }),
  }) as CanvasRenderingContext2D);
});

afterAll(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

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
    expect(text).toContain('En cours de validité au 01 juil.');
    expect(f.nativeElement.querySelector('.chart-evolution')?.getAttribute('role')).toBe('img');
    expect(f.nativeElement.querySelector('.chart-donut')).not.toBeNull();
    expect(f.nativeElement.querySelector('.donut-layout')).not.toBeNull();
    expect(f.nativeElement.querySelector('.chart-donut')?.getAttribute('aria-label')).toContain('Total : 1 formation.');
    expect(f.nativeElement.querySelector('.chart-capacite')).not.toBeNull();
    expect(f.nativeElement.querySelector('#performances-panel .chart-formation')).not.toBeNull();
    expect(f.nativeElement.querySelector('#certifications-panel .chart-formation')).not.toBeNull();
    expect(f.nativeElement.querySelector('.valeurs-accessibles summary')?.textContent).toContain('valeurs exactes');
    expect(f.nativeElement.querySelector('.graphiques-rangee')?.querySelectorAll('h2').item(0).textContent).toContain('Performances');
    expect(f.nativeElement.querySelector('.graphiques-rangee')?.querySelectorAll('h2').item(1).textContent).toContain('Certifications');
    expect(f.nativeElement.querySelector('.panneaux-synthetiques')?.querySelectorAll('h2').item(0).textContent).toContain('Répartition');
    expect(f.nativeElement.querySelector('.panneaux-synthetiques')?.querySelectorAll('h2').item(1).textContent).toContain('Places et inscriptions');
    expect(f.nativeElement.querySelector('#performances-panel')?.textContent).toContain('Score QCM');
    expect(f.nativeElement.querySelector('.detail table thead th:nth-last-child(2)')?.textContent).toContain('sur la période');
    expect(f.nativeElement.querySelector('.detail table thead th:last-child')?.textContent).toContain('En cours de validité');
    expect(f.nativeElement.querySelector('.detail table tbody tr')?.textContent).toContain('Premiers secours');
  });

  it('présente Excel comme action principale, conserve le PDF et regroupe les deux CSV dans un menu accessible', async () => {
    const f = await creer();
    const actions = f.nativeElement.querySelector('.actions-rapport') as HTMLElement;
    const labels = [...actions.querySelectorAll('button, summary')].map((element) => element.textContent?.trim());

    expect(labels[0]).toBe('Exporter Excel');
    expect(labels[1]).toBe('Rapport PDF');
    expect(labels[2]).toBe('CSV');
    const menu = actions.querySelector('details.csv-menu') as HTMLDetailsElement;
    expect(menu.querySelector('summary')?.getAttribute('aria-label')).toBe('Ouvrir les exports CSV');
    expect(menu.querySelectorAll('.csv-options button')).toHaveLength(2);
    expect(menu.textContent).toContain('Synthèse + séries');
    expect(menu.textContent).toContain('Détail formations');
  });

  it('conserve les 53 intervalles API pour 366 jours et n’affiche le zoom que sur les longues périodes', async () => {
    const series = serieHebdomadaireComplete();
    const f = await creer(reponse({
      periode: {
        du: '2025-01-01', au: '2026-01-01', debutInclus: '2025-01-01T00:00:00Z',
        finExclue: '2026-01-02T00:00:00Z', nombreJours: 366, granularite: 'SEMAINE',
      },
      series,
    }));
    const component = f.componentInstance as unknown as { optionsEvolution: () => { xAxis: { data: string[] }; series: { data: unknown[] }[]; dataZoom: unknown[] } };
    const options = component.optionsEvolution();
    expect(options.xAxis.data).toHaveLength(53);
    expect(options.series[0].data).toHaveLength(53);
    expect(options.xAxis.data[0]).toContain('01 janv.');
    expect(options.xAxis.data[52]).toContain('31 déc.');
    expect(options.dataZoom).toHaveLength(2);
    expect(f.nativeElement.textContent).toContain('53 intervalles');
    expect(f.nativeElement.querySelectorAll('.evolution-panel .tableau-valeurs tbody tr')).toHaveLength(53);
    expect(f.nativeElement.querySelector('.evolution-panel .tableau-valeurs tbody tr:last-child')?.textContent).toContain('53');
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
    const component = f.componentInstance as unknown as { optionsPerformances: () => { yAxis: { data: string[] } }; optionsCertifications: () => { yAxis: { data: string[] } } };
    expect(component.optionsPerformances().yAxis.data).toHaveLength(5);
    expect(component.optionsCertifications().yAxis.data).toHaveLength(5);
    expect(performances.textContent).toContain('5 affichée(s) sur 7');
    expect(action.textContent).toContain('Afficher toutes les formations');
    expect(action.getAttribute('aria-expanded')).toBe('false');

    action.click();
    f.detectChanges();
    expect(component.optionsPerformances().yAxis.data).toHaveLength(7);
    expect(component.optionsCertifications().yAxis.data).toHaveLength(7);
    expect(component.optionsPerformances().yAxis.data).toContain('Formation 7');
    expect(action.textContent).toContain('Réduire à cinq formations');
    expect(action.getAttribute('aria-expanded')).toBe('true');
    expect(f.nativeElement.querySelectorAll('.detail tbody tr')).toHaveLength(7);
  });

  it('distingue une valeur non calculable d’un zéro et garde un accès clavier aux valeurs', async () => {
    const f = await creer();
    const page = f.componentInstance as unknown as { seriesSelection: { set(value: string[]): void }; optionsEvolution: () => { series: { data: unknown[] }[] } };
    page.seriesSelection.set(['tauxReussiteQcm']);
    f.detectChanges();
    expect(page.optionsEvolution().series[0].data).toEqual([50, '-']);
    expect(f.nativeElement.querySelector('.tableau-valeurs tbody tr:last-child')?.textContent).toContain('Non calculable');
    page.seriesSelection.set(['formationsCreees']);
    f.detectChanges();
    expect(page.optionsEvolution().series[0].data).toEqual([1, 0]);
    expect(f.nativeElement.querySelector('.tableau-valeurs tbody tr:last-child')?.textContent).toContain('0');
  });

  it('rend les intervalles à zéro même quand aucune activité ne figure dans la période', async () => {
    const data = reponse({
      series: reponse().series.map((point) => ({ ...point, inscriptions: 0 })),
    });
    const f = await creer(data);
    const page = f.componentInstance as unknown as { optionsEvolution: () => { series: { data: unknown[] }[] } };
    expect(page.optionsEvolution().series[0].data).toEqual([0, 0]);
    expect(f.nativeElement.querySelector('.tableau-valeurs tbody tr:last-child')?.textContent).toContain('0');
  });

  it('permet d’afficher plusieurs mesures de même unité en barres ou en courbe', async () => {
    const f = await creer();
    const page = f.componentInstance as unknown as {
      seriesSelection: { set(value: string[]): void };
      indicateurAjout: { setValue(value: string): void };
      ajouterSerie(): void;
      choisirTypeGraphique(type: 'bar' | 'line'): void;
      optionsEvolution: () => { series: { name: string; type: string }[] };
    };
    page.indicateurAjout.setValue('sessions');
    page.ajouterSerie();
    expect(page.optionsEvolution().series.map((series) => series.name)).toEqual(['Inscriptions', 'Sessions']);
    expect(page.optionsEvolution().series.every((series) => series.type === 'bar')).toBe(true);
    page.choisirTypeGraphique('line');
    expect(page.optionsEvolution().series.every((series) => series.type === 'line')).toBe(true);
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
    const component = f.componentInstance as unknown as { optionsPerformances: () => { yAxis: { data: string[] } }; optionsCertifications: () => { yAxis: { data: string[] } } };
    expect(component.optionsPerformances().yAxis.data).toHaveLength(1);
    expect(component.optionsCertifications().yAxis.data).toHaveLength(1);
    expect(f.nativeElement.querySelectorAll('.detail tbody tr')).toHaveLength(2);
    expect(f.nativeElement.querySelector('.detail .aide')?.textContent).toContain('2 formations');
    expect(f.nativeElement.querySelector('.indicateur .valeur')?.textContent).toContain('2');
    expect(f.nativeElement.querySelector('.detail tbody')?.textContent).toContain('Formation sans activité');
    expect(api.statistiques).toHaveBeenCalledTimes(appelsAvantMasquage);
    expect(f.nativeElement.textContent).toContain('Graphiques par formation · page 1 ·');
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

  it('explique une période sans session et propose les 90 prochains jours', async () => {
    const vide = reponse();
    vide.indicateurs.sessions = { sessions: 0, sessionsSansInscrit: 0, placesOffertes: 0, inscriptionsRetenues: 0, tauxRemplissage: null };
    const f = await creer(vide);
    const lien = () => [...f.nativeElement.querySelectorAll('.etat-graphique .lien')]
      .find((element) => element.textContent?.includes('90 prochains jours')) as HTMLButtonElement | undefined;
    expect(f.nativeElement.textContent).toContain('Aucune session ne commence sur cette période.');

    lien()!.click();
    f.detectChanges();

    const debut = new Date().toISOString().slice(0, 10);
    const fin = new Date(`${debut}T00:00:00Z`);
    fin.setUTCDate(fin.getUTCDate() + 89);
    expect(api.statistiques.mock.calls.at(-1)?.[0]).toEqual({ du: debut, au: fin.toISOString().slice(0, 10), page: 0, size: 20 });
    expect(f.nativeElement.querySelector('.raccourci.actif')?.textContent?.trim()).toBe('90 jours à venir');
    expect(lien()).toBeUndefined();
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

  it('télécharge la synthèse et les séries dans un seul fichier sur une seule action', async () => {
    const f = await creer();
    const originalCreate = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
    const originalRevoke = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');
    const blobs: Blob[] = [];
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: vi.fn((blob: Blob) => { blobs.push(blob); return 'blob:synthese'; }) });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() });
    const clics = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    const page = f.componentInstance as unknown as { exporterSyntheseCsv(): void; confirmationExport: () => string | null };
    try {
      page.exporterSyntheseCsv();
      f.detectChanges();
      expect(clics).toHaveBeenCalledOnce();
      expect(blobs).toHaveLength(1);
      expect(blobs[0].type).toBe('text/csv;charset=utf-8');
      expect(f.nativeElement.textContent).toContain('UTF-8 et le séparateur point-virgule');
      const bytes = new Uint8Array(await blobs[0].arrayBuffer());
      expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
      expect(new TextDecoder('utf-8').decode(bytes)).toContain('Réussite QCM');
      expect(api.statistiques.mock.calls.filter((call) => (call[0] as StatistiquesRequest).size === 100)).toHaveLength(0);
    } finally {
      if (originalCreate) Object.defineProperty(URL, 'createObjectURL', originalCreate);
      else Reflect.deleteProperty(URL, 'createObjectURL');
      if (originalRevoke) Object.defineProperty(URL, 'revokeObjectURL', originalRevoke);
      else Reflect.deleteProperty(URL, 'revokeObjectURL');
      clics.mockRestore();
    }
  });

  it('récupère toutes les pages filtrées et télécharge un seul CSV de détail', async () => {
    const f = await creer();
    const seconde: StatistiquesFormation = { ...formation, formationId: 'formation-b', titre: 'Incendie' };
    const premierePage = reponse({ formations: { content: [formation], page: 0, size: 100, totalElements: 2, totalPages: 2, first: true, last: false } });
    const secondePage = reponse({ formations: { content: [seconde], page: 1, size: 100, totalElements: 2, totalPages: 2, first: false, last: true } });
    api.statistiques.mockImplementation((request: StatistiquesRequest) => {
      if (request.size !== 100) return of(reponse());
      return of(request.page === 0 ? premierePage : secondePage);
    });
    const page = f.componentInstance as unknown as {
      du: { setValue(value: string): void };
      au: { setValue(value: string): void };
      formationId: { setValue(value: string): void };
      choisirFormation(id: string): void;
      appliquerFiltres(): void;
      exporterDetailsCsv(): void;
      confirmationExport: () => string | null;
    };
    page.du.setValue('2026-05-01');
    page.au.setValue('2026-05-20');
    page.formationId.setValue('formation-a');
    page.choisirFormation('formation-a');
    page.appliquerFiltres();
    const originalCreate = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
    const originalRevoke = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');
    const blobs: Blob[] = [];
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: vi.fn((blob: Blob) => { blobs.push(blob); return 'blob:statistiques'; }) });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() });
    const clics = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    try {
      page.exporterDetailsCsv();
      f.detectChanges();
      const demandes = api.statistiques.mock.calls.map((call) => call[0] as StatistiquesRequest).filter((request) => request.size === 100);
      expect(demandes.map((request) => request.page)).toEqual([0, 1]);
      expect(demandes.every((request) => request.du === '2026-05-01' && request.au === '2026-05-20' && request.formationId === 'formation-a')).toBe(true);
      expect(clics).toHaveBeenCalledOnce();
      expect(blobs).toHaveLength(1);
      expect(blobs[0].type).toBe('text/csv;charset=utf-8');
      const bytes = new Uint8Array(await blobs[0].arrayBuffer());
      expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
      expect(new TextDecoder('utf-8').decode(bytes)).toContain('Incendie');
      expect(page.confirmationExport()).toContain('2 formation(s) exportée(s)');
      expect(page.confirmationExport()).toContain('formation(s) exportée(s)');
    } finally {
      if (originalCreate) Object.defineProperty(URL, 'createObjectURL', originalCreate);
      else Reflect.deleteProperty(URL, 'createObjectURL');
      if (originalRevoke) Object.defineProperty(URL, 'revokeObjectURL', originalRevoke);
      else Reflect.deleteProperty(URL, 'revokeObjectURL');
      clics.mockRestore();
    }
  });

  it('télécharge un vrai classeur Excel unique avec toutes les pages autorisées et les filtres actifs', async () => {
    const f = await creer();
    const seconde: StatistiquesFormation = { ...formation, formationId: 'formation-b', titre: 'Incendie' };
    const premierePage = reponse({ formations: { content: [formation], page: 0, size: 100, totalElements: 2, totalPages: 2, first: true, last: false } });
    const secondePage = reponse({ formations: { content: [seconde], page: 1, size: 100, totalElements: 2, totalPages: 2, first: false, last: true } });
    api.statistiques.mockImplementation((request: StatistiquesRequest) => {
      if (request.size !== 100) return of(reponse());
      return of(request.page === 0 ? premierePage : secondePage);
    });
    const page = f.componentInstance as unknown as {
      du: { setValue(value: string): void };
      au: { setValue(value: string): void };
      formationId: { setValue(value: string): void };
      choisirFormation(id: string): void;
      appliquerFiltres(): void;
      exporterExcel(): void;
      confirmationExport: () => string | null;
    };
    page.du.setValue('2026-05-01');
    page.au.setValue('2026-05-20');
    page.formationId.setValue('formation-a');
    page.choisirFormation('formation-a');
    page.appliquerFiltres();

    const originalCreate = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
    const originalRevoke = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');
    const blobs: Blob[] = [];
    const filenames: string[] = [];
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: vi.fn((blob: Blob) => { blobs.push(blob); return 'blob:excel'; }) });
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() });
    const clics = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { filenames.push(this.download); });
    try {
      page.exporterExcel();
      await vi.waitFor(() => expect(clics).toHaveBeenCalledOnce());
      const demandes = api.statistiques.mock.calls.map((call) => call[0] as StatistiquesRequest).filter((request) => request.size === 100);

      expect(demandes.map((request) => request.page)).toEqual([0, 1]);
      expect(demandes.every((request) => request.du === '2026-05-01' && request.au === '2026-05-20' && request.formationId === 'formation-a')).toBe(true);
      expect(blobs).toHaveLength(1);
      expect(blobs[0].type).toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      expect(filenames).toEqual(['rescueops-statistiques_2026-06-01_2026-06-30.xlsx']);
      expect([...new Uint8Array(await blobs[0].arrayBuffer()).slice(0, 4)]).toEqual([0x50, 0x4b, 0x03, 0x04]);
      expect(page.confirmationExport()).toContain('2 formation(s) exportée(s)');
      expect(page.confirmationExport()).toContain('formation(s) exportée(s)');
    } finally {
      if (originalCreate) Object.defineProperty(URL, 'createObjectURL', originalCreate);
      else Reflect.deleteProperty(URL, 'createObjectURL');
      if (originalRevoke) Object.defineProperty(URL, 'revokeObjectURL', originalRevoke);
      else Reflect.deleteProperty(URL, 'revokeObjectURL');
      clics.mockRestore();
    }
  });

  it('n’imprime pas un rapport partiel si une page d’export échoue', async () => {
    const f = await creer();
    api.statistiques.mockImplementation((request: StatistiquesRequest) => {
      if (request.size !== 100) return of(reponse());
      return request.page === 0
        ? of(reponse({ formations: { content: [formation], page: 0, size: 100, totalElements: 21, totalPages: 2, first: true, last: false } }))
        : throwError(() => new HttpErrorResponse({ status: 500 }));
    });
    const page = f.componentInstance as unknown as { imprimerRapport(): void; erreurExport: () => string | null };
    page.imprimerRapport();
    f.detectChanges();
    expect(page.erreurExport()).toContain('Aucune impression partielle');
    expect(document.querySelector('iframe[title="Rapport statistique prêt à imprimer"]')).toBeNull();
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
    const page = f.componentInstance as unknown as { seriesSelection: { set(value: string[]): void } };
    page.seriesSelection.set(['tauxReussiteQcm']);
    f.detectChanges();
    const text = f.nativeElement.textContent as string;
    expect(text).toContain('Aucune formation à afficher.');
    expect(text).toContain('Aucune valeur calculable pour cette période.');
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
