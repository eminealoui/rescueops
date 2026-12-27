import { StatistiquesFormation, StatistiquesPointSerie, StatistiquesResponse } from '../data/training.models';
import { construireDocumentRapport, imprimerDocumentDansIframe } from './statistiques-print';

const formation = (formationId: string, titre: string): StatistiquesFormation => ({
  formationId, titre, statut: 'PUBLIEE', creeLe: '2026-05-01T08:00:00Z',
  sessions: { sessions: 2, sessionsSansInscrit: 1, placesOffertes: 20, inscriptionsRetenues: 12, tauxRemplissage: 60 },
  inscriptions: { inscriptions: 11, apprenantsDistincts: 9 },
  qcm: { tentatives: 10, reussies: 0, tauxReussite: 0, scoreMoyen: null },
  certifications: { delivreesSurPeriode: 0, validesALaDateDuCalcul: 3 },
  simulations: { demarrees: 4, terminees: 2, scoreMoyenTerminees: 75 },
});

const serie = (date: string, inscriptions: number): StatistiquesPointSerie => ({
  debut: date, fin: date, formationsCreees: 0, sessions: 0, placesOffertes: 0, inscriptionsRetenues: 0,
  tauxRemplissage: null, inscriptions, apprenantsDistincts: 0, tentativesQcm: 0, tentativesReussies: 0,
  tauxReussiteQcm: null, scoreMoyenQcm: null, certificationsDelivrees: 0, simulationsDemarrees: 0,
  simulationsTerminees: 0, scoreMoyenSimulationsTerminees: null,
});

const response: StatistiquesResponse = {
  perimetre: { portee: 'TOUTES_FORMATIONS', formationId: null },
  periode: { du: '2026-05-01', au: '2026-05-31', debutInclus: '2026-05-01T00:00:00Z', finExclue: '2026-06-01T00:00:00Z', nombreJours: 31, granularite: 'JOUR' },
  calculeLe: '2026-06-01T10:30:00Z',
  indicateurs: {
    formations: { total: 14, brouillons: 3, publiees: 10, archivees: 1, creeesSurPeriode: 2 },
    sessions: { sessions: 5, sessionsSansInscrit: 1, placesOffertes: 50, inscriptionsRetenues: 42, tauxRemplissage: 84 },
    inscriptions: { inscriptions: 40, apprenantsDistincts: 31 },
    qcm: { tentatives: 30, reussies: 0, tauxReussite: 0, scoreMoyen: 82.5 },
    certifications: { delivreesSurPeriode: 5, validesALaDateDuCalcul: 9 },
    simulations: { demarrees: 18, terminees: 12, scoreMoyenTerminees: null },
  },
  series: [],
  formations: { content: [], page: 0, size: 100, totalElements: 0, totalPages: 0, first: true, last: true },
};

