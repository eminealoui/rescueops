import { Role } from '../core/auth/roles';

export interface EntreeNav {
  label: string;
  path: string;
  /** Vide = tout utilisateur connecté. */
  roles: readonly Role[];
}

/**
 * Onglets de l'en-tête, filtrés selon les rôles. Chaque coéquipier remplace la ligne de SON module
 * (path « /modules/msX » → sa propre route) quand ses écrans sont prêts.
 */
export const NAVIGATION: readonly EntreeNav[] = [
  { label: 'Accueil', path: '/accueil', roles: [] },
  { label: 'Urgences', path: '/urgences', roles: ['CITOYEN', 'OPERATEUR', 'ADMIN'] },
  { label: 'Ressources', path: '/ressources', roles: ['GESTIONNAIRE_RESSOURCES', 'OPERATEUR', 'AMBULANCIER', 'ADMIN'] },
  { label: 'Dispatch', path: '/dispatch', roles: ['OPERATEUR', 'ADMIN'] },
  { label: 'Interventions', path: '/interventions', roles: ['OPERATEUR', 'AMBULANCIER', 'ADMIN'] },
  { label: 'Hôpitaux', path: '/hopitaux', roles: ['OPERATEUR', 'AMBULANCIER', 'COORDINATEUR_HOSPITALIER', 'ADMIN'] },
  { label: 'Formations', path: '/formations', roles: ['FORMATEUR', 'APPRENANT', 'ADMIN', 'GESTIONNAIRE_RESSOURCES'] },
  { label: 'Journal', path: '/journal', roles: ['OPERATEUR', 'COORDINATEUR_HOSPITALIER', 'ADMIN'] },
  { label: 'Administration', path: '/admin/utilisateurs', roles: ['ADMIN'] },
];
