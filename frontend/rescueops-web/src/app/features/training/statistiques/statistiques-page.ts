import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { HttpContext } from '@angular/common/http';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EChartsCoreOption } from 'echarts/core';
import { EMPTY, Subject, catchError, concatMap, finalize, from, map, switchMap, tap, toArray } from 'rxjs';
import { NgxEchartsDirective, provideEchartsCore } from 'ngx-echarts';
import { TrainingApi } from '../api/training.api';
import { ERREUR_GEREE } from '../../../core/http/error.interceptor';
import { FormationResponse, StatistiquesFormation, StatistiquesPointSerie, StatistiquesRequest, StatistiquesResponse, TrainingPageResponse } from '../data/training.models';
import { TrainingPagination } from '../shared/training-pagination';
import { ThemeService } from '../../../core/theme/theme.service';
import { construireExportCsv, CsvExportFile } from './statistiques-export';
import { construireDocumentRapport, imprimerDocumentDansIframe } from './statistiques-print';
import {
  echarts,
  MesureSerie,
  optionsCapacite,
  optionsCertifications,
  optionsEvolution,
  optionsPerformances,
  optionsRepartition,
  StatistiquesPalette,
  TypeSerie,
  UniteSerie,
} from './statistiques-echarts';

type IndicateurSerie =
  | 'formationsCreees'
  | 'sessions'
  | 'placesOffertes'
  | 'inscriptionsRetenues'
  | 'tauxRemplissage'
  | 'inscriptions'
  | 'apprenantsDistincts'
  | 'tentativesQcm'
  | 'tentativesReussies'
  | 'tauxReussiteQcm'
  | 'scoreMoyenQcm'
  | 'certificationsDelivrees'
  | 'simulationsDemarrees'
  | 'simulationsTerminees'
  | 'scoreMoyenSimulationsTerminees';

interface OptionIndicateur {
  id: IndicateurSerie;
  libelle: string;
  unite: UniteSerie;
}

interface TrancheFormation {
  libelle: string;
  nombre: number;
  pourcentage: number;
  couleur: string;
}

const TAILLE_PAGE_FORMATIONS = 20;
const TAILLE_PAGE_CHOIX = 100;
const TAILLE_PAGE_EXPORT = 100;
const JOURS_MAX = 366;
const MAX_FORMATIONS_GRAPHIQUE = 5;
const JOURS_A_VENIR = 90;

const INDICATEURS_SERIE: readonly OptionIndicateur[] = [
  { id: 'formationsCreees', libelle: 'Formations créées', unite: 'nombre' },
  { id: 'sessions', libelle: 'Sessions', unite: 'nombre' },
  { id: 'placesOffertes', libelle: 'Places offertes', unite: 'nombre' },
  { id: 'inscriptionsRetenues', libelle: 'Inscriptions retenues en session', unite: 'nombre' },
  { id: 'tauxRemplissage', libelle: 'Remplissage des sessions', unite: 'taux' },
  { id: 'inscriptions', libelle: 'Inscriptions', unite: 'nombre' },
  { id: 'apprenantsDistincts', libelle: 'Apprenants distincts', unite: 'nombre' },
  { id: 'tentativesQcm', libelle: 'Tentatives de QCM', unite: 'nombre' },
  { id: 'tentativesReussies', libelle: 'Tentatives QCM réussies', unite: 'nombre' },
  { id: 'tauxReussiteQcm', libelle: 'Réussite aux QCM', unite: 'taux' },
  { id: 'scoreMoyenQcm', libelle: 'Score moyen aux QCM', unite: 'score' },
  { id: 'certificationsDelivrees', libelle: 'Certifications délivrées', unite: 'nombre' },
  { id: 'simulationsDemarrees', libelle: 'Simulations démarrées', unite: 'nombre' },
  { id: 'simulationsTerminees', libelle: 'Simulations terminées', unite: 'nombre' },
  { id: 'scoreMoyenSimulationsTerminees', libelle: 'Score moyen des simulations terminées', unite: 'score' },
];

