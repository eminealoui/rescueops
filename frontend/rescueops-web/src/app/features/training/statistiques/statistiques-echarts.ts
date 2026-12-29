import * as echarts from 'echarts/core';
import type { EChartsCoreOption } from 'echarts/core';
import { BarChart, LineChart, PieChart } from 'echarts/charts';
import { AriaComponent, DataZoomComponent, GraphicComponent, GridComponent, LegendComponent, TooltipComponent } from 'echarts/components';
import { SVGRenderer } from 'echarts/renderers';
import { StatistiquesFormation, StatistiquesPointSerie } from '../data/training.models';

echarts.use([BarChart, LineChart, PieChart, AriaComponent, DataZoomComponent, GraphicComponent, GridComponent, LegendComponent, TooltipComponent, SVGRenderer]);

export { echarts };
export type TypeSerie = 'bar' | 'line';
export type UniteSerie = 'nombre' | 'taux' | 'score';

export interface StatistiquesPalette {
  brand: string;
  brandText: string;
  cyan: string;
  violet: string;
  ok: string;
  warning: string;
  muted: string;
  text: string;
  textMuted: string;
  line: string;
  /** Sans police explicite, ECharts prend « Microsoft YaHei » sous Windows, où l'apostrophe typographique est trop large. */
  police: string;
}

export interface MesureSerie {
  id: string;
  label: string;
  unite: UniteSerie;
  values: readonly (number | null)[];
}

export interface RepartitionCatalogue {
  label: string;
  value: number;
  percent: number;
  color: string;
}

const numberFr = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });

export function optionsEvolution(
  points: readonly StatistiquesPointSerie[],
  measures: readonly MesureSerie[],
  type: TypeSerie,
  palette: StatistiquesPalette,
): EChartsCoreOption {
  const long = points.length > 31;
  const maximumObserve = Math.max(0, ...measures.flatMap((measure) => measure.values.filter((value): value is number => value !== null)));
  const unite = measures[0]?.unite;
  const fixedScale = unite === 'score' || (unite === 'taux' && maximumObserve <= 100);
  // Le bleu et le cyan sont presque identiques : le cyan ne sert qu’à la cinquième série.
  const colors = [palette.brand, palette.warning, palette.violet, palette.ok, palette.cyan];
  return {
    animation: false,
    textStyle: { fontFamily: palette.police },
    color: colors,
    aria: { show: true, description: descriptionEvolution(points, measures) },
    legend: { type: 'scroll', top: 0, textStyle: { color: palette.textMuted, fontSize: 13 } },
    tooltip: {
      trigger: 'axis',
      confine: true,
      axisPointer: { type: type === 'bar' ? 'shadow' : 'line' },
      formatter: (params: unknown) => tooltipSeries(params, measures),
    },
    grid: { left: 54, right: 16, top: 42, bottom: long ? 62 : 34, containLabel: true },
    xAxis: {
      type: 'category',
      data: points.map((point) => intervalLabel(point, long)),
      axisLabel: { color: palette.textMuted, fontSize: 12, interval: 'auto', hideOverlap: true, rotate: long ? 22 : 0 },
      axisLine: { lineStyle: { color: palette.line } },
      axisTick: { alignWithLabel: true },
    },
    yAxis: {
      type: 'value',
      min: 0,
      ...(fixedScale ? { max: 100 } : {}),
      axisLabel: { color: palette.textMuted, fontSize: 12 },
      axisLine: { show: true, lineStyle: { color: palette.line } },
      splitLine: { lineStyle: { color: palette.line, type: 'dashed' } },
    },
    ...(long ? {
      dataZoom: [
        { type: 'inside', xAxisIndex: 0, filterMode: 'none' },
        { type: 'slider', xAxisIndex: 0, filterMode: 'none', height: 16, bottom: 5, borderColor: palette.line, fillerColor: `${palette.brand}24`, textStyle: { color: palette.textMuted } },
      ],
    } : {}),
    series: measures.map((measure, index) => ({
      name: measure.label,
      type,
      data: measure.values.map((value) => value === null ? '-' : value),
      itemStyle: { color: colors[index % colors.length] },
      ...(type === 'line' ? { lineStyle: { color: colors[index % colors.length], width: 3 } } : {}),
      ...(type === 'bar'
        ? { barMaxWidth: 22, emphasis: { focus: 'series' } }
        : { smooth: false, showSymbol: true, symbolSize: 6, connectNulls: false, emphasis: { focus: 'series' } }),
    })),
  };
}

