import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { HttpContext } from '@angular/common/http';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { EMPTY, Subject, catchError, finalize, startWith, switchMap, tap } from 'rxjs';
import { TrainingApi } from '../api/training.api';
import { ERREUR_GEREE } from '../../../core/http/error.interceptor';
import { FormationResponse, StatistiquesFormation, StatistiquesPointSerie, StatistiquesRequest, StatistiquesResponse, TrainingPageResponse } from '../data/training.models';
import { TrainingPagination } from '../shared/training-pagination';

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
  unite: 'nombre' | 'taux' | 'score';
}

interface PointGraphique {
  centre: number;
  debut: string;
  fin: string;
  hauteur: number;
  index: number;
  largeur: number;
  repere: string;
  x: number;
  y: number;
  valeur: number | null;
  valeurAccessible: string;
}

interface GraduationGraphique {
  libelle: string;
  valeur: number;
  y: number;
}

interface GraphiqueSerie {
  graduations: GraduationGraphique[];
  largeurMinimum: number;
  points: PointGraphique[];
  avecValeurs: boolean;
  avecActivite: boolean;
}

interface TrancheFormation {
  decalage: number;
  classe: 'publiees' | 'brouillons' | 'archivees';
  libelle: string;
  nombre: number;
  pourcentage: number;
}

interface PerformanceFormation {
  formation: StatistiquesFormation;
  tauxReussiteQcm: number | null;
  scoreMoyenQcm: number | null;
  scoreMoyenSimulation: number | null;
}

const TAILLE_PAGE_FORMATIONS = 20;
const TAILLE_PAGE_CHOIX = 100;
const JOURS_MAX = 366;
const GRAPH_TOP = 24;
const GRAPH_BOTTOM = 250;
const GRAPH_LEFT = 64;
const GRAPH_RIGHT = 968;
const MAX_FORMATIONS_GRAPHIQUE = 5;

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
  imports: [ReactiveFormsModule, TrainingPagination],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './statistiques-page.html',
  styleUrl: './statistiques-page.scss',
})
export class StatistiquesPage implements OnInit {
  private readonly api = inject(TrainingApi);
  private readonly requetes = new Subject<StatistiquesRequest>();
  private readonly requetesFormations = new Subject<number>();
  private readonly aujourdhuiUtc = new Date().toISOString().slice(0, 10);

  protected readonly du = new FormControl(dateAvant(this.aujourdhuiUtc, 29), { nonNullable: true });
  protected readonly au = new FormControl(this.aujourdhuiUtc, { nonNullable: true });
  protected readonly formationId = new FormControl('', { nonNullable: true });
  protected readonly indicateurChoisi = new FormControl<IndicateurSerie>('inscriptions', { nonNullable: true });
  protected readonly masquerSansActivite = signal(false);
  protected readonly afficherToutesFormationsGraphiques = signal(false);
  protected readonly indicateursSerie = INDICATEURS_SERIE;

  private readonly indicateurActif = toSignal(
    this.indicateurChoisi.valueChanges.pipe(startWith(this.indicateurChoisi.value)),
    { initialValue: 'inscriptions' as IndicateurSerie },
  );

  protected readonly donnees = signal<StatistiquesResponse | null>(null);
  protected readonly chargement = signal(false);
  protected readonly erreur = signal<unknown | null>(null);
  protected readonly pageChoix = signal<TrainingPageResponse<FormationResponse> | null>(null);
  protected readonly chargementChoix = signal(false);
  protected readonly erreurChoix = signal<unknown | null>(null);
  protected readonly formationSelectionnee = signal<FormationResponse | null>(null);
  protected readonly erreurFiltres = signal<string | null>(null);
  protected readonly requeteActive = signal<StatistiquesRequest | null>(null);
  protected readonly pointActif = signal<PointGraphique | null>(null);

  protected readonly optionsFormations = computed(() => {
    const formations = this.pageChoix()?.content ?? [];
    const selection = this.formationSelectionnee();
    if (selection && !formations.some((formation) => formation.id === selection.id)) {
      return [selection, ...formations];
    }
    return formations;
  });