@Component({
  selector: 'app-training-statistiques-page',
  imports: [ReactiveFormsModule, TrainingPagination, NgxEchartsDirective],
  providers: [provideEchartsCore({ echarts })],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './statistiques-page.html',
  styleUrl: './statistiques-page.scss',
})
export class StatistiquesPage implements OnInit {
  private readonly api = inject(TrainingApi);
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly themeService = inject(ThemeService);
  private readonly requetes = new Subject<StatistiquesRequest>();
  private readonly requetesFormations = new Subject<number>();
  private readonly aujourdhuiUtc = new Date().toISOString().slice(0, 10);

  protected readonly du = new FormControl(dateAvant(this.aujourdhuiUtc, 29), { nonNullable: true });
  protected readonly au = new FormControl(this.aujourdhuiUtc, { nonNullable: true });
  protected readonly formationId = new FormControl('', { nonNullable: true });
  protected readonly indicateurAjout = new FormControl<IndicateurSerie | ''>('', { nonNullable: true });
  protected readonly typeGraphique = signal<TypeSerie>('bar');
  protected readonly seriesSelection = signal<IndicateurSerie[]>(['inscriptions']);
  protected readonly masquerSansActivite = signal(false);
  protected readonly afficherToutesFormationsGraphiques = signal(false);
  protected readonly indicateursSerie = INDICATEURS_SERIE;

  protected readonly donnees = signal<StatistiquesResponse | null>(null);
  protected readonly chargement = signal(false);
  protected readonly erreur = signal<unknown | null>(null);
  protected readonly pageChoix = signal<TrainingPageResponse<FormationResponse> | null>(null);
  protected readonly chargementChoix = signal(false);
  protected readonly erreurChoix = signal<unknown | null>(null);
  protected readonly formationSelectionnee = signal<FormationResponse | null>(null);
  protected readonly erreurFiltres = signal<string | null>(null);
  protected readonly requeteActive = signal<StatistiquesRequest | null>(null);
  protected readonly operationExport = signal<'excel' | 'synthese' | 'details' | 'pdf' | null>(null);
  protected readonly erreurExport = signal<string | null>(null);
  protected readonly confirmationExport = signal<string | null>(null);

  protected readonly paletteGraphiques = computed<StatistiquesPalette>(() => {
    const theme = this.themeService.theme();
    const style = this.document.defaultView?.getComputedStyle(this.document.documentElement);
    const token = (name: string, fallback: string) => style?.getPropertyValue(name).trim() || fallback;
    return {
      brand: token('--brand', '#17698a'),
      brandText: theme === 'dark' ? '#0b1a1f' : '#ffffff',
      cyan: token('--cyan', theme === 'dark' ? '#54c4df' : '#0e7490'),
      violet: theme === 'dark' ? '#b7a0ff' : '#7047b8',
      ok: token('--ok', '#1e7a52'),
      warning: token('--warn', '#d99a00'),
      muted: token('--text-3', '#7a837f'),
      text: token('--text', '#111418'),
      textMuted: token('--text-2', '#4a5250'),
      line: token('--line', '#e4e1d8'),
      police: token('--font-ui', 'sans-serif'),
    };
  });

  protected readonly optionsFormations = computed(() => {
    const formations = this.pageChoix()?.content ?? [];
    const selection = this.formationSelectionnee();
    if (selection && !formations.some((formation) => formation.id === selection.id)) {
      return [selection, ...formations];
    }
    return formations;
  });

  protected readonly optionsAjoutSerie = computed(() => {
    const selection = this.seriesSelection();
    const unite = INDICATEURS_SERIE.find((option) => option.id === selection[0])?.unite;
    return INDICATEURS_SERIE.filter((option) => option.unite === unite && !selection.includes(option.id));
  });

  protected readonly mesuresSelectionnees = computed<MesureSerie[]>(() => {
    const points = this.donnees()?.series ?? [];
    return this.seriesSelection().map((id) => {
      const option = INDICATEURS_SERIE.find((item) => item.id === id)!;
      return { id, label: option.libelle, unite: option.unite, values: points.map((point) => valeurSerie(point, id)) };
    });
  });

  protected readonly aDesValeursSelectionnees = computed(() =>
    this.mesuresSelectionnees().some((serie) => serie.values.some((value) => value !== null)),
  );

  protected readonly aucuneActiviteSelectionnee = computed(() => {
    const values = this.mesuresSelectionnees().flatMap((serie) => serie.values);
    return values.some((value) => value !== null) && values.every((value) => value === null || value === 0);
  });

