import { workbookToBytes } from '@office-kit/xlsx/io';
import { makeAlignment, makeBorder, makeColor, makeFont, makePatternFill, makeSide, registerCellStyle } from '@office-kit/xlsx/styles';
import { addWorksheet, createWorkbook } from '@office-kit/xlsx/workbook';
import { makeAutoFilter, mergeCells, setAutoFilter, setCell, setColumnWidth, setFreezePanes, setRowHeight, setSheetTabColor, setSheetZoom } from '@office-kit/xlsx/worksheet';
import type { StatistiquesFormation, StatistiquesPointSerie, StatistiquesResponse } from '../data/training.models';

const COULEURS = {
  petrole: 'FF0C4658',
  cyan: 'FF0E9DB8',
  emeraude: 'FF16845B',
  blanc: 'FFFFFFFF',
  texte: 'FF20343C',
  secondaire: 'FF52666E',
  bordure: 'FFD6E1E5',
  alternance: 'FFF1F6F8',
  fond: 'FFFAFCFD',
} as const;

type Valeur = string | number | Date | null;
type TypeColonne = 'texte' | 'nombre' | 'pourcentage' | 'score' | 'date' | 'dateHeure';

interface IndicateurGlobal {
  libelle: string;
  valeur: number | null;
  unite: string;
  type: 'nombre' | 'pourcentage' | 'score';
}

type CleMesureSerie = Exclude<keyof StatistiquesPointSerie, 'debut' | 'fin'>;

interface StylesClasseur {
  titre: number;
  sousTitre: number;
  enTete: number;
  etiquette: number;
  metaTexte: number;
  metaDate: number;
  note: number;
  lignes: Record<TypeColonne, [number, number]>;
}

const LIBELLES_SERIE: readonly { cle: CleMesureSerie; libelle: string; type: 'nombre' | 'pourcentage' | 'score' }[] = [
  { cle: 'formationsCreees', libelle: 'Formations créées', type: 'nombre' },
  { cle: 'sessions', libelle: 'Sessions', type: 'nombre' },
  { cle: 'placesOffertes', libelle: 'Places offertes', type: 'nombre' },
  { cle: 'inscriptionsRetenues', libelle: 'Inscriptions retenues en session', type: 'nombre' },
  { cle: 'tauxRemplissage', libelle: 'Remplissage des sessions', type: 'pourcentage' },
  { cle: 'inscriptions', libelle: 'Inscriptions', type: 'nombre' },
  { cle: 'apprenantsDistincts', libelle: 'Apprenants distincts', type: 'nombre' },
  { cle: 'tentativesQcm', libelle: 'Tentatives QCM', type: 'nombre' },
  { cle: 'tentativesReussies', libelle: 'QCM réussis', type: 'nombre' },
  { cle: 'tauxReussiteQcm', libelle: 'Réussite QCM', type: 'pourcentage' },
  { cle: 'scoreMoyenQcm', libelle: 'Score moyen QCM', type: 'score' },
  { cle: 'certificationsDelivrees', libelle: 'Certifications délivrées sur la période', type: 'nombre' },
  { cle: 'simulationsDemarrees', libelle: 'Simulations démarrées', type: 'nombre' },
  { cle: 'simulationsTerminees', libelle: 'Simulations terminées', type: 'nombre' },
  { cle: 'scoreMoyenSimulationsTerminees', libelle: 'Score moyen des simulations terminées', type: 'score' },
];

const ENTETES_FORMATIONS = [
  'Formation ID', 'Formation', 'Statut', 'Sessions', 'Sessions sans inscrit', 'Places offertes',
  'Inscriptions retenues en session', 'Remplissage des sessions', 'Inscriptions', 'Apprenants distincts',
  'Tentatives QCM', 'QCM réussis', 'Réussite QCM', 'Score moyen QCM (/100)',
  'Simulations démarrées', 'Simulations terminées', 'Score moyen simulations terminées (/100)',
  'Certifications délivrées sur la période', 'Certifications valides à la date du calcul',
  'Début de période UTC', 'Fin de période UTC', 'Périmètre autorisé', 'Calculé le',
] as const;

