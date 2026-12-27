import { DatePipe, DecimalPipe, DOCUMENT } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AuthService } from '../../core/auth/auth.service';
import { InterventionApi } from '../../core/api/intervention.api';
import {
  DemandeReaffectation, HistoriqueMission, Itineraire, ItineraireRequest,
  LIBELLES_REAFFECTATION, LIBELLES_STATUT, Mission, RapportIntervention,
  RapportRequest, StatutMission, TypeItineraire, codeCourt,
} from '../../core/api/intervention.models';
import { InterventionCarte } from './intervention-carte';
import { PointGps, SelectionDestinationCarte } from './selection-destination-carte';

type Filtre = StatutMission | 'TOUS';
type Onglet = 'resume' | 'historique' | 'itineraire' | 'rapport' | 'reaffectations';
type TypeConfirmation = 'mission' | 'itineraire' | 'rapport' | 'reaffectation';
type ChampGPS = 'latitudeDepart' | 'longitudeDepart' | 'latitudeDestination' | 'longitudeDestination';
type FormGPS = Record<ChampGPS, string> & { typeItineraire: TypeItineraire };

interface Confirmation { type: TypeConfirmation; id?: string; texte: string; }

@Component({
  selector: 'app-missions',
  standalone: true,
  imports: [DatePipe, DecimalPipe, FormsModule, InterventionCarte, SelectionDestinationCarte],
  templateUrl: './missions.html',
  styleUrl: './missions.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'echap()' },
})
export class Missions {
  private readonly document = inject(DOCUMENT);
  private readonly api = inject(InterventionApi);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly auth = inject(AuthService);

  protected readonly sombre = signal(this.document.documentElement.dataset['theme'] === 'dark');
  protected readonly missions = signal<Mission[]>([]);
  protected readonly chargement = signal(false);
  protected readonly erreur = signal<string | null>(null);
  protected readonly page = signal(0);
  protected readonly taille = 10;
  protected readonly total = signal(0);
  protected readonly totalPages = signal(0);
  protected readonly filtre = signal<Filtre>('TOUS');
  protected readonly recherche = signal('');
  protected readonly selection = signal<Mission | null>(null);
  protected readonly onglet = signal<Onglet>('resume');

  protected readonly historiqueMission = signal<HistoriqueMission[]>([]);
  protected readonly itineraire = signal<Itineraire | null>(null);
  protected readonly rapport = signal<RapportIntervention | null>(null);
  protected readonly reaffectations = signal<DemandeReaffectation[]>([]);
  protected readonly sectionChargement = signal(false);
  protected readonly sectionErreur = signal<string | null>(null);
  private sequenceSection = 0;

  protected readonly formulaireVisible = signal(false);
  protected readonly nouveauCommentaire = signal('');
  protected readonly commentaireModifie = signal('');
  protected readonly editionCommentaire = signal(false);
  protected readonly routeForm = signal<FormGPS>({
    typeItineraire: 'VERS_INCIDENT',
    latitudeDepart: '', longitudeDepart: '', latitudeDestination: '', longitudeDestination: '',
  });
  /** GPS lu explicitement apres une action utilisateur. */
  protected readonly geolocalisationEnCours = signal(false);
  protected readonly precisionMetres = signal<number | null>(null);

  private pointGps(latitude: string, longitude: string): PointGps | null {
    const lire = (valeur: string) => valeur.trim() ? Number(valeur.trim().replace(',', '.')) : NaN;
    const lat = lire(latitude);
    const lon = lire(longitude);
    return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180
      ? { latitude: lat, longitude: lon }
      : null;
  }

  protected readonly pointDepart = computed(() =>
    this.pointGps(this.routeForm().latitudeDepart, this.routeForm().longitudeDepart));
  protected readonly pointDestination = computed(() =>
    this.pointGps(this.routeForm().latitudeDestination, this.routeForm().longitudeDestination));
  protected readonly rapportForm = signal<RapportRequest>({ bilan: '', actionsRealisees: '', observations: '' });
  protected readonly motifReaffectation = signal('');
  protected readonly editionDemandeId = signal<string | null>(null);
  protected readonly motifEditionDemande = signal('');
  protected readonly actionEnCours = signal(false);
  protected readonly erreurAction = signal<string | null>(null);
  protected readonly toast = signal<string | null>(null);
  protected readonly confirmation = signal<Confirmation | null>(null);

