import { HttpErrorResponse } from '@angular/common/http';
import { HttpContext } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { ERREUR_GEREE } from '../../../core/http/error.interceptor';
import { TrainingApi } from '../api/training.api';
import { FormationResponse, StatistiquesFormation, StatistiquesRequest, StatistiquesResponse, TrainingPageResponse } from '../data/training.models';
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
    expect(text).toContain('Certifications par formation');
    expect(text).toContain('Délivrées sur la période');
    expect(text).toContain('Valides à la date du calcul');
    expect(f.nativeElement.querySelectorAll('.barres-evolution .ligne-barre')).toHaveLength(2);
    expect(f.nativeElement.querySelector('table tbody tr')?.textContent).toContain('Premiers secours');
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
    expect(text).toContain('Aucune valeur disponible pour cet indicateur et cette période.');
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
