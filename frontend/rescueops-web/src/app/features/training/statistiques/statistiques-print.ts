import { StatistiquesFormation, StatistiquesPointSerie, StatistiquesResponse } from '../data/training.models';

interface IndicateurImprimable {
  label: string;
  valeur: string;
  detail: string;
}

interface TrancheCatalogue {
  label: string;
  valeur: number;
  couleur: string;
}

const nombreFr = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });
const couleur = {
  petrol: '#17698a',
  cyan: '#0e7490',
  violet: '#7047b8',
  emeraude: '#1e7a52',
  ambre: '#b77900',
  grille: '#d9e1e5',
  texte: '#17262d',
  secondaire: '#465760',
};
const TAILLE_GROUPE_GRAPHIQUE = 12;

export function construireDocumentRapport(
  response: StatistiquesResponse,
  formations: readonly StatistiquesFormation[],
  logoUrl: string | null = null,
): string {
  const kpi = response.indicateurs;
  const porteeBase = response.perimetre.portee === 'TOUTES_FORMATIONS'
    ? 'Toutes les formations autorisées'
    : 'Formations du formateur autorisées';
  const formationFiltre = response.perimetre.formationId
    ? formations.find((formation) => formation.formationId === response.perimetre.formationId)
    : undefined;
  const portee = response.perimetre.formationId
    ? `${porteeBase} · ${titreFormation(formationFiltre ?? { formationId: response.perimetre.formationId, titre: null } as StatistiquesFormation)}`
    : porteeBase;
  const kpis = indicateursImprimables(response);
  const catalogue = tranchesCatalogue(response);
  const groups = grouper(formations, TAILLE_GROUPE_GRAPHIQUE);
  const groupesAffiches = groups.length ? groups : [[]];

  return `<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Rapport statistique des formations · RescueOps</title>
  <style>
    @page { size: 297mm 210mm; margin: 8mm; }
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; background: #fff; color: ${couleur.texte}; font: 8pt/1.3 Arial, Helvetica, sans-serif; }
    body { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
    main { width: 100%; }
    h1, h2, h3, p { margin-top: 0; }
    h1 { margin-bottom: 2mm; font-size: 21pt; line-height: 1.1; letter-spacing: -.3pt; }
    h2 { margin: 0 0 2mm; font-size: 12pt; }
    h3 { margin: 0 0 1.5mm; font-size: 9pt; }
    .masthead { display: flex; align-items: center; justify-content: space-between; gap: 8mm; margin-bottom: 3mm; }
    .identity { display: flex; align-items: center; gap: 3mm; color: ${couleur.petrol}; font-size: 11pt; font-weight: 700; }
    .identity img { width: 11mm; height: 11mm; object-fit: contain; }
    .identity-mark { width: 11mm; height: 11mm; display: grid; place-items: center; border-radius: 2mm; background: ${couleur.petrol}; color: #fff; font-size: 12pt; font-weight: 700; }
    .report-code { color: ${couleur.secondaire}; font-size: 7pt; text-align: right; }
    .meta { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 2mm 5mm; margin: 0 0 3mm; padding: 2.5mm 3mm; border: .25mm solid ${couleur.grille}; border-radius: 2mm; background: #f6f9fa; }
    .meta p { margin: 0; overflow-wrap: anywhere; }
    .meta strong { color: ${couleur.petrol}; }
    .kpis { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 2mm; margin: 0 0 3mm; }
    .kpi { min-width: 0; padding: 2.2mm 2.5mm; border: .25mm solid ${couleur.grille}; border-top: 1mm solid ${couleur.petrol}; border-radius: 1.5mm; break-inside: avoid; }
    .kpi:nth-child(2) { border-top-color: ${couleur.cyan}; }
    .kpi:nth-child(3) { border-top-color: ${couleur.emeraude}; }
    .kpi:nth-child(4) { border-top-color: ${couleur.violet}; }
    .kpi:nth-child(5) { border-top-color: ${couleur.ambre}; }
    .kpi:nth-child(6) { border-top-color: ${couleur.cyan}; }
    .kpi-label { margin: 0 0 1mm; color: ${couleur.secondaire}; font-size: 6.5pt; font-weight: 700; }
    .kpi-value { margin: 0; color: ${couleur.petrol}; font-size: 17pt; font-weight: 700; line-height: 1; font-variant-numeric: tabular-nums; }
    .kpi-detail { margin: 1mm 0 0; color: ${couleur.secondaire}; font-size: 6.2pt; }
    .overview { display: grid; grid-template-columns: 1fr 1fr; gap: 3mm; margin-bottom: 3mm; }
    .panel { min-width: 0; padding: 2.5mm 3mm; border: .25mm solid ${couleur.grille}; border-radius: 2mm; break-inside: avoid; }
    .donut-layout { display: grid; grid-template-columns: 35mm minmax(0, 1fr); align-items: center; gap: 3mm; }
    .catalogue-svg { display: block; width: 35mm; height: 35mm; }
    .donut-legend { display: grid; gap: 1.5mm; margin: 0; padding: 0; list-style: none; }
    .donut-legend li { display: grid; grid-template-columns: 3mm minmax(0, 1fr) auto auto; align-items: center; gap: 1.5mm; }
    .swatch { width: 2.5mm; height: 2.5mm; border-radius: 50%; }
    .donut-legend strong, .donut-legend em { font-style: normal; font-variant-numeric: tabular-nums; }
    .capacity-svg { display: block; width: 100%; height: 32mm; }
    .legend { display: flex; flex-wrap: wrap; gap: 1mm 4mm; margin: 1mm 0 0; color: ${couleur.secondaire}; font-size: 6.5pt; }
    .legend span { display: inline-flex; align-items: center; gap: 1mm; }
    .legend i { width: 2.5mm; height: 2.5mm; border-radius: .5mm; }
    .note { margin: 1mm 0 0; color: ${couleur.secondaire}; font-size: 6.2pt; }
    .interpretation { margin: 2mm 0 0; color: ${couleur.secondaire}; font-size: 6.2pt; }
    .temporal-panel { min-width: 0; margin: 0 0 3mm; padding: 2.5mm 3mm; border: .25mm solid ${couleur.grille}; border-radius: 2mm; break-inside: avoid; page-break-inside: avoid; }
    .temporal-heading { display: flex; align-items: baseline; justify-content: space-between; gap: 4mm; margin-bottom: 1mm; }
    .temporal-heading h2 { margin: 0; }
    .temporal-heading p { margin: 0; color: ${couleur.secondaire}; font-size: 6.5pt; }
    .temporal-svg { display: block; width: 100%; height: auto; }
    .temporal-legend { margin-top: 0; }
    .analysis-section { break-before: page; page-break-before: always; }
    .analysis-intro { display: flex; align-items: baseline; justify-content: space-between; gap: 4mm; margin: 1mm 0 2mm; }
    .analysis-intro p { margin: 0; color: ${couleur.secondaire}; font-size: 6.5pt; }
    .analysis-page { display: grid; grid-template-columns: 1fr 1fr; gap: 3mm; margin: 0 0 3mm; break-inside: avoid; page-break-inside: avoid; }
    .chart-panel { min-width: 0; padding: 2mm; border: .25mm solid ${couleur.grille}; border-radius: 1.5mm; break-inside: avoid; }
    .chart-panel h3 { display: flex; justify-content: space-between; gap: 2mm; }
    .chart-panel h3 small { color: ${couleur.secondaire}; font-size: 6pt; font-weight: 400; }
    .bars-svg { display: block; width: 100%; height: auto; }
    .empty-chart { display: grid; min-height: 35mm; place-items: center; color: ${couleur.secondaire}; text-align: center; }
    .table-heading { margin: 4mm 0 2mm; }
    .table-note { margin: 0 0 2mm; color: ${couleur.secondaire}; font-size: 6.2pt; }
    .table-section { break-before: page; page-break-before: always; }
    table { width: 100%; table-layout: fixed; border-collapse: collapse; font-size: 7pt; }
    col.name { width: 16%; } col.status { width: 5%; } col.metric { width: 11.2857%; }
    thead { display: table-header-group; }
    th, td { padding: 1.4mm 1.5mm; border: .2mm solid #cbd5da; vertical-align: top; overflow-wrap: anywhere; }
    th { background: #e9f0f3; color: ${couleur.petrol}; font-size: 6.5pt; text-align: left; }
    tbody tr { break-inside: avoid; page-break-inside: avoid; }
    tbody tr:nth-child(even) { background: #f7f9fa; }
    .formation-name { font-weight: 700; }
    .metric-line { display: block; margin: 0 0 .5mm; }
    .metric-line:last-child { margin-bottom: 0; }
    .metric-line b { color: ${couleur.secondaire}; font-weight: 600; }
    .footer-note { margin: 2mm 0 0; color: ${couleur.secondaire}; font-size: 6.2pt; }
  </style>
</head>
<body>
<main>
  <header>
    <div class="masthead">
      <div class="identity">${logoUrl ? `<img src="${echapperHtml(logoUrl)}" alt="" width="42" height="42">` : '<span class="identity-mark" aria-hidden="true">R</span>'}<span>RescueOps</span></div>
      <div class="report-code">MODULE 06 · FORMATIONS<br>RAPPORT BI</div>
    </div>
    <h1>Rapport statistique des formations</h1>
    <div class="meta">
      <p><strong>Période UTC inclusive</strong><br>${echapperHtml(formaterDate(response.periode.du))} – ${echapperHtml(formaterDate(response.periode.au))}</p>
      <p><strong>Périmètre autorisé</strong><br>${echapperHtml(portee)}</p>
      <p><strong>Date du calcul</strong><br>${echapperHtml(formaterInstant(response.calculeLe))}</p>
    </div>
  </header>

  <section class="kpis" aria-label="Six indicateurs principaux">
    ${kpis.map((item) => `<article class="kpi"><p class="kpi-label">${echapperHtml(item.label)}</p><p class="kpi-value">${echapperHtml(item.valeur)}</p><p class="kpi-detail">${echapperHtml(item.detail)}</p></article>`).join('')}
  </section>

  <section class="overview" aria-label="Synthèse du catalogue et des sessions">
    <article class="panel">
      <h2>Répartition des formations</h2>
      <div class="donut-layout">
        ${svgCatalogue(catalogue, kpi.formations.total)}
        <ul class="donut-legend">${catalogue.map((item) => `<li><span class="swatch" style="background:${item.couleur}" aria-hidden="true"></span><span>${echapperHtml(item.label)}</span><strong>${nombre(item.valeur)}</strong><em>${pourcentage(item.valeur, kpi.formations.total)}</em></li>`).join('')}</ul>
      </div>
      <p class="note">Stock courant · ${nombre(kpi.formations.total)} formation(s).</p>
    </article>
    <article class="panel">
      <h2>Places et inscriptions retenues</h2>
      ${svgCapacite(kpi.sessions.placesOffertes, kpi.sessions.inscriptionsRetenues)}
      <div class="legend"><span><i style="background:${couleur.petrol}"></i>Inscriptions retenues : ${nombre(kpi.sessions.inscriptionsRetenues)}</span><span><i style="background:${couleur.emeraude}"></i>Places restantes : ${nombre(Math.max(0, kpi.sessions.placesOffertes - kpi.sessions.inscriptionsRetenues))}</span></div>
      <p class="note">${nombre(kpi.sessions.sessionsSansInscrit)} session(s) sans inscrit sur ${nombre(kpi.sessions.sessions)}.</p>
      ${kpi.sessions.inscriptionsRetenues > kpi.sessions.placesOffertes ? `<p class="note">${nombre(kpi.sessions.inscriptionsRetenues - kpi.sessions.placesOffertes)} inscription(s) dépassent les places offertes.</p>` : ''}
      ${kpi.sessions.tauxRemplissage === null ? '<p class="note">Taux non calculable selon le contrat API.</p>' : ''}
    </article>
  </section>

  <section class="temporal-panel" aria-labelledby="evolution-titre">
    <div class="temporal-heading"><h2 id="evolution-titre">Évolution des inscriptions</h2><p>${nombre(response.series.length)} intervalles API · chaque barre représente un intervalle</p></div>
    ${response.series.length ? svgEvolution(response.series) : '<p class="empty-chart">Aucun intervalle temporel n’a été retourné par l’API pour cette période.</p>'}
    ${response.series.length ? `<div class="legend temporal-legend"><span><i style="background:${couleur.petrol}"></i>Inscriptions par intervalle</span><span>Les zéros sont marqués à la base; toutes les valeurs restent dans la description accessible.</span></div>` : ''}
  </section>

  <section class="analysis-section" aria-labelledby="analyse-title">
    <div class="analysis-intro"><h2 id="analyse-title">Analyse pédagogique et certifications</h2><p>Graphiques établis à partir de toutes les formations des pages autorisées récupérées.</p></div>
    ${groupesAffiches.map((groupe, index) => `<div class="analysis-page">
      <article class="chart-panel"><h3>Performances pédagogiques <small>${groupe.length ? `Formations ${index * TAILLE_GROUPE_GRAPHIQUE + 1}–${index * TAILLE_GROUPE_GRAPHIQUE + groupe.length} sur ${formations.length}` : ''}</small></h3>
        ${groupe.length ? svgPerformances(groupe) : '<p class="empty-chart">Aucune formation à comparer sur ce périmètre.</p>'}
        <div class="legend"><span><i style="background:${couleur.emeraude}"></i>Réussite QCM (%)</span><span><i style="background:${couleur.cyan}"></i>Score QCM (/100)</span><span><i style="background:${couleur.violet}"></i>Score simulations (/100)</span></div>
      </article>
      <article class="chart-panel"><h3>Certifications <small>${groupe.length ? `Formations ${index * TAILLE_GROUPE_GRAPHIQUE + 1}–${index * TAILLE_GROUPE_GRAPHIQUE + groupe.length} sur ${formations.length}` : ''}</small></h3>
        ${groupe.length ? svgCertifications(groupe) : '<p class="empty-chart">Aucune certification à comparer sur ce périmètre.</p>'}
        <div class="legend"><span><i style="background:${couleur.cyan}"></i>Délivrées sur la période</span><span><i style="background:${couleur.ambre}"></i>Stock valide à la date du calcul</span></div>
      </article>
    </div>`).join('')}
  </section>

  <section class="table-section" aria-labelledby="table-title">
    <h2 id="table-title" class="table-heading">Détail complet par formation · ${nombre(formations.length)} ligne(s)</h2>
    <p class="table-note">Une valeur « — » est non calculable. Les certifications délivrées sur la période et le stock valide à la date du calcul sont des mesures distinctes.</p>
    <table aria-label="Tableau complet des statistiques par formation">
      <colgroup><col class="name"><col class="status"><col class="metric"><col class="metric"><col class="metric"><col class="metric"><col class="metric"><col class="metric"></colgroup>
      <thead><tr><th>Formation</th><th>Statut</th><th>Sessions</th><th>Places et inscrits</th><th>Inscriptions</th><th>QCM</th><th>Simulations</th><th>Certifications</th></tr></thead>
      <tbody>${formations.map((formation) => ligneFormation(formation)).join('')}</tbody>
    </table>
    ${formations.length === 0 ? '<p class="empty-chart">Aucune formation ne correspond aux filtres appliqués.</p>' : ''}
    <p class="footer-note">Les données respectent le périmètre autorisé du service. L’API ne garantit pas un instantané transactionnel commun à toutes les pages; les pages ont été assemblées séquentiellement et le calcul indiqué est celui de la première réponse.</p>
  </section>
</main>
</body>
</html>`;
}

