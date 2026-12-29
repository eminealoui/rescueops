import { HttpErrorResponse } from '@angular/common/http';
import { FormControl, Validators } from '@angular/forms';
import { aujourdHuiUtc, erreurCertification, expirationValide, formaterDateCivile } from './certification-validation';

describe('Validations des certifications', () => {
  afterEach(() => vi.useRealTimers());

  it('utilise la journée UTC et permet le jour même, y compris à la limite de minuit', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2028-03-01T00:59:59+01:00'));
    expect(aujourdHuiUtc()).toBe('2028-02-29');
    const date = new FormControl('2028-02-29', [Validators.required, expirationValide]);
    expect(date.valid).toBe(true);
    vi.advanceTimersByTime(1000);
    date.updateValueAndValidity();
    expect(date.hasError('passee')).toBe(true);
    date.setValue('2028-03-01');
    expect(date.valid).toBe(true);
  });

  it.each(['Pacific/Honolulu', 'Africa/Lagos', 'Pacific/Kiritimati'])(
    'conserve les dates civiles backend en fuseau %s', fuseau => {
      const env = (globalThis as unknown as {
        process: { env: Record<string, string | undefined> };
      }).process.env;
      const ancienFuseau = env['TZ'];
      try {
        env['TZ'] = fuseau;
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2028-02-29T23:30:00Z'));
        expect(aujourdHuiUtc()).toBe('2028-02-29');
        expect(formaterDateCivile('2028-02-29')).toBe('29/02/2028');
        expect(new FormControl('2028-02-29', [Validators.required, expirationValide]).valid).toBe(true);
      } finally {
        if (ancienFuseau === undefined) delete env['TZ'];
        else env['TZ'] = ancienFuseau;
      }
    },
  );

  it.each(['', '2099-02-29', '2099-13-01', '2099-04-31', '01/12/2099', '2099-01-01T00:00:00Z'])(
    'refuse une date absente ou invalide (%s)', valeur => {
      expect(new FormControl(valeur, [Validators.required, expirationValide]).invalid).toBe(true);
    },
  );

  it('conserve le détail métier et écarte les diagnostics techniques', () => {
    const erreur = (status: number, detail: string) => new HttpErrorResponse({ status, error: { detail } });
    expect(erreurCertification(erreur(422, 'Date invalide'))).toBe('Date invalide');
    expect(erreurCertification(erreur(400, 'Champ requis'))).toBe('Champ requis');
    for (const status of [0, 401, 403, 404, 409, 500, 503]) {
      expect(erreurCertification(erreur(status, 'stack interne'))).not.toContain('stack interne');
    }
  });
});
