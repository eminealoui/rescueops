// Remplit une instance ms-training locale avec un jeu de démonstration cohérent, uniquement par l'API.
// Usage : node seed-demo.mjs --api http://localhost:8087 --confirmer
// Le script ajoute des données; il ne modifie ni ne supprime aucune ligne existante.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const option = (nom, defaut) => { const i = args.indexOf(`--${nom}`); return i >= 0 ? args[i + 1] : defaut; };
const api = new URL(option('api', 'http://localhost:8087'));
const keycloak = new URL(option('keycloak', 'http://localhost:8180'));

for (const url of [api, keycloak]) {
  if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) arreter(`${url.origin} n'est pas une adresse locale.`);
}
if (!args.includes('--confirmer')) {
  arreter(`Ce script ajoute des données dans la base utilisée par ${api.origin}. Relancez avec --confirmer si c'est bien voulu.`);
}

const lireJson = (chemin) => JSON.parse(readFileSync(fileURLToPath(new URL(chemin, import.meta.url)), 'utf8'));
const { courses, extras } = lireJson('catalogue-demo.json');
const royaume = lireJson('../../../infrastructure/keycloak/realm-rescueops.json');

const formateur = await connecter('FORMATEUR');
const apprenant = await connecter('APPRENANT');
const admin = await connecter('ADMIN');

// Aucun ajout si une formation du jeu existe déjà.
const titres = new Set([...courses, ...extras].map((c) => c.title));
for (let page = 0, derniere = false; !derniere; page++) {
  const lot = await appeler('GET', `/formations/gestion?page=${page}&size=100`, admin);
  const doublon = lot.content.find((f) => titres.has(f.titre));
  if (doublon) arreter(`« ${doublon.titre} » existe déjà. Aucune donnée n'a été ajoutée.`);
  derniere = lot.last;
}

// Parcours de l'apprenant, formation par formation : résultats successifs du QCM, simulation, certification.
const parcours = [
  { qcm: [true], simulation: 'complete', certifier: true },
  { qcm: [false, true], simulation: 'complete', certifier: true },
  { qcm: [true], simulation: 'complete', certifier: true, revoquer: 'Date de validité erronée sur le certificat remis' },
  { qcm: [] },
  { qcm: [false], simulation: 'en cours' },
  { qcm: [true], simulation: 'courte', certifier: true },
];
const creees = [];

for (const [i, cours] of courses.entries()) {
  const formation = await creerFormation(cours, i, cours.requires === undefined ? null : creees[cours.requires].id);
  creees.push(formation);
  const session = await appeler('POST', `/formations/${formation.id}/sessions`, formateur, creneau(14 + 3 * i, 9, 7, cours.places[0], cours.capacity));
  await appeler('POST', `/formations/${formation.id}/sessions`, formateur, creneau(45 + 3 * i, 13, 4, cours.places[1], cours.capacity));
  await appeler('POST', `/formations/${formation.id}/publier`, formateur);
  const qcm = await appeler('POST', `/formations/${formation.id}/evaluations`, formateur, {
    scoreMinimal: 65, tentativesMax: 3,
    questions: cours.questions.map((q) => ({ enonce: q.prompt, options: q.options.map((o) => ({ texte: o.text, correcte: o.correct })) })),
  });
  const brouillon = await appeler('POST', `/formations/${formation.id}/simulations`, formateur, scenario(cours, i));
  const simulation = await appeler('POST', `/simulations/${brouillon.scenarioKey}/publier`, formateur);

  await appeler('POST', `/sessions/${session.id}/inscriptions`, apprenant);
  const etape = parcours[i];
  let reussi = false;
  for (const juste of etape.qcm) reussi = (await passerQcm(qcm.id, cours, juste)).reussie;
  if (etape.simulation) await simuler(simulation.id, etape.simulation);
  if (etape.certifier && reussi) {
    const expiration = new Date();
    expiration.setUTCFullYear(expiration.getUTCFullYear() + 2);
    const certification = await appeler('POST', '/certifications', formateur, {
      evaluationId: qcm.id, titulaireUserId: apprenant.sub, valideJusquAu: expiration.toISOString().slice(0, 10),
    });
    if (etape.revoquer) await appeler('POST', `/certifications/${certification.id}/revoquer`, formateur, { motif: etape.revoquer });
  }
}

for (const extra of extras) {
  const formation = await creerFormation(extra, 0, null);
  if (extra.status === 'ARCHIVEE') {
    await appeler('POST', `/formations/${formation.id}/publier`, formateur);
    await appeler('POST', `/formations/${formation.id}/archiver`, formateur);
  }
}
console.log(`${creees.length + extras.length} formations ajoutées, avec sessions, QCM, simulations, résultats et certifications.`);

// ------------------------------------------------------------------

function arreter(message) {
  console.error(message);
  process.exit(1);
}