export function imprimerDocumentDansIframe(ownerDocument: Document, html: string): Promise<void> {
  if (!ownerDocument.body || !ownerDocument.defaultView) return Promise.reject(new Error('Document d’impression indisponible.'));
  const parentWindow = ownerDocument.defaultView;
  const iframe = ownerDocument.createElement('iframe');
  iframe.title = 'Rapport statistique prêt à imprimer';
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;border:0;opacity:0;pointer-events:none;z-index:-1';

  return new Promise<void>((resolve, reject) => {
    let timeout: number | undefined;
    let finished = false;
    const nettoyer = () => {
      if (finished) return;
      finished = true;
      if (timeout !== undefined) parentWindow.clearTimeout(timeout);
      iframe.remove();
    };
    iframe.addEventListener('error', () => {
      nettoyer();
      reject(new Error('Le document imprimable n’a pas pu être chargé.'));
    }, { once: true });
    iframe.addEventListener('load', () => {
      void (async () => {
        try {
          const frameDocument = iframe.contentDocument;
          const frameWindow = iframe.contentWindow;
          if (!frameDocument || !frameWindow || typeof frameWindow.print !== 'function') {
            throw new Error('La fenêtre d’impression est indisponible.');
          }
          await Promise.all([...frameDocument.images].map((image) => image.decode?.().catch(() => undefined) ?? Promise.resolve()));
          await frameDocument.fonts?.ready;
          await new Promise<void>((done) => parentWindow.requestAnimationFrame(() => done()));
          frameWindow.addEventListener('afterprint', nettoyer, { once: true });
          timeout = parentWindow.setTimeout(nettoyer, 15 * 60 * 1000);
          frameWindow.focus();
          frameWindow.print();
          resolve();
        } catch (error) {
          nettoyer();
          reject(error);
        }
      })();
    }, { once: true });
    iframe.srcdoc = html;
    ownerDocument.body.append(iframe);
  });
}

