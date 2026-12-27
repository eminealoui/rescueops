import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { catchError, concatMap, filter, from, map, of, switchMap, tap, toArray } from 'rxjs';
import { DispatchApi } from '../../core/api/dispatch.api';
import { AffectationResponse, RecommandationResponse, StatistiquesDispatch, codeCourt } from '../../core/api/models';
import { ResourceApi } from '../../core/api/resource.api';
import { LigneDisponibilite } from '../../core/api/resource.models';
import { Confirm } from '../../core/ui/confirm';
import { ToastService } from '../../core/ui/toast.service';
import { StatutAffectationTag, libelleAmbulance } from './ui/dispatch-widgets';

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
  private readonly ressources = inject(ResourceApi);
  private readonly confirm = inject(Confirm);
  private readonly toast = inject(ToastService);

  protected readonly statistiques = signal<StatistiquesDispatch | null>(null);
  protected readonly affectations = signal<AffectationResponse[]>([]);
  protected readonly recommandations = signal<RecommandationResponse[]>([]);
  protected readonly ambulances = signal<LigneDisponibilite[]>([]);
  protected readonly libelle = libelleAmbulance;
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

  /** Identifiants cochés. Les affectations confirmées ne sont pas sélectionnables. */
  private readonly coches = signal<ReadonlySet<number | string>>(new Set());
  protected readonly selectionnables = computed(() => this.affectations().filter((a) => a.statut !== 'CONFIRMEE'));
  protected readonly selection = computed(() => this.selectionnables().filter((a) => this.coches().has(a.id)));
  protected readonly toutCoche = computed(
    () => this.selectionnables().length > 0 && this.selection().length === this.selectionnables().length,
  );

  protected readonly form = new FormGroup({
    ressourceId: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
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
    this.ressources.disponibilites().subscribe((l) => this.ambulances.set(l));
  }

  protected modifier(a: AffectationResponse): void {
    // Une ressource qui n'existe pas dans ms-resource est écartée : il faut alors choisir une vraie ambulance.
    const connue = this.ambulances().some((l) => l.ambulance.id === a.ressourceId);
    this.form.setValue({
      ressourceId: connue ? a.ressourceId : '',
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
        ressourceId: v.ressourceId,
        typeRessource: 'AMBULANCE',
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

  protected estCochee(a: AffectationResponse): boolean {
    return this.coches().has(a.id);
  }

  protected cocher(a: AffectationResponse): void {
    this.coches.update((actuel) => {
      const suivant = new Set(actuel);
      if (!suivant.delete(a.id)) suivant.add(a.id);
      return suivant;
    });
  }

  protected toutCocher(): void {
    this.coches.set(new Set(this.toutCoche() ? [] : this.selectionnables().map((a) => a.id)));
  }

  protected toutDecocher(): void {
    this.coches.set(new Set());
  }

  protected supprimerSelection(): void {
    const cibles = this.selection();
    if (!cibles.length) return;
    this.confirm
      .demander({
        titre: 'Supprimer la sélection ?',
        texte: `${cibles.length} affectation(s) seront définitivement supprimées.`,
        action: 'Supprimer',
        danger: true,
      })
      .pipe(
        filter((r) => r !== null),
        tap(() => this.envoi.set(true)),
        // Une par une : un échec (toast de l'intercepteur) n'empêche pas les suivantes.
        switchMap(() =>
          from(cibles).pipe(
            concatMap((a) =>
              this.api.supprimerAffectation(String(a.id)).pipe(
                map(() => true),
                catchError(() => of(false)),
              ),
            ),
            toArray(),
          ),
        ),
      )
      .subscribe((resultats) => {
        this.envoi.set(false);
        this.fermer();
        this.toutDecocher();
        this.toast.ok(`${resultats.filter(Boolean).length} affectation(s) supprimée(s).`);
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
