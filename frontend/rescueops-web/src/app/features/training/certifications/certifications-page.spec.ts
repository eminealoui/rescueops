import { Dialog } from '@angular/cdk/dialog';
import { HttpContext, HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { ERREUR_GEREE } from '../../../core/http/error.interceptor';
import { Confirm } from '../../../core/ui/confirm';
import { ToastService } from '../../../core/ui/toast.service';
import { CertificationApi } from '../api/certification.api';
import { TrainingApi } from '../api/training.api';
import { CertificationResponse, FormationResponse, TrainingPageResponse } from '../data/training.models';
import { CertificationsPage } from './certifications-page';
import { DelivranceDrawer } from './delivrance-drawer';
import { Router } from '@angular/router';

const titulaire = 'c77a0090-ae07-4ff3-bdc4-b952ab798405';
const autre = '5680cde9-e7cc-49a6-b64e-38df77577b55';
const formation: FormationResponse = {
  id: 'formation-1', titre: 'Secourisme', creeLe: '2026-11-01T09:00:00Z', statut: 'PUBLIEE',
  prerequis: 'Initiation', scenarioSimulation: null, niveauSimulation: null,
};
const seconde = { ...formation, id: 'formation-2', titre: 'Logistique' };
const certificat: CertificationResponse = {
  id: 'certificat-1', formationId: formation.id, evaluationId: 'evaluation-1', titulaireUserId: titulaire,
  dateDelivrance: '2026-11-09T12:00:00Z', valideJusquAu: '2027-11-09', valide: true,
  titulaireDisplayName: 'Amina Diallo', numero: 'CERT-2026-00001', formationTitre: 'Secourisme',
};
const verification = {
  titulaire: 'Amina Diallo', formation: 'Secourisme', dateDelivrance: certificat.dateDelivrance,
  valideJusquAu: certificat.valideJusquAu, valide: true, revoquee: false, numero: 'CERT-2026-00001',
};
const page = <T>(content: T[], numero = 0, total = content.length): TrainingPageResponse<T> => ({
  content, page: numero, size: 12, totalElements: total, totalPages: Math.ceil(total / 12),
  first: numero === 0, last: numero + 1 >= Math.ceil(total / 12),
});
const echec = (status: number) => throwError(() => new HttpErrorResponse({ status, error: { detail: 'stack interne' } }));

function verifierErreurLocale(appel: ReturnType<typeof vi.fn>, index = -1): void {
  const args = appel.mock.calls.at(index) as unknown[] | undefined;
  const contexte = args?.at(-1) as HttpContext | undefined;
  expect(contexte?.get(ERREUR_GEREE)).toBe(true);
}

describe('CertificationsPage', () => {
  let roles: string[];
  let training: Record<'formationsGestion' | 'formationsPubliees', ReturnType<typeof vi.fn>>;
  let api: Record<keyof CertificationApi, ReturnType<typeof vi.fn>>;
  let ouvrir: ReturnType<typeof vi.fn>;
  let demander: ReturnType<typeof vi.fn>;
  let toast: Record<'ok' | 'danger', ReturnType<typeof vi.fn>>;
  let fixture: ComponentFixture<CertificationsPage>;
  let el: HTMLElement;

  beforeEach(() => {
    roles = ['FORMATEUR'];
    training = {
      formationsGestion: vi.fn(() => of(page([formation, seconde]))),
      formationsPubliees: vi.fn(() => of([formation, seconde])),
    };
    api = {
      pourFormation: vi.fn(() => of(page([certificat]))),
      mesCertifications: vi.fn(() => of(page([certificat]))),
      certificationsValides: vi.fn(() => of([certificat])),
      delivrer: vi.fn(),
      revoquer: vi.fn(() => of({ ...certificat, valide: false, revoqueeLe: '2026-12-01T09:00:00Z' })),
      verifierNumero: vi.fn(() => of(verification)),
      telechargerPdf: vi.fn(() => of(new Blob(['%PDF-1.7'], { type: 'application/pdf' }))),
      verifier: vi.fn(),
    };
    ouvrir = vi.fn(() => ({ closed: of(undefined) }));
    demander = vi.fn(() => of('Fraude constatée'));
    toast = { ok: vi.fn(), danger: vi.fn() };
    TestBed.configureTestingModule({
      imports: [CertificationsPage],
      providers: [
        { provide: AuthService, useValue: { hasRole: (role: string) => roles.includes(role), hasAnyRole: (liste: string[]) => liste.some(role => roles.includes(role)), utilisateur: () => ({ sub: titulaire }), reconnecter: vi.fn() } },
        { provide: TrainingApi, useValue: training },
        { provide: CertificationApi, useValue: api },
        { provide: Router, useValue: { url: '/formations/certifications' } },
        { provide: Dialog, useValue: { open: ouvrir } },
        { provide: Confirm, useValue: { demander } },
        { provide: ToastService, useValue: toast },
      ],
    });
  });

  function creer() {
    fixture = TestBed.createComponent(CertificationsPage);
    el = fixture.nativeElement;
    fixture.detectChanges();
  }

  async function stabiliser() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function bouton(titre: string, zone = el) {
    return Array.from(zone.querySelectorAll('button')).find(b => b.textContent?.trim() === titre);
  }

  function saisir(id: string) {
    const champ = el.querySelector<HTMLInputElement>('#certification-titulaire')!;
    champ.value = id;
    champ.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function choisir(id: string) {
    const select = el.querySelector<HTMLSelectElement>('#certification-formation')!;
    select.value = id;
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  }

  it('formateur : charge uniquement son périmètre, conserve les statuts serveur et ouvre le tiroir à la demande', async () => {
    api.pourFormation.mockReturnValue(of(page([certificat, { ...certificat, id: 'ancien', valideJusquAu: '2099-01-02', valide: false }])));
    creer();
    await stabiliser();
    expect(training.formationsGestion).toHaveBeenCalledWith(0, 12, expect.any(HttpContext));
    expect(api.pourFormation).toHaveBeenCalledWith(formation.id, 0, 12, expect.any(HttpContext));
    verifierErreurLocale(training.formationsGestion);
    verifierErreurLocale(api.pourFormation);
    expect(api.certificationsValides).not.toHaveBeenCalled();
    expect(api.mesCertifications).not.toHaveBeenCalled();
    expect(training.formationsPubliees).not.toHaveBeenCalled();
    expect(el.querySelectorAll('.certificat')).toHaveLength(2);
    expect(el.querySelector('.tag-ok')?.textContent).toContain('Valide');
    expect(el.querySelector('.tag-danger')?.textContent).toContain('Expirée');
    expect(el.textContent).toContain('02/01/2099');
    expect(el.textContent).toContain('Amina Diallo');
    expect(el.textContent).not.toContain(titulaire);
    expect(el.querySelector('#certification-titulaire')).toBeNull();
    bouton('Délivrer une certification')!.click();
    expect(ouvrir).toHaveBeenCalledWith(DelivranceDrawer, expect.objectContaining({
      data: formation, autoFocus: 'first-tabbable', restoreFocus: true, ariaLabelledBy: 'delivrance-titre',
    }));
    await stabiliser();
    expect(api.pourFormation).toHaveBeenCalledTimes(1);
    expect(api.delivrer).not.toHaveBeenCalled();
  });

  it('pagine les certificats et les formations séparément, puis repart de la première page pour une nouvelle formation', async () => {
    training.formationsGestion.mockReturnValueOnce(of(page([formation], 0, 13))).mockReturnValueOnce(of(page([seconde], 1, 13)));
    api.pourFormation.mockReturnValueOnce(of(page([certificat], 0, 21))).mockReturnValueOnce(of(page([certificat], 1, 21)))
      .mockReturnValueOnce(of(page<CertificationResponse>([])));
    creer();
    await stabiliser();
    bouton('Page suivante', el.querySelector<HTMLElement>('.registre')!)!.click();
    await stabiliser();
    expect(api.pourFormation).toHaveBeenLastCalledWith(formation.id, 1, 12, expect.any(HttpContext));
    bouton('Page suivante', el.querySelector<HTMLElement>('.panneau')!)!.click();
    await stabiliser();
    expect(training.formationsGestion).toHaveBeenLastCalledWith(1, 12, expect.any(HttpContext));
    expect(api.pourFormation).toHaveBeenLastCalledWith(seconde.id, 0, 12, expect.any(HttpContext));
    expect(el.textContent).toContain('Aucune certification délivrée');
    expect(el.textContent).not.toContain(titulaire);
  });

  it('annule la lecture précédente lors du changement de formation et ignore sa réponse tardive', async () => {
    const ancienne = new Subject<TrainingPageResponse<CertificationResponse>>();
    api.pourFormation.mockReturnValueOnce(ancienne).mockReturnValueOnce(of(page([{ ...certificat, formationId: seconde.id, titulaireUserId: autre }])));
    creer();
    await vi.waitFor(() => expect(api.pourFormation).toHaveBeenCalledWith(formation.id, 0, 12, expect.any(HttpContext)));
    expect(el.textContent).toContain('Chargement des certifications');
    choisir(seconde.id);
    await stabiliser();
    expect(ancienne.observed).toBe(false);
    ancienne.next(page([certificat]));
    await stabiliser();
    expect(el.textContent).toContain('Amina Diallo');
    expect(el.textContent).not.toContain(autre);
    expect(el.textContent).not.toContain(titulaire);
  });

  it('actualise la liste depuis la page zéro à la fermeture après une demande de délivrance', async () => {
    ouvrir.mockReturnValue({ componentInstance: { actualiserALaFermeture: true }, closed: of(undefined) });
    api.pourFormation.mockReturnValueOnce(of(page([])));
    creer();
    await stabiliser();
    bouton('Délivrer une certification')!.click();
    await stabiliser();
    expect(api.pourFormation).toHaveBeenCalledTimes(2);
    expect(api.pourFormation).toHaveBeenLastCalledWith(formation.id, 0, 12, expect.any(HttpContext));
    expect(el.querySelector('.certificat')).not.toBeNull();
  });

  it('gère les formations absentes et les erreurs sans requête supplémentaire ni trace technique', async () => {
    training.formationsGestion.mockReturnValueOnce(echec(503)).mockReturnValueOnce(of(page([])));
    creer();
    await stabiliser();
    expect(el.textContent).toContain('momentanément indisponible');
    expect(el.textContent).not.toContain('stack interne');
    bouton('Réessayer')!.click();
    await stabiliser();
    expect(el.textContent).toContain('Aucune formation à gérer');
    expect(bouton('Délivrer une certification')).toBeUndefined();
    expect(api.pourFormation).not.toHaveBeenCalled();
  });

  it('apprenant : utilise /me sans identifiant, affiche les titres reçus, même pour une formation archivée', async () => {
    roles = ['APPRENANT'];
    api.mesCertifications.mockReturnValueOnce(of(page([certificat], 0, 15)))
      .mockReturnValueOnce(of(page([{ ...certificat, formationId: 'archive', formationTitre: 'Ancien module', valide: false }], 1, 15)));
    creer();
    await stabiliser();
    expect(api.mesCertifications).toHaveBeenCalledWith(0, 12, expect.any(HttpContext));
    verifierErreurLocale(api.mesCertifications);
    expect(el.textContent).toContain('Secourisme');
    expect(el.textContent).not.toContain(titulaire);
    expect(bouton('Délivrer une certification')).toBeUndefined();
    expect(el.querySelector('#certification-titulaire')).toBeNull();
    bouton('Page suivante')!.click();
    await stabiliser();
    expect(api.mesCertifications).toHaveBeenLastCalledWith(1, 12, expect.any(HttpContext));
    expect(el.textContent).toContain('Ancien module');
    expect(el.textContent).toContain('Expirée');
    expect(training.formationsPubliees).not.toHaveBeenCalled();
    expect(training.formationsGestion).not.toHaveBeenCalled();
    expect(api.pourFormation).not.toHaveBeenCalled();
    expect(api.certificationsValides).not.toHaveBeenCalled();
  });

  it('rend un bouton PDF dans le DOM de chaque carte personnelle et aucun en mode gestion', async () => {
    roles = ['FORMATEUR', 'APPRENANT'];
    api.mesCertifications.mockReturnValue(of(page([
      certificat,
      { ...certificat, id: 'certificat-expire', valide: false },
    ])));
    creer();
    await stabiliser();

    expect(el.querySelectorAll('.certificat .certification-pdf-button')).toHaveLength(0);
    bouton('Mes certifications')!.click();
    await stabiliser();

    const cartes = Array.from(el.querySelectorAll<HTMLElement>('.certificat'));
    expect(cartes).toHaveLength(2);
    expect(el.querySelectorAll('.certificat .certification-pdf-button')).toHaveLength(2);
    for (const carte of cartes) {
      const pdf = carte.querySelector<HTMLButtonElement>('.certification-pdf-button');
      expect(pdf?.textContent?.trim()).toBe('Télécharger le PDF');
      expect(pdf?.getAttribute('aria-label')).toMatch(/^Télécharger le PDF pour /);
    }
    expect(api.mesCertifications).toHaveBeenCalledWith(0, 12, expect.any(HttpContext));
  });

  it('appelle le téléchargement personnel avec les erreurs locales et désactive le bouton pendant la requête', async () => {
    roles = ['APPRENANT'];
    const reponseEnAttente = new Subject<Blob>();
    api.telechargerPdf.mockReturnValue(reponseEnAttente);
    creer();
    await stabiliser();

    const pdf = el.querySelector<HTMLButtonElement>('.certificat .certification-pdf-button');
    expect(pdf).not.toBeNull();
    pdf!.click();
    fixture.detectChanges();

    expect(api.telechargerPdf).toHaveBeenCalledWith(certificat.id, expect.any(HttpContext));
    verifierErreurLocale(api.telechargerPdf);
    expect(pdf!.disabled).toBe(true);

    reponseEnAttente.complete();
    fixture.detectChanges();
    expect(pdf!.disabled).toBe(false);
  });

  it('télécharge le Blob reçu avec un nom sûr puis libère son URL objet', async () => {
    roles = ['APPRENANT'];
    const pdf = new Blob(['%PDF-1.7'], { type: 'application/pdf' });
    api.telechargerPdf.mockReturnValue(of(pdf));
    const createUrl = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:rescueops-certification');
    const revokeUrl = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      expect(this.download).toBe('certificat-rescueops-CERT-2026-00001.pdf');
      expect(this.href).toBe('blob:rescueops-certification');
    });
    creer();
    await stabiliser();
    vi.useFakeTimers();
    try {
      (el.querySelector('.certification-pdf-button') as HTMLButtonElement).click();
      expect(api.telechargerPdf).toHaveBeenCalledTimes(1);
      expect(createUrl).toHaveBeenCalledWith(pdf);
      expect(click).toHaveBeenCalledOnce();
      expect(revokeUrl).not.toHaveBeenCalled();
      vi.runOnlyPendingTimers();
      expect(revokeUrl).toHaveBeenCalledWith('blob:rescueops-certification');
    } finally {
      vi.useRealTimers();
      vi.restoreAllMocks();
    }
  });

  it('n’affiche jamais d’identifiant quand le titre manque et retire le PDF d’une certification révoquée', async () => {
    roles = ['APPRENANT'];
    api.mesCertifications.mockReturnValue(of(page([{
      ...certificat, formationTitre: null, valide: false, revoqueeLe: '2026-12-01T09:00:00Z', motifRevocation: 'Erreur de saisie',
    }])));
    creer();
    await stabiliser();
    expect(el.textContent).toContain('Formation sans titre');
    expect(el.textContent).not.toContain('formation-1');
    expect(el.textContent).toContain('Révoquée');
    expect(el.textContent).toContain('Erreur de saisie');
    expect(el.querySelector('.certification-pdf-button')).toBeNull();
  });

  it('révoque avec un motif, puis recharge la liste', async () => {
    creer();
    await stabiliser();
    bouton('Révoquer')!.click();
    await stabiliser();
    expect(api.revoquer).toHaveBeenCalledWith(certificat.id, 'Fraude constatée');
    expect(toast.ok).toHaveBeenCalledWith('Certification révoquée.');
    expect(api.pourFormation).toHaveBeenCalledTimes(2);
  });

  it('ne révoque ni sans motif ni après un abandon', async () => {
    demander.mockReturnValueOnce(of('')).mockReturnValueOnce(of(null));
    creer();
    await stabiliser();
    bouton('Révoquer')!.click();
    expect(toast.danger).toHaveBeenCalledWith('Indiquez le motif de la révocation.');
    bouton('Révoquer')!.click();
    expect(api.revoquer).not.toHaveBeenCalled();
  });

  it('rejette une certification personnelle d’un autre titulaire sans afficher son identité', async () => {
    roles = ['APPRENANT'];
    api.mesCertifications.mockReturnValue(of(page([{ ...certificat, titulaireUserId: autre }])));
    creer();
    await stabiliser();
    expect(el.querySelector('[role="alert"]')).not.toBeNull();
    expect(el.textContent).not.toContain(autre);
    expect(el.querySelector('.certificat')).toBeNull();
    expect(training.formationsPubliees).not.toHaveBeenCalled();
  });

  it('gestionnaire : vérifie un certificat par son numéro et rien d’autre', async () => {
    roles = ['GESTIONNAIRE_RESSOURCES'];
    creer();
    await stabiliser();
    expect(training.formationsGestion).not.toHaveBeenCalled();
    expect(api.mesCertifications).not.toHaveBeenCalled();
    expect(bouton('Délivrer une certification')).toBeUndefined();
    saisir('incomplet');
    bouton('Vérifier')!.click();
    await stabiliser();
    expect(el.textContent).toContain('Le numéro ressemble à CERT-2026-00042');
    expect(api.verifierNumero).not.toHaveBeenCalled();
    saisir('  cert-2026-00001 ');
    bouton('Vérifier')!.click();
    await stabiliser();
    expect(api.verifierNumero).toHaveBeenCalledWith('CERT-2026-00001', expect.any(HttpContext));
    verifierErreurLocale(api.verifierNumero);
    expect(el.querySelector('.certificat')?.textContent).toContain('Amina Diallo');
    expect(el.querySelector('.tag-ok')?.textContent).toContain('Valide');
    saisir('CERT-2026-00002');
    await stabiliser();
    expect(el.querySelector('.certificat')).toBeNull();
    expect(api.verifierNumero).toHaveBeenCalledTimes(1);
  });

  it('signale un certificat révoqué et un numéro inconnu', async () => {
    roles = ['GESTIONNAIRE_RESSOURCES'];
    api.verifierNumero.mockReturnValueOnce(of({ ...verification, valide: false, revoquee: true })).mockReturnValueOnce(echec(404));
    creer();
    saisir('CERT-2026-00001');
    bouton('Vérifier')!.click();
    await stabiliser();
    expect(el.querySelector('.tag-danger')?.textContent).toContain('Révoqué');
    saisir('CERT-2026-00009');
    bouton('Vérifier')!.click();
    await stabiliser();
    expect(el.textContent).toContain('Aucun certificat ne porte ce numéro.');
    expect(el.textContent).not.toContain('stack interne');
  });

  it('efface une recherche en vol dès la modification du numéro', async () => {
    roles = ['GESTIONNAIRE_RESSOURCES'];
    const ancienne = new Subject<typeof verification>();
    api.verifierNumero.mockReturnValueOnce(ancienne);
    creer();
    saisir('CERT-2026-00001');
    bouton('Vérifier')!.click();
    fixture.detectChanges();
    await vi.waitFor(() => expect(ancienne.observed).toBe(true));
    saisir('CERT-2026-00002');
    await stabiliser();
    expect(ancienne.observed).toBe(false);
    ancienne.next(verification);
    await stabiliser();
    expect(el.querySelector('.certificat')).toBeNull();
  });

  it('ADMIN peut gérer et vérifier, sans accès personnel implicite', async () => {
    roles = ['ADMIN'];
    creer();
    await stabiliser();
    expect(bouton('Mes certifications')).toBeUndefined();
    bouton('Vérifier un certificat')!.click();
    await stabiliser();
    expect(el.querySelector('#certification-titulaire')).not.toBeNull();
    expect(el.querySelector('.certificat')).toBeNull();
    expect(api.mesCertifications).not.toHaveBeenCalled();
    expect(api.verifierNumero).not.toHaveBeenCalled();
    expect(bouton('Délivrer une certification')).toBeUndefined();
  });

  it('compte multirôle : isole les trois espaces et efface la recherche au changement de mode', async () => {
    roles = ['FORMATEUR', 'APPRENANT', 'GESTIONNAIRE_RESSOURCES'];
    creer();
    await stabiliser();
    expect(api.mesCertifications).not.toHaveBeenCalled();
    bouton('Vérifier un certificat')!.click();
    await stabiliser();
    saisir('CERT-2026-00001');
    bouton('Vérifier')!.click();
    await stabiliser();
    bouton('Mes certifications')!.click();
    await stabiliser();
    expect(api.mesCertifications).toHaveBeenCalledTimes(1);
    expect(el.textContent).not.toContain(titulaire);
    bouton('Vérifier un certificat')!.click();
    await stabiliser();
    expect(el.querySelector<HTMLInputElement>('#certification-titulaire')!.value).toBe('');
    expect(api.verifierNumero).toHaveBeenCalledTimes(1);
    expect(el.querySelector('.certificat')).toBeNull();
  });

  it('ne lance aucune lecture pour un rôle extérieur à MS6', async () => {
    roles = ['CITOYEN'];
    creer();
    await stabiliser();
    expect(el.textContent).toContain('Votre compte ne permet pas');
    for (const appel of [...Object.values(training), ...Object.values(api)]) expect(appel).not.toHaveBeenCalled();
  });
});