function indicateursImprimables(response: StatistiquesResponse): IndicateurImprimable[] {
  const kpi = response.indicateurs;
  return [
    { label: 'Formations', valeur: nombre(kpi.formations.total), detail: `${nombre(kpi.formations.publiees)} publiées · ${nombre(kpi.formations.brouillons)} brouillons · ${nombre(kpi.formations.archivees)} archivées` },
    { label: 'Inscriptions', valeur: nombre(kpi.inscriptions.inscriptions), detail: `${nombre(kpi.inscriptions.apprenantsDistincts)} apprenant(s) distinct(s)` },
    { label: 'Réussite QCM', valeur: pourcentage(kpi.qcm.tauxReussite), detail: `${nombre(kpi.qcm.reussies)} réussite(s) sur ${nombre(kpi.qcm.tentatives)} tentative(s)` },
    { label: 'Simulations', valeur: nombre(kpi.simulations.demarrees), detail: `${nombre(kpi.simulations.terminees)} terminée(s) · score moyen ${score(kpi.simulations.scoreMoyenTerminees)}` },
    { label: 'Certifications', valeur: nombre(kpi.certifications.delivreesSurPeriode), detail: `Délivrées sur la période · stock valide ${nombre(kpi.certifications.validesALaDateDuCalcul)}` },
    { label: 'Remplissage des sessions', valeur: pourcentage(kpi.sessions.tauxRemplissage), detail: `${nombre(kpi.sessions.inscriptionsRetenues)} retenue(s) / ${nombre(kpi.sessions.placesOffertes)} place(s)` },
  ];
}

