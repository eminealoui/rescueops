import { HttpErrorResponse } from '@angular/common/http';
import { ValidatorFn } from '@angular/forms';

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Numéro imprimé sur le certificat, par exemple CERT-2026-00042. */
export const NUMERO_CERTIFICAT = /^\s*CERT-\d{4}-\d{5,18}\s*$/i;

export function aujourdHuiUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Affiche une LocalDate du backend sans la convertir en instant dans le fuseau local. */
export function formaterDateCivile(jour: string): string {
  const correspondance = /^(\d{4})-(\d{2})-(\d{2})$/.exec(jour);
  return correspondance ? `${correspondance[3]}/${correspondance[2]}/${correspondance[1]}` : jour;
}

/** La borne est inclusive en UTC. Le serveur décide de la validité d'une certification émise. */
export const expirationValide: ValidatorFn = control => {
  const jour: string = control.value;
  if (!jour) return null;
  const date = new Date(jour + 'T00:00:00Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(jour) || !Number.isFinite(date.getTime())
      || date.toISOString().slice(0, 10) !== jour) return { date: true };
  return jour < aujourdHuiUtc() ? { passee: true } : null;
};

export function erreurCertification(erreur: unknown): string {
  if (!(erreur instanceof HttpErrorResponse)) return 'Les données reçues ne correspondent pas à la demande.';
  switch (erreur.status) {
    case 0: return 'Connexion interrompue. Vérifiez votre connexion.';
    case 401: return 'Votre session a expiré. Reconnectez-vous.';
    case 403: return 'Votre compte ne permet pas cette opération.';
    case 404: return 'Cette formation ou cette évaluation est introuvable.';
    case 409: return 'Une certification encore valide existe déjà pour ce titulaire et cette évaluation.';
    case 400:
    case 422: {
      const detail: unknown = erreur.error?.detail;
      return typeof detail === 'string' && detail.trim() ? detail : 'Vérifiez les informations saisies.';
    }
    default: return 'Le service des certifications est momentanément indisponible.';
  }
}
