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
const admin = await connecter('ADMIN');

// Une formation du jeu déjà présente est laissée telle quelle.
const existantes = new Map();
for (let page = 0, derniere = false; !derniere; page++) {
  const lot = await appeler('GET', `/formations/gestion?page=${page}&size=100`, admin);
  for (const f of lot.content) existantes.set(f.titre, f);
  derniere = lot.last;
}

// Parcours de chaque apprenant, dans l'ordre du catalogue (null = non inscrit) :
// nombre d'erreurs à chaque passage du QCM, simulation, certification.
const parcours = {
  'apprenant@rescueops.test': [
    { qcm: [0], simulation: 'complete', certifier: true },
    { qcm: [2, 0], simulation: 'complete', certifier: true },
    { qcm: [0], simulation: 'complete', certifier: true, revoquer: 'Date de validité erronée sur le certificat remis' },
    { qcm: [] },
    { qcm: [2], simulation: 'en cours' },
    { qcm: [0], simulation: 'courte', certifier: true },
    { qcm: [1], simulation: 'courte', certifier: true },
    { qcm: [2], simulation: 'complete' },
    { qcm: [] },
  ],
  'apprenant2@rescueops.test': [
    { qcm: [0], simulation: 'complete', certifier: true },
    { qcm: [1], simulation: 'complete', certifier: true },
    null,
    { qcm: [0], simulation: 'courte', certifier: true },
    null, null, null, null,
    { qcm: [0], simulation: 'complete', certifier: true },
  ],
  'apprenant3@rescueops.test': [
    { qcm: [1], simulation: 'courte', certifier: true },
    null, null, null,
    { qcm: [0], simulation: 'complete', certifier: true },
    null,
    { qcm: [2, 0], simulation: 'complete', certifier: true },
    null, null,
  ],
  'apprenant4@rescueops.test': [
    { qcm: [2], simulation: 'en cours' },
    null,
    { qcm: [1], simulation: 'complete', certifier: true },
    { qcm: [] },
    null, null, null,
    { qcm: [0], simulation: 'complete', certifier: true },
    null,
  ],
  'apprenant5@rescueops.test': [
    { qcm: [2, 1], simulation: 'complete', certifier: true },
    { qcm: [] },
    null, null, null,
    { qcm: [2], simulation: 'courte' },
    { qcm: [] },
    null, null,
  ],
  // Initiation réussie sans certificat : le formateur peut le délivrer pendant la démonstration.
  'apprenant6@rescueops.test': [
    { qcm: [0], simulation: 'complete' },
    null, null, null,
    { qcm: [2] },
    { qcm: [0], simulation: 'complete', certifier: true },
    null,
    { qcm: [1], simulation: 'courte', certifier: true },
    null,
  ],
};
const creees = [];
let ajoutees = 0;

for (const [i, cours] of courses.entries()) {
  if (existantes.has(cours.title)) {
    creees.push(existantes.get(cours.title));
    continue;
  }
  const formation = await creerFormation(cours, i, cours.requires === undefined ? null : creees[cours.requires].id);
  creees.push(formation);
  ajoutees++;
  await appeler('POST', `/formations/${formation.id}/sessions`, formateur, creneau(14 + 3 * i, 9, 7, cours.places[0], cours.capacity));
  const seconde = await appeler('POST', `/formations/${formation.id}/sessions`, formateur, creneau(45 + 3 * i, 13, 4, cours.places[1], cours.capacity));
  await appeler('POST', `/formations/${formation.id}/publier`, formateur);
  if (cours.annuler) await appeler('POST', `/sessions/${seconde.id}/annuler`, formateur);
  await appeler('POST', `/formations/${formation.id}/evaluations`, formateur, {
    scoreMinimal: 65, tentativesMax: 3,
    questions: cours.questions.map((q) => ({ enonce: q.prompt, options: q.options.map((o) => ({ texte: o.text, correcte: o.correct })) })),
  });
  const brouillon = await appeler('POST', `/formations/${formation.id}/simulations`, formateur, scenario(cours, i));
  await appeler('POST', `/simulations/${brouillon.scenarioKey}/publier`, formateur);
}