  protected readonly graphiqueSerie = computed<GraphiqueSerie>(() => {
    const response = this.donnees();
    if (!response) return { points: [], graduations: [], largeurMinimum: 520, avecValeurs: false, avecActivite: false };

    const indicateur = this.indicateurActif();
    const valeurs = response.series.map((point) => valeurSerie(point, indicateur));
    const option = INDICATEURS_SERIE.find((item) => item.id === indicateur);
    const maximumObserve = Math.max(0, ...valeurs.flatMap((point) => point === null ? [] : [point]));
    const axe = axeGraphique(maximumObserve, option?.unite ?? 'nombre');
    const plotHeight = GRAPH_BOTTOM - GRAPH_TOP;
    const slot = (GRAPH_RIGHT - GRAPH_LEFT) / Math.max(1, response.series.length);
    const largeurBarre = Math.min(24, Math.max(5, slot * 0.66));
    const points = response.series.map((source, index) => {
      const valeur = valeurs[index] ?? null;
      const hauteur = valeur === null ? 9
        : valeur === 0 ? 2
          : Math.max(2, Math.min(plotHeight, (valeur / axe.maximum) * plotHeight));
      const x = GRAPH_LEFT + slot * index + (slot - largeurBarre) / 2;
      return {
        centre: GRAPH_LEFT + slot * (index + 0.5),
        debut: source.debut,
        fin: source.fin,
        hauteur,
        index,
        largeur: largeurBarre,
        repere: repereIntervalle(response.series, index),
        x,
        y: GRAPH_BOTTOM - hauteur,
        valeur,
        valeurAccessible: `${libelleIntervalle(source)} — ${this.libelleIndicateur()} : ${valeur === null ? 'donnée non calculable' : this.valeurPoint(valeur)}`,
      };
    });
    const graduations = Array.from({ length: axe.nombreGraduations + 1 }, (_, index) => {
      const valeur = index * axe.pas;
      return {
        valeur,
        y: GRAPH_BOTTOM - (valeur / axe.maximum) * plotHeight,
        libelle: this.mesure(valeur),
      };
    });

    return {
      points,
      graduations,
      largeurMinimum: Math.max(520, response.series.length * 16 + 74),
      avecValeurs: valeurs.some((value) => value !== null),
      avecActivite: valeurs.some((value) => value !== null && value > 0),
    };
  });

  protected readonly performances = computed<PerformanceFormation[]>(() =>
    (this.donnees()?.formations.content ?? []).map((formation) => ({
      formation,
      tauxReussiteQcm: formation.qcm.tauxReussite,
      scoreMoyenQcm: formation.qcm.scoreMoyen,
      scoreMoyenSimulation: formation.simulations.scoreMoyenTerminees,
    })),
  );