function tranchesCatalogue(response: StatistiquesResponse): TrancheCatalogue[] {
  const formations = response.indicateurs.formations;
  return [
    { label: 'Publiées', valeur: formations.publiees, couleur: couleur.petrol },
    { label: 'Brouillons', valeur: formations.brouillons, couleur: couleur.ambre },
    { label: 'Archivées', valeur: formations.archivees, couleur: couleur.violet },
  ];
}

function svgCatalogue(items: readonly TrancheCatalogue[], total: number): string {
  const rayon = 43;
  const circonference = 2 * Math.PI * rayon;
  let decalage = 0;
  const segments = items.map((item) => {
    if (total <= 0 || item.valeur <= 0) return '';
    const longueur = circonference * item.valeur / total;
    const segment = `<circle cx="60" cy="60" r="${rayon}" fill="none" stroke="${item.couleur}" stroke-width="19" stroke-dasharray="${longueur.toFixed(3)} ${circonference.toFixed(3)}" stroke-dashoffset="${(-decalage).toFixed(3)}" transform="rotate(-90 60 60)"></circle>`;
    decalage += longueur;
    return segment;
  }).join('');
  return `<svg class="catalogue-svg" viewBox="0 0 120 120" role="img" aria-label="Répartition du catalogue, ${nombre(total)} formations au total"><title>Répartition des formations</title><circle cx="60" cy="60" r="43" fill="none" stroke="#e9eef0" stroke-width="19"></circle>${segments}<text x="60" y="58" text-anchor="middle" font-family="Arial, sans-serif" font-size="20" font-weight="700" fill="${couleur.texte}">${nombre(total)}</text><text x="60" y="73" text-anchor="middle" font-family="Arial, sans-serif" font-size="7" letter-spacing=".4" fill="${couleur.secondaire}">FORMATIONS</text></svg>`;
}

