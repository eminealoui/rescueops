import { HttpErrorResponse } from '@angular/common/http';
import { quizErrorMessage, quizPostResultUncertain } from './quiz-errors';

describe('Erreurs des QCM', () => {
  it.each([
    [400, 'Les données envoyées ne respectent pas les règles du QCM.'],
    [401, 'Votre session a expiré. Reconnectez-vous pour poursuivre.'],
    [403, 'Votre rôle ou votre accès à cette formation ne permet pas cette action.'],
    [404, 'Cette formation ou cette évaluation n’est plus disponible.'],
    [409, 'Cette action entre en conflit avec une opération récente. Actualisez les données.'],
    [422, 'Les conditions métier ne sont pas réunies pour cette action.'],
  ])('traduit HTTP %i sans exposer de trace serveur', (status, expected) => {
    const message = quizErrorMessage(new HttpErrorResponse({ status, error: { exception: 'java.lang.IllegalStateException' } }), 'Erreur générique.');
    expect(message).toBe(expected);
    expect(message).not.toContain('java.lang');
  });

  it('préfère le détail métier du backend et réserve les erreurs réseau/serveur au parcours incertain', () => {
    expect(quizErrorMessage(new HttpErrorResponse({ status: 422, error: { detail: 'Inscription requise.' } }), 'Fallback.')).toBe('Inscription requise.');
    expect(quizErrorMessage(new HttpErrorResponse({ status: 0 }), 'Fallback.')).toContain('injoignable');
    expect(quizErrorMessage(new HttpErrorResponse({ status: 503, error: { detail: 'stack trace' } }), 'Fallback.')).toContain('erreur');
    expect(quizPostResultUncertain(new HttpErrorResponse({ status: 0 }))).toBe(true);
    expect(quizPostResultUncertain(new HttpErrorResponse({ status: 503 }))).toBe(true);
    expect(quizPostResultUncertain(new HttpErrorResponse({ status: 422 }))).toBe(false);
  });
});
