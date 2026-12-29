import { HttpErrorResponse } from '@angular/common/http';
import { DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, Subscription, defaultIfEmpty, of, take } from 'rxjs';
import { Confirm, ConfirmData } from '../../../core/ui/confirm';

export function messageSimulation(erreur: unknown): string {
  if (!(erreur instanceof HttpErrorResponse)) return 'Réponse inattendue. Rechargez les données.';
  if (erreur.status === 0) return 'Connexion interrompue. Vérifiez votre connexion.';
  if (erreur.status >= 500) return 'Le service des simulations est momentanément indisponible.';
  if (erreur.status === 401) return 'Votre session a expiré. Reconnectez-vous.';
  if (erreur.status === 403) return 'Votre compte n’a pas accès à cette ressource.';
  if (erreur.status === 404) return 'Cette ressource n’est plus accessible.';
  if (erreur.status === 409) return 'Conflit avec une opération récente. Consultez le dernier état enregistré.';
  const detail = erreur.error?.detail;
  return typeof detail === 'string' && detail.trim() ? detail : 'La demande n’a pas pu aboutir.';
}

/** Une sélection plus récente invalide la lecture précédente, même si elle répond plus tard. */
export class LectureSimulation<T> {
  readonly valeur = signal<T | null>(null);
  readonly attente = signal(false);
  readonly erreur = signal<string | null>(null);
  private abonnement?: Subscription;
  private readonly destruction = inject(DestroyRef);

  vider(): void {
    this.abonnement?.unsubscribe();
    this.valeur.set(null);
    this.erreur.set(null);
    this.attente.set(false);
  }

  charger(source: Observable<T>, apres?: (valeur: T) => void): void {
    this.vider();
    this.attente.set(true);
    this.abonnement = source.pipe(takeUntilDestroyed(this.destruction)).subscribe({
      next: valeur => {
        this.attente.set(false);
        this.valeur.set(valeur);
        apres?.(valeur);
      },
      error: (erreur: unknown) => {
        this.attente.set(false);
        this.erreur.set(messageSimulation(erreur));
      },
    });
  }
}

interface Operation<T> {
  confirmation?: ConfirmData;
  verifierAvant?: () => Observable<boolean>;
  envoyer: () => Observable<T>;
  valide: (reponse: T) => boolean;
  succes: (reponse: T) => void;
}

/** Verrou synchrone dès le premier clic. Une écriture ne fait jamais l'objet d'un retry. */
export class EcritureSimulation {
  private readonly confirm = inject(Confirm);
  private readonly destruction = inject(DestroyRef);
  readonly attente = signal(false);
  readonly erreur = signal<string | null>(null);
  readonly verificationRequise = signal(false);
  actualiserALaFermeture = false;

  reinitialiser(): void {
    this.erreur.set(null);
    this.verificationRequise.set(false);
  }

  lancer<T>(operation: Operation<T>): void {
    if (this.attente() || this.verificationRequise()) return;
    this.attente.set(true);
    this.erreur.set(null);
    const choix = operation.confirmation ? this.confirm.demander(operation.confirmation) : of('');
    choix.pipe(take(1), takeUntilDestroyed(this.destruction)).subscribe(reponse => {
      if (reponse === null) {
        this.attente.set(false);
      } else if (operation.verifierAvant) {
        operation.verifierAvant().pipe(take(1), takeUntilDestroyed(this.destruction)).subscribe({
          next: actuel => {
            if (actuel) this.envoyer(operation);
            else this.bloquer('Le scénario a changé. Rechargez les révisions avant de continuer.');
          },
          error: (erreur: unknown) => {
            this.attente.set(false);
            this.erreur.set(messageSimulation(erreur) + ' Aucune modification envoyée.');
          },
        });
      } else {
        this.envoyer(operation);
      }
    });
  }

  private envoyer<T>(operation: Operation<T>): void {
    this.actualiserALaFermeture = true;
    operation.envoyer().pipe(take(1), defaultIfEmpty(null), takeUntilDestroyed(this.destruction)).subscribe({
      next: valeur => {
        if (valeur === null || !operation.valide(valeur)) {
          this.bloquer('La réponse reçue ne confirme pas l’enregistrement.');
          return;
        }
        this.attente.set(false);
        operation.succes(valeur);
      },
      error: (erreur: unknown) => {
        const statut = erreur instanceof HttpErrorResponse ? erreur.status : 0;
        if (statut === 409 || (erreur instanceof HttpErrorResponse && erreur.error?.code === 'ETAPE_INVALIDE')) {
          this.bloquer(messageSimulation(erreur));
        } else if (statut < 400 || statut === 408 || statut >= 500) {
          this.bloquer('L’enregistrement est incertain. Vérifiez le dernier état avant toute nouvelle action.');
        } else {
          this.attente.set(false);
          this.erreur.set(messageSimulation(erreur));
        }
      },
    });
  }

  private bloquer(message: string): void {
    this.actualiserALaFermeture = true;
    this.verificationRequise.set(true);
    this.attente.set(false);
    this.erreur.set(message);
  }
}