  protected readonly optionsEvolution = computed<EChartsCoreOption>(() => optionsEvolution(
    this.donnees()?.series ?? [], this.mesuresSelectionnees(), this.typeGraphique(), this.paletteGraphiques(),
  ));

  protected readonly repartitionFormations = computed<TrancheFormation[]>(() => {
    const stats = this.donnees()?.indicateurs.formations;
    if (!stats || stats.total <= 0) return [];
    const palette = this.paletteGraphiques();
    return [
      { libelle: 'Publiées', nombre: stats.publiees, couleur: palette.brand },
      { libelle: 'Brouillons', nombre: stats.brouillons, couleur: palette.warning },
      { libelle: 'Archivées', nombre: stats.archivees, couleur: palette.violet },
    ].map((item) => ({ ...item, pourcentage: (item.nombre / stats.total) * 100 }));
  });

  protected readonly optionsRepartition = computed<EChartsCoreOption>(() => {
    const stats = this.donnees()?.indicateurs.formations;
    const data = this.repartitionFormations().map((item) => ({ label: item.libelle, value: item.nombre, percent: item.pourcentage, color: item.couleur }));
    return optionsRepartition(data, stats?.total ?? 0, this.paletteGraphiques());
  });

  protected readonly performancesDisponibles = computed(() => {
    const rows = this.donnees()?.formations.content ?? [];
    return this.masquerSansActivite()
      ? rows.filter(aUneActivitePerformance)
      : rows;
  });

  protected readonly performancesGraphique = computed(() => {
    const rows = this.performancesDisponibles();
    return this.afficherToutesFormationsGraphiques() ? rows : rows.slice(0, MAX_FORMATIONS_GRAPHIQUE);
  });

  protected readonly certificationsDisponibles = computed(() => {
    const rows = this.donnees()?.formations.content ?? [];
    return this.masquerSansActivite()
      ? rows.filter((formation) => aUneActiviteCertification(formation))
      : rows;
  });

  protected readonly certificationsGraphique = computed(() => {
    const rows = this.certificationsDisponibles();
    return this.afficherToutesFormationsGraphiques() ? rows : rows.slice(0, MAX_FORMATIONS_GRAPHIQUE);
  });

  protected readonly optionsPerformances = computed<EChartsCoreOption>(() => optionsPerformances(
    this.performancesGraphique(), this.paletteGraphiques(),
  ));

  protected readonly optionsCertifications = computed<EChartsCoreOption>(() => optionsCertifications(
    this.certificationsGraphique(), this.paletteGraphiques(),
  ));

  protected readonly hauteurGraphiquesFormation = computed(() => `${Math.max(220, Math.max(this.performancesGraphique().length, this.certificationsGraphique().length) * 39 + 74)}px`);

  protected readonly graphiquesOntPlusDeCinqFormations = computed(() =>
    this.performancesDisponibles().length > MAX_FORMATIONS_GRAPHIQUE
      || this.certificationsDisponibles().length > MAX_FORMATIONS_GRAPHIQUE,
  );

  protected readonly placesSessions = computed(() => {
    const sessions = this.donnees()?.indicateurs.sessions;
    if (!sessions) return null;
    const inscrites = sessions.inscriptionsRetenues;
    const places = sessions.placesOffertes;
    const disponibles = Math.max(0, places - inscrites);
    return {
      inscrites,
      places,
      disponibles,
      depassement: Math.max(0, inscrites - places),
      taux: sessions.tauxRemplissage,
      avecVolume: inscrites > 0 || places > 0,
    };
  });

  protected readonly optionsCapacite = computed<EChartsCoreOption | null>(() => {
    const places = this.placesSessions();
    return places ? optionsCapacite(places.inscrites, places.disponibles, this.paletteGraphiques()) : null;
  });

  protected readonly raccourciActif = computed<number | null>(() => {
    const request = this.requeteActive();
    if (!request || request.au !== this.aujourdhuiUtc) return null;
    return [7, 30, 90, 365].find((jours) => request.du === dateAvant(request.au, jours - 1)) ?? null;
  });