const TYPES_FORMATIONS: readonly TypeColonne[] = [
  'texte', 'texte', 'texte', 'nombre', 'nombre', 'nombre', 'nombre', 'pourcentage',
  'nombre', 'nombre', 'nombre', 'nombre', 'pourcentage', 'score', 'nombre', 'nombre', 'score',
  'nombre', 'nombre', 'date', 'date', 'texte', 'dateHeure',
];

/**
 * Construit un classeur OOXML à partir des valeurs renvoyées par l'API.
 * Les chaînes utilisateur sont toujours écrites comme cellules texte; une formule
 * ne peut être créée que par l'API explicite de formules, qui n'est pas utilisée ici.
 */
export async function construireClasseurStatistiques(
  response: StatistiquesResponse,
  formations: readonly StatistiquesFormation[],
): Promise<Uint8Array> {
  const workbook = createWorkbook();
  const styles = creerStyles(workbook);
  const portee = libellePortee(response);

  const synthese = addWorksheet(workbook, 'Synthèse');
  const evolution = addWorksheet(workbook, 'Évolution');
  const detail = addWorksheet(workbook, 'Formations');

  construireSynthese(synthese, response, portee, styles);
  construireEvolution(evolution, response, portee, styles);
  construireFormations(detail, response, formations, portee, styles);

  return workbookToBytes(workbook);
}

function creerStyles(workbook: ReturnType<typeof createWorkbook>): StylesClasseur {
  const couleur = (rgb: string) => makeColor({ rgb });
  const remplissage = (rgb: string) => makePatternFill({ patternType: 'solid', fgColor: couleur(rgb) });
  const bordureBasse = makeBorder({ bottom: makeSide({ style: 'thin', color: couleur(COULEURS.bordure) }) });
  const titre = registerCellStyle(workbook, {
    font: makeFont({ bold: true, size: 20, color: couleur(COULEURS.blanc) }),
    fill: remplissage(COULEURS.petrole),
    alignment: makeAlignment({ vertical: 'center' }),
  });
  const sousTitre = registerCellStyle(workbook, {
    font: makeFont({ bold: true, size: 12, color: couleur(COULEURS.petrole) }),
    alignment: makeAlignment({ vertical: 'center' }),
  });
  const enTete = registerCellStyle(workbook, {
    font: makeFont({ bold: true, color: couleur(COULEURS.blanc) }),
    fill: remplissage(COULEURS.petrole),
    border: bordureBasse,
    alignment: makeAlignment({ vertical: 'center', wrapText: true }),
  });
  const etiquette = registerCellStyle(workbook, {
    font: makeFont({ bold: true, color: couleur(COULEURS.texte) }),
    fill: remplissage(COULEURS.fond),
    alignment: makeAlignment({ vertical: 'center', wrapText: true }),
  });
  const metaTexte = registerCellStyle(workbook, {
    font: makeFont({ color: couleur(COULEURS.texte) }),
    alignment: makeAlignment({ vertical: 'center', wrapText: true }),
  });
  const metaDate = registerCellStyle(workbook, {
    font: makeFont({ color: couleur(COULEURS.texte) }),
    alignment: makeAlignment({ vertical: 'center' }),
    numberFormat: 'dd/mm/yyyy',
  });
  const note = registerCellStyle(workbook, {
    font: makeFont({ italic: true, size: 9, color: couleur(COULEURS.secondaire) }),
    alignment: makeAlignment({ vertical: 'center', wrapText: true }),
  });
  const types: TypeColonne[] = ['texte', 'nombre', 'pourcentage', 'score', 'date', 'dateHeure'];
  const lignes = Object.fromEntries(types.map((type): [TypeColonne, [number, number]] => {
    const formats: Partial<Record<TypeColonne, string>> = {
      nombre: '#,##0',
      pourcentage: '0.0%',
      score: '0.0',
      date: 'dd/mm/yyyy',
      dateHeure: 'dd/mm/yyyy hh:mm',
    };
    const pair = [false, true].map((alternance) => registerCellStyle(workbook, {
      font: makeFont({ color: couleur(COULEURS.texte) }),
      fill: remplissage(alternance ? COULEURS.alternance : COULEURS.blanc),
      border: bordureBasse,
      alignment: makeAlignment({
        horizontal: ['nombre', 'pourcentage', 'score'].includes(type) ? 'right' : 'left',
        vertical: 'center',
        wrapText: type === 'texte',
      }),
      numberFormat: formats[type],
    })) as [number, number];
    return [type, pair];
  })) as Record<TypeColonne, [number, number]>;

  return { titre, sousTitre, enTete, etiquette, metaTexte, metaDate, note, lignes };
}

