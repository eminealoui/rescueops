import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { DatePipe, DecimalPipe } from '@angular/common';
import { HttpContext, HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, linkedSignal, signal } from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { defaultIfEmpty, filter, finalize, map, switchMap, take } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { ERREUR_GEREE } from '../../../core/http/error.interceptor';
import { Confirm } from '../../../core/ui/confirm';
import { ToastService } from '../../../core/ui/toast.service';
import { CertificationApi } from '../api/certification.api';
import { EvaluationApi } from '../api/evaluation.api';
import { CertificationCreateRequest, EvaluationResponse, EvaluationResultatResponse, FormationResponse } from '../data/training.models';
import { TrainingPagination } from '../shared/training-pagination';
import { UUID, aujourdHuiUtc, erreurCertification, expirationValide, formaterDateCivile } from './certification-validation';

@Component({
  selector: 'app-delivrance-drawer',
  imports: [DatePipe, DecimalPipe, ReactiveFormsModule, TrainingPagination],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './delivrance-drawer.html',
  styleUrl: './delivrance-drawer.scss',
})
export class DelivranceDrawer {
  private readonly auth = inject(AuthService);
  private readonly evaluationsApi = inject(EvaluationApi);
  private readonly api = inject(CertificationApi);
  private readonly confirm = inject(Confirm);
  private readonly toast = inject(ToastService);
  private readonly destruction = inject(DestroyRef);
  protected readonly ref = inject<DialogRef<void>>(DialogRef);
  protected readonly formation = inject<FormationResponse>(DIALOG_DATA);
  protected readonly autorise = computed(() => this.auth.hasRole('FORMATEUR') || this.auth.hasRole('ADMIN'));
  protected readonly erreur = erreurCertification;
  protected readonly aujourdHui = aujourdHuiUtc;
  protected readonly dateCivile = formaterDateCivile;

  protected readonly evaluations = rxResource({
    params: () => this.autorise() ? this.formation.id : undefined,
    stream: ({ params }) => this.evaluationsApi.pourFormation(params, this.contexteErreurLocale()).pipe(map(qcm => {
      if (qcm.some(e => e.formationId !== params)) throw new Error('Évaluation hors formation');
      return qcm;
    })),
  });
  protected readonly evaluation = linkedSignal<EvaluationResponse | undefined>(() =>
    this.evaluations.hasValue() ? this.evaluations.value()[0] : undefined);
  protected readonly page = signal(0);
  protected readonly resultats = rxResource({
    params: () => {
      const id = this.evaluation()?.id;
      return id && this.autorise() ? { id, page: this.page() } : undefined;
    },
    stream: ({ params }) => this.evaluationsApi.resultats(params.id, params.page, 10, this.contexteErreurLocale()).pipe(map(page => {
      if (page.content.some(t => t.evaluationId !== params.id)) throw new Error('Résultat hors évaluation');
      return page;
    })),
  });
  protected readonly tentativeId = signal<string | null>(null);
  protected readonly tentative = computed(() => this.resultats.hasValue()
    ? this.resultats.value().content.find(t => t.id === this.tentativeId() && this.eligible(t))
    : undefined);
  protected readonly expiration = new FormControl('', {
    nonNullable: true, validators: [Validators.required, expirationValide],
  });
  protected readonly attente = signal(false);
  protected readonly bloque = signal(false);
  protected readonly erreurEnvoi = signal<string | null>(null);
  actualiserALaFermeture = false;

  protected eligible(t: EvaluationResultatResponse): boolean {
    return t.reussie && UUID.test(t.apprenantUserId);
  }

  protected choisirEvaluation(id: string): void {
    if (this.attente() || this.bloque() || !this.evaluations.hasValue()) return;
    const evaluation = this.evaluations.value().find(e => e.id === id);
    if (!evaluation || this.evaluation()?.id === id) return;
    this.changerPage(0);
    this.evaluation.set(evaluation);
  }

  protected changerPage(page: number): void {
    if (this.attente() || this.bloque()) return;
    this.tentativeId.set(null);
    this.expiration.reset();
    this.erreurEnvoi.set(null);
    this.page.set(page);
  }

  protected choisirTentative(t: EvaluationResultatResponse): void {
    if (this.attente() || this.bloque() || !this.eligible(t)) return;
    this.tentativeId.set(t.id);
    this.expiration.reset();
    this.erreurEnvoi.set(null);
  }

  protected delivrer(): void {
    const tentative = this.tentative();
    if (!this.autorise() || this.attente() || this.bloque() || !tentative
        || this.resultats.isLoading() || tentative.evaluationId !== this.evaluation()?.id) return;
    this.expiration.updateValueAndValidity();
    this.expiration.markAsTouched();
    if (this.expiration.invalid) return;

    const demande: CertificationCreateRequest = {
      evaluationId: tentative.evaluationId,
      titulaireUserId: tentative.apprenantUserId,
      valideJusquAu: this.expiration.value,
    };
    this.attente.set(true);
    this.erreurEnvoi.set(null);
    const date = demande.valideJusquAu.split('-').reverse().join('/');
    this.confirm.demander({
      titre: 'Délivrer cette certification ?',
      texte: 'Titulaire ' + (tentative.apprenantDisplayName?.trim() || 'identité indisponible')
        + '. La certification sera valide jusqu’au ' + date + ' inclus.',
      action: 'Délivrer',
    }).pipe(
      take(1),
      filter(accord => accord !== null && this.autorise() && this.tentative()?.id === tentative.id),
      switchMap(() => {
        this.ref.disableClose = true;
        this.actualiserALaFermeture = true;
        return this.api.delivrer(demande, this.contexteErreurLocale()).pipe(defaultIfEmpty(null));
      }),
      takeUntilDestroyed(this.destruction),
      finalize(() => {
        this.ref.disableClose = false;
        this.attente.set(false);
      }),
    ).subscribe({
      next: certificat => {
        if (!certificat?.id || certificat.formationId !== this.formation.id
            || certificat.evaluationId !== demande.evaluationId || certificat.titulaireUserId !== demande.titulaireUserId
            || certificat.valideJusquAu !== demande.valideJusquAu) {
          this.envoiIncertain();
          return;
        }
        this.toast.ok('Certification délivrée.');
        this.ref.close();
      },
      error: (erreur: unknown) => {
        if (!(erreur instanceof HttpErrorResponse) || erreur.status < 400 || erreur.status === 408 || erreur.status >= 500) {
          this.envoiIncertain();
          return;
        }
        this.bloque.set(erreur.status === 409);
        this.erreurEnvoi.set(erreurCertification(erreur));
      },
    });
  }

  private envoiIncertain(): void {
    this.bloque.set(true);
    this.erreurEnvoi.set('La délivrance n’a pas pu être confirmée. Vérifiez les certifications de la formation avant toute nouvelle demande.');
  }

  private contexteErreurLocale(): HttpContext {
    return new HttpContext().set(ERREUR_GEREE, true);
  }
}
