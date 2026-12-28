import { Dialog } from '@angular/cdk/dialog';
import { Overlay } from '@angular/cdk/overlay';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { Subject, of, throwError } from 'rxjs';
import { Confirm } from '../../../core/ui/confirm';
import { ToastService } from '../../../core/ui/toast.service';
import { TrainingApi } from '../api/training.api';
import { FormationResponse, TrainingPageResponse } from '../data/training.models';
import { GestionPage } from './gestion-page';

const draft: FormationResponse = { id: 'draft-a', titre: 'Règles de sécurité', prerequis: 'Secourisme', scenarioSimulation: null, niveauSimulation: 2, statut: 'BROUILLON', creeLe: '2026-12-05T09:00:00Z' };
const published: FormationResponse = { ...draft, id: 'published-b', titre: 'Formation publiée', statut: 'PUBLIEE' };
const page = (content: FormationResponse[], number = 0, totalElements = content.length, totalPages = 1): TrainingPageResponse<FormationResponse> => ({ content, page: number, size: 12, totalElements, totalPages, first: number === 0, last: number >= totalPages - 1 });

describe('GestionPage', () => {
  let api: { archiverFormation: ReturnType<typeof vi.fn>; formationsGestion: ReturnType<typeof vi.fn>; publierFormation: ReturnType<typeof vi.fn> };
  let confirm: { demander: ReturnType<typeof vi.fn> };
  let toast: { ok: ReturnType<typeof vi.fn> };
  let dialog: { open: ReturnType<typeof vi.fn> };
  let fixture: ComponentFixture<GestionPage>;

  async function creer(reponse: TrainingPageResponse<FormationResponse> = page([draft, published])) {
    api = { archiverFormation: vi.fn(() => of({ ...published, statut: 'ARCHIVEE' as const })), formationsGestion: vi.fn(() => of(reponse)), publierFormation: vi.fn(() => of({ ...draft, statut: 'PUBLIEE' as const })) };
    confirm = { demander: vi.fn(() => of('Publier')) };
    toast = { ok: vi.fn() };
    dialog = { open: vi.fn(() => ({ closed: of(undefined) })) };
    await TestBed.configureTestingModule({
      imports: [GestionPage],
      providers: [
        { provide: TrainingApi, useValue: api }, { provide: Confirm, useValue: confirm },
        { provide: ToastService, useValue: toast }, { provide: Dialog, useValue: dialog },
        { provide: Overlay, useValue: { position: () => ({ global: () => ({ right: () => ({ top: () => ({}) }) }) }) } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(GestionPage);
    fixture.detectChanges();
    return fixture;
  }

  it('charge la première page bornée et affiche les métadonnées serveur sans agréger les statuts localement', async () => {
    const loaded = page([draft, published], 0, 37, 4);
    const f = await creer(loaded);
    expect(api.formationsGestion).toHaveBeenCalledWith(0, 12);
    expect((f.nativeElement.textContent as string)).toContain('37');
    expect((f.nativeElement.textContent as string)).toContain('4');
    expect(f.nativeElement.querySelectorAll('.formation-card').length).toBe(2);
    expect((f.nativeElement.textContent as string)).toContain('La recherche et les filtres portent sur la page affichée');
  });

  it('présente un intitulé sûr quand le titre historique est nul', async () => {
    const historical = { ...draft, titre: null };
    const f = await creer(page([historical]));
    expect((f.nativeElement.textContent as string)).toContain('Formation sans titre');
  });

  it('filtre localement uniquement la page chargée par texte sans tenir compte des accents et par statut', async () => {
    const f = await creer(page([draft, published]));
    const search = f.nativeElement.querySelector('#gestion-search') as HTMLInputElement;
    search.value = 'regles';
    search.dispatchEvent(new Event('input'));
    f.detectChanges();
    expect(f.nativeElement.querySelectorAll('.formation-card').length).toBe(1);
    expect((f.nativeElement.textContent as string)).toContain('Règles de sécurité');
    const archivedButton = Array.from(f.nativeElement.querySelectorAll('.chips button')).find((button) => (button as HTMLElement).textContent?.trim() === 'Archivées') as HTMLButtonElement;
    archivedButton.click(); f.detectChanges();
    expect((f.nativeElement.textContent as string)).toContain('Aucune formation ne correspond aux filtres de cette page');
  });

  it('annonce correctement le filtre actif aux technologies d’assistance', async () => {
    const f = await creer(page([draft, published]));
    const toutes = Array.from(f.nativeElement.querySelectorAll('.chips button'))
      .find((button) => (button as HTMLElement).textContent?.trim() === 'Toutes') as HTMLButtonElement;
    expect(toutes.classList.contains('on')).toBe(true);
    expect(toutes.getAttribute('aria-pressed')).toBe('true');

    const brouillons = Array.from(f.nativeElement.querySelectorAll('.chips button'))
      .find((button) => (button as HTMLElement).textContent?.trim() === 'Brouillons') as HTMLButtonElement;
    brouillons.click(); f.detectChanges();
    expect(brouillons.classList.contains('on')).toBe(true);
    expect(brouillons.getAttribute('aria-pressed')).toBe('true');
    expect(toutes.getAttribute('aria-pressed')).toBe('false');
  });

  it('utilise first/last et page du serveur pour la pagination', async () => {
    const f = await creer(page([draft], 0, 25, 3));
    api.formationsGestion.mockReturnValueOnce(of(page([{ ...published, id: 'page-b' }], 1, 25, 3)));
    (f.nativeElement.querySelector('.pagination .btn:last-child') as HTMLButtonElement).click(); f.detectChanges();
    expect(api.formationsGestion).toHaveBeenLastCalledWith(1, 12);
    expect((f.nativeElement.textContent as string)).toContain('Page 2 sur 3');
    expect((f.nativeElement.querySelector('.pagination .btn:first-child') as HTMLButtonElement).disabled).toBe(false);
  });

  it.each([401, 403, 404])('affiche une erreur de chargement HTTP %i et permet une nouvelle tentative', async (status) => {
    const f = await creer(page([draft]));
    api.formationsGestion.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status })));
    (f.componentInstance as unknown as { charger(page: number): void }).charger(0);
    f.detectChanges();
    expect(f.nativeElement.querySelector('[role="alert"]')).not.toBeNull();
    expect(f.nativeElement.textContent).toContain('Réessayer');
  });

  it('confirme la publication, envoie une seule requête, notifie puis actualise la page', async () => {
    const f = await creer(page([draft]));
    const publish = Array.from(f.nativeElement.querySelectorAll('.formation-card button')).find((button) => (button as HTMLElement).textContent?.includes('Publier')) as HTMLButtonElement;
    publish.click(); f.detectChanges();
    expect(confirm.demander).toHaveBeenCalled();
    expect(api.publierFormation).toHaveBeenCalledTimes(1);
    expect(api.publierFormation).toHaveBeenCalledWith('draft-a');
    expect(toast.ok).toHaveBeenCalledWith('Formation publiée.');
    expect(api.formationsGestion).toHaveBeenCalledTimes(2);
  });

  it('ne publie pas une formation publiée et respecte l’annulation de confirmation', async () => {
    const f = await creer(page([published]));
    expect(f.nativeElement.querySelector('.formation-card').textContent).not.toContain('Publier');
    const instance = f.componentInstance as unknown as { publier(formation: FormationResponse): void };
    instance.publier(published);
    expect(confirm.demander).not.toHaveBeenCalled();
    confirm.demander.mockReturnValueOnce(of(null));
    const component = f.componentInstance as unknown as { publier(formation: FormationResponse): void };
    component.publier(draft);
    expect(api.publierFormation).not.toHaveBeenCalled();
    expect(api.formationsGestion).toHaveBeenCalledTimes(1);
  });

  it('bloque les clics répétés pendant que la confirmation est ouverte', async () => {
    const f = await creer(page([draft]));
    const confirmation = new Subject<string | null>();
    confirm.demander.mockReturnValue(confirmation);
    const component = f.componentInstance as unknown as { publier(formation: FormationResponse): void; enPublication(id: string): boolean };
    component.publier(draft); component.publier(draft);
    expect(confirm.demander).toHaveBeenCalledTimes(1);
    expect(component.enPublication(draft.id)).toBe(true);
    confirmation.next('Publier'); confirmation.complete();
    expect(api.publierFormation).toHaveBeenCalledTimes(1);
    expect(api.publierFormation).toHaveBeenCalledWith(draft.id);
  });

  it('ouvre les détails dans le tiroir latéral CDK sans quitter la route', async () => {
    const f = await creer(page([draft]));
    const button = f.nativeElement.querySelector('.formation-card .btn-outline') as HTMLButtonElement;
    button.click();
    expect(dialog.open).toHaveBeenCalled();
    expect(dialog.open.mock.calls[0]![1]).toMatchObject({ panelClass: 'training-drawer-panel', restoreFocus: true });
  });

  it('archive une formation publiée et réactive une formation archivée', async () => {
    const archivee: FormationResponse = { ...published, id: 'archivee-c', statut: 'ARCHIVEE' };
    const f = await creer(page([published, archivee]));
    const bouton = (texte: string) => Array.from<HTMLButtonElement>(f.nativeElement.querySelectorAll('.formation-card button')).find((b) => b.textContent?.trim() === texte)!;
    bouton('Archiver').click(); f.detectChanges();
    expect(api.archiverFormation).toHaveBeenCalledWith(published.id);
    expect(toast.ok).toHaveBeenCalledWith('Formation archivée.');
    bouton('Réactiver').click();
    expect(api.publierFormation).toHaveBeenCalledWith(archivee.id);
    expect(toast.ok).toHaveBeenCalledWith('Formation réactivée.');
  });
});