function svgCapacite(places: number, inscrites: number): string {
  const restantes = Math.max(0, places - inscrites);
  if (places <= 0 && inscrites <= 0) return '<p class="empty-chart">Remplissage non calculable · aucune place offerte ni inscription retenue.</p>';
  const maximum = Math.max(places, inscrites, 1);
  const plotX = 40;
  const plotWidth = 520;
  const ticks = [...new Set(Array.from({ length: 5 }, (_, index) => Math.round(maximum * index / 4)))];
  const axes = ticks.map((tick) => {
    const x = plotX + (tick / maximum) * plotWidth;
    return `<line x1="${x.toFixed(2)}" y1="18" x2="${x.toFixed(2)}" y2="93" stroke="${couleur.grille}" stroke-dasharray="2 2"></line><text x="${x.toFixed(2)}" y="108" text-anchor="middle" font-family="Arial, sans-serif" font-size="10" fill="${couleur.secondaire}">${nombre(Math.round(tick))}</text>`;
  }).join('');
  const inscritWidth = (inscrites / maximum) * plotWidth;
  const remainingWidth = (restantes / maximum) * plotWidth;
  return `<svg class="capacity-svg" viewBox="0 0 600 116" role="img" aria-label="${nombre(inscrites)} inscriptions retenues, ${nombre(restantes)} places restantes, ${nombre(places)} places offertes"><title>Inscriptions retenues et places restantes</title>${axes}<rect x="${plotX}" y="39" width="${Math.max(0, inscritWidth).toFixed(2)}" height="34" rx="3" fill="${couleur.petrol}"></rect><rect x="${(plotX + inscritWidth).toFixed(2)}" y="39" width="${Math.max(0, remainingWidth).toFixed(2)}" height="34" rx="3" fill="${couleur.emeraude}"></rect></svg>`;
}

