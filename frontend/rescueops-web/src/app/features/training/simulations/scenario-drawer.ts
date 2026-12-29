import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { DatePipe } from '@angular/common';
import { afterNextRender, ChangeDetectionStrategy, Component, computed, ElementRef, inject, Injector, signal, viewChild } from '@angular/core';
import { map } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { ToastService } from '../../../core/ui/toast.service';
import { SimulationApi } from '../api/simulation.api';
import {
  SimulationScenarioGestionResponse as Revision, SimulationScenarioRequest, SimulationScenarioResumeResponse,
} from '../data/training.models';
import { ScenarioEditor } from './scenario-editor';
import { estRevision, libelleTransition, obstaclePublication } from './simulation-parcours';
import { EcritureSimulation, LectureSimulation } from './simulation-requetes';

export interface ScenarioData {
  formationId: string;
  formationTitre: string;
  resume: SimulationScenarioResumeResponse | null;
  brouillonExistant: boolean;
}

@Component({
  selector: 'app-scenario-drawer',
  imports: [DatePipe, ScenarioEditor],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './scenario-drawer.html',
  styleUrl: './simulation-drawer.scss',
})
export class ScenarioDrawer {
  private readonly api = inject(SimulationApi);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly injector = inject(Injector);
  private readonly contenu = viewChild.required<ElementRef<HTMLElement>>('contenu');
  protected readonly ref = inject<DialogRef<void>>(DialogRef);
  protected readonly data = inject<ScenarioData>(DIALOG_DATA);
  protected readonly revision = new LectureSimulation<Revision>();
  protected readonly edition = signal(!this.data.resume);
  protected readonly gestion = computed(() => this.auth.hasRole('ADMIN') || this.auth.hasRole('FORMATEUR'));
  protected readonly peutReviser = computed(() =>
    this.revision.valeur()?.statut === 'PUBLIEE' && !this.data.brouillonExistant);
  protected readonly obstacle = computed(() => {
    const detail = this.revision.valeur();
    return detail?.statut === 'BROUILLON' ? obstaclePublication(detail) : null;
  });
  protected readonly destination = libelleTransition;
  readonly ecriture = new EcritureSimulation();

  constructor() {
    if (this.data.resume) this.charger();
  }

  protected charger(): void {
    const resume = this.data.resume;
    if (!resume || !this.gestion() || resume.formationId !== this.data.formationId) return;
    this.revision.charger(this.api.detail(resume.id).pipe(map(detail => {
      if (!estRevision(detail) || detail.id !== resume.id || detail.scenarioKey !== resume.scenarioKey
        || detail.formationId !== resume.formationId || detail.revision !== resume.revision) {
        throw new Error('Révision inattendue');
      }
      return detail;
    })));
  }

  protected editer(actif: boolean): void {
    if (this.ecriture.attente() || this.ecriture.verificationRequise()) return;
    const source = this.revision.valeur();
    if (!source || (source.statut !== 'BROUILLON' && !this.peutReviser())) return;
    this.edition.set(actif);
    this.ecriture.reinitialiser();
    this.recentrer();
  }

  protected enregistrer(contenu: SimulationScenarioRequest): void {
    if (!this.gestion() || !this.edition()) return;
    const source = this.revision.valeur();
    if (!source && this.data.resume) return;
    if (source && source.statut !== 'BROUILLON' && !this.peutReviser()) return;
    this.ecriture.lancer({
      verifierAvant: source ? () => this.verifierRevision(source) : undefined,
      envoyer: () => source
        ? this.api.enregistrerBrouillon(source.scenarioKey, contenu)
        : this.api.creerBrouillon(this.data.formationId, contenu),
      valide: retour => estRevision(retour) && retour.formationId === this.data.formationId
        && retour.statut === 'BROUILLON' && retour.titre === contenu.titre
        && (!source || (retour.scenarioKey === source.scenarioKey && (source.statut === 'BROUILLON'
          ? retour.id === source.id && retour.revision === source.revision
          : retour.id !== source.id && retour.revision > source.revision))),
      succes: retour => {
        this.revision.valeur.set(retour);
        this.edition.set(false);
        this.toast.ok('Brouillon enregistré.');
        this.recentrer();
      },
    });
  }

  protected publier(): void {
    const source = this.revision.valeur();
    if (!this.gestion() || this.edition() || source?.statut !== 'BROUILLON' || this.obstacle()) return;
    this.ecriture.lancer({
      confirmation: {
        titre: 'Publier cette révision ?',
        texte: 'La révision ' + source.revision + ' deviendra définitive. La publication précédente, si elle existe, sera archivée.',
        action: 'Publier',
      },
      verifierAvant: () => this.verifierRevision(source),
      envoyer: () => this.api.publier(source.scenarioKey),
      valide: retour => estRevision(retour) && retour.statut === 'PUBLIEE' && retour.id === source.id
        && retour.formationId === source.formationId && retour.scenarioKey === source.scenarioKey
        && retour.revision === source.revision && !!retour.publieLe,
      succes: retour => {
        this.revision.valeur.set(retour);
        this.toast.ok('Révision publiée.');
        this.recentrer();
      },
    });
  }

  // Le PUT cible la clé du scénario et remplace tout brouillon existant.
  private verifierRevision(source: Revision) {
    if (source.statut === 'PUBLIEE') {
      return this.api.pourFormation(source.formationId).pipe(map(liste =>
        liste.some(r => r.id === source.id && r.statut === 'PUBLIEE' && r.scenarioKey === source.scenarioKey)
        && !liste.some(r => r.scenarioKey === source.scenarioKey && r.statut === 'BROUILLON')));
    }
    return this.api.detail(source.id).pipe(map(actuel => estRevision(actuel)
      && actuel.id === source.id && actuel.scenarioKey === source.scenarioKey && actuel.formationId === source.formationId
      && actuel.statut === 'BROUILLON' && actuel.revision === source.revision && actuel.titre === source.titre
      && actuel.niveau === source.niveau && actuel.description === source.description
      && JSON.stringify(actuel.situations) === JSON.stringify(source.situations)));
  }

  private recentrer(): void {
    afterNextRender(() => {
      const zone = this.contenu().nativeElement;
      zone.scrollTop = 0;
      (zone.querySelector<HTMLElement>('input') ?? zone).focus();
    }, { injector: this.injector });
  }
}