/** Ouvre une session avec le compte de test du royaume Keycloak local qui porte ce rôle. */
async function connecter(role) {
  const compte = royaume.users.find((u) => u.realmRoles?.includes(role) && u.credentials?.length);
  if (!compte) arreter(`Aucun compte de test ${role} dans realm-rescueops.json.`);
  const reponse = await fetch(new URL('/realms/rescueops/protocol/openid-connect/token', keycloak), {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'password', client_id: 'rescueops-dev-cli', username: compte.username, password: compte.credentials[0].value,
    }),
  });
  if (!reponse.ok) arreter(`Connexion impossible avec le compte de test ${role} (HTTP ${reponse.status}).`);
  const jeton = (await reponse.json()).access_token;
  return { jeton, sub: JSON.parse(Buffer.from(jeton.split('.')[1], 'base64url').toString('utf8')).sub };
}

async function appeler(methode, chemin, compte, corps) {
  const reponse = await fetch(new URL(`/api/trainings${chemin}`, api), {
    method: methode,
    headers: { Authorization: `Bearer ${compte.jeton}`, ...(corps ? { 'Content-Type': 'application/json' } : {}) },
    body: corps ? JSON.stringify(corps) : undefined,
  });
  const texte = await reponse.text();
  if (!reponse.ok) {
    let detail = '';
    try { const p = JSON.parse(texte); detail = `${p.code ?? ''} ${p.detail ?? ''}`; } catch { /* réponse non JSON */ }
    arreter(`${methode} ${chemin} a échoué (HTTP ${reponse.status}) ${detail}`);
  }
  return texte ? JSON.parse(texte) : null;
}

function creerFormation(cours, i, prerequisFormationId) {
  return appeler('POST', '/formations', formateur, {
    titre: cours.title, prerequis: cours.prerequisites, scenarioSimulation: cours.scenarioDescription ?? null,
    niveauSimulation: cours.scenarioDescription ? Math.min(5, i + 1) : null, prerequisFormationId,
  });
}

function creneau(jours, heure, duree, lieu, capacite) {
  const debut = new Date();
  debut.setDate(debut.getDate() + jours);
  while ([0, 6].includes(debut.getDay())) debut.setDate(debut.getDate() + 1);
  debut.setHours(heure, 0, 0, 0);
  const fin = new Date(debut.getTime() + duree * 3_600_000);
  return { dateDebut: debut.toISOString(), dateFin: fin.toISOString(), lieu, capacite };
}

async function passerQcm(id, cours, juste) {
  const qcm = await appeler('GET', `/evaluations/${id}`, apprenant);
  const reponses = qcm.questions.map((question, q) => ({
    questionId: question.id,
    optionId: question.options[cours.questions[q].options.findIndex((o) => o.correct === (juste || q === 0))].id,
  }));
  return appeler('POST', `/evaluations/${id}/passer`, apprenant, { reponses });
}

async function simuler(revisionId, mode) {
  let etat = await appeler('POST', `/simulations/${revisionId}/executions`, apprenant);
  for (let etape = 0; etat.situationCourante && etape < 8; etape++) {
    const { id, actions } = etat.situationCourante;
    etat = await appeler('POST', `/simulations/executions/${etat.executionId}/reponses`, apprenant, {
      situationId: id, actionId: actions[mode === 'courte' && etape === 0 ? 1 : 0].id,
    });
    if (mode === 'en cours') return;
  }
}

/** Parcours à quatre situations : la première réponse oriente vers l'une des deux branches. */
function scenario(cours, i) {
  const vers = (libelle, feedback, points, ordre) => ({
    libelle, feedback, points, transitionType: ordre ? 'SITUATION' : 'FIN', situationCibleOrdre: ordre ?? null,
  });
  return {
    titre: `Mise en situation : ${cours.title}`,
    description: cours.scenarioDescription,
    niveau: Math.min(5, i + 1),
    situations: [
      { titre: 'Évaluation initiale', consigne: cours.scenarioInitial, pointsMax: 10, actions: [
        vers('Sécuriser et organiser la réponse', 'Le premier périmètre et les responsabilités sont clairs.', 10, 2),
        vers('Demander un renfort spécialisé', 'Le besoin d’appui est pris en compte, la coordination reste à préciser.', 8, 3)] },
      { titre: 'Prioriser les moyens', consigne: cours.branchA, pointsMax: 20, actions: [
        vers('Analyser les besoins et répartir les moyens', 'Les moyens sont affectés selon les priorités.', 20, 4),
        vers('Clore après stabilisation', 'La stabilité est vérifiée, mais le bilan reste à préparer.', 12)] },
      { titre: 'Coordination renforcée', consigne: cours.branchB, pointsMax: 15, actions: [
        vers('Conclure avec un point de situation', 'Les faits disponibles sont transmis avec leurs limites.', 12),
        vers('Consolider les informations avant le bilan', 'La vérification permet une transmission plus complète.', 15, 4)] },
      { titre: 'Bilan opérationnel', consigne: cours.final, pointsMax: 20, actions: [
        vers('Valider le bilan et les suites', 'Les rôles, les risques et les suites figurent dans le bilan.', 20),
        vers('Transmettre un bilan partiel', 'Le bilan signale les éléments encore à confirmer.', 5)] },
    ],
  };
}