for (const extra of extras) {
  if (existantes.has(extra.title)) continue;
  ajoutees++;
  const formation = await creerFormation(extra, 0, null);
  if (extra.status === 'ARCHIVEE') {
    await appeler('POST', `/formations/${formation.id}/publier`, formateur);
    await appeler('POST', `/formations/${formation.id}/archiver`, formateur);
  }
}
console.log(`${ajoutees} formation(s) ajoutée(s), ${courses.length + extras.length - ajoutees} déjà présente(s) et laissée(s) telle(s) quelle(s).`);

// Une formation où l'apprenant est déjà inscrit est laissée telle quelle.
let inscriptions = 0;
for (const [identifiant, etapes] of Object.entries(parcours)) {
  const compte = royaume.users.find((u) => u.username === identifiant);
  const apprenant = await ouvrirSession(compte, false);
  if (!apprenant) {
    console.warn(`${compte.firstName} ${compte.lastName} est absent de Keycloak : lancez ajouter-apprenants.mjs, puis relancez ce script.`);
    continue;
  }
  await creerProfil(apprenant);
  const dejaInscrit = new Set((await appeler('GET', '/me/inscriptions?size=100', apprenant)).content.map((x) => x.formationId));
  for (const [i, etape] of etapes.entries()) {
    const formation = creees[i];
    if (!etape || dejaInscrit.has(formation.id)) continue;
    await suivre(apprenant, courses[i], formation, etape);
    inscriptions++;
  }
}
console.log(`${inscriptions} inscription(s) ajoutée(s) avec leurs résultats.`);

// ------------------------------------------------------------------

function arreter(message) {
  console.error(message);
  process.exit(1);
}

/** Ouvre une session avec le compte de test du royaume Keycloak local qui porte ce rôle. */
async function connecter(role) {
  const compte = royaume.users.find((u) => u.realmRoles?.includes(role) && u.credentials?.length);
  if (!compte) arreter(`Aucun compte de test ${role} dans realm-rescueops.json.`);
  return ouvrirSession(compte, true);
}

async function ouvrirSession(compte, obligatoire) {
  const reponse = await fetch(new URL('/realms/rescueops/protocol/openid-connect/token', keycloak), {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'password', client_id: 'rescueops-dev-cli', username: compte.username, password: compte.credentials[0].value,
    }),
  });
  if (!reponse.ok) {
    if (obligatoire) arreter(`Connexion impossible avec le compte de test ${compte.username} (HTTP ${reponse.status}).`);
    return null;
  }
  const jeton = (await reponse.json()).access_token;
  return { jeton, sub: JSON.parse(Buffer.from(jeton.split('.')[1], 'base64url').toString('utf8')).sub };
}

/** Première visite dans ms-user : crée le profil dont le formateur lit le nom. Sans effet si l'adresse est celle de ms-training. */
async function creerProfil(compte) {
  await fetch(new URL('/api/users/me', api), { headers: { Authorization: `Bearer ${compte.jeton}` } }).catch(() => {});
}

