import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { filter, switchMap } from 'rxjs';
import { DispatchApi } from '../../core/api/dispatch.api';
import { AffectationResponse, RecommandationResponse, StatistiquesDispatch, codeCourt } from '../../core/api/models';
import { Confirm } from '../../core/ui/confirm';
import { ToastService } from '../../core/ui/toast.service';
import { StatutAffectationTag } from './ui/dispatch-widgets';

/** Back-office du Module 3 (ADMIN) : indicateurs, correction et suppression, purge des recommandations. */
@Component({
  selector: 'app-administration-dispatch',
  imports: [ReactiveFormsModule, DatePipe, StatutAffectationTag],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './administration.html',
  styleUrl: './administration.scss',
})
export class AdministrationDispatch {
  private readonly api = inject(DispatchApi);
  private readonly confirm = inject(Confirm);
  private readonly toast = inject(ToastService);

  protected readonly statistiques = signal<StatistiquesDispatch | null>(null);
  protected readonly affectations = signal<AffectationResponse[]>([]);
  protected readonly recommandations = signal<RecommandationResponse[]>([]);
  protected readonly edition = signal<AffectationResponse | null>(null);
  protected readonly envoi = signal(false);

  /** Recommandations regroupées par incident : la purge s'applique à un incident entier. */
  protected readonly parIncident = computed(() => {
    const groupes = new Map<string, RecommandationResponse[]>();
    for (const r of this.recommandations()) {
      groupes.set(r.incidentId, [...(groupes.get(r.incidentId) ?? []), r]);
    }
    return [...groupes].map(([incidentId, liste]) => ({ incidentId, liste }));
  });

  protected readonly form = new FormGroup({
    ressourceId: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(100)] }),
    typeRessource: new FormControl('', { nonNullable: true }),
    justification: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(1000)] }),
  });

  constructor() {
    this.charger();
  }

  protected charger(): void {
    // Les erreurs HTTP sont affichées par errorInterceptor.
    this.api.statistiques().subscribe((s) => this.statistiques.set(s));
    this.api.listerAffectations().subscribe((a) => this.affectations.set(a));
    this.api.listerRecommandations().subscribe((r) => this.recommandations.set(r));
  }

  protected modifier(a: AffectationResponse): void {
    this.form.setValue({
      ressourceId: a.ressourceId,
      typeRessource: a.typeRessource ?? '',
      justification: a.justification ?? '',
    });
    this.edition.set(a);
  }

  protected fermer(): void {
    this.edition.set(null);
  }

  protected enregistrer(): void {
    const affectation = this.edition();
    if (!affectation || this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    this.envoi.set(true);
    this.api
      .modifierAffectation(String(affectation.id), {
        ressourceId: v.ressourceId.trim(),
        typeRessource: v.typeRessource || null,
        justification: v.justification.trim() || null,
      })
      .subscribe({
        next: () => {
          this.envoi.set(false);
          this.fermer();
          this.toast.ok(`Affectation ${this.code(affectation.id)} modifiée.`);
          this.charger();
        },
        error: () => this.envoi.set(false),
      });
  }

  protected supprimer(a: AffectationResponse): void {
    this.confirm
      .demander({
        titre: 'Supprimer cette affectation ?',
        texte: `${this.code(a.id)} sera définitivement supprimée.`,
        action: 'Supprimer',
        danger: true,
      })
      .pipe(
        filter((r) => r !== null),
        switchMap(() => this.api.supprimerAffectation(String(a.id))),
      )
      .subscribe(() => {
        if (this.edition()?.id === a.id) this.fermer();
        this.toast.ok(`Affectation ${this.code(a.id)} supprimée.`);
        this.charger();
      });
  }

  protected purger(incidentId: string): void {
    this.confirm
      .demander({
        titre: 'Purger les recommandations ?',
        texte: `Toutes les recommandations de l'incident ${incidentId} seront supprimées.`,
        action: 'Purger',
        danger: true,
      })
      .pipe(
        filter((r) => r !== null),
        switchMap(() => this.api.purgerRecommandations(incidentId)),
      )
      .subscribe(() => {
        this.toast.ok('Recommandations supprimées.');
        this.charger();
      });
  }

  protected code(id: number | string): string {
    return codeCourt('AFF', id);
  }
}
