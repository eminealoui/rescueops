import { DatePipe, DecimalPipe, DOCUMENT } from '@angular/common';
import { HttpContext, HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, WritableSignal, computed, inject, signal } from '@angular/core';
import { Dialog } from '@angular/cdk/dialog';
import { Overlay } from '@angular/cdk/overlay';
import { Observable } from 'rxjs';
import { Router } from '@angular/router';
import { AuthService } from '../../../core/auth/auth.service';
import { ERREUR_GEREE } from '../../../core/http/error.interceptor';
import { CertificationApi } from '../api/certification.api';
import { EvaluationApi } from '../api/evaluation.api';
import { SimulationApi } from '../api/simulation.api';
import { TrainingApi } from '../api/training.api';
import {
  CertificationResponse, InscriptionHistoriqueResponse, SimulationExecutionHistoriqueResponse,
  TentativeEvaluationHistoriqueResponse, TrainingPageResponse,
} from '../data/training.models';
import { formaterDateCivile } from '../certifications/certification-validation';
import { Confirm } from '../../../core/ui/confirm';
import { ToastService } from '../../../core/ui/toast.service';
import { sessionCommencee } from '../shared/libelles';
import { HistoriqueDetailData, LearnerHistoryDetailDrawer } from './learner-history-detail-drawer';

type SectionApprenant = 'inscriptions' | 'evaluations' | 'certifications' | 'simulations';

interface EtatHistorique<T> {
  reponse: WritableSignal<TrainingPageResponse<T> | null>;
  pageDemandee: WritableSignal<number>;
  chargement: WritableSignal<boolean>;
  erreur: WritableSignal<boolean>;
}

const PAGE_SIZE = 10;

function creerEtat<T>(): EtatHistorique<T> {
  return {
    reponse: signal<TrainingPageResponse<T> | null>(null),
    pageDemandee: signal(0),
    chargement: signal(false),
    erreur: signal(false),
  };
}