export function optionsRepartition(
  data: readonly RepartitionCatalogue[],
  total: number,
  palette: StatistiquesPalette,
): EChartsCoreOption {
  const totalLineHeight = 25;
  const labelLineHeight = 14;
  const totalY = -(totalLineHeight + labelLineHeight) / 2 + totalLineHeight / 2;
  const labelY = totalY + totalLineHeight / 2 + labelLineHeight / 2;

  return {
    animation: false,
    textStyle: { fontFamily: palette.police },
    aria: {
      show: true,
      description: `Répartition du catalogue : ${data.map((item) => `${item.label}, ${item.value}, ${numberFr.format(item.percent)} pour cent`).join('; ')}. Total ${total}.`,
      decal: { show: true },
    },
    color: data.map((item) => item.color),
    tooltip: {
      trigger: 'item',
      confine: true,
      formatter: (parameter: unknown) => {
        const item = normaliserParametres(parameter)[0];
        const value = item?.value === undefined ? null : Number(item.value);
        if (!item || value === null || !Number.isFinite(value)) return '';
        return `${echapperHtml(item.name ?? '')}<br/>${numberFr.format(value)} formation(s) (${numberFr.format(item.percent ?? 0)} %)`;
      },
    },
    graphic: {
      elements: [{
        type: 'group',
        id: 'catalogue-total-center',
        left: '50%',
        top: '50%',
        width: 0,
        height: 0,
        bounding: 'raw',
        silent: true,
        children: [
          {
            type: 'text',
            x: 0,
            y: totalY,
            style: { text: numberFr.format(total), fill: palette.text, fontFamily: palette.police, fontSize: 21, fontWeight: 700, lineHeight: totalLineHeight, align: 'center', verticalAlign: 'middle' },
          },
          {
            type: 'text',
            x: 0,
            y: labelY,
            style: { text: 'formations', fill: palette.textMuted, fontFamily: palette.police, fontSize: 11, lineHeight: labelLineHeight, align: 'center', verticalAlign: 'middle' },
          },
        ],
      }],
    },
    series: [{
      name: 'Formations',
      type: 'pie',
      radius: ['59%', '82%'],
      center: ['50%', '50%'],
      minAngle: 0,
      avoidLabelOverlap: true,
      itemStyle: { borderColor: palette.text, borderWidth: 2 },
      label: { show: false },
      emphasis: { scale: true, scaleSize: 5 },
      data: data.map((item) => ({ name: item.label, value: item.value })),
    }],
  };
}

export function optionsCapacite(
  inscrites: number,
  restantes: number,
  palette: StatistiquesPalette,
): EChartsCoreOption {
  return {
    animation: false,
    textStyle: { fontFamily: palette.police },
    aria: {
      show: true,
      description: `Inscriptions retenues : ${inscrites}. Places restantes calculées : ${restantes}.`,
    },
    color: [palette.brand, palette.ok],
    tooltip: {
      trigger: 'axis',
      confine: true,
      axisPointer: { type: 'shadow' },
      valueFormatter: (value: unknown) => numberFr.format(Number(value)),
    },
    legend: { top: 0, itemWidth: 14, itemGap: 12, textStyle: { color: palette.textMuted, fontSize: 12 } },
    grid: { left: 14, right: 52, top: 36, bottom: 30, containLabel: true },
    xAxis: {
      type: 'value', min: 0, minInterval: 1, splitNumber: 4,
      axisLabel: { color: palette.textMuted, fontSize: 12, hideOverlap: true, formatter: formatterEntier },
      splitLine: { lineStyle: { color: palette.line, type: 'dashed' } },
    },
    yAxis: { type: 'category', data: ['Places offertes'], axisLabel: { show: false }, axisLine: { show: false }, axisTick: { show: false } },
    series: [
      { name: 'Inscriptions retenues', type: 'bar', stack: 'places', barMaxWidth: 36, data: [inscrites], label: { show: true, position: 'inside', color: palette.brandText, fontSize: 12, fontWeight: 600, formatter: formatteurValeurBarre } },
      { name: 'Places restantes', type: 'bar', stack: 'places', barMaxWidth: 36, data: [restantes], label: { show: true, position: 'right', distance: 7, color: palette.text, fontSize: 12, fontWeight: 600, formatter: formatteurValeurBarre } },
    ],
  };
}