  protected readonly libelles = LIBELLES_STATUT;
  protected readonly libellesReaff = LIBELLES_REAFFECTATION;
  protected readonly filtres: { nom: string; valeur: Filtre }[] = [
    { nom: 'Toutes', valeur: 'TOUS' },
    { nom: 'Acceptées', valeur: 'ACCEPTEE' },
    { nom: 'En route', valeur: 'EN_ROUTE' },
    { nom: 'Sur place', valeur: 'SUR_PLACE' },
    { nom: 'Terminées', valeur: 'TERMINEE' },
  ];

  protected readonly missionsVisibles = computed(() => {
    const recherche = this.recherche().trim().toLowerCase();
    return this.missions().filter((mission) => {
      if (this.filtre() !== 'TOUS' && this.filtre() !== mission.statut) return false;
      if (!recherche) return true;
      return [mission.id, mission.commentaire, mission.incidentId ?? '', mission.ambulanceId ?? '']
        .some((texte) => texte.toLowerCase().includes(recherche));
    });
  });
  protected readonly enRoute = computed(() => this.missions().filter((m) => m.statut === 'EN_ROUTE').length);
  protected readonly surPlace = computed(() => this.missions().filter((m) => m.statut === 'SUR_PLACE').length);
  protected readonly terminees = computed(() => this.missions().filter((m) => m.statut === 'TERMINEE').length);

  constructor() {
    if (this.auth.isAuthenticated()) this.charger();
  }

