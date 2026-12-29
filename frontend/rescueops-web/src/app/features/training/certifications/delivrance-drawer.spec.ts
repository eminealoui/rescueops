import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpContext, HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { EMPTY, of, Subject, throwError } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { ERREUR_GEREE } from '../../../core/http/error.interceptor';
import { Confirm } from '../../../core/ui/confirm';
import { ToastService } from '../../../core/ui/toast.service';
import { CertificationApi } from '../api/certification.api';
import { EvaluationApi } from '../api/evaluation.api';
import { CertificationResponse, EvaluationResponse, EvaluationResultatResponse, FormationResponse, TrainingPageResponse } from '../data/training.models';
import { aujourdHuiUtc } from './certification-validation';
import { DelivranceDrawer } from './delivrance-drawer';

const formation: FormationResponse = {
  id: 'formation-1', titre: 'Secourisme', statut: 'PUBLIEE', creeLe: '2026-11-09T10:00:00Z',
  prerequis: 'Aucun', scenarioSimulation: null, niveauSimulation: null,
};
const evaluation: EvaluationResponse = {
  id: 'qcm-1', formationId: formation.id, scoreMinimal: 75, creeLe: '2026-11-09T10:00:00Z',
  questions: [{ id: 'question-1', enonce: 'Première question', ordre: 1, options: [] }],
};
const autreEvaluation = { ...evaluation, id: 'qcm-2' };
const reussite: EvaluationResultatResponse = {
  id: 'reussite', evaluationId: evaluation.id, apprenantUserId: '70dce606-aaad-4e0f-9226-04d89790be8a',
  scoreSur100: 87.5, reussie: true, soumiseLe: '2026-11-10T17:00:00Z', apprenantDisplayName: 'Amina Diallo',
};
const echec = { ...reussite, id: 'echec', reussie: false, scoreSur100: 100 };
const demande = { evaluationId: evaluation.id, titulaireUserId: reussite.apprenantUserId, valideJusquAu: '2099-02-12' };
const certificat: CertificationResponse = {
  ...demande, id: 'certification-1', formationId: formation.id, dateDelivrance: '2026-12-01T10:00:00Z', valide: true,
};
function page(content: EvaluationResultatResponse[], numero = 0, total = content.length): TrainingPageResponse<EvaluationResultatResponse> {
  return { content, page: numero, size: 10, totalElements: total, totalPages: Math.ceil(total / 10),
    first: numero === 0, last: numero + 1 >= Math.ceil(total / 10) };
}
const erreur = (status: number, detail = 'trace interne') => throwError(() => new HttpErrorResponse({ status, error: { detail } }));

function verifierErreurLocale(appel: ReturnType<typeof vi.fn>, index = -1): void {
  const args = appel.mock.calls.at(index) as unknown[] | undefined;
  const contexte = args?.at(-1) as HttpContext | undefined;
  expect(contexte?.get(ERREUR_GEREE)).toBe(true);
}