export function optionsPerformances(
  formations: readonly StatistiquesFormation[],
  palette: StatistiquesPalette,
): EChartsCoreOption {
  const names = formations.map((formation) => formation.titre?.trim() || `Formation ${formation.formationId}`);
  return {
    animation: false,
    textStyle: { fontFamily: palette.police },
    color: [palette.ok, palette.cyan, palette.violet],
    aria: { show: true, description: `Échelle de 0 à 100. Comparaison du taux de réussite QCM, du score moyen QCM et du score moyen des simulations terminées pour ${names.length} formations de la page courante.` },
    tooltip: {
      trigger: 'axis', confine: true, axisPointer: { type: 'shadow' },
      formatter: (params: unknown) => tooltipComparaison(params, (seriesName, value) => {
        if (value === null) return 'Non calculable';
        return seriesName === 'Réussite QCM' ? `${numberFr.format(value)} %` : `${numberFr.format(value)} / 100`;
      }),
    },
    legend: { type: 'scroll', top: 0, textStyle: { color: palette.textMuted, fontSize: 12 } },
    grid: { left: 12, right: 64, top: 44, bottom: 24, containLabel: true },
    xAxis: {
      type: 'value', min: 0, max: 100,
      axisLabel: { color: palette.textMuted, fontSize: 12, formatter: formatterEntier },
      splitLine: { lineStyle: { color: palette.line, type: 'dashed' } },
    },
    yAxis: {
      type: 'category', inverse: true, data: names,
      axisLabel: { color: palette.text, width: 180, overflow: 'truncate', fontSize: 12, interval: 0, formatter: raccourcirLibelleFormation },
      axisLine: { show: false }, axisTick: { show: false },
    },
    series: [
      { name: 'Réussite QCM', type: 'bar', barMaxWidth: 14, data: formations.map((item) => item.qcm.tauxReussite ?? '-'), label: { show: true, position: 'right', distance: 6, color: palette.text, fontSize: 11, fontWeight: 600, formatter: (parameter: unknown) => formatteurValeurBarre(parameter, 'taux') }, emphasis: { focus: 'series' } },
      { name: 'Score moyen QCM', type: 'bar', barMaxWidth: 14, data: formations.map((item) => item.qcm.scoreMoyen ?? '-'), label: { show: true, position: 'right', distance: 6, color: palette.text, fontSize: 11, fontWeight: 600, formatter: formatteurValeurBarre }, emphasis: { focus: 'series' } },
      { name: 'Score moyen simulations terminées', type: 'bar', barMaxWidth: 14, data: formations.map((item) => item.simulations.scoreMoyenTerminees ?? '-'), label: { show: true, position: 'right', distance: 6, color: palette.text, fontSize: 11, fontWeight: 600, formatter: formatteurValeurBarre }, emphasis: { focus: 'series' } },
    ],
  };
}

export function optionsCertifications(
  formations: readonly StatistiquesFormation[],
  palette: StatistiquesPalette,
): EChartsCoreOption {
  const names = formations.map((formation) => formation.titre?.trim() || `Formation ${formation.formationId}`);
  return {
    animation: false,
    textStyle: { fontFamily: palette.police },
    color: [palette.cyan, palette.warning],
    aria: { show: true, description: `Comparaison séparée des certifications délivrées sur la période et des certifications en cours de validité, pour ${names.length} formations de la page courante. Ces mesures n'ont pas le même périmètre temporel et ne forment pas un total commun.` },
    tooltip: {
      trigger: 'axis', confine: true, axisPointer: { type: 'shadow' },
      formatter: (parameters: unknown) => tooltipComparaison(parameters, (_seriesName, value) => value === null ? 'Non calculable' : numberFr.format(value)),
    },
    legend: { type: 'scroll', top: 0, textStyle: { color: palette.textMuted, fontSize: 12 } },
    grid: { left: 12, right: 56, top: 44, bottom: 24, containLabel: true },
    xAxis: {
      type: 'value', min: 0, minInterval: 1, splitNumber: 4,
      axisLabel: { color: palette.textMuted, fontSize: 12, formatter: formatterEntier },
      splitLine: { lineStyle: { color: palette.line, type: 'dashed' } },
    },
    yAxis: {
      type: 'category', inverse: true, data: names,
      axisLabel: { color: palette.text, width: 180, overflow: 'truncate', fontSize: 12, interval: 0, formatter: raccourcirLibelleFormation },
      axisLine: { show: false }, axisTick: { show: false },
    },
    series: [
      { name: 'Délivrées sur la période', type: 'bar', barMaxWidth: 16, data: formations.map((item) => item.certifications.delivreesSurPeriode), label: { show: true, position: 'right', distance: 6, color: palette.text, fontSize: 11, fontWeight: 600, formatter: formatteurValeurBarre }, emphasis: { focus: 'series' } },
      { name: 'En cours de validité', type: 'bar', barMaxWidth: 16, data: formations.map((item) => item.certifications.validesALaDateDuCalcul), label: { show: true, position: 'right', distance: 6, color: palette.text, fontSize: 11, fontWeight: 600, formatter: formatteurValeurBarre }, emphasis: { focus: 'series' } },
    ],
  };
}

