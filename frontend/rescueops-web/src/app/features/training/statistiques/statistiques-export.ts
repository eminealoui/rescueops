import { StatistiquesFormation, StatistiquesPointSerie, StatistiquesResponse } from '../data/training.models';

export interface CsvExportFile {
  filename: string;
  content: string;
}

export interface StatistiquesCsvExport {
  synthese: CsvExportFile;
  details: CsvExportFile;
  nombreFormations: number;
}

type CsvCell = string | number | null;

const entete = ['Type', 'Indicateur', 'Début', 'Fin', 'Valeur', 'Unité', 'Période UTC inclusive', 'Périmètre', 'Calculé le'];
const enteteDetails = [
  'Formation ID', 'Formation', 'Statut', 'Sessions', 'Sessions sans inscrit', 'Places offertes',
  'Inscriptions retenues en session', 'Remplissage des sessions (%)', 'Inscriptions', 'Apprenants distincts',
  'Tentatives QCM', 'QCM réussis', 'Réussite QCM (%)', 'Score moyen QCM (/100)',
  'Simulations démarrées', 'Simulations terminées', 'Score moyen simulations terminées (/100)',
  'Certifications délivrées sur la période', 'Certifications valides à la date du calcul',
  'Période UTC inclusive', 'Périmètre', 'Calculé le',
];

export function construireExportCsv(
  response: StatistiquesResponse,
  formations: readonly StatistiquesFormation[],
): StatistiquesCsvExport {
  const periode = `${response.periode.du} – ${response.periode.au}`;
  const porteeBase = response.perimetre.portee === 'TOUTES_FORMATIONS' ? 'Toutes les formations' : 'Formations du formateur';
  const portee = response.perimetre.formationId
    ? `${porteeBase} · formation ${response.perimetre.formationId}`
    : porteeBase;
  const resume: CsvCell[][] = [];
  const add = (indicateur: string, valeur: CsvCell, unite: string) => resume.push([
    'Synthèse', indicateur, '', '', valeur, unite, periode, portee, response.calculeLe,
  ]);
  const kpi = response.indicateurs;
  add('Formations — total', kpi.formations.total, 'formations');
  add('Formations publiées', kpi.formations.publiees, 'formations');
  add('Formations brouillons', kpi.formations.brouillons, 'formations');
  add('Formations archivées', kpi.formations.archivees, 'formations');
  add('Formations créées sur la période', kpi.formations.creeesSurPeriode, 'formations');
  add('Sessions', kpi.sessions.sessions, 'sessions');
  add('Sessions sans inscrit', kpi.sessions.sessionsSansInscrit, 'sessions');
  add('Places offertes', kpi.sessions.placesOffertes, 'places');
  add('Inscriptions retenues en session', kpi.sessions.inscriptionsRetenues, 'inscriptions');
  add('Remplissage des sessions', kpi.sessions.tauxRemplissage, '%');
  add('Inscriptions', kpi.inscriptions.inscriptions, 'inscriptions');
  add('Apprenants distincts', kpi.inscriptions.apprenantsDistincts, 'personnes');
  add('Tentatives QCM', kpi.qcm.tentatives, 'tentatives');
  add('QCM réussis', kpi.qcm.reussies, 'tentatives');
  add('Réussite QCM', kpi.qcm.tauxReussite, '%');
  add('Score moyen QCM', kpi.qcm.scoreMoyen, '/100');
  add('Certifications délivrées sur la période', kpi.certifications.delivreesSurPeriode, 'certifications');
  add('Certifications valides à la date du calcul', kpi.certifications.validesALaDateDuCalcul, 'certifications');
  add('Simulations démarrées', kpi.simulations.demarrees, 'simulations');
  add('Simulations terminées', kpi.simulations.terminees, 'simulations');
  add('Score moyen des simulations terminées', kpi.simulations.scoreMoyenTerminees, '/100');

  const series = response.series.flatMap((point) => mesuresSerie(point).map(([label, value, unit]) => [
    'Série temporelle', label, point.debut, point.fin, value, unit, periode, portee, response.calculeLe,
  ]));
  const lignesSynthese = [entete, ...resume, ...series];
  const lignesDetails: CsvCell[][] = [enteteDetails];
  for (const formation of formations) {
    lignesDetails.push([
      formation.formationId,
      formation.titre?.trim() || `Formation ${formation.formationId}`,
      statutFormation(formation.statut),
      formation.sessions.sessions,
      formation.sessions.sessionsSansInscrit,
      formation.sessions.placesOffertes,
      formation.sessions.inscriptionsRetenues,
      formation.sessions.tauxRemplissage,
      formation.inscriptions.inscriptions,
      formation.inscriptions.apprenantsDistincts,
      formation.qcm.tentatives,
      formation.qcm.reussies,
      formation.qcm.tauxReussite,
      formation.qcm.scoreMoyen,
      formation.simulations.demarrees,
      formation.simulations.terminees,
      formation.simulations.scoreMoyenTerminees,
      formation.certifications.delivreesSurPeriode,
      formation.certifications.validesALaDateDuCalcul,
      periode,
      portee,
      response.calculeLe,
    ]);
  }

  return {
    synthese: {
      filename: `rescueops-statistiques_${response.periode.du}_${response.periode.au}_synthese.csv`,
      content: serialiserCsv(lignesSynthese),
    },
    details: {
      filename: `rescueops-statistiques_${response.periode.du}_${response.periode.au}_formations.csv`,
      content: serialiserCsv(lignesDetails),
    },
    nombreFormations: formations.length,
  };
}