function construireSynthese(
  sheet: ReturnType<typeof addWorksheet>,
  response: StatistiquesResponse,
  portee: string,
  styles: StylesClasseur,
): void {
  mergeCells(sheet, 'A1:C1');
  setCell(sheet, 1, 1, 'RescueOps', styles.titre);
  setRowHeight(sheet, 1, 34);
  setCell(sheet, 2, 1, 'Synthèse statistique des formations', styles.sousTitre);

  setCell(sheet, 4, 1, 'Période UTC inclusive', styles.etiquette);
  setCell(sheet, 4, 2, dateExcel(response.periode.du), styles.metaDate);
  setCell(sheet, 4, 3, dateExcel(response.periode.au), styles.metaDate);
  setCell(sheet, 5, 1, 'Périmètre autorisé', styles.etiquette);
  setCell(sheet, 5, 2, portee, styles.metaTexte);
  mergeCells(sheet, 'B5:C5');
  setCell(sheet, 6, 1, 'Date du calcul', styles.etiquette);
  setCell(sheet, 6, 2, dateHeureExcel(response.calculeLe), styles.lignes.dateHeure[0]);
  mergeCells(sheet, 'B6:C6');
  setCell(sheet, 7, 1, 'Cellule vide = valeur non calculable par l’API; 0 = valeur mesurée égale à zéro.', styles.note);
  mergeCells(sheet, 'A7:C7');

  const header = 9;
  ['Indicateur', 'Valeur', 'Unité'].forEach((label, index) => setCell(sheet, header, index + 1, label, styles.enTete));
  const indicateurs = indicateursGlobaux(response);
  indicateurs.forEach((item, index) => {
    const alternate = index % 2;
    const type: TypeColonne = item.type;
    const value = item.type === 'pourcentage' ? pourcentageExcel(item.valeur) : item.valeur;
    [item.libelle, value, item.unite].forEach((cell, column) => {
      const style = column === 1 ? styles.lignes[type][alternate] : styles.lignes.texte[alternate];
      setCell(sheet, header + index + 1, column + 1, cell, style);
    });
  });
  setAutoFilter(sheet, makeAutoFilter({ ref: `A${header}:C${header + indicateurs.length}` }));
  setFreezePanes(sheet, `A${header + 1}`);
  setColumnWidth(sheet, 1, 46);
  setColumnWidth(sheet, 2, 22);
  setColumnWidth(sheet, 3, 24);
  setSheetTabColor(sheet, COULEURS.emeraude);
  setSheetZoom(sheet, 95);
}

function construireEvolution(
  sheet: ReturnType<typeof addWorksheet>,
  response: StatistiquesResponse,
  portee: string,
  styles: StylesClasseur,
): void {
  const columns = [
    { libelle: 'Début UTC', type: 'date' as const },
    { libelle: 'Fin UTC', type: 'date' as const },
    ...LIBELLES_SERIE.map(({ libelle, type }) => ({ libelle, type })),
  ];
  const lastColumn = colonneExcel(columns.length);
  mergeCells(sheet, `A1:${lastColumn}1`);
  setCell(sheet, 1, 1, 'Évolution de l’activité', styles.titre);
  setRowHeight(sheet, 1, 34);
  setCell(sheet, 2, 1, `Période UTC inclusive : ${response.periode.du} – ${response.periode.au} · ${portee}`, styles.metaTexte);
  mergeCells(sheet, `A2:${lastColumn}2`);
  setCell(sheet, 3, 1, 'Cellule vide = valeur non calculable par l’API; 0 = valeur mesurée égale à zéro. Chaque ligne correspond à un intervalle API.', styles.note);
  mergeCells(sheet, `A3:${lastColumn}3`);
  const header = 4;
  columns.forEach((column, index) => setCell(sheet, header, index + 1, column.libelle, styles.enTete));

  response.series.forEach((point, index) => {
    const values: Valeur[] = [dateExcel(point.debut), dateExcel(point.fin)];
    for (const metric of LIBELLES_SERIE) {
      const value = point[metric.cle];
      values.push(metric.type === 'pourcentage' ? pourcentageExcel(value) : value);
    }
    const alternate = index % 2;
    values.forEach((value, column) => setCell(sheet, header + index + 1, column + 1, value, styles.lignes[columns[column].type][alternate]));
  });

  setAutoFilter(sheet, makeAutoFilter({ ref: `A${header}:${lastColumn}${Math.max(header, header + response.series.length)}` }));
  setFreezePanes(sheet, `C${header + 1}`);
  columns.forEach((column, index) => setColumnWidth(sheet, index + 1, index < 2 ? 14 : Math.max(16, Math.min(34, column.libelle.length + 4))));
  setRowHeight(sheet, header, 38);
  setSheetTabColor(sheet, COULEURS.cyan);
  setSheetZoom(sheet, 85);
}

