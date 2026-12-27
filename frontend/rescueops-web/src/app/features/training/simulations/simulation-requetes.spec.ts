import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { Confirm } from '../../../core/ui/confirm';
import { EcritureSimulation, LectureSimulation, messageSimulation } from './simulation-requetes';

const erreur = (status: number, error: unknown = null) => new HttpErrorResponse({ status, error });

describe('simulation-requetes', () => {
  let confirm: { demander: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    confirm = { demander: vi.fn(() => of('')) };
    TestBed.configureTestingModule({ providers: [{ provide: Confirm, useValue: confirm }] });
  });

  const ecriture = () => TestBed.runInInjectionContext(() => new EcritureSimulation());
  const lecture = <T>() => TestBed.runInInjectionContext(() => new LectureSimulation<T>());

  it('traduit les statuts API sans exposer de corps technique, et reprend le détail métier 422', () => {
    expect(messageSimulation(erreur(0))).toContain('Connexion interrompue');
    expect(messageSimulation(erreur(401))).toContain('session a expiré');
    expect(messageSimulation(erreur(403))).toContain('n’a pas accès');
    expect(messageSimulation(erreur(404))).toContain('plus accessible');
    expect(messageSimulation(erreur(409, { detail: 'secret' }))).toContain('Conflit');
    expect(messageSimulation(erreur(422, { code: 'INSCRIPTION_REQUISE', detail: 'L’apprenant doit être inscrit.' })))
      .toBe('L’apprenant doit être inscrit.');
    expect(messageSimulation(erreur(500, { detail: 'stack' }))).toContain('momentanément indisponible');
    expect(messageSimulation(new Error('x'))).toContain('Réponse inattendue');
  });

  it('ignore une lecture plus ancienne quand une nouvelle sélection a été lancée', () => {
    const l = lecture<string>();
    const ancienne = new Subject<string>();
    l.charger(ancienne);
    expect(l.attente()).toBe(true);
    l.charger(of('récente'));
    ancienne.next('ancienne');
    expect(l.valeur()).toBe('récente');
    expect(l.attente()).toBe(false);
  });

  it('verrouille l’écriture dès le premier clic et n’envoie qu’une requête', () => {
    const e = ecriture();
    const reponse = new Subject<{ ok: boolean }>();
    const envoyer = vi.fn(() => reponse);
    const succes = vi.fn();
    const operation = { envoyer, valide: (r: { ok: boolean }) => r.ok, succes };
    e.lancer(operation);
    e.lancer(operation);
    expect(envoyer).toHaveBeenCalledTimes(1);
    expect(e.attente()).toBe(true);
    reponse.next({ ok: true });
    expect(succes).toHaveBeenCalledTimes(1);
    expect(e.attente()).toBe(false);
    expect(e.actualiserALaFermeture).toBe(true);
  });

  it('n’envoie rien si la confirmation est annulée', () => {
    confirm.demander.mockReturnValue(of(null));
    const e = ecriture();
    const envoyer = vi.fn(() => of({}));
    e.lancer({ confirmation: { titre: 'T', texte: 'X', action: 'OK' }, envoyer, valide: () => true, succes: vi.fn() });
    expect(envoyer).not.toHaveBeenCalled();
    expect(e.attente()).toBe(false);
  });

  it('bloque toute nouvelle écriture après un 409, une étape invalide ou une réponse incertaine', () => {
    for (const echec of [erreur(409, { code: 'REPONSE_DEJA_SOUMISE' }), erreur(422, { code: 'ETAPE_INVALIDE' }), erreur(503), erreur(0)]) {
      const e = ecriture();
      const envoyer = vi.fn(() => throwError(() => echec));
      e.lancer({ envoyer, valide: () => true, succes: vi.fn() });
      expect(e.verificationRequise()).toBe(true);
      e.lancer({ envoyer, valide: () => true, succes: vi.fn() });
      expect(envoyer).toHaveBeenCalledTimes(1);
    }
  });

  it('laisse corriger après une erreur métier 422 ou 403, sans retry automatique', () => {
    const e = ecriture();
    const envoyer = vi.fn(() => throwError(() => erreur(422, { code: 'POINTS_ACTION_INCOHERENTS', detail: 'Points incohérents.' })));
    e.lancer({ envoyer, valide: () => true, succes: vi.fn() });
    expect(envoyer).toHaveBeenCalledTimes(1);
    expect(e.verificationRequise()).toBe(false);
    expect(e.attente()).toBe(false);
    expect(e.erreur()).toBe('Points incohérents.');
  });

  it('bloque si la réponse reçue ne confirme pas l’enregistrement ou si la vérification préalable échoue', () => {
    const e = ecriture();
    e.lancer({ envoyer: () => of({ ok: false }), valide: r => r.ok, succes: vi.fn() });
    expect(e.verificationRequise()).toBe(true);

    const f = ecriture();
    const envoyer = vi.fn(() => of({}));
    f.lancer({ verifierAvant: () => of(false), envoyer, valide: () => true, succes: vi.fn() });
    expect(envoyer).not.toHaveBeenCalled();
    expect(f.erreur()).toContain('Le scénario a changé');
  });
});
