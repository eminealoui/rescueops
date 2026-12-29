import { DatePipe, DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { EMPTY, expand, reduce } from 'rxjs';
import { AuthService } from '../../../core/auth/auth.service';
import { ProgressionApi } from '../api/progression.api';
import { TrainingApi } from '../api/training.api';
import { formationParDefaut } from '../shared/libelles';
import {
  FormationResponse, ProgressionFormationResponse, StatutEtapeProgression, SuiviApprenantResponse,
  TrainingPageResponse,
} from '../data/training.models';

type Mode = 'apprenant' | 'formateur';
type FiltreAvancement = 'TOUTES' | 'A_COMMENCER' | 'EN_COURS' | 'TERMINEE' | 'SANS_ETAPE';
const PAGE_SIZE = 20;
const LEARNERS_PAGE_SIZE = 100;
const FILTRES: readonly { value: FiltreAvancement; label: string }[] = [
  { value: 'TOUTES', label: 'Tous les états' },
  { value: 'A_COMMENCER', label: 'À commencer' },
  { value: 'EN_COURS', label: 'En cours' },
  { value: 'TERMINEE', label: 'Terminée' },
  { value: 'SANS_ETAPE', label: 'Sans activité applicable' },
];

@Component({
  selector: 'app-training-progression-page',
  imports: [DatePipe, DecimalPipe, NgTemplateOutlet, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './progression-page.html',
  styleUrl: './progression-page.scss',
})
export class ProgressionPage {
  private readonly auth = inject(AuthService);
  private readonly api = inject(ProgressionApi);
  private readonly training = inject(TrainingApi);
  protected readonly peutGerer = computed(() => this.auth.hasRole('FORMATEUR') || this.auth.hasRole('ADMIN'));
  protected readonly estApprenant = computed(() => this.auth.hasRole('APPRENANT'));
  protected readonly mode = signal<Mode>(this.peutGerer() ? 'formateur' : 'apprenant');
  protected readonly filtres = FILTRES;
  protected readonly filtre = signal<FiltreAvancement>('TOUTES');
  protected readonly formations = signal<FormationResponse[]>([]);
  protected readonly chargementFormations = signal(false);
  protected readonly erreurFormations = signal(false);
  protected readonly formationId = signal('');
  protected readonly learnersPage = signal<TrainingPageResponse<SuiviApprenantResponse> | null>(null);
  protected readonly learnerProgress = signal<TrainingPageResponse<ProgressionFormationResponse> | null>(null);
  protected readonly chargement = signal(false);
  protected readonly erreur = signal(false);

  protected readonly apprenantsAffiches = computed(() => {
    const page = this.learnersPage();
    const filtre = this.filtre();
    const rows = page?.content ?? [];
    return filtre === 'TOUTES' ? rows : rows.filter((row) => this.etatAvancement(row.progression) === filtre);
  });

  constructor() {
    if (this.peutGerer()) this.chargerFormations();
    else if (this.estApprenant()) this.chargerProgressionPersonnelle(0);
  }

  protected changerMode(mode: Mode): void {
    if (mode === this.mode() || (mode === 'formateur' && !this.peutGerer()) || (mode === 'apprenant' && !this.estApprenant())) return;
    this.mode.set(mode);
    this.erreur.set(false);
    if (mode === 'formateur') {
      if (!this.formations().length) this.chargerFormations();
      else if (this.formationId()) this.chargerApprenants(0);
    } else this.chargerProgressionPersonnelle(0);
  }

  protected choisirFormation(event: Event): void {
    const id = (event.target as HTMLSelectElement).value;
    if (!this.formations().some((formation) => formation.id === id)) return;
    this.formationId.set(id);
    this.filtre.set('TOUTES');
    this.chargerApprenants(0);
  }

  protected choisirFiltre(value: FiltreAvancement): void { this.filtre.set(value); }

  protected changerPage(page: TrainingPageResponse<SuiviApprenantResponse> | TrainingPageResponse<ProgressionFormationResponse>, next: number): void {
    if (page.last && next > page.page || page.first && next < page.page) return;
    if (this.mode() === 'formateur') this.chargerApprenants(next);
    else this.chargerProgressionPersonnelle(next);
  }

  protected reessayer(): void {
    if (this.mode() === 'formateur') {
      if (!this.formations().length) this.chargerFormations();
      else if (this.formationId()) this.chargerApprenants(this.learnersPage()?.page ?? 0);
    } else this.chargerProgressionPersonnelle(this.learnerProgress()?.page ?? 0);
  }

  protected etatAvancement(progress: ProgressionFormationResponse): FiltreAvancement {
    if (progress.etapesApplicables === 0) return 'SANS_ETAPE';
    if (progress.etapesAccomplies === progress.etapesApplicables) return 'TERMINEE';
    return progress.etapesAccomplies > 0 || progress.etapes.some((step) => step.statut === 'EN_COURS')
      ? 'EN_COURS' : 'A_COMMENCER';
  }

  protected libelleAvancement(progress: ProgressionFormationResponse): string {
    switch (this.etatAvancement(progress)) {
      case 'TERMINEE': return 'Étapes terminées';
      case 'EN_COURS': return 'En cours';
      case 'A_COMMENCER': return 'À commencer';
      default: return 'Aucune étape applicable';
    }
  }

  protected libelleEtapeStatus(status: StatutEtapeProgression): string {
    switch (status) {
      case 'TERMINEE': return 'Réalisée';
      case 'EN_COURS': return 'En cours';
      default: return 'À faire';
    }
  }

  protected libelleCertification(status: string): string {
    switch (status) {
      case 'VALIDE': return 'Certification valide';
      case 'EXPIREE': return 'Certification expirée';
      case 'A_DELIVRER': return 'Réussite acquise · délivrance à effectuer';
      default: return 'Réussite QCM requise';
    }
  }

  protected nomApprenant(row: SuiviApprenantResponse): string {
    return row.apprenantDisplayName?.trim() || 'Identité indisponible';
  }

  protected titreFormation(row: ProgressionFormationResponse): string {
    return row.formationTitre?.trim() || 'Formation sans titre';
  }

  protected choisirFiltreEvenement(event: Event): void {
    this.filtre.set((event.target as HTMLSelectElement).value as FiltreAvancement);
  }

  private chargerProgressionPersonnelle(page: number): void {
    if (!this.estApprenant() || this.chargement()) return;
    this.chargement.set(true);
    this.erreur.set(false);
    this.api.maProgression(page, PAGE_SIZE).subscribe({
      next: (response) => { this.learnerProgress.set(response); this.chargement.set(false); },
      error: () => { this.erreur.set(true); this.chargement.set(false); },
    });
  }

  private chargerFormations(): void {
    if (!this.peutGerer() || this.chargementFormations()) return;
    this.chargementFormations.set(true);
    this.erreurFormations.set(false);
    this.training.formationsGestion(0, 100).pipe(
      expand((page) => page.last ? EMPTY : this.training.formationsGestion(page.page + 1, 100), 1),
      reduce((all, page) => [...all, ...page.content], [] as FormationResponse[]),
    ).subscribe({
      next: (formations) => {
        this.formations.set(formations);
        this.chargementFormations.set(false);
        const first = formationParDefaut(formations);
        if (first) {
          this.formationId.set(first.id);
          this.chargerApprenants(0);
        }
      },
      error: () => { this.erreurFormations.set(true); this.chargementFormations.set(false); },
    });
  }

  private chargerApprenants(page: number): void {
    const id = this.formationId();
    if (!this.peutGerer() || !id || this.chargement()) return;
    this.chargement.set(true);
    this.erreur.set(false);
    this.learnersPage.set(null);
    this.api.progressionFormation(id, page, LEARNERS_PAGE_SIZE).subscribe({
      next: (response) => { this.learnersPage.set(response); this.chargement.set(false); },
      error: () => { this.erreur.set(true); this.chargement.set(false); },
    });
  }
}
