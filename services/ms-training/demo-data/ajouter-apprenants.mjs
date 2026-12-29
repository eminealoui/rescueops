// Ajoute à un Keycloak local déjà installé les apprenants de realm-rescueops.json qui lui manquent.
// Usage : node ajouter-apprenants.mjs --confirmer
// Un compte existant n'est ni modifié ni supprimé. Inutile sur un Keycloak neuf, qui importe déjà le fichier.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const position = args.indexOf('--keycloak');
const keycloak = new URL(position >= 0 ? args[position + 1] : 'http://localhost:8180');
if (!['localhost', '127.0.0.1', '[::1]'].includes(keycloak.hostname)) arreter(`${keycloak.origin} n'est pas une adresse locale.`);
if (!args.includes('--confirmer')) arreter(`Ce script ajoute des comptes de test dans ${keycloak.origin}. Relancez avec --confirmer si c'est bien voulu.`);

const chemin = (relatif) => fileURLToPath(new URL(relatif, import.meta.url));
const royaume = JSON.parse(readFileSync(chemin('../../../infrastructure/keycloak/realm-rescueops.json'), 'utf8'));
const users = royaume.users.filter((u) => u.realmRoles?.includes('APPRENANT'));

if (!existsSync(chemin('../../../.env'))) arreter('Fichier .env absent à la racine du projet.');
const env = Object.fromEntries(readFileSync(chemin('../../../.env'), 'utf8').split(/\r?\n/)
  .filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]));

const connexion = await fetch(new URL('/realms/master/protocol/openid-connect/token', keycloak), {
  method: 'POST',
  body: new URLSearchParams({
    grant_type: 'password', client_id: 'admin-cli', username: env.KEYCLOAK_ADMIN, password: env.KEYCLOAK_ADMIN_PASSWORD,
  }),
});
if (!connexion.ok) arreter(`Connexion administrateur refusée (HTTP ${connexion.status}) : vérifiez KEYCLOAK_ADMIN et son mot de passe dans .env.`);

const reponse = await fetch(new URL('/admin/realms/rescueops/partialImport', keycloak), {
  method: 'POST',
  headers: { Authorization: `Bearer ${(await connexion.json()).access_token}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ ifResourceExists: 'SKIP', users }),
});
if (!reponse.ok) arreter(`Ajout refusé par Keycloak (HTTP ${reponse.status}).`);
const bilan = await reponse.json();
console.log(`${bilan.added} compte(s) ajouté(s), ${bilan.skipped} déjà présent(s) et laissé(s) tel(s) quel(s).`);

function arreter(message) {
  console.error(message);
  process.exit(1);
}
