import { enRetard, options, tonStatut, versChampDate, versIso } from './ressources.logic';

describe('logique des ressources', () => {
  it('chaque statut a sa couleur', () => {
    expect(tonStatut('DISPONIBLE')).toBe('ok');
    expect(tonStatut('RESERVEE')).toBe('warn');
    expect(tonStatut('EN_MAINTENANCE')).toBe('danger');
    expect(tonStatut('ANNULEE')).toBe('neutre');
  });

  it('un champ date fait l\'aller-retour sans décalage horaire', () => {
    const d = new Date('2027-01-01T10:30:00Z');
    expect(versIso(versChampDate(d))).toBe(d.toISOString());
  });

  it('une date vide ou invalide donne null', () => {
    expect(versIso('')).toBeNull();
    expect(versIso('demain')).toBeNull();
  });

  it('seule une maintenance planifiée peut être en retard', () => {
    const t = Date.parse('2027-01-02T00:00:00Z');
    expect(enRetard({ statut: 'PLANIFIEE', datePrevue: '2027-01-01T00:00:00Z' }, t)).toBe(true);
    expect(enRetard({ statut: 'PLANIFIEE', datePrevue: '2027-01-03T00:00:00Z' }, t)).toBe(false);
    expect(enRetard({ statut: 'TERMINEE', datePrevue: '2027-01-01T00:00:00Z' }, t)).toBe(false);
  });

  it('les options suivent l\'ordre des libellés', () => {
    expect(options({ A: 'Alpha', B: 'Bravo' })).toEqual([{ valeur: 'A', libelle: 'Alpha' }, { valeur: 'B', libelle: 'Bravo' }]);
  });
});
