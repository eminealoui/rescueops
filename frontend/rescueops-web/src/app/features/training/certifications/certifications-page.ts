import { Dialog } from '@angular/cdk/dialog';
import { Overlay } from '@angular/cdk/overlay';
import { DatePipe, DOCUMENT } from '@angular/common';
import { HttpContext, HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, linkedSignal, signal } from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { Observable, defer, map, shareReplay } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { ERREUR_GEREE } from '../../../core/http/error.interceptor';
import { CertificationApi } from '../api/certification.api';
import { TrainingApi } from '../api/training.api';
import { CertificationResponse, FormationResponse, TrainingPageResponse } from '../data/training.models';
import { TrainingPagination } from '../shared/training-pagination';
import { UUID, erreurCertification, formaterDateCivile } from './certification-validation';
import { DelivranceDrawer } from './delivrance-drawer';

const TAILLE = 12;
type Consultation =
  | { mode: 'gestion'; formationId: string; page: number }
  | { mode: 'personnel'; titulaire: string; page: number }
  | { mode: 'verification'; titulaire: string };

interface Liste {
  certificats: CertificationResponse[];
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
  private readonly destruction = inject(DestroyRef);

  protected readonly erreur = erreurCertification;
  protected readonly dateCivile = formaterDateCivile;
  protected readonly espaces = computed(() => ([
    { id: 'gestion', libelle: 'Par formation', autorise: this.auth.hasRole('FORMATEUR') || this.auth.hasRole('ADMIN') },
    { id: 'personnel', libelle: 'Mes certifications', autorise: this.auth.hasRole('APPRENANT') },
    { id: 'verification', libelle: 'Vérifier un titulaire', autorise: this.auth.hasRole('GESTIONNAIRE_RESSOURCES') || this.auth.hasRole('ADMIN') },
  ] as const).filter(m => m.autorise));
  protected readonly mode = linkedSignal<Consultation['mode'] | undefined>(() => this.espaces()[0]?.id);

  protected readonly identifiant = new FormControl('', {
    nonNullable: true, validators: [Validators.required, Validators.pattern(UUID)],
  });
  protected readonly titulaire = signal<string | undefined>(undefined);
  protected readonly pageFormations = signal(0);
  protected readonly telechargementPdf = signal<string | null>(null);
  protected readonly erreurPdf = signal<{ id: string; message: string } | null>(null);
  private readonly urlsPdfEnAttente = new Map<string, number>();
  protected readonly formations = rxResource({
    params: () => this.mode() === 'gestion' ? this.pageFormations() : undefined,
    stream: ({ params }) => this.training.formationsGestion(params, TAILLE, this.contexteErreurLocale()),
  });
  protected readonly formation = linkedSignal<FormationResponse | undefined>(() =>
    this.formations.hasValue() ? this.formations.value().content[0] : undefined);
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
        const titulaire = this.titulaire();
        return titulaire ? { mode: 'verification', titulaire } : undefined;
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

  // Les certificats portent un identifiant de formation. Une lecture du catalogue suffit pour tous les titres publiés.
  private readonly catalogue = defer(() => this.training.formationsPubliees()).pipe(
    map(formations => new Map(formations.map(f => [f.id, f.titre?.trim()]))),
    shareReplay({ bufferSize: 1, refCount: true }),
  );
  private readonly titres = rxResource({
    params: () => this.mode() !== 'gestion' && this.liste()?.certificats.length ? true : undefined,
    stream: () => this.catalogue,
  });

  constructor() {
    this.destruction.onDestroy(() => {
      for (const [url, timer] of this.urlsPdfEnAttente) {
        window.clearTimeout(timer);
        URL.revokeObjectURL(url);
      }
      this.urlsPdfEnAttente.clear();
    });
    this.identifiant.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.titulaire.set(undefined));
  }

  protected changerMode(mode: Consultation['mode']): void {
    if (this.mode() === mode || !this.espaces().some(m => m.id === mode)) return;
    this.identifiant.reset();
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
    const id = this.identifiant.value.trim().toLowerCase();
    if (id !== this.identifiant.value) this.identifiant.setValue(id);
    this.identifiant.markAsTouched();
    if (this.identifiant.invalid) return;
    if (this.titulaire() === id) this.certifications.reload();
    else this.titulaire.set(id);
  }

  protected titre(id: string): string {
    const formation = this.formation();
    const titre = formation?.id === id ? formation.titre : this.titres.hasValue() ? this.titres.value().get(id) : null;
    return titre?.trim() || 'Formation · ' + id;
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
        this.declencherTelechargement(pdf, certification.id);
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

  private declencherTelechargement(pdf: Blob, certificationId: string): void {
    const url = URL.createObjectURL(pdf);
    const lien = this.document.createElement('a');
    lien.href = url;
    lien.download = `certificat-rescueops-${certificationId}.pdf`;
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
      return this.api.certificationsValides(choix.titulaire, this.contexteErreurLocale()).pipe(map(certificats => {
        if (certificats.some(c => c.titulaireUserId !== choix.titulaire || !c.valide)) {
          throw new Error('Résultats de vérification inattendus');
        }
        return { certificats };
      }));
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