function svgEvolution(series: readonly StatistiquesPointSerie[]): string {
  const width = 1000;
  const height = 166;
  const plotX = 58;
  const plotY = 14;
  const plotWidth = 926;
  const plotHeight = 108;
  const baseline = plotY + plotHeight;
  const maxObserved = Math.max(0, ...series.map((point) => point.inscriptions));
  const step = pasGraduationEntiere(maxObserved);
  const maxAxis = maxObserved === 0 ? step : Math.ceil(maxObserved / step) * step;
  const ticks = Array.from({ length: Math.floor(maxAxis / step) + 1 }, (_, index) => index * step);
  const spacing = plotWidth / series.length;
  const barWidth = Math.min(14, spacing * 0.62);
  const radius = Math.min(2.5, Math.max(0.65, spacing * 0.32));
  const axes = ticks.map((tick) => {
    const y = baseline - tick / maxAxis * plotHeight;
    return `<line x1="${plotX}" y1="${y.toFixed(2)}" x2="${plotX + plotWidth}" y2="${y.toFixed(2)}" stroke="${couleur.grille}" stroke-dasharray="2 3"></line><text x="${plotX - 8}" y="${(y + 3).toFixed(2)}" text-anchor="end" font-family="Arial, sans-serif" font-size="10" fill="${couleur.secondaire}">${nombre(tick)}</text>`;
  }).join('');
  const bars = series.map((point, index) => {
    const value = point.inscriptions;
    const centerX = plotX + spacing * (index + 0.5);
    const barHeight = value / maxAxis * plotHeight;
    const valueY = baseline - barHeight;
    const mark = value === 0
      ? `<circle class="time-value time-zero" cx="${centerX.toFixed(2)}" cy="${baseline}" r="${radius.toFixed(2)}" fill="${couleur.petrol}"></circle>`
      : `<rect class="time-bar" x="${(centerX - barWidth / 2).toFixed(2)}" y="${valueY.toFixed(2)}" width="${barWidth.toFixed(2)}" height="${barHeight.toFixed(2)}" fill="${couleur.petrol}"></rect><circle class="time-value" cx="${centerX.toFixed(2)}" cy="${valueY.toFixed(2)}" r="${radius.toFixed(2)}" fill="${couleur.petrol}"></circle>`;
    return mark;
  }).join('');
  const indices = indicesRepere(series.length);
  const dates = indices.map((index) => {
    const point = series[index];
    const centerX = plotX + spacing * (index + 0.5);
    const anchor = index === 0 ? 'start' : index === series.length - 1 ? 'end' : 'middle';
    const x = index === 0 ? plotX : index === series.length - 1 ? plotX + plotWidth : centerX;
    return `<text x="${x.toFixed(2)}" y="${height - 5}" text-anchor="${anchor}" font-family="Arial, sans-serif" font-size="10" fill="${couleur.secondaire}">${echapperHtml(formaterIntervalleCourt(point))}</text>`;
  }).join('');
  const accessibleValues = series.map((point) => `${formaterIntervalleCourt(point)} : ${nombre(point.inscriptions)}`).join('; ');
  return `<svg class="temporal-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Évolution des inscriptions sur ${series.length} intervalles API"><title>Évolution des inscriptions par intervalle</title><desc>${echapperHtml(accessibleValues)}</desc><line x1="${plotX}" y1="${plotY}" x2="${plotX}" y2="${baseline}" stroke="${couleur.grille}"></line><line x1="${plotX}" y1="${baseline}" x2="${plotX + plotWidth}" y2="${baseline}" stroke="${couleur.grille}"></line>${axes}${bars}${dates}</svg>`;
}