describe('document isolé du rapport statistique', () => {
  it('produit un rapport A4 autonome avec identité, métadonnées, six KPI, graphiques statiques et toutes les lignes', () => {
    const formations = Array.from({ length: 14 }, (_, index) => formation(`formation-${index + 1}`, `Formation de secours ${index + 1}`));
    const html = construireDocumentRapport(response, formations, 'https://rescueops.test/logo.svg');

    expect(html).toContain('<!doctype html>');
    expect(html).toContain('@page { size: 297mm 210mm;');
    expect(html).toContain('https://rescueops.test/logo.svg');
    expect(html).toContain('Rapport statistique des formations');
    expect(html).toContain('Période UTC inclusive');
    expect(html).toContain('Toutes les formations autorisées');
    expect(html).toContain('1 juin 2026');
    expect((html.match(/class="kpi"/g) ?? []).length).toBe(6);
    expect((html.match(/class="formation-name"/g) ?? []).length).toBe(14);
    expect((html.match(/class="analysis-page"/g) ?? []).length).toBe(2);
    expect(html).toContain('Aucun intervalle temporel n’a été retourné par l’API');
    expect(html).toContain('thead { display: table-header-group; }');
    expect(html).toContain('table-layout: fixed; border-collapse: collapse; font-size: 7pt;');
    expect(html.match(/break-before: page; page-break-before: always;/g)).toHaveLength(2);
    expect(html).toContain('Réussite QCM (%)');
    expect(html).toContain('Délivrées sur la période');
    expect(html).toContain('Stock valide à la date du calcul');
    expect(html).toContain('aria-label="Répartition du catalogue, 14 formations au total"');
    expect(html).not.toContain('<script');
    expect(html).not.toContain('echarts');
  });

  it('place toutes les dates réelles sur la première page avant les sections séparées', () => {
    const series = Array.from({ length: 53 }, (_, index) => {
      const date = new Date(Date.UTC(2026, 4, 1 + index)).toISOString().slice(0, 10);
      return serie(date, index % 7);
    });
    const html = construireDocumentRapport({ ...response, series }, [formation('formation-a', 'Premiers secours')]);
    const evolutionIndex = html.indexOf('id="evolution-titre"');
    const analyseIndex = html.indexOf('id="analyse-title"');
    const tableIndex = html.indexOf('id="table-title"');
    const evolutionSvg = html.match(/<svg class="temporal-svg"[\s\S]*?<\/svg>/)?.[0] ?? '';

    expect(evolutionIndex).toBeGreaterThan(-1);
    expect(evolutionIndex).toBeLessThan(analyseIndex);
    expect(analyseIndex).toBeLessThan(tableIndex);
    expect(evolutionSvg).toContain('aria-label="Évolution des inscriptions sur 53 intervalles API"');
    expect((evolutionSvg.match(/class="time-value/g) ?? []).length).toBe(53);
    expect((evolutionSvg.match(/class="time-value time-zero"/g) ?? []).length).toBe(8);
    expect(evolutionSvg).toContain('<desc>1 mai : 0; 2 mai : 1; 3 mai : 2;');
    expect(evolutionSvg).toContain('31 mai');
  });

  it('échappe les titres dynamiques et conserve zéro distinct de non calculable', () => {
    const title = '<script>alert("CSV & PDF")</script> — Formation "A"';
    const html = construireDocumentRapport(response, [formation('formation-x', title)]);

    expect(html).toContain('&lt;script&gt;alert(&quot;CSV &amp; PDF&quot;)&lt;/script&gt;');
    expect(html).not.toContain('<script>alert');
    expect(html).toContain('Réussis :</b> 0');
    expect(html).toContain('Taux :</b> 0 %');
    expect(html).toContain('Score :</b> —');
    expect(html).toContain('Stock valide au calcul :</b> 3');
  });

  it('n’invente pas de pourcentage quand le catalogue est vide', () => {
    const vide: StatistiquesResponse = {
      ...response,
      indicateurs: {
        ...response.indicateurs,
        formations: { total: 0, brouillons: 0, publiees: 0, archivees: 0, creeesSurPeriode: 0 },
      },
    };
    const html = construireDocumentRapport(vide, []);

    expect(html.match(/<em>—<\/em>/g)).toHaveLength(3);
    expect(html).toContain('0 formation');
  });

  it('charge le srcdoc isolé, attend les ressources et déclenche l’impression dans l’iframe', async () => {
    const iframeListeners = new Map<string, EventListener>();
    let afterPrint: EventListener | undefined;
    const print = vi.fn();
    const focus = vi.fn();
    const remove = vi.fn();
    const iframe = {
      title: '',
      style: { cssText: '' },
      srcdoc: '',
      contentDocument: { images: [], fonts: { ready: Promise.resolve() } },
      contentWindow: {
        print,
        focus,
        addEventListener: (type: string, listener: EventListener) => { if (type === 'afterprint') afterPrint = listener; },
      },
      setAttribute: vi.fn(),
      addEventListener: (type: string, listener: EventListener) => iframeListeners.set(type, listener),
      remove,
    } as unknown as HTMLIFrameElement;
    const parentWindow = {
      requestAnimationFrame: (callback: FrameRequestCallback) => { callback(0); return 1; },
      setTimeout: vi.fn(() => 90),
      clearTimeout: vi.fn(),
    } as unknown as Window;
    const ownerDocument = {
      body: { append: () => iframeListeners.get('load')?.(new Event('load')) },
      defaultView: parentWindow,
      createElement: vi.fn(() => iframe),
    } as unknown as Document;
    const html = construireDocumentRapport(response, [formation('formation-a', 'Premiers secours')]);

    await expect(imprimerDocumentDansIframe(ownerDocument, html)).resolves.toBeUndefined();
    expect(iframe.srcdoc).toBe(html);
    expect(iframe.title).toBe('Rapport statistique prêt à imprimer');
    expect(print).toHaveBeenCalledOnce();
    expect(focus).toHaveBeenCalledOnce();
    afterPrint?.(new Event('afterprint'));
    expect(remove).toHaveBeenCalledOnce();
  });
});