describe('DelivranceDrawer', () => {
  let roles: string[];
  let evaluations: Record<'pourFormation' | 'resultats', ReturnType<typeof vi.fn>>;
  let delivrer: ReturnType<typeof vi.fn>;
  let demander: ReturnType<typeof vi.fn>;
  let ok: ReturnType<typeof vi.fn>;
  let ref: { close: ReturnType<typeof vi.fn>; disableClose: boolean };
  let fixture: ComponentFixture<DelivranceDrawer>;
  let el: HTMLElement;

  beforeEach(() => {
    roles = ['FORMATEUR'];
    evaluations = {
      pourFormation: vi.fn(() => of([evaluation, autreEvaluation])),
      resultats: vi.fn(() => of(page([echec, reussite]))),
    };
    delivrer = vi.fn(() => of(certificat));
    demander = vi.fn(() => of(''));
    ok = vi.fn();
    ref = { close: vi.fn(), disableClose: false };
    TestBed.configureTestingModule({
      imports: [DelivranceDrawer],
      providers: [
        { provide: DIALOG_DATA, useValue: formation },
        { provide: DialogRef, useValue: ref },
        { provide: AuthService, useValue: { hasRole: (role: string) => roles.includes(role) } },
        { provide: EvaluationApi, useValue: evaluations },
        { provide: CertificationApi, useValue: { delivrer } },
        { provide: Confirm, useValue: { demander } },
        { provide: ToastService, useValue: { ok } },
      ],
    });
  });

  async function stabiliser() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function creer() {
    fixture = TestBed.createComponent(DelivranceDrawer);
    el = fixture.nativeElement;
    await stabiliser();
  }

  const bouton = (libelle: string) => Array.from(el.querySelectorAll('button')).find(b => b.textContent?.trim() === libelle);
  const envoyer = () => el.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  function selectionner(id = 'reussite') {
    el.querySelector<HTMLInputElement>('input[value="' + id + '"]')!.click();
    fixture.detectChanges();
  }

  function saisirDate(valeur: string) {
    const champ = el.querySelector<HTMLInputElement>('#delivrance-expiration')!;
    champ.value = valeur;
    champ.dispatchEvent(new Event('input'));
    champ.dispatchEvent(new Event('blur'));
    fixture.detectChanges();
  }

  function remplir() {
    selectionner();
    saisirDate(demande.valideJusquAu);
  }

  function choisirQcm(id: string) {
    const select = el.querySelector<HTMLSelectElement>('#delivrance-qcm')!;
    select.value = id;
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  }

  it('charge les tentatives du QCM, exige une réussite serveur et ne permet pas de saisir un titulaire libre', async () => {
    await creer();
    expect(evaluations.pourFormation).toHaveBeenCalledWith(formation.id, expect.any(HttpContext));
    expect(evaluations.resultats).toHaveBeenCalledWith(evaluation.id, 0, 10, expect.any(HttpContext));
    verifierErreurLocale(evaluations.pourFormation);
    verifierErreurLocale(evaluations.resultats);
    expect(el.querySelector('input[type="text"]')).toBeNull();
    expect(el.querySelector('input:checked')).toBeNull();
    expect(el.querySelector<HTMLInputElement>('input[value="echec"]')!.disabled).toBe(true);
    selectionner('echec');
    expect(envoyer().disabled).toBe(true);
    expect(el.querySelector('[type="date"]')).toBeNull();
    selectionner();
    expect(envoyer().disabled).toBe(true);
    saisirDate('2020-01-01');
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('date valide');
    expect(envoyer().disabled).toBe(true);
    saisirDate(aujourdHuiUtc());
    expect(envoyer().disabled).toBe(false);
    expect(delivrer).not.toHaveBeenCalled();
  });

  it('ADMIN : confirme, envoie exactement les trois champs et actualise après succès', async () => {
    roles = ['ADMIN'];
    await creer();
    remplir();
    envoyer().click();
    await stabiliser();
    expect(demander).toHaveBeenCalledWith(expect.objectContaining({ texte: expect.stringContaining('12/02/2099') }));
    expect(delivrer).toHaveBeenCalledExactlyOnceWith(demande, expect.any(HttpContext));
    verifierErreurLocale(delivrer);
    expect(ok).toHaveBeenCalledWith('Certification délivrée.');
    expect(fixture.componentInstance.actualiserALaFermeture).toBe(true);
    expect(ref.close).toHaveBeenCalledTimes(1);
  });

  it('annuler la confirmation conserve le choix, sans écriture ni actualisation', async () => {
    demander.mockReturnValue(of(null));
    await creer();
    remplir();
    envoyer().click();
    await stabiliser();
    expect(delivrer).not.toHaveBeenCalled();
    expect(fixture.componentInstance.actualiserALaFermeture).toBe(false);
    expect(envoyer().disabled).toBe(false);
    expect(ref.close).not.toHaveBeenCalled();
  });

  it('verrouille la confirmation et le POST dès le premier clic, y compris une soumission au clavier', async () => {
    const choix = new Subject<string>();
    const envoi = new Subject<CertificationResponse>();
    demander.mockReturnValue(choix);
    delivrer.mockReturnValue(envoi);
    await creer();
    remplir();
    envoyer().click();
    envoyer().click();
    expect(demander).toHaveBeenCalledTimes(1);
    expect(delivrer).not.toHaveBeenCalled();
    choix.next('');
    fixture.detectChanges();
    expect(ref.disableClose).toBe(true);
    expect(envoyer().disabled).toBe(true);
    expect(el.querySelector('fieldset')?.disabled).toBe(true);
    el.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    expect(delivrer).toHaveBeenCalledExactlyOnceWith(demande, expect.any(HttpContext));
    verifierErreurLocale(delivrer);
    envoi.next(certificat);
    envoi.complete();
    await stabiliser();
    expect(ref.disableClose).toBe(false);
    expect(ok).toHaveBeenCalledTimes(1);
  });

  it('oublie le titulaire et la date au changement de page et de QCM', async () => {
    evaluations.resultats.mockReturnValueOnce(of(page([reussite], 0, 11)))
      .mockReturnValueOnce(of(page([reussite], 1, 11)))
      .mockReturnValueOnce(of(page([{ ...reussite, evaluationId: autreEvaluation.id }])));
    await creer();
    remplir();
    bouton('Page suivante')!.click();
    await stabiliser();
    expect(evaluations.resultats).toHaveBeenLastCalledWith(evaluation.id, 1, 10, expect.any(HttpContext));
    expect(el.querySelector('input:checked')).toBeNull();
    expect(envoyer().disabled).toBe(true);
    remplir();
    choisirQcm(autreEvaluation.id);
    await stabiliser();
    expect(evaluations.resultats).toHaveBeenLastCalledWith(autreEvaluation.id, 0, 10, expect.any(HttpContext));
    expect(el.querySelector('input:checked')).toBeNull();
    expect(el.querySelector('input[type="date"]')).toBeNull();
    expect(envoyer().disabled).toBe(true);
  });

  it('ne propose aucune création sans évaluation ou après un échec de lecture', async () => {
    evaluations.pourFormation.mockReturnValueOnce(erreur(403)).mockReturnValueOnce(of([]));
    await creer();
    expect(el.textContent).toContain('ne permet pas');
    expect(el.textContent).not.toContain('trace interne');
    bouton('Réessayer')!.click();
    await stabiliser();
    expect(el.textContent).toContain('Aucune évaluation');
    expect(evaluations.resultats).not.toHaveBeenCalled();
    expect(envoyer()).toBeNull();
  });

  it('refuse un résultat étranger et permet de relire la page sans fuite d’identité', async () => {
    evaluations.resultats.mockReturnValueOnce(of(page([{ ...reussite, evaluationId: autreEvaluation.id }])))
      .mockReturnValueOnce(of(page([])));
    await creer();
    expect(el.textContent).toContain('ne correspondent pas');
    expect(el.textContent).not.toContain(reussite.apprenantUserId);
    expect(envoyer().disabled).toBe(true);
    bouton('Réessayer')!.click();
    await stabiliser();
    expect(el.textContent).toContain('Aucune tentative');
  });

  it('ne propose pas de titulaire dont l’identifiant est incompatible avec le DTO de création', async () => {
    evaluations.resultats.mockReturnValueOnce(of(page([{ ...reussite, apprenantUserId: 'invalide' }])));
    await creer();
    expect(el.textContent).toContain('ne peut pas recevoir de certification');
    expect(el.querySelector<HTMLInputElement>('input[type="radio"]')?.disabled).toBe(true);
    expect(envoyer().disabled).toBe(true);
  });

  it('laisse corriger la date après un refus 422, sans réessayer automatiquement', async () => {
    delivrer.mockReturnValueOnce(erreur(422, 'Date refusée par le serveur.'));
    await creer();
    remplir();
    envoyer().click();
    await stabiliser();
    expect(el.textContent).toContain('Date refusée par le serveur.');
    expect(delivrer).toHaveBeenCalledTimes(1);
    expect(envoyer().disabled).toBe(false);
    expect(ok).not.toHaveBeenCalled();
    expect(ref.close).not.toHaveBeenCalled();
  });

  it('traite le doublon 409 comme une invitation à consulter les certificats de la formation', async () => {
    delivrer.mockReturnValue(erreur(409));
    await creer();
    remplir();
    envoyer().click();
    await stabiliser();
    expect(el.textContent).toContain('certification encore valide existe déjà');
    expect(envoyer()).toBeNull();
    bouton('Consulter les certifications')!.click();
    expect(ref.close).toHaveBeenCalledTimes(1);
    expect(fixture.componentInstance.actualiserALaFermeture).toBe(true);
    expect(delivrer).toHaveBeenCalledTimes(1);
  });

  it.each([0, 408, 503])('bloque toute relance si la délivrance est incertaine (HTTP %i)', async status => {
    delivrer.mockReturnValue(erreur(status));
    await creer();
    remplir();
    envoyer().click();
    await stabiliser();
    expect(el.textContent).toContain('n’a pas pu être confirmée');
    expect(el.textContent).not.toContain('trace interne');
    expect(envoyer()).toBeNull();
    el.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(delivrer).toHaveBeenCalledTimes(1);
    expect(ok).not.toHaveBeenCalled();
    expect(ref.disableClose).toBe(false);
    expect(fixture.componentInstance.actualiserALaFermeture).toBe(true);
  });

  it('ne confirme pas une réponse incohérente avec le titulaire choisi', async () => {
    delivrer.mockReturnValue(of({ ...certificat, titulaireUserId: 'autre' }));
    await creer();
    remplir();
    envoyer().click();
    await stabiliser();
    expect(ok).not.toHaveBeenCalled();
    expect(el.textContent).toContain('n’a pas pu être confirmée');
    expect(envoyer()).toBeNull();
  });

  it('ne confirme pas un POST terminé sans corps', async () => {
    delivrer.mockReturnValue(EMPTY);
    await creer();
    remplir();
    envoyer().click();
    await stabiliser();
    expect(ok).not.toHaveBeenCalled();
    expect(el.textContent).toContain('n’a pas pu être confirmée');
  });

  it.each(['APPRENANT', 'GESTIONNAIRE_RESSOURCES'])('ne charge ni QCM ni résultats pour %s', async role => {
    roles = [role];
    await creer();
    expect(evaluations.pourFormation).not.toHaveBeenCalled();
    expect(evaluations.resultats).not.toHaveBeenCalled();
    expect(envoyer()).toBeNull();
    expect(delivrer).not.toHaveBeenCalled();
  });
});