function svgPerformances(formations: readonly StatistiquesFormation[]): string {
  const plotX = 208;
  const plotWidth = 440;
  const yTop = 35;
  const pas = 23;
  const height = yTop + formations.length * pas + 6;
  const axes = [0, 25, 50, 75, 100].map((tick) => {
    const x = plotX + plotWidth * tick / 100;
    return `<line x1="${x}" y1="20" x2="${x}" y2="${height - 4}" stroke="${couleur.grille}" stroke-dasharray="2 2"></line><text x="${x}" y="14" text-anchor="middle" font-family="Arial, sans-serif" font-size="9" fill="${couleur.secondaire}">${tick}</text>`;
  }).join('');
  const rows = formations.map((formation, index) => {
    const name = titreFormation(formation);
    const y = yTop + index * pas;
    const values: { valeur: number | null; label: string; color: string }[] = [
      { valeur: formation.qcm.tauxReussite, label: 'Réussite QCM', color: couleur.emeraude },
      { valeur: formation.qcm.scoreMoyen, label: 'Score QCM', color: couleur.cyan },
      { valeur: formation.simulations.scoreMoyenTerminees, label: 'Score simulations terminées', color: couleur.violet },
    ];
    const bars = values.map((item, offset) => {
      const barY = y + offset * 5.4;
      const width = item.valeur === null ? 0 : Math.max(0, Math.min(100, item.valeur)) * plotWidth / 100;
      const displayed = item.valeur === null ? '—' : nombre(item.valeur);
      return `<rect x="${plotX}" y="${barY.toFixed(1)}" width="${width.toFixed(2)}" height="4" rx="1" fill="${item.color}"></rect><text x="${(plotX + width + 4).toFixed(2)}" y="${(barY + 3.8).toFixed(1)}" font-family="Arial, sans-serif" font-size="8" fill="${couleur.texte}">${echapperHtml(displayed)}</text>`;
    }).join('');
    return `<text x="4" y="${(y + 10).toFixed(1)}" font-family="Arial, sans-serif" font-size="9" fill="${couleur.texte}">${echapperHtml(raccourcir(name, 31))}</text>${bars}`;
  }).join('');
  return `<svg class="bars-svg" viewBox="0 0 720 ${height}" role="img" aria-label="Performances QCM et simulations, ${formations.length} formations, échelle de zéro à cent"><title>Comparaison des performances pédagogiques</title>${axes}${rows}</svg>`;
}

function svgCertifications(formations: readonly StatistiquesFormation[]): string {
  const plotX = 208;
  const plotWidth = 440;
  const yTop = 35;
  const pas = 23;
  const maximumObserve = Math.max(0, ...formations.flatMap((formation) => [
    formation.certifications.delivreesSurPeriode,
    formation.certifications.validesALaDateDuCalcul,
  ]));
  const pasAxe = Math.max(1, Math.ceil(maximumObserve / 4));
  const maximum = Math.max(pasAxe, Math.ceil(maximumObserve / pasAxe) * pasAxe);
  const height = yTop + formations.length * pas + 6;
  const ticks = [...new Set(Array.from({ length: 5 }, (_, index) => Math.round(maximum * index / 4)))];
  const axes = ticks.map((tick) => {
    const x = plotX + plotWidth * tick / maximum;
    return `<line x1="${x.toFixed(2)}" y1="20" x2="${x.toFixed(2)}" y2="${height - 4}" stroke="${couleur.grille}" stroke-dasharray="2 2"></line><text x="${x.toFixed(2)}" y="14" text-anchor="middle" font-family="Arial, sans-serif" font-size="9" fill="${couleur.secondaire}">${nombre(tick)}</text>`;
  }).join('');
  const rows = formations.map((formation, index) => {
    const name = titreFormation(formation);
    const y = yTop + index * pas;
    const values = [
      { valeur: formation.certifications.delivreesSurPeriode, color: couleur.cyan },
      { valeur: formation.certifications.validesALaDateDuCalcul, color: couleur.ambre },
    ];
    const bars = values.map((item, offset) => {
      const barY = y + 1 + offset * 8;
      const width = item.valeur * plotWidth / maximum;
      return `<rect x="${plotX}" y="${barY.toFixed(1)}" width="${width.toFixed(2)}" height="5.5" rx="1" fill="${item.color}"></rect><text x="${(plotX + width + 4).toFixed(2)}" y="${(barY + 5).toFixed(1)}" font-family="Arial, sans-serif" font-size="8" fill="${couleur.texte}">${nombre(item.valeur)}</text>`;
    }).join('');
    return `<text x="4" y="${(y + 10).toFixed(1)}" font-family="Arial, sans-serif" font-size="9" fill="${couleur.texte}">${echapperHtml(raccourcir(name, 31))}</text>${bars}`;
  }).join('');
  return `<svg class="bars-svg" viewBox="0 0 720 ${height}" role="img" aria-label="Certifications délivrées et stock valide pour ${formations.length} formations. Les séries ont des périmètres temporels distincts."><title>Certifications par formation</title>${axes}${rows}</svg>`;
}

