import { fromArrayBuffer, loadWorkbook } from '@office-kit/xlsx/io';
import { getCellNumberFormat } from '@office-kit/xlsx/styles';
import { getSheet, sheetNames } from '@office-kit/xlsx/workbook';
import { getAutoFilter, getCellByCoord, getFreezePanes } from '@office-kit/xlsx/worksheet';
import { StatistiquesFormation, StatistiquesPointSerie, StatistiquesResponse } from '../data/training.models';
import { construireClasseurStatistiques } from './statistiques-xlsx';

const formation = (titre: string | null, formationId = 'formation-a'): StatistiquesFormation => ({
  formationId,
  titre,
  statut: 'PUBLIEE',
  creeLe: '2026-06-10T10:00:00Z',
  sessions: { sessions: 2, sessionsSansInscrit: 0, placesOffertes: 20, inscriptionsRetenues: 15, tauxRemplissage: 75 },
  inscriptions: { inscriptions: 15, apprenantsDistincts: 12 },
  qcm: { tentatives: 10, reussies: 0, tauxReussite: 0, scoreMoyen: null },
  certifications: { delivreesSurPeriode: 0, validesALaDateDuCalcul: 7 },
  simulations: { demarrees: 6, terminees: 5, scoreMoyenTerminees: 64 },
});

const serie = (debut: string, inscriptions: number): StatistiquesPointSerie => ({
  debut,
  fin: debut,
  formationsCreees: 0,
  sessions: 0,
  placesOffertes: 10,
  inscriptionsRetenues: 0,
  tauxRemplissage: null,
  inscriptions,
  apprenantsDistincts: 0,
  tentativesQcm: 0,
  tentativesReussies: 0,
  tauxReussiteQcm: null,
  scoreMoyenQcm: null,
  certificationsDelivrees: 0,
  simulationsDemarrees: 0,
  simulationsTerminees: 0,
  scoreMoyenSimulationsTerminees: null,
});

const response = (overrides: Partial<StatistiquesResponse> = {}): StatistiquesResponse => ({
  perimetre: { portee: 'FORMATIONS_DU_FORMATEUR', formationId: null },
  periode: {
    du: '2026-06-01', au: '2026-06-30', debutInclus: '2026-06-01T00:00:00Z',
    finExclue: '2026-07-01T00:00:00Z', nombreJours: 30, granularite: 'JOUR',
  },
  calculeLe: '2026-07-01T09:30:00Z',
  indicateurs: {
    formations: { total: 7, brouillons: 2, publiees: 4, archivees: 1, creeesSurPeriode: 0 },
    sessions: { sessions: 2, sessionsSansInscrit: 0, placesOffertes: 20, inscriptionsRetenues: 15, tauxRemplissage: null },
    inscriptions: { inscriptions: 15, apprenantsDistincts: 12 },
    qcm: { tentatives: 10, reussies: 0, tauxReussite: 0, scoreMoyen: null },
    certifications: { delivreesSurPeriode: 0, validesALaDateDuCalcul: 7 },
    simulations: { demarrees: 6, terminees: 0, scoreMoyenTerminees: null },
  },
  series: [serie('2026-06-01', 0), serie('2026-06-02', 4)],
  formations: { content: [], page: 0, size: 100, totalElements: 0, totalPages: 0, first: true, last: true },
  ...overrides,
});

function versArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return buffer;
}

async function relire(responseValue: StatistiquesResponse, formations: readonly StatistiquesFormation[]) {
  const bytes = await construireClasseurStatistiques(responseValue, formations);
  const workbook = await loadWorkbook(fromArrayBuffer(versArrayBuffer(bytes)));
  return { workbook, bytes };
}

