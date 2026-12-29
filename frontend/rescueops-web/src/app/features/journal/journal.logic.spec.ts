import { EntreeJournal } from './journal.api';
import { court, libelleSource, resume } from './journal.logic';

function entree(eventType: string, cles: EntreeJournal['cles'], payload: Record<string, unknown> = {}): EntreeJournal {
  return { eventId: 'e', eventType, libelle: eventType, source: 'ms-intervention', occurredAt: '2026-12-28T10:00:00Z', cles, payload };
}

describe('Journal : affichage des événements', () => {
  it('raccourcit les identifiants comme les autres écrans', () => {
    expect(court('MSN', 'c2067c20-b8a6-4de2-843d-7780ff1d9a88')).toBe('MSN-C206');
    expect(court('TRF', undefined)).toBeNull();
  });

  it('résume un changement de statut et ses références', () => {
    const e = entree('mission.statut', { missionId: 'c2067c20-b8a6' }, { ancienStatut: 'EN_ROUTE', nouveauStatut: 'SUR_PLACE' });
    expect(resume(e)).toBe('EN_ROUTE → SUR_PLACE · MSN-C206');
  });

  it('traduit le service émetteur en module métier', () => {
    expect(libelleSource('ms-hospital')).toBe('Hôpitaux');
    expect(libelleSource('autre')).toBe('autre');
  });
});