function ligneFormation(formation: StatistiquesFormation): string {
  return `<tr>
    <td class="formation-name">${echapperHtml(titreFormation(formation))}</td>
    <td>${echapperHtml(statut(formation.statut))}</td>
    <td><span class="metric-line"><b>Total :</b> ${nombre(formation.sessions.sessions)}</span><span class="metric-line"><b>Sans inscrit :</b> ${nombre(formation.sessions.sessionsSansInscrit)}</span></td>
    <td><span class="metric-line"><b>Offertes :</b> ${nombre(formation.sessions.placesOffertes)}</span><span class="metric-line"><b>Retenues :</b> ${nombre(formation.sessions.inscriptionsRetenues)}</span><span class="metric-line"><b>Remplissage :</b> ${pourcentage(formation.sessions.tauxRemplissage)}</span></td>
    <td><span class="metric-line"><b>Inscriptions :</b> ${nombre(formation.inscriptions.inscriptions)}</span><span class="metric-line"><b>Apprenants :</b> ${nombre(formation.inscriptions.apprenantsDistincts)}</span></td>
    <td><span class="metric-line"><b>Tentatives :</b> ${nombre(formation.qcm.tentatives)}</span><span class="metric-line"><b>Réussis :</b> ${nombre(formation.qcm.reussies)}</span><span class="metric-line"><b>Taux :</b> ${pourcentage(formation.qcm.tauxReussite)}</span><span class="metric-line"><b>Score :</b> ${score(formation.qcm.scoreMoyen)}</span></td>
    <td><span class="metric-line"><b>Démarrées :</b> ${nombre(formation.simulations.demarrees)}</span><span class="metric-line"><b>Terminées :</b> ${nombre(formation.simulations.terminees)}</span><span class="metric-line"><b>Score :</b> ${score(formation.simulations.scoreMoyenTerminees)}</span></td>
    <td><span class="metric-line"><b>Délivrées sur période :</b> ${nombre(formation.certifications.delivreesSurPeriode)}</span><span class="metric-line"><b>Stock valide au calcul :</b> ${nombre(formation.certifications.validesALaDateDuCalcul)}</span></td>
  </tr>`;
}

function titreFormation(formation: Pick<StatistiquesFormation, 'titre' | 'formationId'>): string {
  return formation.titre?.trim() || `Formation ${formation.formationId}`;
}

function statut(value: StatistiquesFormation['statut']): string {
  if (value === 'PUBLIEE') return 'Publiée';
  if (value === 'BROUILLON') return 'Brouillon';
  return 'Archivée';
}

function nombre(value: number): string {
  return Number.isFinite(value) ? nombreFr.format(value) : '—';
}

function pasGraduationEntiere(maximum: number): number {
  const brut = Math.max(1, Math.ceil(maximum / 4));
  const ordre = 10 ** Math.floor(Math.log10(brut));
  const normalise = brut / ordre;
  const facteur = normalise <= 1 ? 1 : normalise <= 2 ? 2 : normalise <= 5 ? 5 : 10;
  return Math.max(1, facteur * ordre);
}

function indicesRepere(length: number): number[] {
  if (length <= 1) return [0];
  const pas = Math.max(1, Math.ceil((length - 1) / 5));
  const indices = Array.from({ length }, (_, index) => index).filter((index) => index % pas === 0);
  if (indices.at(-1) !== length - 1) indices.push(length - 1);
  return indices;
}

function formaterIntervalleCourt(point: StatistiquesPointSerie): string {
  const dateCourte = (value: string) => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (!match) return value;
    return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' })
      .format(new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))));
  };
  const debut = dateCourte(point.debut);
  return point.debut === point.fin ? debut : `${debut}–${dateCourte(point.fin)}`;
}

function pourcentage(value: number | null, total?: number): string {
  if (total !== undefined) return value !== null && total > 0 ? `${nombre(value / total * 100)} %` : '—';
  return value === null ? '—' : `${nombre(value)} %`;
}

function score(value: number | null): string {
  return value === null ? '—' : `${nombre(value)} / 100`;
}

function formaterDate(value: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return value;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(date);
}

function formaterInstant(value: string): string {
  const instant = new Date(value);
  if (Number.isNaN(instant.getTime())) return value;
  return new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'UTC', timeZoneName: 'short',
  }).format(instant);
}

function grouper<T>(items: readonly T[], size: number): T[][] {
  const groups: T[][] = [];
  for (let index = 0; index < items.length; index += size) groups.push(items.slice(index, index + size));
  return groups;
}

function raccourcir(value: string, maximum: number): string {
  const characters = Array.from(value);
  return characters.length > maximum ? `${characters.slice(0, maximum - 1).join('')}…` : value;
}

function echapperHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!);
}