function construireFormations(
  sheet: ReturnType<typeof addWorksheet>,
  response: StatistiquesResponse,
  formations: readonly StatistiquesFormation[],
  portee: string,
  styles: StylesClasseur,
): void {
  const lastColumn = colonneExcel(ENTETES_FORMATIONS.length);
  mergeCells(sheet, `A1:${lastColumn}1`);
  setCell(sheet, 1, 1, 'Détail des formations', styles.titre);
  setRowHeight(sheet, 1, 34);
  setCell(sheet, 2, 1, 'Période UTC inclusive', styles.etiquette);
  setCell(sheet, 2, 2, dateExcel(response.periode.du), styles.metaDate);
  setCell(sheet, 2, 3, dateExcel(response.periode.au), styles.metaDate);
  setCell(sheet, 3, 1, 'Périmètre autorisé', styles.etiquette);
  setCell(sheet, 3, 2, portee, styles.metaTexte);
  mergeCells(sheet, `B3:${lastColumn}3`);
  setCell(sheet, 4, 1, 'Cellule vide = valeur non calculable par l’API; 0 = valeur mesurée égale à zéro. Les pages API ne constituent pas un instantané transactionnel.', styles.note);
  mergeCells(sheet, `A4:${lastColumn}4`);
  const header = 5;
  ENTETES_FORMATIONS.forEach((label, index) => setCell(sheet, header, index + 1, label, styles.enTete));

  formations.forEach((formation, index) => {
    const values = ligneFormation(formation, response, portee);
    const alternate = index % 2;
    values.forEach((value, column) => setCell(sheet, header + index + 1, column + 1, value, styles.lignes[TYPES_FORMATIONS[column]][alternate]));
    setRowHeight(sheet, header + 1 + index, 30);
  });

  setAutoFilter(sheet, makeAutoFilter({ ref: `A${header}:${lastColumn}${Math.max(header, header + formations.length)}` }));
  setFreezePanes(sheet, { rows: header, cols: 2 });
  const widths = [22, 52, 17, 13, 20, 16, 24, 21, 15, 20, 15, 15, 16, 21, 19, 18, 28, 28, 30, 20, 20, 34, 22];
  widths.forEach((width, index) => setColumnWidth(sheet, index + 1, width));
  setRowHeight(sheet, header, 42);
  setSheetTabColor(sheet, COULEURS.emeraude);
  setSheetZoom(sheet, 75);
}