  protected readonly performancesDisponibles = computed(() => {
    const rows = this.performances();
    return this.masquerSansActivite()
      ? rows.filter((item) => aUneActivitePerformance(item.formation))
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

  protected readonly graphiquesOntPlusDeCinqFormations = computed(() =>
    this.performancesDisponibles().length > MAX_FORMATIONS_GRAPHIQUE
      || this.certificationsDisponibles().length > MAX_FORMATIONS_GRAPHIQUE,
  );

  protected readonly maximumCertifications = computed(() => {
    const rows = this.certificationsDisponibles();
    return Math.max(0, ...rows.flatMap((formation) => [
      formation.certifications.delivreesSurPeriode,
      formation.certifications.validesALaDateDuCalcul,
    ]));
  });

  protected readonly repartitionFormations = computed<TrancheFormation[]>(() => {
    const formations = this.donnees()?.indicateurs.formations;
    if (!formations || formations.total <= 0) return [];
    let decalage = 0;
    return [
      { classe: 'publiees' as const, libelle: 'Publiées', nombre: formations.publiees },
      { classe: 'brouillons' as const, libelle: 'Brouillons', nombre: formations.brouillons },
      { classe: 'archivees' as const, libelle: 'Archivées', nombre: formations.archivees },
    ].map((tranche) => {
      const pourcentage = Math.max(0, Math.min(100, (tranche.nombre / formations.total) * 100));
      const resultat = { ...tranche, pourcentage, decalage: -decalage };
      decalage += pourcentage;
      return resultat;
    });
  });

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
      partInscrites: places > 0 ? Math.min(100, Math.max(0, (inscrites / places) * 100)) : 0,
      partDisponibles: places > 0 ? Math.min(100, Math.max(0, (disponibles / places) * 100)) : 0,
      taux: sessions.tauxRemplissage,
    };
  });

  protected readonly raccourciActif = computed<number | null>(() => {
    const request = this.requeteActive();
    if (!request || request.au !== this.aujourdhuiUtc) return null;
    return [7, 30, 90, 365].find((jours) => request.du === dateAvant(request.au, jours - 1)) ?? null;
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
        this.pointActif.set(null);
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
      takeUntilDestroyed(),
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
      takeUntilDestroyed(),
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

  protected progressionOffset(value: number | null): number {
    if (value === null) return 100;
    return 100 - Math.max(0, Math.min(100, value));
  }

  protected activerPoint(point: PointGraphique): void {
    this.pointActif.set(point);
  }

  protected retirerPoint(point: PointGraphique, event: Event): void {
    const target = event.currentTarget as SVGElement;
    if (document.activeElement === target || target.matches(':hover')) return;
    if (this.pointActif() === point) this.pointActif.set(null);
  }

  protected naviguerPoint(point: PointGraphique, event: KeyboardEvent): void {
    const points = (event.currentTarget as SVGElement).closest('svg')?.querySelectorAll<SVGGElement>('.point-svg');
    if (!points?.length) return;
    let index = point.index;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') index = Math.max(0, index - 1);
    else if (event.key === 'ArrowRight' || event.key === 'ArrowDown') index = Math.min(points.length - 1, index + 1);
    else if (event.key === 'Home') index = 0;
    else if (event.key === 'End') index = points.length - 1;
    else return;
    event.preventDefault();
    points.item(index)?.focus();
  }

  protected effacerPointActif(): void {
    this.pointActif.set(null);
  }

  protected modifierMasquageSansActivite(event: Event): void {
    this.masquerSansActivite.set((event.target as HTMLInputElement).checked);
  }

  protected basculerFormationsGraphiques(): void {
    this.afficherToutesFormationsGraphiques.update((afficher) => !afficher);
  }

  protected valeurPoint(value: number | null): string {
    const unite = this.uniteIndicateur();
    if (unite === 'taux') return this.pourcentage(value);
    if (unite === 'score') return this.score(value);
    return value === null ? '—' : this.mesure(value);
  }

  protected libelleIndicateur(): string {
    return INDICATEURS_SERIE.find((option) => option.id === this.indicateurActif())?.libelle ?? '';
  }

  protected largeurPerformance(value: number | null): number {
    return value === null ? 0 : Math.max(0, Math.min(100, value));
  }

  protected largeurCertification(value: number): number {
    const maximum = this.maximumCertifications();
    return maximum === 0 ? 0 : Math.min(100, (value / maximum) * 100);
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

  private uniteIndicateur(): OptionIndicateur['unite'] {
    return INDICATEURS_SERIE.find((option) => option.id === this.indicateurActif())?.unite ?? 'nombre';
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

function repereIntervalle(series: readonly StatistiquesPointSerie[], index: number): string {
  const point = series[index];
  if (!point) return '';
  const date = new Date(`${point.debut}T00:00:00Z`);
  const dernier = index === series.length - 1;
  const intervalleRepere = Math.max(1, Math.ceil((series.length - 1) / 7));
  if (index !== 0 && !dernier && index % intervalleRepere !== 0) return '';
  const format: Intl.DateTimeFormatOptions = series.length > 31
    ? { month: 'short', year: '2-digit', timeZone: 'UTC' as const }
    : { day: 'numeric', month: 'short', timeZone: 'UTC' as const };
  return new Intl.DateTimeFormat('fr-FR', format).format(date);
}

function axeGraphique(maximumObserve: number, unite: OptionIndicateur['unite']): {
  maximum: number;
  nombreGraduations: number;
  pas: number;
} {
  if (unite === 'score' || (unite === 'taux' && maximumObserve <= 100)) {
    return { maximum: 100, nombreGraduations: 4, pas: 25 };
  }
  if (maximumObserve <= 4) return { maximum: 4, nombreGraduations: 4, pas: 1 };

  const brut = maximumObserve / 4;
  const ordre = 10 ** Math.floor(Math.log10(brut));
  const ratio = brut / ordre;
  const facteur = ratio <= 1 ? 1 : ratio <= 2 ? 2 : ratio <= 2.5 ? 2.5 : ratio <= 5 ? 5 : 10;
  const pas = facteur * ordre;
  const maximum = Math.ceil(maximumObserve / pas) * pas;
  return { maximum, nombreGraduations: Math.round(maximum / pas), pas };
}

function libelleIntervalle(point: StatistiquesPointSerie): string {
  const date = (value: string) => new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit', month: 'short', timeZone: 'UTC',
  }).format(new Date(`${value}T00:00:00Z`));
  return point.debut === point.fin ? date(point.debut) : `${date(point.debut)} – ${date(point.fin)}`;
}
