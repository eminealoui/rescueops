import { lireEvenement, sourceDe } from '../src/journal/lecture-evenement';
import { rolesDe } from '../src/securite/jwt.guard';

describe('Lecture des événements RabbitMQ', () => {
  const maintenant = new Date('2026-12-28T10:00:00Z');

  it('lit une enveloppe RescueOpsEvent et extrait les identifiants utiles', () => {
    const e = lireEvenement(
      {
        eventId: 'e-1',
        eventType: 'transfert.confirme',
        version: 1,
        occurredAt: '2026-12-27T20:04:30Z',
        payload: { transfertId: 't-1', missionId: 'm-1', serviceId: 's-1', statut: 'CONFIRMEE' },
      },
      'transfert.confirme',
      maintenant,
    );
    expect(e).not.toBeNull();
    expect(e!.source).toBe('ms-hospital');
    expect(e!.cles).toEqual({ transfertId: 't-1', missionId: 'm-1' });
    expect(e!.occurredAt.toISOString()).toBe('2026-12-27T20:04:30.000Z');
  });

  it('accepte une date en secondes (Instant sérialisé en nombre) et une enveloppe sans date', () => {
    const avecSecondes = lireEvenement({ eventId: 'e-2', eventType: 'incident.priorise', occurredAt: 1798400000.5, payload: { incidentId: 'i-1' } }, 'incident.priorise', maintenant);
    expect(avecSecondes!.occurredAt.getTime()).toBe(1798400000500);
    const sansDate = lireEvenement({ eventId: 'e-3', payload: {} }, 'mission.statut', maintenant);
    expect(sansDate!.eventType).toBe('mission.statut');
    expect(sansDate!.occurredAt).toBe(maintenant);
  });

  it('reprend ressourceId comme ambulance et ignore les valeurs nulles', () => {
    const e = lireEvenement({ eventId: 'e-4', eventType: 'affectation.confirmee', payload: { incidentId: 'i-1', ressourceId: 'a-1', ambulancierKeycloakId: null, missionId: null } }, '', maintenant);
    expect(e!.cles).toEqual({ incidentId: 'i-1', ambulanceId: 'a-1' });
    expect(e!.source).toBe('ms-dispatch');
  });

  it('refuse un message qui n\'est pas un événement RescueOps', () => {
    expect(lireEvenement('texte', 'x', maintenant)).toBeNull();
    expect(lireEvenement({ payload: {} }, 'x.y', maintenant)).toBeNull();
  });

  it('déduit le service émetteur du type', () => {
    expect(sourceDe('mission.reaffectation.confirmee')).toBe('ms-intervention');
    expect(sourceDe('certification.maj')).toBe('ms-training');
    expect(sourceDe('inconnu.truc')).toBe('inconnue');
  });
});

describe('Rôles Keycloak', () => {
  it('lit realm_access.roles et ignore une claim absente', () => {
    expect(rolesDe({ realm_access: { roles: ['OPERATEUR', 'offline_access'] } })).toEqual(['OPERATEUR', 'offline_access']);
    expect(rolesDe({})).toEqual([]);
  });
});