describe('export Excel des statistiques', () => {
  it('produit un vrai XLSX à trois feuilles avec périodes, indicateurs globaux et séries API complètes', async () => {
    const { workbook, bytes } = await relire(response(), []);

    expect([...bytes.slice(0, 4)]).toEqual([0x50, 0x4b, 0x03, 0x04]);
    expect(sheetNames(workbook)).toEqual(['Synthèse', 'Évolution', 'Formations']);

    const synthese = getSheet(workbook, 'Synthèse')!;
    const evolution = getSheet(workbook, 'Évolution')!;
    const details = getSheet(workbook, 'Formations')!;
    expect(getCellByCoord(synthese, 'A1')?.value).toBe('RescueOps');
    expect(getCellByCoord(synthese, 'B10')?.value).toBe(7);
    expect(getCellByCoord(synthese, 'B19')?.value).toBeNull();
    expect(getCellByCoord(synthese, 'B24')?.value).toBe(0);
    expect(getCellNumberFormat(workbook, getCellByCoord(synthese, 'B24')!)).toBe('0.0%');
    expect(typeof getCellByCoord(synthese, 'B4')?.value).toBe('number');
    expect(getCellNumberFormat(workbook, getCellByCoord(synthese, 'B4')!)).toBe('dd/mm/yyyy');

    expect(typeof getCellByCoord(evolution, 'A5')?.value).toBe('number');
    expect(getCellNumberFormat(workbook, getCellByCoord(evolution, 'A5')!)).toBe('dd/mm/yyyy');
    expect(getCellByCoord(evolution, 'H5')?.value).toBe(0);
    expect(getCellByCoord(evolution, 'L5')?.value).toBeNull();
    expect(getCellByCoord(evolution, 'M5')?.value).toBeNull();
    expect(getCellByCoord(evolution, 'H6')?.value).toBe(4);
    expect(getAutoFilter(evolution)?.ref).toBe('A4:Q6');
    expect(getFreezePanes(evolution)).toBe('C5');
    expect(getAutoFilter(synthese)?.ref).toBe('A9:C30');
    expect(getAutoFilter(details)?.ref).toBe('A5:W5');
  });

  it('préserve les titres longs, accents, caractères spéciaux et textes ressemblant à une formule comme texte', async () => {
    const title = '=HYPERLINK("https://example.invalid";"Formation") — Incendie; sécurité\nÉvacuation "A"';
    const { workbook } = await relire(response(), [formation(title)]);
    const details = getSheet(workbook, 'Formations')!;
    const titleCell = getCellByCoord(details, 'B6')!;

    expect(titleCell.value).toBe(title);
    expect(typeof titleCell.value).toBe('string');
    expect(typeof titleCell.value).not.toBe('object');
    expect(getCellByCoord(details, 'A6')?.value).toBe('formation-a');
    expect(getCellByCoord(details, 'H6')?.value).toBe(0.75);
    expect(getCellNumberFormat(workbook, getCellByCoord(details, 'H6')!)).toBe('0.0%');
    expect(getCellByCoord(details, 'L6')?.value).toBe(0);
    expect(getCellByCoord(details, 'N6')?.value).toBeNull();
    expect(typeof getCellByCoord(details, 'T6')?.value).toBe('number');
    expect(getCellNumberFormat(workbook, getCellByCoord(details, 'T6')!)).toBe('dd/mm/yyyy');
    expect(getAutoFilter(details)?.ref).toBe('A5:W6');
    expect(getFreezePanes(details)).toBe('C6');
  });

  it('conserve les 53 intervalles hebdomadaires sans agrégation', async () => {
    const intervalles = Array.from({ length: 53 }, (_, index) => ({
      ...serie('2026-01-01', index),
      debut: new Date(Date.UTC(2026, 0, 1 + index * 7)).toISOString().slice(0, 10),
      fin: new Date(Date.UTC(2026, 0, Math.min(365, 7 + index * 7))).toISOString().slice(0, 10),
    }));
    const { workbook } = await relire(response({ series: intervalles }), []);
    const evolution = getSheet(workbook, 'Évolution')!;

    expect(getAutoFilter(evolution)?.ref).toBe('A4:Q57');
    expect(getCellByCoord(evolution, 'H5')?.value).toBe(0);
    expect(getCellByCoord(evolution, 'H57')?.value).toBe(52);
    expect(getCellByCoord(evolution, 'A58')).toBeUndefined();
  });

  it('produit les en-têtes et filtres attendus pour un export sans séries ni formations', async () => {
    const { workbook } = await relire(response({ series: [] }), []);
    const evolution = getSheet(workbook, 'Évolution')!;
    const details = getSheet(workbook, 'Formations')!;

    expect(getCellByCoord(evolution, 'A4')?.value).toBe('Début UTC');
    expect(getCellByCoord(evolution, 'Q4')?.value).toBe('Score moyen des simulations terminées');
    expect(getAutoFilter(evolution)?.ref).toBe('A4:Q4');
    expect(getCellByCoord(details, 'B5')?.value).toBe('Formation');
    expect(getCellByCoord(details, 'W5')?.value).toBe('Calculé le');
    expect(getAutoFilter(details)?.ref).toBe('A5:W5');
  });
});