export function intervalLabel(point: StatistiquesPointSerie, long = false): string {
  const format: Intl.DateTimeFormatOptions = long
    ? { day: '2-digit', month: 'short', year: '2-digit', timeZone: 'UTC' }
    : { day: '2-digit', month: 'short', timeZone: 'UTC' };
  const date = (value: string) => new Intl.DateTimeFormat('fr-FR', format).format(new Date(`${value}T00:00:00Z`));
  return point.debut === point.fin ? date(point.debut) : `${date(point.debut)} – ${date(point.fin)}`;
}

function descriptionEvolution(points: readonly StatistiquesPointSerie[], measures: readonly MesureSerie[]): string {
  if (!points.length || !measures.length) return 'Aucune donnée temporelle disponible.';
  const values = measures.map((measure) => `${measure.label}, ${measure.values.filter((value) => value !== null).length} valeurs calculables sur ${points.length} intervalles`);
  return `Série temporelle avec ${points.length} intervalles. ${values.join('; ')}. Zéro et valeur non calculable sont distincts.`;
}

interface TooltipParameter {
  axisValue?: string | number;
  axisValueLabel?: string;
  marker?: string;
  name?: string;
  seriesName?: string;
  value?: unknown;
  percent?: number;
}

function tooltipSeries(parameters: unknown, measures: readonly MesureSerie[]): string {
  const items = normaliserParametres(parameters);
  const titre = items[0]?.axisValue ?? items[0]?.axisValueLabel ?? items[0]?.name ?? '';
  const lines = items.map((item) => {
    const measure = measures.find((candidate) => candidate.label === item.seriesName);
    const raw = item.value;
    const value = raw === '-' || raw === null || raw === undefined ? null : Number(raw);
    const display = value === null ? 'Non calculable'
      : measure?.unite === 'taux' ? `${numberFr.format(value)} %`
        : measure?.unite === 'score' ? `${numberFr.format(value)} / 100`
          : numberFr.format(value);
    return `${item.marker ?? ''}${echapperHtml(item.seriesName ?? '')}: ${display}`;
  });
  return [echapperHtml(titre), ...lines].filter(Boolean).join('<br/>');
}

function tooltipComparaison(
  parameters: unknown,
  format: (seriesName: string, value: number | null) => string,
): string {
  const items = normaliserParametres(parameters);
  const titre = items[0]?.axisValue ?? items[0]?.axisValueLabel ?? items[0]?.name ?? '';
  const lines = items.map((item) => {
    const raw = item.value;
    const value = raw === '-' || raw === null || raw === undefined ? null : Number(raw);
    return `${item.marker ?? ''}${echapperHtml(item.seriesName ?? '')}: ${format(item.seriesName ?? '', value)}`;
  });
  return [echapperHtml(titre), ...lines].filter(Boolean).join('<br/>');
}

export function raccourcirLibelleFormation(value: string | number): string {
  const libelle = String(value);
  const points = Array.from(libelle);
  return points.length > 25 ? `${points.slice(0, 24).join('')}…` : libelle;
}

function formatterEntier(value: string | number): string {
  return numberFr.format(Number(value));
}

function formatteurValeurBarre(parameter: unknown, unite: 'nombre' | 'taux' = 'nombre'): string {
  const value = normaliserParametres(parameter)[0]?.value;
  if (value === null || value === undefined || value === '-') return '';
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return '';
  return unite === 'taux' ? `${numberFr.format(parsed)} %` : numberFr.format(parsed);
}

function echapperHtml(value: string | number): string {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]!);
}

function normaliserParametres(parameters: unknown): TooltipParameter[] {
  if (Array.isArray(parameters)) return parameters as TooltipParameter[];
  return parameters && typeof parameters === 'object' ? [parameters as TooltipParameter] : [];
}
