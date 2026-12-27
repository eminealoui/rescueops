import { HttpErrorResponse } from '@angular/common/http';

/** Convertit les erreurs REST en textes lisibles sans exposer de trace serveur ni de données techniques. */
export function quizErrorMessage(error: unknown, fallback: string): string {
  if (!(error instanceof HttpErrorResponse)) return fallback;
  if (error.status === 0) return 'Le service est momentanément injoignable. Vérifiez votre connexion avant de continuer.';
  if (error.status >= 500) return 'Le service a rencontré une erreur. Réessayez plus tard.';

  const body: unknown = error.error;
  const detail = typeof body === 'object' && body !== null && 'detail' in body
    ? (body as { detail?: unknown }).detail
    : null;
  if (typeof detail === 'string' && detail.trim()) return detail;

  switch (error.status) {
    case 400: return 'Les données envoyées ne respectent pas les règles du QCM.';
    case 401: return 'Votre session a expiré. Reconnectez-vous pour poursuivre.';
    case 403: return 'Votre rôle ou votre accès à cette formation ne permet pas cette action.';
    case 404: return 'Cette formation ou cette évaluation n’est plus disponible.';
    case 409: return 'Cette action entre en conflit avec une opération récente. Actualisez les données.';
    case 422: return 'Les conditions métier ne sont pas réunies pour cette action.';
    default: return fallback;
  }
}

/** Une coupure ou une erreur serveur après POST ne permet pas de savoir si le serveur a enregistré la tentative. */
export function quizPostResultUncertain(error: unknown): boolean {
  return error instanceof HttpErrorResponse && (error.status === 0 || error.status >= 500);
}