@Component({
  selector: 'app-training-espace-apprenant',
  imports: [DatePipe, DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './espace-apprenant-page.html',
  styleUrl: './espace-apprenant-page.scss',
})
export class EspaceApprenantPage {
  private readonly auth = inject(AuthService);
  private readonly trainingApi = inject(TrainingApi);
  private readonly evaluationApi = inject(EvaluationApi);
  private readonly certificationApi = inject(CertificationApi);
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly simulationApi = inject(SimulationApi);
  private readonly dialog = inject(Dialog);
  private readonly overlay = inject(Overlay);
  private readonly confirm = inject(Confirm);
  private readonly toast = inject(ToastService);
  protected readonly desinscriptionEnCours = signal<string | null>(null);

  protected readonly inscriptions = creerEtat<InscriptionHistoriqueResponse>();
  protected readonly evaluations = creerEtat<TentativeEvaluationHistoriqueResponse>();
  protected readonly certifications = creerEtat<CertificationResponse>();
  protected readonly simulations = creerEtat<SimulationExecutionHistoriqueResponse>();
  protected readonly sectionActive = signal<SectionApprenant>('inscriptions');
  protected readonly telechargementPdf = signal<string | null>(null);
  protected readonly erreurPdf = signal<{ id: string; message: string } | null>(null);
  private readonly urlsPdfEnAttente = new Map<string, number>();
  protected readonly onglets: readonly { id: SectionApprenant; label: string }[] = [
    { id: 'inscriptions', label: 'Inscriptions' },
    { id: 'evaluations', label: 'Évaluations' },
    { id: 'certifications', label: 'Certifications' },
    { id: 'simulations', label: 'Simulations' },
  ];

  protected readonly indicateurs = computed(() => [
    { titre: 'Inscriptions', valeur: this.total(this.inscriptions.reponse()), detail: 'inscriptions au total' },
    { titre: 'Évaluations', valeur: this.total(this.evaluations.reponse()), detail: 'tentatives QCM' },
    { titre: 'Certifications', valeur: this.total(this.certifications.reponse()), detail: 'certifications au total' },
    { titre: 'Simulations', valeur: this.total(this.simulations.reponse()), detail: 'exécutions au total' },
  ]);

  constructor() {
    this.destroyRef.onDestroy(() => {
      for (const [url, timer] of this.urlsPdfEnAttente) {
        window.clearTimeout(timer);
        URL.revokeObjectURL(url);
      }
      this.urlsPdfEnAttente.clear();
    });
    // Le guard de route contrôle l’accès; cette vérification évite aussi tout chargement accidentel hors APPRENANT.
    if (!this.auth.hasRole('APPRENANT')) return;
    this.chargerInscriptions(0);
    this.chargerEvaluations(0);
    this.chargerCertifications(0);
    this.chargerSimulations(0);
  }

  protected selectionnerSection(event: MouseEvent, section: SectionApprenant): void {
    this.sectionActive.set(section);
    this.revelerOnglet(section, false, event.currentTarget as HTMLElement);
  }

  protected naviguerOnglets(event: KeyboardEvent, section: SectionApprenant): void {
    const index = this.onglets.findIndex((onglet) => onglet.id === section);
    let prochainIndex = index;
    if (event.key === 'ArrowRight') prochainIndex = (index + 1) % this.onglets.length;
    else if (event.key === 'ArrowLeft') prochainIndex = (index - 1 + this.onglets.length) % this.onglets.length;
    else if (event.key === 'Home') prochainIndex = 0;
    else if (event.key === 'End') prochainIndex = this.onglets.length - 1;
    else return;

    event.preventDefault();
    const prochain = this.onglets[prochainIndex]!.id;
    this.sectionActive.set(prochain);
    this.revelerOnglet(prochain, true, event.currentTarget as HTMLElement);
  }

  protected totalOnglet(section: SectionApprenant): number | string {
    switch (section) {
      case 'inscriptions': return this.total(this.inscriptions.reponse());
      case 'evaluations': return this.total(this.evaluations.reponse());
      case 'certifications': return this.total(this.certifications.reponse());
      case 'simulations': return this.total(this.simulations.reponse());
    }
  }

  protected reessayer(section: SectionApprenant): void {
    switch (section) {
      case 'inscriptions': this.chargerInscriptions(this.inscriptions.pageDemandee()); break;
      case 'evaluations': this.chargerEvaluations(this.evaluations.pageDemandee()); break;
      case 'certifications': this.chargerCertifications(this.certifications.pageDemandee()); break;
      case 'simulations': this.chargerSimulations(this.simulations.pageDemandee()); break;
    }
  }

  protected pagePrecedente(section: SectionApprenant, page: TrainingPageResponse<unknown>): void {
    if (page.first) return;
    this.chargerSection(section, page.page - 1);
  }

  protected pageSuivante(section: SectionApprenant, page: TrainingPageResponse<unknown>): void {
    if (page.last) return;
    this.chargerSection(section, page.page + 1);
  }

  protected titreFormation(titre: string | null): string {
    return titre?.trim() || 'Titre non renseigné';
  }

  protected peutSeDesinscrire(inscription: InscriptionHistoriqueResponse): boolean {
    return !inscription.sessionAnnuleeLe && !sessionCommencee(inscription);
  }

  protected desinscrire(inscription: InscriptionHistoriqueResponse): void {
    if (this.desinscriptionEnCours()) return;
    this.confirm.demander({
      titre: 'Se désinscrire de cette session ?',
      texte: `Votre place pour « ${this.titreFormation(inscription.formationTitre)} » sera libérée.`,
      action: 'Se désinscrire',
    }).subscribe((reponse) => {
      if (reponse === null) return;
      this.desinscriptionEnCours.set(inscription.inscriptionId);
      this.trainingApi.desinscrire(inscription.sessionId).subscribe({
        next: () => {
          this.desinscriptionEnCours.set(null);
          this.toast.ok('Désinscription enregistrée.');
          this.chargerInscriptions(0);
        },
        error: () => this.desinscriptionEnCours.set(null),
      });
    });
  }

  protected etatCertification(certification: CertificationResponse): string {
    return certification.revoqueeLe ? 'Révoquée' : certification.valide ? 'Valide' : 'Expirée';
  }

  protected ouvrirDetailInscription(inscription: InscriptionHistoriqueResponse): void {
    this.ouvrirDetail({ type: 'inscription', inscription });
  }

  protected ouvrirDetailSimulation(execution: SimulationExecutionHistoriqueResponse): void {
    this.ouvrirDetail({ type: 'simulation', execution });
  }

  protected libelleStatutSimulation(statut: SimulationExecutionHistoriqueResponse['statut']): string {
    return statut === 'EN_COURS' ? 'En cours' : 'Terminée';
  }

  protected dateCivile(jour: string): string {
    return formaterDateCivile(jour);
  }

  protected telechargerCertification(certification: CertificationResponse): void {
    if (!this.auth.hasRole('APPRENANT') || this.telechargementPdf()) return;
    this.telechargementPdf.set(certification.id);
    this.erreurPdf.set(null);
    const contexte = new HttpContext().set(ERREUR_GEREE, true);
    this.certificationApi.telechargerPdf(certification.id, contexte).subscribe({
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

  private chargerSection(section: SectionApprenant, page: number): void {
    switch (section) {
      case 'inscriptions': this.chargerInscriptions(page); break;
      case 'evaluations': this.chargerEvaluations(page); break;
      case 'certifications': this.chargerCertifications(page); break;
      case 'simulations': this.chargerSimulations(page); break;
    }
  }

  private revelerOnglet(section: SectionApprenant, focus: boolean, source?: HTMLElement): void {
    const tablist = source?.closest<HTMLElement>('[role="tablist"]');
    const tab = tablist?.querySelector<HTMLButtonElement>(`#onglet-espace-${section}`);
    if (!tab || !tablist) return;
    if (focus) tab.focus();

    const listRect = tablist.getBoundingClientRect();
    const tabRect = tab.getBoundingClientRect();
    if (tabRect.left < listRect.left) tablist.scrollLeft -= listRect.left - tabRect.left;
    else if (tabRect.right > listRect.right) tablist.scrollLeft += tabRect.right - listRect.right;
  }

  private chargerInscriptions(page: number): void {
    this.charger(this.inscriptions, page, () => this.trainingApi.mesInscriptions(page, PAGE_SIZE));
  }

  private chargerEvaluations(page: number): void {
    this.charger(this.evaluations, page, () => this.evaluationApi.mesTentatives(page, PAGE_SIZE));
  }

  private chargerCertifications(page: number): void {
    this.charger(this.certifications, page, () => this.certificationApi.mesCertifications(page, PAGE_SIZE));
  }

  private chargerSimulations(page: number): void {
    this.charger(this.simulations, page, () => this.simulationApi.monHistorique(page, PAGE_SIZE));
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

  private charger<T>(etat: EtatHistorique<T>, page: number, requete: () => Observable<TrainingPageResponse<T>>): void {
    if (etat.chargement()) return;
    etat.pageDemandee.set(page);
    etat.chargement.set(true);
    etat.erreur.set(false);
    requete().subscribe({
      next: (reponse) => {
        etat.reponse.set(reponse);
        etat.pageDemandee.set(reponse.page);
        etat.chargement.set(false);
      },
      error: () => {
        etat.erreur.set(true);
        etat.chargement.set(false);
      },
    });
  }

  private total<T>(reponse: TrainingPageResponse<T> | null): number | string {
    return reponse?.totalElements ?? '—';
  }

  private ouvrirDetail(data: HistoriqueDetailData): void {
    this.dialog.open<void, HistoriqueDetailData, LearnerHistoryDetailDrawer>(LearnerHistoryDetailDrawer, {
      data,
      ariaLabelledBy: 'training-history-drawer-title',
      panelClass: 'training-drawer-panel',
      width: 'min(620px, 100vw)',
      maxWidth: '100vw',
      height: '100vh',
      maxHeight: '100vh',
      positionStrategy: this.overlay.position().global().right('0').top('0'),
      autoFocus: 'first-tabbable',
      restoreFocus: true,
      backdropClass: 'dlg-fond',
    });
  }
}
