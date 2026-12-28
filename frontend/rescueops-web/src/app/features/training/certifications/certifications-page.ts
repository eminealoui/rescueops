import { Dialog } from '@angular/cdk/dialog';
import { Overlay } from '@angular/cdk/overlay';
import { DatePipe, DOCUMENT } from '@angular/common';
import { HttpContext, HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, linkedSignal, signal } from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { Observable, map } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { ERREUR_GEREE } from '../../../core/http/error.interceptor';
import { formationParDefaut } from '../shared/libelles';
import { Confirm } from '../../../core/ui/confirm';
import { ToastService } from '../../../core/ui/toast.service';
import { CertificationApi } from '../api/certification.api';
import { TrainingApi } from '../api/training.api';
import { CertificationResponse, CertificationVerificationResponse, FormationResponse, TrainingPageResponse } from '../data/training.models';
import { TrainingPagination } from '../shared/training-pagination';
import { NUMERO_CERTIFICAT, erreurCertification, formaterDateCivile } from './certification-validation';
import { DelivranceDrawer } from './delivrance-drawer';

const TAILLE = 12;
type Consultation =
  | { mode: 'gestion'; formationId: string; page: number }
  | { mode: 'personnel'; titulaire: string; page: number }
  | { mode: 'verification'; numero: string };

interface Liste {
  certificats: CertificationResponse[];
  verification?: CertificationVerificationResponse;
  page?: TrainingPageResponse<CertificationResponse>;
}

