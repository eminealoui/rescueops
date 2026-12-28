import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, effect, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';
import { Chronologie, EntreeJournal, JournalApi, StatJournal } from './journal.api';
import { SOURCES, court, libelleSource, resume } from './journal.logic';

/**
 * Journal d'activité : tous les événements RabbitMQ de la plateforme, enregistrés par ms-notification
 * (NestJS + MongoDB), et la chronologie complète d'un incident, du signalement à la fin de mission.
 */
@Component({
  selector: 'app-journal',
  imports: [DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="eyebrow">Traçabilité · ms-notification (NestJS + MongoDB)</div>
    <h1 class="page-title">Journal <em>d'activité</em></h1>
    <p class="page-sub">Chaque événement échangé entre les microservices, enregistré en temps réel. Choisissez un incident pour suivre tout son parcours.</p>

    @if (stats().length) {
      <div class="stats">
        @for (s of stats(); track s.eventType) {
          <div class="stat"><span class="num">{{ s.total }}</span><span>{{ s.libelle }}</span></div>
        }
      </div>
    }

    <div class="grille">
      <section class="card">
        <div class="entete">
          <h2>Derniers événements</h2>
          <div class="outils">
            <select class="select" [value]="source() ?? ''" (change)="filtrer($any($event.target).value)" aria-label="Service émetteur">
              <option value="">Tous les services</option>
              @for (s of sources; track s.code) { <option [value]="s.code">{{ s.libelle }}</option> }
            </select>
            <button type="button" class="btn btn-outline" (click)="charger()" [disabled]="chargement()">Actualiser</button>
          </div>
        </div>
        <ol class="liste">
          @for (e of evenements(); track e.eventId) {
            <li [class.choisi]="e.cles.incidentId && e.cles.incidentId === incident()">
              <div class="ligne1">
                <span class="tag">{{ libelleSource(e.source) }}</span>
                <strong>{{ e.libelle }}</strong>
                <time class="mono">{{ e.occurredAt | date: 'dd/MM HH:mm:ss' }}</time>
              </div>
              <div class="ligne2 mono">{{ resume(e) || e.eventType }}</div>
              @if (e.cles.incidentId) {
                <button type="button" class="lien" (click)="ouvrir(e.cles.incidentId)">Chronologie de {{ court('INC', e.cles.incidentId) }} →</button>
              }
            </li>
          } @empty {
            <li class="vide">{{ chargement() ? 'Chargement…' : 'Aucun événement pour l\\'instant.' }}</li>
          }
        </ol>
      </section>

      <section class="card">
        <h2>Chronologie d'un incident</h2>
        @if (chrono(); as c) {
          <p class="mono sous">{{ court('INC', c.incidentId) }} · {{ c.etapes.length }} étape(s)
            @if (c.missionIds.length) { · mission(s) {{ missions(c) }} }</p>
          @if (!c.missionsDisponibles) {
            <p class="avert">Missions non consultables (ms-intervention indisponible ou accès limité) : seules les étapes de l'incident sont affichées.</p>
          }
          <ol class="frise">
            @for (e of c.etapes; track e.eventId) {
              <li>
                <span class="point"></span>
                <div>
                  <strong>{{ e.libelle }}</strong>
                  <div class="meta"><span class="tag">{{ libelleSource(e.source) }}</span> {{ e.occurredAt | date: 'dd/MM/yyyy HH:mm:ss' }}</div>
                  <div class="ligne2 mono">{{ resume(e) }}</div>
                </div>
              </li>
            }
          </ol>
        } @else {
          <p class="vide">Cliquez sur « Chronologie » à côté d'un événement d'incident.</p>
        }
      </section>
    </div>
  `,
  styles: `
    .stats { display: flex; flex-wrap: wrap; gap: 10px; margin: 18px 0; }
    .stat { display: grid; background: var(--surface-2); border: 1px solid var(--line); border-radius: var(--radius-sm); padding: 8px 12px; font-size: 12px; color: var(--text-2); }
    .stat .num { font-size: 20px; color: var(--text); font-weight: 600; }
    .grille { display: grid; grid-template-columns: 1.2fr 1fr; gap: 18px; align-items: start; }
    h2 { font-size: 15px; font-weight: 600; margin-bottom: 10px; }
    .entete { display: flex; justify-content: space-between; align-items: center; gap: 10px; flex-wrap: wrap; }
    .outils { display: flex; gap: 8px; }
    .liste { list-style: none; display: grid; gap: 8px; max-height: 620px; overflow-y: auto; padding: 0; }
    .liste li { border: 1px solid var(--line); border-radius: var(--radius-sm); padding: 8px 10px; display: grid; gap: 3px; }
    .liste li.choisi { border-color: var(--brand); }
    .ligne1 { display: flex; gap: 8px; align-items: center; font-size: 13.5px; }
    .ligne1 time { margin-left: auto; font-size: 11.5px; color: var(--text-3); }
    .ligne2 { font-size: 11.5px; color: var(--text-2); }
    .tag { font-size: 11px; background: var(--surface-2); border: 1px solid var(--line); border-radius: var(--radius-pill); padding: 1px 8px; color: var(--text-2); }
    .lien { justify-self: start; background: none; border: 0; padding: 0; color: var(--brand); cursor: pointer; font: inherit; font-size: 12.5px; }
    .sous { font-size: 12px; color: var(--text-2); margin-bottom: 10px; }
    .avert { font-size: 12.5px; background: var(--warn-soft); border-radius: var(--radius-sm); padding: 8px 10px; margin-bottom: 10px; }
    .frise { list-style: none; padding: 0; display: grid; gap: 14px; border-left: 2px solid var(--line); margin-left: 6px; }
    .frise li { display: flex; gap: 10px; margin-left: -7px; }
    .point { width: 12px; height: 12px; border-radius: 50%; background: var(--brand); flex: none; margin-top: 4px; }
    .meta { font-size: 12px; color: var(--text-3); display: flex; gap: 6px; align-items: center; }
    .vide { color: var(--text-3); text-align: center; padding: 20px 8px; font-size: 13px; }
    @media (max-width: 860px) { .grille { grid-template-columns: 1fr; } }
  `,
})
export class Journal {
  private readonly api = inject(JournalApi);
  private readonly router = inject(Router);

  /** Incident présélectionné (?incident=<id>). */
  readonly incident = input<string | undefined>();

  protected readonly sources = SOURCES;
  protected readonly libelleSource = libelleSource;
  protected readonly court = court;
  protected readonly resume = resume;

  protected readonly evenements = signal<EntreeJournal[]>([]);
  protected readonly stats = signal<StatJournal[]>([]);
  protected readonly chrono = signal<Chronologie | null>(null);
  protected readonly source = signal<string | null>(null);
  protected readonly chargement = signal(false);

  constructor() {
    this.charger();
    effect(() => {
      const id = this.incident();
      if (id) this.api.chronologie(id).subscribe((c) => this.chrono.set(c));
      else this.chrono.set(null);
    });
  }

  protected charger(): void {
    this.chargement.set(true);
    this.api
      .lister({ source: this.source() })
      .pipe(finalize(() => this.chargement.set(false)))
      .subscribe((p) => this.evenements.set(p.content));
    this.api.statistiques().subscribe((s) => this.stats.set(s.filter((x) => x.eventType !== 'capacite.maj')));
  }

  protected filtrer(source: string): void {
    this.source.set(source || null);
    this.charger();
  }

  protected ouvrir(incidentId: string): void {
    void this.router.navigate([], { queryParams: { incident: incidentId }, queryParamsHandling: 'merge' });
  }

  protected missions(c: Chronologie): string {
    return c.missionIds.map((id) => court('MSN', id)).join(', ');
  }
}