export function serialiserCsv(rows: readonly (readonly CsvCell[])[]): string {
  return `\uFEFF${rows.map((row) => row.map(celluleCsv).join(';')).join('\r\n')}`;
}

function celluleCsv(value: CsvCell): string {
  if (value === null) return 'Non calculable';
  let text = typeof value === 'number' ? formatCsvNumber(value) : value;
  if (typeof value === 'string' && /^[\s\u0000-\u001f]*[=+\-@]/.test(text)) text = `'${text}`;
  if (/[;"\r\n]/.test(text)) text = `"${text.replaceAll('"', '""')}"`;
  return text;
}

function formatCsvNumber(value: number): string {
  if (!Number.isFinite(value)) return 'Non calculable';
  if (Number.isInteger(value)) return String(value);
  return value.toLocaleString('fr-FR', { useGrouping: false, maximumFractionDigits: 20 });
}

function statutFormation(statut: StatistiquesFormation['statut']): string {
  if (statut === 'PUBLIEE') return 'Publiée';
  if (statut === 'BROUILLON') return 'Brouillon';
  return 'Archivée';
}

function mesuresSerie(point: StatistiquesPointSerie): [string, CsvCell, string][] {
  return [
    ['Formations créées', point.formationsCreees, 'formations'],
    ['Sessions', point.sessions, 'sessions'],
    ['Places offertes', point.placesOffertes, 'places'],
    ['Inscriptions retenues en session', point.inscriptionsRetenues, 'inscriptions'],
    ['Remplissage des sessions', point.tauxRemplissage, '%'],
    ['Inscriptions', point.inscriptions, 'inscriptions'],
    ['Apprenants distincts', point.apprenantsDistincts, 'personnes'],
    ['Tentatives QCM', point.tentativesQcm, 'tentatives'],
    ['QCM réussis', point.tentativesReussies, 'tentatives'],
    ['Réussite QCM', point.tauxReussiteQcm, '%'],
    ['Score moyen QCM', point.scoreMoyenQcm, '/100'],
    ['Certifications délivrées', point.certificationsDelivrees, 'certifications'],
    ['Simulations démarrées', point.simulationsDemarrees, 'simulations'],
    ['Simulations terminées', point.simulationsTerminees, 'simulations'],
    ['Score moyen simulations terminées', point.scoreMoyenSimulationsTerminees, '/100'],
  ];
}
