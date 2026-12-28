// Proxy de développement : l'application appelle /api/** (même origine, pas de CORS),
// et ng serve relaie vers la Gateway. Le port est lu dans le .env racine (GATEWAY_HOST_PORT),
// 8080 par défaut : chaque membre de l'équipe garde le même code, seul son .env change.
// /geo/reverse est relayé vers Geoapify avec la clé GEOAPIFY_API_KEY du .env (jamais dans le code),
// comme le fait Nginx dans Docker.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const envFile = fileURLToPath(new URL('../../.env', import.meta.url));
const lignes = existsSync(envFile) ? readFileSync(envFile, 'utf8').split(/\r?\n/) : [];
const lire = (nom) => {
  const ligne = lignes.find((l) => l.startsWith(nom + '='));
  return ligne ? ligne.slice(nom.length + 1).trim() : '';
};

const port = lire('GATEWAY_HOST_PORT') || '8080';
const cleGeoapify = encodeURIComponent(lire('GEOAPIFY_API_KEY'));

export default {
  '/api': { target: `http://localhost:${port}`, changeOrigin: true, secure: false },
  '/geo/reverse': {
    target: 'https://api.geoapify.com',
    changeOrigin: true,
    secure: true,
    pathRewrite: { '^/geo/reverse\\?': `/v1/geocode/reverse?apiKey=${cleGeoapify}&` },
  },
};
