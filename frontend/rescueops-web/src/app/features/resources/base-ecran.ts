import { Dialog } from '@angular/cdk/dialog';
import { Directive, computed, inject } from '@angular/core';
import { Observable, filter, switchMap } from 'rxjs';
import { ResourceApi } from '../../core/api/resource.api';
import { AuthService } from '../../core/auth/auth.service';
import { Confirm } from '../../core/ui/confirm';
import { ToastService } from '../../core/ui/toast.service';
import { FormulaireData, FormulaireDialog, Saisie } from './ui';

/** Comportement commun des écrans du module : saisir, confirmer, exécuter, puis recharger. */
@Directive()
export abstract class BaseEcran {
  protected readonly api = inject(ResourceApi);
  protected readonly dialog = inject(Dialog);
  private readonly confirm = inject(Confirm);
  private readonly toast = inject(ToastService);
  private readonly auth = inject(AuthService);
  protected readonly gestionnaire = computed(() => this.auth.hasAnyRole(['GESTIONNAIRE_RESSOURCES', 'ADMIN']));
  protected readonly peutReserver = computed(() => this.auth.hasAnyRole(['GESTIONNAIRE_RESSOURCES', 'OPERATEUR', 'ADMIN']));

  protected abstract charger(): void;

  protected saisir(data: FormulaireData): Observable<Saisie> {
    return this.ouvrir<Saisie>(FormulaireDialog, data);
  }

  protected ouvrir<R>(composant: Parameters<Dialog['open']>[0], data: unknown): Observable<R> {
    return this.dialog.open<R>(composant, { data, backdropClass: 'dlg-fond' }).closed.pipe(filter((r): r is R => r !== undefined && r !== null));
  }

  /** Demande confirmation avant une action destructrice. */
  protected confirmer(titre: string, texte: string, action: string, suite: () => Observable<unknown>, message: string): void {
    this.executer(this.confirm.demander({ titre, texte, action, danger: true }).pipe(filter((r) => r !== null), switchMap(suite)), message);
  }

  /** En cas d'échec, l'intercepteur a déjà affiché le message de l'API ; la liste est rechargée car elle a pu changer. */
  protected executer(action: Observable<unknown>, message: string): void {
    action.subscribe({
      next: () => {
        this.toast.ok(message);
        this.charger();
      },
      error: () => this.charger(),
    });
  }
}