async function suivre(apprenant, cours, formation, etape) {
  const session = (await appeler('GET', `/formations/${formation.id}/sessions`, apprenant))
    .filter((x) => !x.annuleeLe && new Date(x.dateDebut) > new Date())
    .sort((x, y) => x.dateDebut.localeCompare(y.dateDebut))[0];
  if (!session) arreter(`Aucune session à venir pour « ${cours.title} ».`);
  await appeler('POST', `/sessions/${session.id}/inscriptions`, apprenant);

  const [qcm] = await appeler('GET', `/formations/${formation.id}/evaluations`, apprenant);
  let reussi = false;
  for (const erreurs of etape.qcm) reussi = (await passerQcm(apprenant, qcm.id, cours, erreurs)).reussie;
  if (etape.simulation) {
    const [simulation] = await appeler('GET', `/formations/${formation.id}/simulations`, apprenant);
    await simuler(apprenant, simulation.id, etape.simulation);
  }
  if (!etape.certifier || !reussi) return;
  const expiration = new Date();
  expiration.setUTCFullYear(expiration.getUTCFullYear() + 2);
  const certification = await appeler('POST', '/certifications', formateur, {
    evaluationId: qcm.id, titulaireUserId: apprenant.sub, valideJusquAu: expiration.toISOString().slice(0, 10),
  });
  if (etape.revoquer) await appeler('POST', `/certifications/${certification.id}/revoquer`, formateur, { motif: etape.revoquer });
}

async function appeler(methode, chemin, compte, corps, essais = 5) {
  const reponse = await fetch(new URL(`/api/trainings${chemin}`, api), {
    method: methode,
    headers: { Authorization: `Bearer ${compte.jeton}`, ...(corps ? { 'Content-Type': 'application/json' } : {}) },
    body: corps ? JSON.stringify(corps) : undefined,
  });
  // Le load balancer limite le débit : une requête refusée (429) n'a pas été traitée, on peut la renvoyer.
  if (reponse.status === 429 && essais > 0) {
    await new Promise((suite) => setTimeout(suite, 1000));
    return appeler(methode, chemin, compte, corps, essais - 1);
  }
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
    niveauSimulation: cours.scenarioDescription ? niveau(cours, i) : null, prerequisFormationId,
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

/** Répond au QCM avec le nombre d'erreurs voulu, placées sur les dernières questions. */
async function passerQcm(apprenant, id, cours, erreurs) {
  const qcm = await appeler('GET', `/evaluations/${id}`, apprenant);
  const reponses = qcm.questions.map((question, q) => ({
    questionId: question.id,
    optionId: question.options[cours.questions[q].options.findIndex((o) => o.correct === (q < cours.questions.length - erreurs))].id,
  }));
  return appeler('POST', `/evaluations/${id}/passer`, apprenant, { reponses });
}

async function simuler(apprenant, revisionId, mode) {
  let etat = await appeler('POST', `/simulations/${revisionId}/executions`, apprenant);
  for (let etape = 0; etat.situationCourante && etape < 8; etape++) {
    const { id, actions } = etat.situationCourante;
    etat = await appeler('POST', `/simulations/executions/${etat.executionId}/reponses`, apprenant, {
      situationId: id, actionId: actions[mode === 'courte' && etape === 0 ? 1 : 0].id,
    });
    if (mode === 'en cours') return;
  }
}

function niveau(cours, i) {
  return cours.level ?? Math.min(5, i + 1);
}

/** Parcours à quatre situations : la première réponse oriente vers l'une des deux branches. */
function scenario(cours, i) {
  const consignes = [cours.scenarioInitial, cours.branchA, cours.branchB, cours.final];
  // Pour chaque situation : points maximum, puis points et situation suivante (null = fin) de chaque choix.
  const bareme = [
    [10, [10, 2], [8, 3]],
    [20, [20, 4], [12, null]],
    [15, [12, null], [15, 4]],
    [20, [20, null], [5, null]],
  ];
  return {
    titre: `Mise en situation : ${cours.title}`,
    description: cours.scenarioDescription,
    niveau: niveau(cours, i),
    situations: cours.etapes.map(([titre, ...choix], n) => {
      const [pointsMax, ...suites] = bareme[n];
      return {
        titre, consigne: consignes[n], pointsMax,
        actions: choix.map(([libelle, feedback], k) => ({
          libelle, feedback, points: suites[k][0],
          transitionType: suites[k][1] ? 'SITUATION' : 'FIN', situationCibleOrdre: suites[k][1],
        })),
      };
    }),
  };
}