  protected readonly periodeAVenirActive = computed(() => {
    const request = this.requeteActive();
    return request?.du === this.aujourdhuiUtc && request.au === dateAvant(this.aujourdhuiUtc, 1 - JOURS_A_VENIR);
  });

  protected readonly portee = computed(() => {
    const value = this.donnees()?.perimetre.portee;
    if (value === 'TOUTES_FORMATIONS') return 'Toutes les formations';
    if (value === 'FORMATIONS_DU_FORMATEUR') return 'Mes formations';
    return '';
  });

  constructor() {
    this.requetes.pipe(
      switchMap((request) => {
        this.chargement.set(true);
        this.erreur.set(null);
        this.donnees.set(null);
        return this.api.statistiques(request, new HttpContext().set(ERREUR_GEREE, true)).pipe(
          tap((response) => {
            this.donnees.set(response);
            this.afficherToutesFormationsGraphiques.set(false);
          }),
          catchError((error: unknown) => {
            this.erreur.set(error);
            return EMPTY;
          }),
          finalize(() => this.chargement.set(false)),
        );
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe();

    this.requetesFormations.pipe(
      switchMap((page) => {
        this.chargementChoix.set(true);
        this.erreurChoix.set(null);
        return this.api.formationsGestion(page, TAILLE_PAGE_CHOIX, new HttpContext().set(ERREUR_GEREE, true)).pipe(
          tap((response) => this.pageChoix.set(response)),
          catchError((error: unknown) => {
            this.erreurChoix.set(error);
            return EMPTY;
          }),
          finalize(() => this.chargementChoix.set(false)),
        );
      }),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe();
  }

  ngOnInit(): void {
    this.chargerFormations(0);
    this.appliquerFiltres();
  }

  protected appliquerFiltres(): void {
    const debut = this.du.value;
    const fin = this.au.value;
    const erreur = validerPeriode(debut, fin);
    if (erreur) {
      this.erreurFiltres.set(erreur);
      return;
    }

    this.erreurFiltres.set(null);
    const request: StatistiquesRequest = {
      du: debut,
      au: fin,
      page: 0,
      size: TAILLE_PAGE_FORMATIONS,
      ...(this.formationId.value ? { formationId: this.formationId.value } : {}),
    };
    this.requeteActive.set(request);
    this.requetes.next(request);
  }

  protected appliquerRaccourci(jours: number): void {
    this.au.setValue(this.aujourdhuiUtc);
    this.du.setValue(dateAvant(this.aujourdhuiUtc, jours - 1));
    this.appliquerFiltres();
  }

  /** Les sessions sont comptées à leur date de début : celles qui sont planifiées demandent une période future. */
  protected appliquerPeriodeAVenir(): void {
    this.du.setValue(this.aujourdhuiUtc);
    this.au.setValue(dateAvant(this.aujourdhuiUtc, 1 - JOURS_A_VENIR));
    this.appliquerFiltres();
  }

  protected reinitialiserFiltres(): void {
    this.du.setValue(dateAvant(this.aujourdhuiUtc, 29));
    this.au.setValue(this.aujourdhuiUtc);
    this.formationId.setValue('');
    this.formationSelectionnee.set(null);
    this.erreurFiltres.set(null);
    this.chargerFormations(0);
    this.appliquerFiltres();
  }

  protected changerPage(page: number): void {
    if (this.operationExport()) return;
    const active = this.requeteActive();
    if (!active || page < 0 || page >= (this.donnees()?.formations.totalPages ?? 0)) return;
    const request = { ...active, page };
    this.requeteActive.set(request);
    this.requetes.next(request);
  }

  protected reessayer(): void {
    const request = this.requeteActive();
    if (request) this.requetes.next(request);
  }

  protected chargerFormations(page: number): void {
    const current = this.pageChoix();
    if (page < 0 || (current && page >= current.totalPages)) return;
    this.requetesFormations.next(page);
  }

  protected choisirFormation(id: string): void {
    const formation = this.optionsFormations().find((option) => option.id === id) ?? null;
    this.formationSelectionnee.set(formation);
  }

  protected titre(formation: FormationResponse | StatistiquesFormation): string {
    const id = 'formationId' in formation ? formation.formationId : formation.id;
    return formation.titre?.trim() || `Formation ${id}`;
  }

  protected statut(statut: FormationResponse['statut']): string {
    if (statut === 'PUBLIEE') return 'Publiée';
    if (statut === 'BROUILLON') return 'Brouillon';
    return 'Archivée';
  }

  protected nombre(value: number): string {
    return new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(value);
  }

  protected mesure(value: number | null): string {
    if (value === null) return '—';
    return new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 }).format(value);
  }

  protected pourcentage(value: number | null): string {
    return value === null ? '—' : `${this.mesure(value)} %`;
  }

  protected score(value: number | null): string {
    return value === null ? '—' : `${this.mesure(value)} / 100`;
  }

  protected date(value: string): string {
    return new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short', timeZone: 'UTC' })
      .format(new Date(`${value}T00:00:00Z`));
  }

  protected intervalle(point: StatistiquesPointSerie): string {
    return point.debut === point.fin ? this.date(point.debut) : `${this.date(point.debut)} – ${this.date(point.fin)}`;
  }

  protected libelleSerie(id: IndicateurSerie): string {
    return INDICATEURS_SERIE.find((option) => option.id === id)?.libelle ?? '';
  }

  protected valeurSerieAffichee(point: StatistiquesPointSerie, id: IndicateurSerie): string {
    const value = valeurSerie(point, id);
    const unit = INDICATEURS_SERIE.find((option) => option.id === id)?.unite;
    if (value === null) return 'Non calculable';
    if (unit === 'taux') return this.pourcentage(value);
    if (unit === 'score') return this.score(value);
    return this.mesure(value);
  }

  protected ajouterSerie(): void {
    const id = this.indicateurAjout.value;
    if (!id) return;
    const options = this.optionsAjoutSerie();
    if (!options.some((option) => option.id === id)) return;
    this.seriesSelection.update((current) => [...current, id]);
    this.indicateurAjout.setValue('');
  }

  protected retirerSerie(id: IndicateurSerie): void {
    this.seriesSelection.update((current) => current.length > 1 ? current.filter((item) => item !== id) : current);
  }

  protected choisirTypeGraphique(type: TypeSerie): void {
    this.typeGraphique.set(type);
  }

  protected progressionOffset(value: number | null): number {
    if (value === null) return 100;
    return 100 - Math.max(0, Math.min(100, value));
  }

  protected modifierMasquageSansActivite(event: Event): void {
    this.masquerSansActivite.set((event.target as HTMLInputElement).checked);
  }

  protected basculerFormationsGraphiques(): void {
    this.afficherToutesFormationsGraphiques.update((afficher) => !afficher);
  }

  protected exporterExcel(): void {
    const request = this.requeteActive();
    if (this.operationExport() || !request) return;
    this.operationExport.set('excel');
    this.erreurExport.set(null);
    this.confirmationExport.set(null);
    this.chargerToutesFormations(request).pipe(
      switchMap(({ response, formations }) => from(
        import('./statistiques-xlsx').then((module) => module.construireClasseurStatistiques(response, formations)),
      ).pipe(map((bytes) => ({ bytes, response, nombreFormations: formations.length })))),
      tap(({ bytes, response, nombreFormations }) => {
        this.telechargerExcel(bytes, `rescueops-statistiques_${response.periode.du}_${response.periode.au}.xlsx`);
        this.confirmationExport.set(`${this.nombre(nombreFormations)} formation(s) exportée(s) dans le classeur Excel.`);
      }),
      catchError(() => {
        this.erreurExport.set('La création du classeur Excel a échoué ou une page a changé pendant le chargement. Aucun fichier incomplet n’a été téléchargé; réessayez avec les mêmes filtres.');
        return EMPTY;
      }),
      finalize(() => this.operationExport.set(null)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe();
  }

  protected exporterSyntheseCsv(): void {
    const response = this.donnees();
    if (this.operationExport() || !this.requeteActive() || !response) return;
    this.operationExport.set('synthese');
    this.erreurExport.set(null);
    this.confirmationExport.set(null);
    try {
      const fichier = construireExportCsv(response, []).synthese;
      this.telechargerCsv(fichier);
      this.confirmationExport.set('Synthèse et séries temporelles téléchargées. Dans une ancienne version d’Excel : Données → À partir d’un fichier texte/CSV, puis choisissez UTF-8 et le séparateur point-virgule.');
    } catch {
      this.erreurExport.set('Le fichier de synthèse n’a pas pu être créé. Aucun téléchargement partiel n’a été lancé; réessayez.');
    } finally {
      this.operationExport.set(null);
    }
  }

  protected exporterDetailsCsv(): void {
    if (this.operationExport() || !this.requeteActive()) return;
    this.operationExport.set('details');
    this.erreurExport.set(null);
    this.confirmationExport.set(null);
    this.chargerToutesFormations(this.requeteActive()!).pipe(
      tap(({ response, formations }) => {
        const fichier = construireExportCsv(response, formations).details;
        this.telechargerCsv(fichier);
        this.confirmationExport.set(`${formations.length} formation(s) exportée(s) dans un seul fichier.`);
      }),
      catchError(() => {
        this.erreurExport.set('L’export du détail a échoué ou les pages ont changé pendant le chargement. Aucun fichier incomplet n’a été téléchargé; réessayez avec les mêmes filtres.');
        return EMPTY;
      }),
      finalize(() => this.operationExport.set(null)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe();
  }

  protected imprimerRapport(): void {
    if (this.operationExport() || !this.requeteActive()) return;
    this.operationExport.set('pdf');
    this.erreurExport.set(null);
    this.confirmationExport.set(null);
    this.chargerToutesFormations(this.requeteActive()!).pipe(
      switchMap(({ response, formations }) => {
        const logoUrl = this.logoRapportUrl();
        const html = construireDocumentRapport(response, formations, logoUrl);
        return from(imprimerDocumentDansIframe(this.document, html)).pipe(
          tap(() => this.confirmationExport.set('Rapport isolé prêt à imprimer. Choisissez « Enregistrer au format PDF » dans la fenêtre du navigateur.')),
        );
      }),
      catchError(() => {
        this.erreurExport.set('Le rapport isolé n’a pas pu être préparé ou imprimé. Aucune impression partielle n’a été lancée; réessayez.');
        return EMPTY;
      }),
      finalize(() => this.operationExport.set(null)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe();
  }

  private logoRapportUrl(): string | null {
    try {
      const logo = new URL('logo.svg', this.document.baseURI);
      const page = new URL(this.document.baseURI);
      return logo.origin === page.origin ? logo.href : null;
    } catch {
      return null;
    }
  }

  protected messageErreur(error: unknown): string {
    const status = typeof error === 'object' && error !== null && 'status' in error
      ? Number((error as { status: unknown }).status)
      : 0;
    if (status === 400) return 'La période ou la pagination ne respecte pas les limites du service.';
    if (status === 404) return 'Cette formation est introuvable ou hors de votre périmètre.';
    if (status === 401 || status === 403) return 'Votre compte ne peut pas consulter ces statistiques.';
    return 'Les statistiques n’ont pas pu être chargées. Réessayez.';
  }

  protected get pageChoixCourante(): number {
    return this.pageChoix()?.page ?? 0;
  }

  protected get choixPeutReculer(): boolean {
    return !!this.pageChoix() && !this.pageChoix()!.first;
  }

  protected get choixPeutAvancer(): boolean {
    return !!this.pageChoix() && !this.pageChoix()!.last;
  }

  private chargerToutesFormations(request: StatistiquesRequest) {
    const requeteBase = { ...request, page: 0, size: TAILLE_PAGE_EXPORT };
    const context = new HttpContext().set(ERREUR_GEREE, true);
    return this.api.statistiques(requeteBase, context).pipe(
      switchMap((premiere) => {
        const pages = Array.from({ length: Math.max(0, premiere.formations.totalPages - 1) }, (_, index) => index + 1);
        return from(pages).pipe(
          concatMap((page) => this.api.statistiques({ ...requeteBase, page }, context).pipe(
            map((response) => {
              if (response.formations.page !== page
                || response.formations.totalElements !== premiere.formations.totalElements
                || response.formations.totalPages !== premiere.formations.totalPages
                || response.periode.du !== premiere.periode.du
                || response.periode.au !== premiere.periode.au
                || response.perimetre.portee !== premiere.perimetre.portee
                || response.perimetre.formationId !== premiere.perimetre.formationId) {
                throw new Error('La pagination a changé pendant l’export.');
              }
              return response;
            }),
          )),
          toArray(),
          map((autresPages) => {
            const formations = [premiere, ...autresPages].flatMap((response) => response.formations.content);
            const ids = new Set(formations.map((formation) => formation.formationId));
            if (formations.length !== premiere.formations.totalElements || ids.size !== formations.length) {
              throw new Error('Le détail complet n’a pas pu être réuni.');
            }
            return { response: premiere, formations };
          }),
        );
      }),
    );
  }

  private telechargerCsv(file: CsvExportFile): void {
    const view = this.document.defaultView;
    if (!view?.URL.createObjectURL || !this.document.body) throw new Error('Téléchargement indisponible.');
    const url = view.URL.createObjectURL(new Blob([file.content], { type: 'text/csv;charset=utf-8' }));
    try {
      const anchor = this.document.createElement('a');
      anchor.href = url;
      anchor.download = file.filename;
      anchor.hidden = true;
      this.document.body.append(anchor);
      anchor.click();
      anchor.remove();
    } finally {
      view.setTimeout(() => view.URL.revokeObjectURL(url), 1_000);
    }
  }

  private telechargerExcel(bytes: Uint8Array, filename: string): void {
    const view = this.document.defaultView;
    if (!view?.URL.createObjectURL || !this.document.body) throw new Error('Téléchargement indisponible.');
    const buffer = new ArrayBuffer(bytes.byteLength);
    new Uint8Array(buffer).set(bytes);
    const url = view.URL.createObjectURL(new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }));
    try {
      const anchor = this.document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      anchor.hidden = true;
      this.document.body.append(anchor);
      anchor.click();
      anchor.remove();
    } finally {
      view.setTimeout(() => view.URL.revokeObjectURL(url), 1_000);
    }
  }
}

function dateAvant(date: string, jours: number): string {
  const valeur = new Date(`${date}T00:00:00Z`);
  valeur.setUTCDate(valeur.getUTCDate() - jours);
  return valeur.toISOString().slice(0, 10);
}

function validerPeriode(debut: string, fin: string): string | null {
  const dateValide = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value)
    && !Number.isNaN(Date.parse(`${value}T00:00:00Z`))
    && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
  if (!dateValide(debut) || !dateValide(fin)) return 'Saisissez une date de début et une date de fin valides.';
  const debutMs = Date.parse(`${debut}T00:00:00Z`);
  const finMs = Date.parse(`${fin}T00:00:00Z`);
  if (debutMs > finMs) return 'La date de début doit précéder ou égaler la date de fin.';
  const jours = (finMs - debutMs) / 86_400_000 + 1;
  return jours > JOURS_MAX ? 'La période ne peut pas dépasser 366 jours.' : null;
}

function valeurSerie(point: StatistiquesPointSerie, indicateur: IndicateurSerie): number | null {
  switch (indicateur) {
    case 'formationsCreees': return point.formationsCreees;
    case 'sessions': return point.sessions;
    case 'placesOffertes': return point.placesOffertes;
    case 'inscriptionsRetenues': return point.inscriptionsRetenues;
    case 'tauxRemplissage': return point.tauxRemplissage;
    case 'inscriptions': return point.inscriptions;
    case 'apprenantsDistincts': return point.apprenantsDistincts;
    case 'tentativesQcm': return point.tentativesQcm;
    case 'tentativesReussies': return point.tentativesReussies;
    case 'tauxReussiteQcm': return point.tauxReussiteQcm;
    case 'scoreMoyenQcm': return point.scoreMoyenQcm;
    case 'certificationsDelivrees': return point.certificationsDelivrees;
    case 'simulationsDemarrees': return point.simulationsDemarrees;
    case 'simulationsTerminees': return point.simulationsTerminees;
    case 'scoreMoyenSimulationsTerminees': return point.scoreMoyenSimulationsTerminees;
  }
}

function aUneActivitePerformance(formation: StatistiquesFormation): boolean {
  return formation.qcm.tentatives > 0
    || formation.simulations.demarrees > 0
    || formation.simulations.terminees > 0;
}

function aUneActiviteCertification(formation: StatistiquesFormation): boolean {
  return formation.certifications.delivreesSurPeriode > 0
    || formation.certifications.validesALaDateDuCalcul > 0;
}
