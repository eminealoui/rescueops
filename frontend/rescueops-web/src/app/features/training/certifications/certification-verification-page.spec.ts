import { HttpContext, HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { OAuthService } from 'angular-oauth2-oidc';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { roleGuard } from '../../../core/auth/role.guard';
import { ERREUR_GEREE } from '../../../core/http/error.interceptor';
import { CertificationApi } from '../api/certification.api';
import { CertificationVerificationResponse } from '../data/training.models';
import { CertificationVerificationPage } from './certification-verification-page';

const ID = '123e4567-e89b-12d3-a456-426614174000';
const QR_PATH = `/verification/certifications/${ID}`;

const réponse: CertificationVerificationResponse = {
  certificationId: ID,
  titulaire: 'Ada Martin',
  formation: 'Premiers secours',
  dateDelivrance: '2026-01-01T00:30:00Z',
  valideJusquAu: '2027-01-01',
  valide: true,
};

describe('CertificationVerificationPage', () => {
  let fixture: ComponentFixture<CertificationVerificationPage>;
  let roles: string[];
  let params: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let auth: { hasAnyRole: ReturnType<typeof vi.fn>; reconnecter: ReturnType<typeof vi.fn>; login: ReturnType<typeof vi.fn>; isAuthenticated: ReturnType<typeof vi.fn> };
  let api: { verifier: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    roles = ['APPRENANT'];
    params = new BehaviorSubject(convertToParamMap({ id: ID }));
    auth = {
      hasAnyRole: vi.fn((attendus: readonly string[]) => attendus.some((role) => roles.includes(role))),
      reconnecter: vi.fn(() => true),
      login: vi.fn(),
      isAuthenticated: vi.fn(() => true),
    };
    api = { verifier: vi.fn(() => of(réponse)) };
    await TestBed.configureTestingModule({
      imports: [CertificationVerificationPage],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: params.asObservable() } },
        { provide: AuthService, useValue: auth },
        { provide: CertificationApi, useValue: api },
      ],
    }).compileComponents();
  });

  function ouvrir() {
    fixture = TestBed.createComponent(CertificationVerificationPage);
    fixture.detectChanges();
    return fixture;
  }

  it('affiche le DTO backend pour le titulaire apprenant et neutralise les erreurs globales', () => {
    ouvrir();
    expect(api.verifier).toHaveBeenCalledOnce();
    expect(api.verifier.mock.calls[0]?.[0]).toBe(ID);
    expect((api.verifier.mock.calls[0]?.[1] as HttpContext).get(ERREUR_GEREE)).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('Certificat authentique et valide');
    expect(fixture.nativeElement.textContent).toContain('Ada Martin');
    expect(fixture.nativeElement.textContent).toContain('Premiers secours');
    // L’instant est affiché en UTC; la LocalDate du backend est affichée sans conversion locale.
    expect(fixture.nativeElement.textContent).toContain('01/01/2026');
    expect(fixture.nativeElement.textContent).toContain('01/01/2027');
  });

  it('affiche le statut expiré fourni par le backend sans recalcul dans le fuseau du navigateur', () => {
    api.verifier.mockReturnValue(of({ ...réponse, valide: false, valideJusquAu: '2025-12-31' }));
    ouvrir();
    expect(fixture.nativeElement.textContent).toContain('Certificat expiré');
    expect(fixture.nativeElement.textContent).toContain('31/12/2025');
  });

  it('masque les détails pour un certificat inconnu ou caché par un refus 404', () => {
    api.verifier.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 404 })));
    ouvrir();
    expect(fixture.nativeElement.textContent).toContain('Certificat inconnu ou inaccessible');
    expect(fixture.nativeElement.textContent).not.toContain('Ada Martin');
    expect(fixture.nativeElement.textContent).not.toContain('Premiers secours');
  });

  it('affiche un état inaccessible sans données pour un refus 403', () => {
    api.verifier.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 403 })));
    ouvrir();
    expect(fixture.nativeElement.textContent).toContain('Vérification inaccessible');
    expect(fixture.nativeElement.textContent).not.toContain('Ada Martin');
  });

  it('présente une indisponibilité serveur avec une action de nouvelle tentative', () => {
    api.verifier.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 503 })));
    ouvrir();
    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent).toContain('momentanément indisponible');
    expect(fixture.nativeElement.querySelector('button')?.textContent).toContain('Réessayer');
  });

  it('distingue un certificat révoqué d’un certificat expiré', () => {
    api.verifier.mockReturnValue(of({ ...réponse, valide: false, revoquee: true, numero: 'CERT-2026-00003' }));
    ouvrir();
    expect(fixture.nativeElement.textContent).toContain('Certificat révoqué');
    expect(fixture.nativeElement.textContent).toContain('CERT-2026-00003');
    expect(fixture.nativeElement.textContent).not.toContain('Certificat expiré');
  });

  it('refuse la vérification à un rôle sans rapport avec les formations', () => {
    roles = ['CITOYEN'];
    ouvrir();
    expect(api.verifier).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('Vérification inaccessible');
  });

  it('permet au multirôle FORMATEUR + APPRENANT le parcours apprenant prévu par le backend', () => {
    roles = ['FORMATEUR', 'APPRENANT'];
    ouvrir();
    expect(api.verifier).toHaveBeenCalledWith(ID, expect.any(HttpContext));
    expect(fixture.nativeElement.textContent).toContain('Certificat authentique et valide');
  });

  it('permet à FORMATEUR, ADMIN et GESTIONNAIRE_RESSOURCES d’utiliser la vérification dédiée', () => {
    for (const role of ['FORMATEUR', 'ADMIN', 'GESTIONNAIRE_RESSOURCES']) {
      roles = [role];
      api.verifier.mockClear();
      const page = ouvrir();
      expect(api.verifier).toHaveBeenCalledWith(ID, expect.any(HttpContext));
      page.destroy();
    }
  });

  it('relance Keycloak en conservant le chemin QR après une réponse 401', () => {
    api.verifier.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 401 })));
    ouvrir();
    expect(auth.reconnecter).toHaveBeenCalledWith(QR_PATH);
    expect(fixture.nativeElement.textContent).toContain('Vérification inaccessible');
  });

  it('ne demande pas au serveur un identifiant invalide', () => {
    params.next(convertToParamMap({ id: 'not-a-uuid' }));
    ouvrir();
    expect(api.verifier).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('Certificat inconnu ou inaccessible');
  });

  it('garde l’URL complète du QR comme adresse de retour de connexion', () => {
    roles = [];
    auth.isAuthenticated.mockReturnValue(false);
    const guard = roleGuard('APPRENANT', 'ADMIN', 'GESTIONNAIRE_RESSOURCES');
    const resultat = TestBed.runInInjectionContext(() => guard({} as never, { url: QR_PATH } as never));
    expect(resultat).toBe(false);
    expect(auth.login).toHaveBeenCalledWith(QR_PATH);
  });
});

describe('Retour Keycloak pour un QR de certification', () => {
  it('transmet puis récupère le chemin complet depuis le state OAuth', () => {
    const oauth = {
      initCodeFlow: vi.fn(),
      state: encodeURIComponent(QR_PATH),
    };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: OAuthService, useValue: oauth },
        AuthService,
      ],
    });
    const auth = TestBed.inject(AuthService);
    auth.login(QR_PATH);
    expect(oauth.initCodeFlow).toHaveBeenCalledWith(QR_PATH);
    expect(auth.retourApresConnexion()).toBe(QR_PATH);
  });
});