@Component({
  selector: 'app-certifications-page',
  imports: [DatePipe, ReactiveFormsModule, TrainingPagination],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './certifications-page.html',
  styleUrl: './certifications-page.scss',
})
export class CertificationsPage {
  private readonly auth = inject(AuthService);
  private readonly training = inject(TrainingApi);
  private readonly api = inject(CertificationApi);
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);
  private readonly dialog = inject(Dialog);
  private readonly overlay = inject(Overlay);
  private readonly confirm = inject(Confirm);
  private readonly toast = inject(ToastService);
  private readonly destruction = inject(DestroyRef);

  protected readonly erreur = (erreur: unknown): string =>
    this.mode() === 'verification' && erreur instanceof HttpErrorResponse && erreur.status === 404
      ? 'Aucun certificat ne porte ce numéro.' : erreurCertification(erreur);
  protected readonly dateCivile = formaterDateCivile;
  protected readonly espaces = computed(() => ([
    { id: 'gestion', libelle: 'Par formation', autorise: this.auth.hasRole('FORMATEUR') || this.auth.hasRole('ADMIN') },
    { id: 'personnel', libelle: 'Mes certifications', autorise: this.auth.hasRole('APPRENANT') },
    { id: 'verification', libelle: 'Vérifier un certificat', autorise: this.auth.hasAnyRole(['GESTIONNAIRE_RESSOURCES', 'FORMATEUR', 'ADMIN']) },
  ] as const).filter(m => m.autorise));
  protected readonly mode = linkedSignal<Consultation['mode'] | undefined>(() => this.espaces()[0]?.id);

  protected readonly saisieNumero = new FormControl('', {
    nonNullable: true, validators: [Validators.required, Validators.pattern(NUMERO_CERTIFICAT)],
  });
  protected readonly numeroCherche = signal<string | undefined>(undefined);
  protected readonly revocationEnCours = signal<string | null>(null);
  protected readonly pageFormations = signal(0);
  protected readonly telechargementPdf = signal<string | null>(null);
  protected readonly erreurPdf = signal<{ id: string; message: string } | null>(null);
  private readonly urlsPdfEnAttente = new Map<string, number>();
  protected readonly formations = rxResource({
    params: () => this.mode() === 'gestion' ? this.pageFormations() : undefined,
    stream: ({ params }) => this.training.formationsGestion(params, TAILLE, this.contexteErreurLocale()),
  });
  protected readonly formation = linkedSignal<FormationResponse | undefined>(() =>
    this.formations.hasValue() ? formationParDefaut(this.formations.value().content) : undefined);
  protected readonly pageCertificats = signal(0);
  protected readonly consultation = computed<Consultation | undefined>(() => {
    const page = this.pageCertificats();
    switch (this.mode()) {
      case 'gestion': {
        const formationId = this.formation()?.id;
        return formationId ? { mode: 'gestion', formationId, page } : undefined;
      }
      case 'personnel': {
        const titulaire = this.auth.utilisateur()?.sub;
        return titulaire ? { mode: 'personnel', titulaire, page } : undefined;
      }
      case 'verification': {
        const numero = this.numeroCherche();
        return numero ? { mode: 'verification', numero } : undefined;
      }
      default: return undefined;
    }
  });

  protected readonly certifications = rxResource({
    params: this.consultation,
    stream: ({ params }) => this.consulter(params),
  });
  protected readonly liste = computed(() => this.certifications.hasValue() ? this.certifications.value() : undefined);
  protected readonly valides = computed(() => this.liste()?.certificats.filter(c => c.valide).length ?? 0);

  constructor() {
    this.destruction.onDestroy(() => {
      for (const [url, timer] of this.urlsPdfEnAttente) {
        window.clearTimeout(timer);
        URL.revokeObjectURL(url);
      }
      this.urlsPdfEnAttente.clear();
    });
    this.saisieNumero.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.numeroCherche.set(undefined));
  }

  protected changerMode(mode: Consultation['mode']): void {
    if (this.mode() === mode || !this.espaces().some(m => m.id === mode)) return;
    this.saisieNumero.reset();
    this.pageFormations.set(0);
    this.pageCertificats.set(0);
    this.mode.set(mode);
  }

  protected choisirFormation(id: string): void {
    if (this.mode() !== 'gestion' || !this.formations.hasValue()) return;
    const formation = this.formations.value().content.find(f => f.id === id);
    if (!formation || formation.id === this.formation()?.id) return;
    this.pageCertificats.set(0);
    this.formation.set(formation);
  }

  protected rechercher(): void {
    if (this.mode() !== 'verification') return;
    const id = this.saisieNumero.value.trim().toUpperCase();
    if (id !== this.saisieNumero.value) this.saisieNumero.setValue(id);
    this.saisieNumero.markAsTouched();
    if (this.saisieNumero.invalid) return;
    if (this.numeroCherche() === id) this.certifications.reload();
    else this.numeroCherche.set(id);
  }

  protected titre(certification: CertificationResponse): string {
    return certification.formationTitre?.trim() || 'Formation sans titre';
  }

  protected etat(certification: CertificationResponse): string {
    return certification.revoqueeLe ? 'Révoquée' : certification.valide ? 'Valide' : 'Expirée';
  }

  protected revoquer(certification: CertificationResponse): void {
    if (this.mode() !== 'gestion' || certification.revoqueeLe || this.revocationEnCours()) return;
    this.confirm.demander({
      titre: 'Révoquer cette certification ?',
      texte: `${certification.titulaireDisplayName?.trim() || 'Le titulaire'} ne pourra plus s’en prévaloir. Cette action est définitive.`,
      action: 'Révoquer', danger: true, champ: 'Motif (obligatoire)',
    }).subscribe((motif) => {
      if (motif === null) return;
      if (!motif) {
        this.toast.danger('Indiquez le motif de la révocation.');
        return;
      }
      this.revocationEnCours.set(certification.id);
      this.api.revoquer(certification.id, motif).subscribe({
        next: () => {
          this.revocationEnCours.set(null);
          this.toast.ok('Certification révoquée.');
          this.certifications.reload();
        },
        error: () => this.revocationEnCours.set(null),
      });
    });
  }

  protected ouvrirDelivrance(): void {
    const formation = this.formation();
    if (this.mode() !== 'gestion' || !formation || !this.espaces().some(m => m.id === 'gestion')) return;
    const ref = this.dialog.open<void, FormationResponse, DelivranceDrawer>(DelivranceDrawer, {
      data: formation, ariaLabelledBy: 'delivrance-titre',
      width: 'min(680px, 100vw)', maxWidth: '100vw', height: '100dvh', maxHeight: '100dvh',
      positionStrategy: this.overlay.position().global().right('0').top('0'),
      autoFocus: 'first-tabbable', restoreFocus: true, backdropClass: 'dlg-fond',
    });
    const tiroir = ref.componentInstance;
    ref.closed.pipe(takeUntilDestroyed(this.destruction)).subscribe(() => {
      if (!tiroir?.actualiserALaFermeture || this.formation()?.id !== formation.id) return;
      if (this.pageCertificats() === 0) this.certifications.reload();
      else this.pageCertificats.set(0);
    });
  }

  protected telechargerCertification(certification: CertificationResponse): void {
    if (this.mode() !== 'personnel' || !this.auth.hasRole('APPRENANT') || this.telechargementPdf()) return;
    this.telechargementPdf.set(certification.id);
    this.erreurPdf.set(null);
    this.api.telechargerPdf(certification.id, this.contexteErreurLocale()).subscribe({
      next: (pdf) => {
        if (!(pdf instanceof Blob) || pdf.size === 0) {
          this.erreurPdf.set({ id: certification.id, message: 'Le document reçu ne peut pas être téléchargé.' });
          return;
        }
        this.declencherTelechargement(pdf, certification.numero ?? certification.id);
      },
      error: (erreur: unknown) => {
        const status = erreur instanceof HttpErrorResponse ? erreur.status : -1;
        if (status === 401) this.auth.reconnecter(this.router.url);
        const message = status === 401
          ? 'Votre session n’est pas reconnue. Reconnectez-vous.'
          : status === 403 || status === 404
            ? 'Ce certificat est inconnu ou inaccessible.'
            : status === 0 || status >= 500
              ? 'Le téléchargement du certificat est momentanément indisponible.'
              : 'Le certificat n’a pas pu être téléchargé.';
        this.erreurPdf.set({ id: certification.id, message });
        this.telechargementPdf.set(null);
      },
      complete: () => this.telechargementPdf.set(null),
    });
  }

  private declencherTelechargement(pdf: Blob, reference: string): void {
    const url = URL.createObjectURL(pdf);
    const lien = this.document.createElement('a');
    lien.href = url;
    lien.download = `certificat-rescueops-${reference}.pdf`;
    lien.hidden = true;
    this.document.body.appendChild(lien);
    lien.click();
    lien.remove();
    const timer = window.setTimeout(() => {
      URL.revokeObjectURL(url);
      this.urlsPdfEnAttente.delete(url);
    }, 0);
    this.urlsPdfEnAttente.set(url, timer);
  }

  private consulter(choix: Consultation): Observable<Liste> {
    if (choix.mode === 'verification') {
      return this.api.verifierNumero(choix.numero, this.contexteErreurLocale())
        .pipe(map(verification => ({ certificats: [], verification })));
    }
    const source = choix.mode === 'gestion'
      ? this.api.pourFormation(choix.formationId, choix.page, TAILLE, this.contexteErreurLocale())
      : this.api.mesCertifications(choix.page, TAILLE, this.contexteErreurLocale());
    return source.pipe(map(page => {
      if (page.content.some(c => choix.mode === 'gestion'
          ? c.formationId !== choix.formationId : c.titulaireUserId !== choix.titulaire)) {
        throw new Error('Certificat hors du périmètre demandé');
      }
      return { certificats: page.content, page };
    }));
  }

  private contexteErreurLocale(): HttpContext {
    return new HttpContext().set(ERREUR_GEREE, true);
  }
}
