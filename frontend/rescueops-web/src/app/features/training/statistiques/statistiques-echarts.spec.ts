import { StatistiquesFormation, StatistiquesPointSerie } from '../data/training.models';
import { echarts, optionsCapacite, optionsCertifications, optionsEvolution, optionsPerformances, optionsRepartition, raccourcirLibelleFormation, StatistiquesPalette } from './statistiques-echarts';

const palette: StatistiquesPalette = {
  brand: '#17698a', brandText: '#ffffff', cyan: '#38a9c4', violet: '#7047b8', ok: '#1e7a52', warning: '#d99a00', muted: '#7a837f',
  text: '#111418', textMuted: '#4a5250', line: '#e4e1d8', police: '"IBM Plex Sans", sans-serif',
};

const point = (debut: string, inscriptions: number | null): StatistiquesPointSerie => ({
  debut, fin: debut, formationsCreees: 0, sessions: 0, placesOffertes: 0, inscriptionsRetenues: 0,
  tauxRemplissage: null, inscriptions: inscriptions ?? 0, apprenantsDistincts: 0, tentativesQcm: 0,
  tentativesReussies: 0, tauxReussiteQcm: inscriptions, scoreMoyenQcm: null, certificationsDelivrees: 0,
  simulationsDemarrees: 0, simulationsTerminees: 0, scoreMoyenSimulationsTerminees: null,
});

const formation = (id: string, titre: string): StatistiquesFormation => ({
  formationId: id, titre, statut: 'PUBLIEE', creeLe: '2026-06-01T00:00:00Z',
  sessions: { sessions: 1, sessionsSansInscrit: 0, placesOffertes: 10, inscriptionsRetenues: 5, tauxRemplissage: 50 },
  inscriptions: { inscriptions: 4, apprenantsDistincts: 3 },
  qcm: { tentatives: 3, reussies: 2, tauxReussite: 0, scoreMoyen: null },
  certifications: { delivreesSurPeriode: 0, validesALaDateDuCalcul: 4 },
  simulations: { demarrees: 2, terminees: 1, scoreMoyenTerminees: 72 },
});

function positionTexte(svg: string, text: string): { x: number; y: number } {
  const match = [...svg.matchAll(/<text[^>]*transform="translate\(([-\d.]+) ([-\d.]+)\)"[^>]*>([^<]*)<\/text>/g)]
    .find((item) => item[3] === text);
  if (!match) throw new Error(`Texte ECharts absent : ${text}`);
  return { x: Number(match[1]), y: Number(match[2]) };
}

function centreAnneau(svg: string): { x: number; y: number } {
  const match = svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/);
  if (!match) throw new Error('Centre géométrique ECharts absent');
  return { x: Number(match[1]) / 2, y: Number(match[2]) / 2 };
}

