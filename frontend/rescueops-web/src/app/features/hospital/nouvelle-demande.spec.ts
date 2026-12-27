import { Mission } from '../../core/api/intervention.models';
import { libelleMission, missionsOuvertes } from './nouvelle-demande';

function mission(id: string, statut: Mission['statut'], creeLe: string, affectationId: string | null = null): Mission {
  return {
    id, commentaire: 'Test', statut, creeLe, creePar: null, affectationId, incidentId: null, ambulanceId: null,
    ambulancierKeycloakId: null, transfertId: null, serviceHospitalierId: null, destinationConfirmeeLe: null,
  };
}

describe('Nouvelle demande : choix de la mission', () => {
  it('ne propose pas les missions terminées et met les plus récentes en premier', () => {
    const resultat = missionsOuvertes([
      mission('a', 'ACCEPTEE', '2026-12-27T10:00:00Z'),
      mission('b', 'TERMINEE', '2026-12-27T12:00:00Z'),
      mission('c', 'SUR_PLACE', '2026-12-27T11:00:00Z'),
    ]);
    expect(resultat.map((m) => m.id)).toEqual(['c', 'a']);
  });

  it('indique si la mission vient du Dispatch', () => {
    const m = mission('47f85d68-905e-41ef-b3ab-435bad834f91', 'ACCEPTEE', '2026-12-27T10:00:00Z', 'aff-1');
    expect(libelleMission(m)).toBe('MSN-47F8 · acceptée · issue du Dispatch');
  });
});
