import { dateLocaleVersInstant, instantVersDateLocale } from './local-date-time';

describe('dateLocaleVersInstant', () => {
  it('convertit l’heure saisie dans le fuseau local en Instant ISO UTC', () => {
    const local = '2026-12-10T09:30';
    const attendu = new Date(2026, 11, 10, 9, 30).toISOString();
    expect(dateLocaleVersInstant(local)).toBe(attendu);
    expect(dateLocaleVersInstant(local)).toMatch(/Z$/);
  });

  it('refuse une date impossible et les champs avec fuseau déjà intégré', () => {
    expect(dateLocaleVersInstant('2026-02-30T09:30')).toBeNull();
    expect(dateLocaleVersInstant('2026-12-10T09:30Z')).toBeNull();
    expect(dateLocaleVersInstant('')).toBeNull();
  });

  it('reconvertit un instant en valeur de saisie sans décalage', () => {
    const instant = dateLocaleVersInstant('2099-07-10T09:30');
    expect(instantVersDateLocale(instant)).toBe('2099-07-10T09:30');
    expect(instantVersDateLocale(null)).toBe('');
    expect(instantVersDateLocale('invalide')).toBe('');
  });
});
