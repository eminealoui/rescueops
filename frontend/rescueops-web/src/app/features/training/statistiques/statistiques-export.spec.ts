import { StatistiquesFormation, StatistiquesResponse } from '../data/training.models';
import { construireExportCsv, serialiserCsv } from './statistiques-export';

const formation: StatistiquesFormation = {
  formationId: 'formation-a', titre: 'Formation; "Secours"', statut: 'PUBLIEE', creeLe: '2026-01-01T00:00:00Z',
  sessions: { sessions: 0, sessionsSansInscrit: 0, placesOffertes: 0, inscriptionsRetenues: 0, tauxRemplissage: null },
  inscriptions: { inscriptions: 0, apprenantsDistincts: 0 },
  qcm: { tentatives: 0, reussies: 0, tauxReussite: null, scoreMoyen: null },
  certifications: { delivreesSurPeriode: 0, validesALaDateDuCalcul: 0 },
  simulations: { demarrees: 0, terminees: 0, scoreMoyenTerminees: null },
};

const response: StatistiquesResponse = {
  perimetre: { portee: 'FORMATIONS_DU_FORMATEUR', formationId: null },
  periode: { du: '2026-01-01', au: '2026-01-02', debutInclus: '2026-01-01T00:00:00Z', finExclue: '2026-01-03T00:00:00Z', nombreJours: 2, granularite: 'JOUR' },
  calculeLe: '2026-01-03T12:00:00Z',
  indicateurs: {
    formations: { total: 1, brouillons: 0, publiees: 1, archivees: 0, creeesSurPeriode: 0 },
    sessions: { sessions: 0, sessionsSansInscrit: 0, placesOffertes: 0, inscriptionsRetenues: 0, tauxRemplissage: null },
    inscriptions: { inscriptions: 0, apprenantsDistincts: 0 },
    qcm: { tentatives: 0, reussies: 0, tauxReussite: null, scoreMoyen: null },
    certifications: { delivreesSurPeriode: 0, validesALaDateDuCalcul: 0 },
    simulations: { demarrees: 0, terminees: 0, scoreMoyenTerminees: null },
  },
  series: [{
    debut: '2026-01-01', fin: '2026-01-01', formationsCreees: 0, sessions: 0, placesOffertes: 0,
    inscriptionsRetenues: 0, tauxRemplissage: null, inscriptions: 0, apprenantsDistincts: 0,
    tentativesQcm: 0, tentativesReussies: 0, tauxReussiteQcm: null, scoreMoyenQcm: null,
    certificationsDelivrees: 0, simulationsDemarrees: 0, simulationsTerminees: 0, scoreMoyenSimulationsTerminees: null,
  }],
  formations: { content: [formation], page: 0, size: 100, totalElements: 1, totalPages: 1, first: true, last: true },
};

describe('export CSV Statistiques', () => {
  it('produit les deux fichiers UTF-8 BOM, avec synthèse, séries, détail et métadonnées de période', () => {
    const result = construireExportCsv(response, [formation]);
    expect(result.synthese.content.charCodeAt(0)).toBe(0xfeff);
    expect(result.details.content.charCodeAt(0)).toBe(0xfeff);
    expect(result.synthese.content).toContain('Type;Indicateur;Début;Fin;Valeur;Unité');
    expect(result.synthese.content).toContain('Série temporelle;Inscriptions;2026-01-01;2026-01-01;0;inscriptions');
    expect(result.synthese.content).toContain('2026-01-01 – 2026-01-02');
    expect(result.synthese.content).toContain('Formations du formateur');
    expect(result.details.filename).toContain('_formations.csv');
    expect(result.details.content).toContain('Formation ID;Formation;Statut');
    expect(result.details.content).toContain('"Formation; ""Secours"""');
  });

  it('distingue zéro d’une valeur non calculable sans perdre les champs nuls', () => {
    const result = construireExportCsv(response, [formation]);
    expect(result.synthese.content).toContain('Formations brouillons;;;0;formations');
    expect(result.synthese.content).toContain('Remplissage des sessions;;;Non calculable;%');
    expect(result.details.content).toContain('0;0;0;0;Non calculable;0;0;0;0;Non calculable');
  });

  it('conserve le filtre de formation effectivement appliqué dans les métadonnées CSV', () => {
    const filtered = { ...response, perimetre: { portee: 'FORMATIONS_DU_FORMATEUR' as const, formationId: 'formation-a' } };
    expect(construireExportCsv(filtered, [formation]).synthese.content)
      .toContain('Formations du formateur · formation formation-a');
  });

  it('échappe les séparateurs, guillemets et retours de ligne et neutralise les formules textuelles', () => {
    const csv = serialiserCsv([['=2+2', 'Nom; Formation', 'ligne "une"\nligne deux', 0, null]]);
    expect(csv).toBe('\uFEFF\'=2+2;"Nom; Formation";"ligne ""une""\nligne deux";0;Non calculable');
  });

  it('encode le Blob réellement téléchargeable en UTF-8 avec BOM, garde les accents et la virgule décimale', async () => {
    const content = serialiserCsv([['Évaluation "sécurité"', 82.5, 0, null, 'Nom; "à"\nligne']]);
    const blob = new Blob([content], { type: 'text/csv;charset=utf-8' });
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const decoded = new TextDecoder('utf-8').decode(bytes);

    expect(blob.type).toBe('text/csv;charset=utf-8');
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect(decoded).toContain('"Évaluation ""sécurité""";82,5;0;Non calculable;"Nom; ""à""\nligne"');
  });
});