function indicateursGlobaux(response: StatistiquesResponse): IndicateurGlobal[] {
  const { formations, sessions, inscriptions, qcm, certifications, simulations } = response.indicateurs;
  return [
    { libelle: 'Formations · total', valeur: formations.total, unite: 'formations', type: 'nombre' },
    { libelle: 'Formations publiées', valeur: formations.publiees, unite: 'formations', type: 'nombre' },
    { libelle: 'Formations brouillons', valeur: formations.brouillons, unite: 'formations', type: 'nombre' },
    { libelle: 'Formations archivées', valeur: formations.archivees, unite: 'formations', type: 'nombre' },
    { libelle: 'Formations créées sur la période', valeur: formations.creeesSurPeriode, unite: 'formations', type: 'nombre' },
    { libelle: 'Sessions', valeur: sessions.sessions, unite: 'sessions', type: 'nombre' },
    { libelle: 'Sessions sans inscrit', valeur: sessions.sessionsSansInscrit, unite: 'sessions', type: 'nombre' },
    { libelle: 'Places offertes', valeur: sessions.placesOffertes, unite: 'places', type: 'nombre' },
    { libelle: 'Inscriptions retenues en session', valeur: sessions.inscriptionsRetenues, unite: 'inscriptions', type: 'nombre' },
    { libelle: 'Remplissage des sessions', valeur: sessions.tauxRemplissage, unite: '%', type: 'pourcentage' },
    { libelle: 'Inscriptions', valeur: inscriptions.inscriptions, unite: 'inscriptions', type: 'nombre' },
    { libelle: 'Apprenants distincts', valeur: inscriptions.apprenantsDistincts, unite: 'personnes', type: 'nombre' },
    { libelle: 'Tentatives QCM', valeur: qcm.tentatives, unite: 'tentatives', type: 'nombre' },
    { libelle: 'QCM réussis', valeur: qcm.reussies, unite: 'tentatives', type: 'nombre' },
    { libelle: 'Réussite QCM', valeur: qcm.tauxReussite, unite: '%', type: 'pourcentage' },
    { libelle: 'Score moyen QCM', valeur: qcm.scoreMoyen, unite: '/100', type: 'score' },
    { libelle: 'Certifications délivrées sur la période', valeur: certifications.delivreesSurPeriode, unite: 'certifications', type: 'nombre' },
    { libelle: 'Certifications valides à la date du calcul', valeur: certifications.validesALaDateDuCalcul, unite: 'certifications', type: 'nombre' },
    { libelle: 'Simulations démarrées', valeur: simulations.demarrees, unite: 'simulations', type: 'nombre' },
    { libelle: 'Simulations terminées', valeur: simulations.terminees, unite: 'simulations', type: 'nombre' },
    { libelle: 'Score moyen des simulations terminées', valeur: simulations.scoreMoyenTerminees, unite: '/100', type: 'score' },
  ];
}

function ligneFormation(formation: StatistiquesFormation, response: StatistiquesResponse, portee: string): Valeur[] {
  return [
    formation.formationId,
    formation.titre?.trim() || `Formation ${formation.formationId}`,
    statut(formation.statut),
    formation.sessions.sessions,
    formation.sessions.sessionsSansInscrit,
    formation.sessions.placesOffertes,
    formation.sessions.inscriptionsRetenues,
    pourcentageExcel(formation.sessions.tauxRemplissage),
    formation.inscriptions.inscriptions,
    formation.inscriptions.apprenantsDistincts,
    formation.qcm.tentatives,
    formation.qcm.reussies,
    pourcentageExcel(formation.qcm.tauxReussite),
    formation.qcm.scoreMoyen,
    formation.simulations.demarrees,
    formation.simulations.terminees,
    formation.simulations.scoreMoyenTerminees,
    formation.certifications.delivreesSurPeriode,
    formation.certifications.validesALaDateDuCalcul,
    dateExcel(response.periode.du),
    dateExcel(response.periode.au),
    portee,
    dateHeureExcel(response.calculeLe),
  ];
}

function libellePortee(response: StatistiquesResponse): string {
  const base = response.perimetre.portee === 'TOUTES_FORMATIONS'
    ? 'Toutes les formations autorisées'
    : 'Formations du formateur';
  return response.perimetre.formationId
    ? `${base} · formation ${response.perimetre.formationId}`
    : base;
}

function statut(value: StatistiquesFormation['statut']): string {
  if (value === 'PUBLIEE') return 'Publiée';
  if (value === 'BROUILLON') return 'Brouillon';
  return 'Archivée';
}

function pourcentageExcel(value: number | null): number | null {
  return value === null ? null : value / 100;
}

function dateExcel(value: string): Date {
  const date = value.length === 10 ? `${value}T00:00:00.000Z` : value;
  return new Date(date);
}

function dateHeureExcel(value: string): Date {
  return new Date(value);
}

function colonneExcel(index: number): string {
  let value = index;
  let name = '';
  while (value > 0) {
    const remainder = (value - 1) % 26;
    name = String.fromCharCode(65 + remainder) + name;
    value = Math.floor((value - 1) / 26);
  }
  return name;
}