  protected charger(): void {
    if (!this.auth.isAuthenticated()) return;
    this.chargement.set(true);
    this.erreur.set(null);
    this.api.lister(this.page(), this.taille).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (reponse) => {
        this.missions.set(reponse.content);
        this.total.set(reponse.totalElements);
        this.totalPages.set(reponse.totalPages);
        this.chargement.set(false);
      },
      error: (e: unknown) => { this.erreur.set(this.messageErreur(e)); this.chargement.set(false); },
    });
  }

  protected suivant(): void {
    if (this.page() + 1 >= this.totalPages() || this.chargement()) return;
    this.page.update((p) => p + 1);
    this.charger();
  }
  protected precedent(): void {
    if (this.page() <= 0 || this.chargement()) return;
    this.page.update((p) => p - 1);
    this.charger();
  }
  protected code(id: string | null | undefined, prefixe = 'MSN'): string { return codeCourt(prefixe, id); }
  protected classeStatut(s: StatutMission): string { return s === 'TERMINEE' ? 'tag tag-ok' : 'tag tag-warn'; }
  protected classeReaff(s: string): string {
    return s === 'ACCEPTEE' ? 'tag tag-ok' : s === 'REFUSEE' || s === 'ANNULEE' ? 'tag tag-danger' : 'tag tag-warn';
  }
  protected typeCreation(m: Mission): string { return m.affectationId ? 'Depuis Dispatch (automatique)' : 'Manuelle (test)'; }

  private utilisateurId(): string | null {
    const jeton = this.auth.token();
    const partie = jeton?.split('.')[1];
    if (!partie) return null;
    try {
      const base64 = partie.replace(/-/g, '+').replace(/_/g, '/');
      const json = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='));
      const payload = JSON.parse(json) as { sub?: unknown };
      return typeof payload.sub === 'string' ? payload.sub : null;
    } catch { return null; }
  }
  protected peutCreer(): boolean { return this.auth.hasRole('AMBULANCIER') || this.auth.hasRole('ADMIN'); }
  protected peutModifier(m: Mission): boolean {
    if (this.auth.hasRole('ADMIN')) return true;
    if (!this.auth.hasRole('AMBULANCIER')) return false;
    const id = this.utilisateurId();
    return id !== null && id === (m.ambulancierKeycloakId ?? m.creePar);
  }
  protected peutRapport(): boolean { return this.auth.hasRole('AMBULANCIER') || this.auth.hasRole('ADMIN'); }
  protected peutDemanderReaffectation(m: Mission): boolean {
    return this.auth.hasRole('AMBULANCIER') && m.statut !== 'TERMINEE'
      && m.ambulancierKeycloakId !== null && m.ambulancierKeycloakId === this.utilisateurId();
  }
  protected estAuteurDemande(d: DemandeReaffectation): boolean {
    return d.demandePar === this.utilisateurId();
  }
  protected prochainStatut(s: StatutMission): StatutMission | null {
    switch (s) {
      case 'ACCEPTEE': return 'EN_ROUTE';
      case 'EN_ROUTE': return 'SUR_PLACE';
      case 'SUR_PLACE': return 'TERMINEE';
      case 'TERMINEE': return null;
    }
  }

  protected ouvrirDetail(m: Mission): void {
    this.selection.set(m);
    this.onglet.set('resume');
    this.erreurAction.set(null);
    this.editionCommentaire.set(false);
    this.commentaireModifie.set(m.commentaire);
    this.historiqueMission.set([]);
    this.itineraire.set(null);
    this.routeForm.set({ typeItineraire: 'VERS_INCIDENT', latitudeDepart: '', longitudeDepart: '', latitudeDestination: '', longitudeDestination: '' });
    this.rapport.set(null);
    this.rapportForm.set({ bilan: '', actionsRealisees: '', observations: '' });
    this.motifReaffectation.set('');
    this.editionDemandeId.set(null);
    this.reaffectations.set([]);
    this.sectionErreur.set(null);
    this.sequenceSection++;
    this.sectionChargement.set(false);
    // Chargement léger : l'historique est récupéré à l'ouverture de son onglet.
  }
  protected fermerDetail(): void {
    this.selection.set(null);
    this.sequenceSection++;
    this.confirmation.set(null);
  }
  protected echap(): void {
    if (this.confirmation()) this.confirmation.set(null);
    else if (this.selection()) this.fermerDetail();
  }
  protected choisirOnglet(tab: Onglet): void {
    this.onglet.set(tab);
    this.sectionErreur.set(null);
    this.chargerOnglet(tab);
  }
  private chargerOnglet(tab: Onglet): void {
    const missionId = this.selection()?.id;
    if (!missionId || tab === 'resume') { this.sectionChargement.set(false); return; }
    const numero = ++this.sequenceSection;
    this.sectionChargement.set(true);
    const ok = () => this.selection()?.id === missionId && numero === this.sequenceSection && this.onglet() === tab;
    const absent = (e: unknown) => e instanceof HttpErrorResponse && e.status === 404;
    if (tab === 'historique') {
      this.api.historique(missionId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (valeur) => { if (ok()) { this.historiqueMission.set(valeur); this.sectionChargement.set(false); } },
        error: (e) => { if (ok()) { this.sectionErreur.set(this.messageErreur(e)); this.sectionChargement.set(false); } },
      });
    } else if (tab === 'itineraire') {
      this.api.itineraire(missionId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (valeur) => { if (ok()) { this.itineraire.set(valeur); this.hydraterRoute(valeur); this.sectionChargement.set(false); } },
        error: (e) => { if (ok()) { this.itineraire.set(null); if (!absent(e)) this.sectionErreur.set(this.messageErreur(e)); this.sectionChargement.set(false); } },
      });
    } else if (tab === 'rapport') {
      this.api.rapport(missionId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (valeur) => { if (ok()) { this.rapport.set(valeur); this.rapportForm.set({ bilan: valeur.bilan, actionsRealisees: valeur.actionsRealisees, observations: valeur.observations ?? '' }); this.sectionChargement.set(false); } },
        error: (e) => { if (ok()) { this.rapport.set(null); this.rapportForm.set({ bilan: '', actionsRealisees: '', observations: '' }); if (!absent(e)) this.sectionErreur.set(this.messageErreur(e)); this.sectionChargement.set(false); } },
      });
    } else if (tab === 'reaffectations') {
      this.api.reaffectations(missionId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (valeur) => { if (ok()) { this.reaffectations.set(valeur); this.sectionChargement.set(false); } },
        error: (e) => { if (ok()) { this.sectionErreur.set(this.messageErreur(e)); this.sectionChargement.set(false); } },
      });
    }
  }

  protected creerMission(): void {
    const commentaire = this.nouveauCommentaire().trim();
    if (!this.peutCreer() || !commentaire || commentaire.length > 500 || this.actionEnCours()) return;
    this.executer(() => this.api.creer(commentaire), (mission) => {
      this.nouveauCommentaire.set('');
      this.formulaireVisible.set(false);
      this.page.set(0);
      this.filtre.set('TOUS');
      this.charger();
      this.ouvrirDetail(mission);
      this.succes('Mission de test créée. Elle n’a pas encore d’affectation Dispatch.');
    });
  }
  protected enregistrerCommentaire(m: Mission): void {
    const commentaire = this.commentaireModifie().trim();
    if (!this.peutModifier(m) || m.statut === 'TERMINEE' || !commentaire || commentaire.length > 500) return;
    this.executer(() => this.api.modifier(m.id, commentaire), (mission) => {
      this.synchroniserMission(mission);
      this.editionCommentaire.set(false);
      this.succes('Commentaire modifié.');
    });
  }
  protected changerStatut(m: Mission): void {
    const prochain = this.prochainStatut(m.statut);
    if (!prochain || !this.peutModifier(m)) return;
    this.executer(() => this.api.changerStatut(m.id, prochain), (mission) => {
      this.synchroniserMission(mission);
      this.charger();
      this.succes(`Statut mis à jour : ${this.libelles[mission.statut]}.`);
    });
  }
  private synchroniserMission(m: Mission): void {
    this.selection.set(m);
    this.missions.update((liste) => liste.map((x) => x.id === m.id ? m : x));
    this.commentaireModifie.set(m.commentaire);
  }

  /** Demande la position UNE FOIS, uniquement apres clic et consentement navigateur. */
  protected utiliserMaPosition(): void {
    const navigateur = this.document.defaultView?.navigator;
    if (!navigateur?.geolocation) {
      this.erreurAction.set('La geolocalisation est indisponible. Ouvre localhost ou HTTPS, ou saisis des coordonnees manuellement.');
      return;
    }
    if (this.geolocalisationEnCours()) return;

    this.geolocalisationEnCours.set(true);
    this.erreurAction.set(null);
    navigateur.geolocation.getCurrentPosition(
      (position) => {
        this.geolocalisationEnCours.set(false);
        this.precisionMetres.set(Math.round(position.coords.accuracy));
        this.routeForm.update((form) => ({
          ...form,
          latitudeDepart: String(Number(position.coords.latitude.toFixed(6))),
          longitudeDepart: String(Number(position.coords.longitude.toFixed(6))),
        }));
        this.succes('Position actuelle renseignee comme point de depart.');
      },
      (erreur) => {
        this.geolocalisationEnCours.set(false);
        const messages: Record<number, string> = {
          1: 'Autorisation de localisation refusee. Active-la dans ton navigateur ou saisis le depart manuellement.',
          2: 'Position introuvable. Verifie la localisation Windows ou saisis le depart manuellement.',
          3: 'Localisation trop longue. Reessaie ou utilise la saisie manuelle.',
        };
        this.erreurAction.set(messages[erreur.code] ?? 'Impossible de recuperer la position actuelle.');
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  }

  /** Le clic Leaflet alimente les deux champs destination du formulaire existant. */
  protected choisirDestination(point: PointGps): void {
    this.routeForm.update((form) => ({
      ...form,
      latitudeDestination: String(point.latitude),
      longitudeDestination: String(point.longitude),
    }));
    this.erreurAction.set(null);
  }

  protected changerGPS(champ: ChampGPS, valeur: string | number | null): void {
    this.routeForm.update((f) => ({ ...f, [champ]: String(valeur ?? '') }));
  }
  protected changerTypeRoute(type: TypeItineraire): void {
    this.routeForm.update((f) => ({ ...f, typeItineraire: type }));
  }
  private hydraterRoute(route: Itineraire): void {
    this.routeForm.set({
      typeItineraire: route.typeItineraire,
      latitudeDepart: String(route.latitudeDepart),
      longitudeDepart: String(route.longitudeDepart),
      latitudeDestination: String(route.latitudeDestination),
      longitudeDestination: String(route.longitudeDestination),
    });
  }
  protected calculerItineraire(m: Mission): void {
    if (!this.peutModifier(m) || m.statut === 'TERMINEE') return;
    const f = this.routeForm();
    if (f.typeItineraire === 'VERS_HOPITAL' && !m.serviceHospitalierId) {
      this.erreurAction.set('Confirme d’abord une destination hospitalière avant de calculer un trajet vers l’hôpital.');
      return;
    }
    const lire = (s: string): number => s.trim() ? Number(s.trim().replace(',', '.')) : NaN;
    const [latD, lonD, latA, lonA] = [f.latitudeDepart, f.longitudeDepart, f.latitudeDestination, f.longitudeDestination].map(lire);
    if (![latD, lonD, latA, lonA].every(Number.isFinite)
      || Math.abs(latD) > 90 || Math.abs(latA) > 90 || Math.abs(lonD) > 180 || Math.abs(lonA) > 180) {
      this.erreurAction.set('Saisis quatre coordonnées valides (latitude −90 à 90, longitude −180 à 180).');
      return;
    }
    const corps: ItineraireRequest = {
      typeItineraire: f.typeItineraire,
      latitudeDepart: latD, longitudeDepart: lonD,
      latitudeDestination: latA, longitudeDestination: lonA,
    };
    this.executer(() => this.api.calculerItineraire(m.id, corps), (route) => {
      this.itineraire.set(route);
      this.succes(`Itinéraire enregistré : ${route.distanceKm} km, ${route.dureeEstimeeMinutes} min (estimation OSRM).`);
    });
  }

  protected modifierRapportChamp(champ: keyof RapportRequest, valeur: string): void {
    this.rapportForm.update((f) => ({ ...f, [champ]: valeur }));
  }
  protected enregistrerRapport(m: Mission): void {
    if (m.statut !== 'TERMINEE' || !this.peutModifier(m) || !this.peutRapport()) return;
    const f = this.rapportForm();
    const corps: RapportRequest = {
      bilan: f.bilan.trim(), actionsRealisees: f.actionsRealisees.trim(),
      observations: f.observations?.trim() || null,
    };
    if (!corps.bilan || !corps.actionsRealisees) {
      this.erreurAction.set('Le bilan et les actions réalisées sont obligatoires.');
      return;
    }
    const requete = () => this.rapport()
      ? this.api.modifierRapport(m.id, corps)
      : this.api.creerRapport(m.id, corps);
    this.executer(requete, (rapport) => {
      this.rapport.set(rapport);
      this.succes('Rapport d’intervention enregistré.');
    });
  }

  protected demanderReaffectation(m: Mission): void {
    const motif = this.motifReaffectation().trim();
    if (!this.peutDemanderReaffectation(m) || !motif || motif.length > 500) return;
    this.executer(() => this.api.demanderReaffectation(m.id, motif), () => {
      this.motifReaffectation.set('');
      this.chargerOnglet('reaffectations');
      this.succes('Demande de réaffectation envoyée à Dispatch.');
    });
  }
  protected commencerEditionDemande(d: DemandeReaffectation): void {
    this.editionDemandeId.set(d.id);
    this.motifEditionDemande.set(d.motif);
  }
  protected enregistrerDemande(d: DemandeReaffectation): void {
    const motif = this.motifEditionDemande().trim();
    if (!this.estAuteurDemande(d) || d.statut !== 'EN_ATTENTE' || !motif || motif.length > 500) return;
    this.executer(() => this.api.modifierReaffectation(d.id, motif), () => {
      this.editionDemandeId.set(null);
      this.chargerOnglet('reaffectations');
      this.succes('Motif de réaffectation modifié.');
    });
  }

  protected demanderConfirmation(type: TypeConfirmation, id?: string): void {
    const textes: Record<TypeConfirmation, string> = {
      mission: 'Supprimer définitivement cette mission de test ? Le backend refusera les missions déjà commencées ou liées à Dispatch.',
      itineraire: 'Supprimer l’itinéraire enregistré pour cette mission ?',
      rapport: 'Supprimer le rapport associé à cette mission ?',
      reaffectation: 'Annuler cette demande de réaffectation en attente ?',
    };
    this.confirmation.set({ type, id, texte: textes[type] });
  }
  protected confirmer(): void {
    const c = this.confirmation();
    const m = this.selection();
    this.confirmation.set(null);
    if (!c || !m || this.actionEnCours()) return;
    if (c.type === 'mission') {
      if (!this.peutModifier(m)) return;
      this.executer(() => this.api.supprimer(m.id), () => {
        this.fermerDetail(); this.charger(); this.succes('Mission supprimée.');
      });
    } else if (c.type === 'itineraire') {
      if (!this.peutModifier(m) || m.statut === 'TERMINEE') return;
      this.executer(() => this.api.supprimerItineraire(m.id), () => {
        this.itineraire.set(null); this.succes('Itinéraire supprimé.');
      });
    } else if (c.type === 'rapport') {
      if (!this.peutModifier(m) || !this.peutRapport()) return;
      this.executer(() => this.api.supprimerRapport(m.id), () => {
        this.rapport.set(null);
        this.rapportForm.set({ bilan: '', actionsRealisees: '', observations: '' });
        this.succes('Rapport supprimé.');
      });
    } else if (c.type === 'reaffectation' && c.id) {
      const d = this.reaffectations().find((x) => x.id === c.id);
      if (!d || !this.estAuteurDemande(d) || d.statut !== 'EN_ATTENTE') return;
      this.executer(() => this.api.annulerReaffectation(c.id!), () => {
        this.chargerOnglet('reaffectations'); this.succes('Demande de réaffectation annulée.');
      });
    }
  }

  // Helper unique : verrou d'action et messages d'erreur métier renvoyés par le backend.
  private executer<T>(requete: () => import('rxjs').Observable<T>, ensuite: (resultat: T) => void): void {
    if (this.actionEnCours()) return;
    this.actionEnCours.set(true);
    this.erreurAction.set(null);
    requete().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (resultat) => { this.actionEnCours.set(false); ensuite(resultat); },
      error: (e: unknown) => { this.actionEnCours.set(false); this.erreurAction.set(this.messageErreur(e)); },
    });
  }
  private messageErreur(e: unknown): string {
    if (!(e instanceof HttpErrorResponse)) return 'Une erreur est survenue.';
    if (e.status === 0 || e.status === 502 || e.status === 503 || e.status === 504) {
      return 'Service momentanément indisponible. Vérifie la Gateway et ms-intervention.';
    }
    const detail = (e.error as { detail?: unknown } | null)?.detail;
    if (typeof detail === 'string' && detail.trim()) return detail;
    if (e.status === 401) return 'Session expirée. Reconnecte-toi à Keycloak.';
    if (e.status === 403) return 'Action interdite pour ce compte ou cette mission.';
    return `Impossible de terminer l’opération (HTTP ${e.status}).`;
  }
  private succes(message: string): void {
    this.toast.set(message);
    setTimeout(() => { if (this.toast() === message) this.toast.set(null); }, 4500);
  }
  protected basculerTheme(): void {
    const fonce = !this.sombre();
    this.sombre.set(fonce);
    this.document.documentElement.dataset['theme'] = fonce ? 'dark' : 'light';
    try { this.document.defaultView?.localStorage.setItem('rescueops.theme', fonce ? 'dark' : 'light'); } catch { /* stockage facultatif */ }
  }

protected ouvrirGoogleMaps(route: Itineraire): void {

  const depart =
    `${route.latitudeDepart},${route.longitudeDepart}`;

  const destination =
    `${route.latitudeDestination},${route.longitudeDestination}`;

  const params = new URLSearchParams({
    api: '1',
    origin: depart,
    destination: destination,
    travelmode: 'driving',
    dir_action: 'navigate'
  });

  const url =
    `https://www.google.com/maps/dir/?${params.toString()}`;

  window.open(url, '_blank', 'noopener,noreferrer');
}

}