describe('options ECharts Statistiques', () => {
  it('impose la police de l’application à tous les textes des graphiques', () => {
    const chart = echarts.init(null, null, { renderer: 'svg', ssr: true, width: 640, height: 320 });
    for (const options of [
      optionsEvolution([point('2026-06-01', 3)], [{ id: 'inscriptions', label: 'Inscriptions', unite: 'nombre', values: [3] }], 'bar', palette),
      optionsRepartition([{ label: 'Publiées', value: 9, percent: 100, color: palette.brand }], 9, palette),
      optionsCapacite(5, 10, palette),
      optionsPerformances([formation('a', 'Intervention lors d’une inondation')], palette),
      optionsCertifications([formation('a', 'Intervention lors d’une inondation')], palette),
    ]) {
      chart.setOption(options, true);
      const svg = chart.renderToSVGString();
      expect(svg).toContain('IBM Plex Sans');
      expect(svg).not.toContain('YaHei');
      expect(svg).not.toMatch(/font-family:\s*sans-serif/);
    }
    chart.dispose();
  });

  it('préserve les 53 intervalles, les valeurs nulles et les zéros puis active le zoom sur une longue période', () => {
    const points = Array.from({ length: 53 }, (_, index) => point(`2025-01-${String(index % 28 + 1).padStart(2, '0')}`, index === 0 ? 0 : index === 1 ? null : index));
    const options = optionsEvolution(points, [{ id: 'inscriptions', label: 'Inscriptions', unite: 'nombre', values: points.map((item, index) => index === 1 ? null : item.inscriptions) }], 'bar', palette) as {
      xAxis: { data: string[] };
      series: { data: unknown[] }[];
      dataZoom: unknown[];
      animation: boolean;
    };

    expect(options.xAxis.data).toHaveLength(53);
    expect(options.series[0].data).toHaveLength(53);
    expect(options.series[0].data.slice(0, 3)).toEqual([0, '-', 2]);
    expect(options.dataZoom).toHaveLength(2);
    expect(options.animation).toBe(false);
  });

  it('garde les comparaisons pédagogiques sur 0–100 et les valeurs non calculables distinctes de zéro', () => {
    const options = optionsPerformances([formation('a', 'Formation longue A')], palette) as {
      xAxis: { min: number; max: number };
      yAxis: { data: string[]; axisLabel: { interval: number; formatter: (value: string) => string } };
      series: { data: unknown[]; label: { formatter: (parameter: unknown) => string } }[];
      tooltip: { formatter: (parameters: unknown) => string };
    };
    expect(options.xAxis).toMatchObject({ min: 0, max: 100 });
    expect(options.yAxis.data).toEqual(['Formation longue A']);
    expect(options.yAxis.axisLabel.interval).toBe(0);
    expect(options.yAxis.axisLabel.formatter('Formation longue A avec un intitulé complet')).toMatch(/…$/);
    expect(options.series[0].data[0]).toBe(0);
    expect(options.series[1].data[0]).toBe('-');
    expect(options.series[0].label.formatter({ value: 0 })).toBe('0 %');
    expect(options.series[1].label.formatter({ value: '-' })).toBe('');
    expect(options.tooltip.formatter([{
      axisValue: 'Formation longue A avec son titre complet', axisValueLabel: 'Formation longue A…',
      seriesName: 'Réussite QCM', value: 0,
    }])).toContain('Formation longue A avec son titre complet');
  });

  it('compare deux mesures de certification séparément sans les empiler', () => {
    const options = optionsCertifications([formation('a', 'Formation A')], palette) as {
      series: { name: string; stack?: string; data: number[] }[];
      aria: { description: string };
      xAxis: { minInterval: number; axisLabel: { formatter: (value: number) => string } };
    };
    expect(options.series).toHaveLength(2);
    expect(options.series.map((series) => series.name)).toEqual([
      'Délivrées sur la période', 'En cours de validité',
    ]);
    expect(options.series.every((series) => series.stack === undefined)).toBe(true);
    expect(options.aria.description).toContain('ne forment pas un total commun');
    expect(options.xAxis.minInterval).toBe(1);
    expect(options.xAxis.axisLabel.formatter(4)).toBe('4');
  });

  it('expose les effectifs du catalogue dans l’anneau et ses descriptions', () => {
    const options = optionsRepartition([
      { label: 'Publiées', value: 3, percent: 75, color: palette.brand },
      { label: 'Brouillons', value: 1, percent: 25, color: palette.warning },
      { label: 'Archivées', value: 0, percent: 0, color: palette.muted },
    ], 4, palette) as {
      series: { center: [string, string]; data: { name: string; value: number }[] }[];
      aria: { description: string };
      graphic: { elements: { left: string; top: string; width: number; height: number; children: { x: number; y: number; style: { text: string; align: string; verticalAlign: string } }[] }[] };
      tooltip: { formatter: (parameter: unknown) => string };
    };
    expect(options.series[0].data.map((item) => item.value)).toEqual([3, 1, 0]);
    expect(options.series[0].center).toEqual(['50%', '50%']);
    expect(options.aria.description).toContain('75 pour cent');
    expect(options.graphic.elements[0]).toMatchObject({ left: '50%', top: '50%', width: 0, height: 0 });
    expect(options.graphic.elements[0].children.map((child) => child.style.text)).toEqual(['4', 'formations']);
    expect(options.graphic.elements[0].children.map((child) => child.style.align)).toEqual(['center', 'center']);
    expect(options.graphic.elements[0].children.map((child) => child.style.verticalAlign)).toEqual(['middle', 'middle']);
    expect(options.tooltip.formatter({ name: 'Publiées', value: 3, percent: 75 })).toContain('75 %');
  });

  it.each([
    { width: 108, height: 146, total: 1 },
    { width: 240, height: 174, total: 12 },
    { width: 400, height: 220, total: 123 },
  ])('centre le total $total et son libellé sur l’anneau à $width px', ({ width, height, total }) => {
    const chart = echarts.init(null, null, { renderer: 'svg', ssr: true, width, height });
    try {
      chart.setOption(optionsRepartition([
        { label: 'Publiées', value: total, percent: 100, color: palette.brand },
        { label: 'Brouillons', value: 0, percent: 0, color: palette.warning },
      ], total, palette));
      const svg = chart.renderToSVGString();
      const ring = centreAnneau(svg);
      const totalPosition = positionTexte(svg, String(total));
      const labelPosition = positionTexte(svg, 'formations');

      expect(totalPosition.x).toBeCloseTo(ring.x, 2);
      expect(labelPosition.x).toBeCloseTo(ring.x, 2);
      expect(totalPosition.y).toBeCloseTo(ring.y - 7, 2);
      expect(labelPosition.y).toBeCloseTo(ring.y + 12.5, 2);
      expect(((totalPosition.y - 12.5) + (labelPosition.y + 7)) / 2).toBeCloseTo(ring.y, 2);
    } finally {
      chart.dispose();
    }
  });

  it('conserve exactement le même centre avec la palette du thème sombre', () => {
    const darkPalette: StatistiquesPalette = { ...palette, text: '#ffffff', textMuted: '#d2dbe0' };
    const renderPositions = (currentPalette: StatistiquesPalette) => {
      const chart = echarts.init(null, null, { renderer: 'svg', ssr: true, width: 145, height: 160 });
      try {
        chart.setOption(optionsRepartition([
          { label: 'Publiées', value: 123, percent: 100, color: currentPalette.brand },
        ], 123, currentPalette));
        const svg = chart.renderToSVGString();
        return [positionTexte(svg, '123'), positionTexte(svg, 'formations')];
      } finally {
        chart.dispose();
      }
    };

    expect(renderPositions(darkPalette)).toEqual(renderPositions(palette));
  });

  it('repositionne les deux lignes au centre géométrique après un redimensionnement ECharts', () => {
    const chart = echarts.init(null, null, { renderer: 'svg', ssr: true, width: 108, height: 146 });
    try {
      chart.setOption(optionsRepartition([
        { label: 'Publiées', value: 123, percent: 100, color: palette.brand },
      ], 123, palette));
      chart.resize({ width: 400, height: 220 });
      const svg = chart.renderToSVGString();
      const ring = centreAnneau(svg);
      const totalPosition = positionTexte(svg, '123');
      const labelPosition = positionTexte(svg, 'formations');

      expect(ring).toEqual({ x: 200, y: 110 });
      expect(totalPosition).toEqual({ x: ring.x, y: ring.y - 7 });
      expect(labelPosition).toEqual({ x: ring.x, y: ring.y + 12.5 });
    } finally {
      chart.dispose();
    }
  });

  it('garde une palette contrastée pour les cinq séries et des graduations entières pour les places', () => {
    const mesures = [palette.brand, palette.cyan, palette.violet, palette.ok, palette.warning].map((_, index) => ({
      id: `serie-${index}`, label: `Série ${index + 1}`, unite: 'nombre' as const, values: [index],
    }));
    const evolution = optionsEvolution([point('2026-01-01', 1)], mesures, 'bar', palette) as {
      color: string[];
      series: { itemStyle: { color: string } }[];
    };
    const places = optionsCapacite(3, 7, palette) as {
      xAxis: { minInterval: number; axisLabel: { formatter: (value: number) => string } };
      series: { label: { color: string } }[];
    };

    expect(evolution.color).toEqual([palette.brand, palette.cyan, palette.violet, palette.ok, palette.warning]);
    expect(evolution.series.map((serie) => serie.itemStyle.color)).toEqual(evolution.color);
    expect(places.xAxis.minInterval).toBe(1);
    expect(places.xAxis.axisLabel.formatter(10)).toBe('10');
    expect(places.series[0].label.color).toBe(palette.brandText);
    expect(raccourcirLibelleFormation('Formation complète pour la formation de formateurs')).toMatch(/…$/);
  });
});
