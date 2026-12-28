import { DatePipe } from '@angular/common';
import { HttpContext, HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { catchError, map, of, switchMap } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { ERREUR_GEREE } from '../../../core/http/error.interceptor';
import { CertificationApi } from '../api/certification.api';
import { CertificationVerificationResponse } from '../data/training.models';
import { formaterDateCivile, UUID } from './certification-validation';

type EtatVerification = 'chargement' | 'valide' | 'expire' | 'revoque' | 'inconnu' | 'inaccessible' | 'indisponible';
type ResultatChargement =
  | { type: 'reponse'; id: string; valeur: CertificationVerificationResponse }
  | { type: 'erreur'; id: string; erreur: unknown }
  | { type: 'inconnu'; id: string }
  | { type: 'inaccessible'; id: string };

const ROLES_VERIFICATION = ['APPRENANT', 'FORMATEUR', 'ADMIN', 'GESTIONNAIRE_RESSOURCES'] as const;

@Component({
  selector: 'app-certification-verification-page',
  imports: [DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './certification-verification-page.html',
  styleUrl: './certification-verification-page.scss',
})
export class CertificationVerificationPage {
  private readonly route = inject(ActivatedRoute);
  private readonly auth = inject(AuthService);
  private readonly api = inject(CertificationApi);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly etat = signal<EtatVerification>('chargement');
  protected readonly certification = signal<CertificationVerificationResponse | null>(null);
  protected readonly identifiant = signal<string | null>(null);

  constructor() {
    this.route.paramMap.pipe(
      map((params) => params.get('id')),
      switchMap((id) => {
        this.identifiant.set(id);
        this.certification.set(null);
        this.etat.set('chargement');
        if (!id || !UUID.test(id)) return of<ResultatChargement>({ type: 'inconnu', id: id ?? '' });
        if (!this.auth.hasAnyRole(ROLES_VERIFICATION)) return of<ResultatChargement>({ type: 'inaccessible', id });

        const context = new HttpContext().set(ERREUR_GEREE, true);
        return this.api.verifier(id, context).pipe(
          map((valeur): ResultatChargement => ({ type: 'reponse', id, valeur })),
          catchError((erreur: unknown) => of<ResultatChargement>({ type: 'erreur', id, erreur })),
        );
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((resultat) => this.appliquerResultat(resultat));
  }

  protected reessayer(): void {
    const id = this.identifiant();
    if (id) this.chargerId(id);
  }

  protected dateCivile(jour: string): string {
    return formaterDateCivile(jour);
  }

  private chargerId(id: string): void {
    this.certification.set(null);
    this.etat.set('chargement');
    if (!UUID.test(id)) {
      this.etat.set('inconnu');
      return;
    }
    if (!this.auth.hasAnyRole(ROLES_VERIFICATION)) {
      this.etat.set('inaccessible');
      return;
    }
    const context = new HttpContext().set(ERREUR_GEREE, true);
    this.api.verifier(id, context).pipe(
      map((valeur): ResultatChargement => ({ type: 'reponse', id, valeur })),
      catchError((erreur: unknown) => of<ResultatChargement>({ type: 'erreur', id, erreur })),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe((resultat) => this.appliquerResultat(resultat));
  }

  private appliquerResultat(resultat: ResultatChargement): void {
    if (resultat.type === 'inconnu' || resultat.type === 'inaccessible') {
      this.etat.set(resultat.type);
      return;
    }
    if (resultat.type === 'erreur') {
      const status = resultat.erreur instanceof HttpErrorResponse ? resultat.erreur.status : -1;
      if (status === 401) {
        this.auth.reconnecter(`/verification/certifications/${encodeURIComponent(resultat.id)}`);
        this.etat.set('inaccessible');
      } else if (status === 403) {
        this.etat.set('inaccessible');
      } else if (status === 404) {
        this.etat.set('inconnu');
      } else {
        this.etat.set('indisponible');
      }
      return;
    }

    if (!this.contratValide(resultat.valeur) || resultat.valeur.certificationId.toLowerCase() !== resultat.id.toLowerCase()) {
      this.etat.set('indisponible');
      return;
    }
    this.certification.set(resultat.valeur);
    // Le backend calcule le booléen par date civile UTC; le navigateur ne le recalcule pas dans son fuseau local.
    this.etat.set(resultat.valeur.revoquee ? 'revoque' : resultat.valeur.valide ? 'valide' : 'expire');
  }

  private contratValide(valeur: CertificationVerificationResponse): boolean {
    return typeof valeur?.titulaire === 'string' && !!valeur.titulaire.trim()
      && typeof valeur?.formation === 'string' && !!valeur.formation.trim()
      && typeof valeur?.dateDelivrance === 'string' && Number.isFinite(Date.parse(valeur.dateDelivrance))
      && typeof valeur?.valideJusquAu === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(valeur.valideJusquAu)
      && typeof valeur?.valide === 'boolean';
  }
}
