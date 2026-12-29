import { TestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { ToastService } from '../../../core/ui/toast.service';
import { TrainingApi } from '../api/training.api';
import { FormationResponse } from '../data/training.models';
import { FormationCreateForm } from './formation-create-form';

const brouillon = { id: 'f-1', titre: 'Formation', prerequis: 'Secourisme', scenarioSimulation: null, niveauSimulation: null, statut: 'BROUILLON' as const, creeLe: '2026-12-05T09:00:00Z' };

describe('FormationCreateForm', () => {
  let api: Record<'creerFormation' | 'modifierFormation' | 'formationsPubliees', ReturnType<typeof vi.fn>>;
  let toast: { ok: ReturnType<typeof vi.fn> };

  async function creer(formation?: FormationResponse) {
    api = {
      creerFormation: vi.fn(() => of(brouillon)), modifierFormation: vi.fn(() => of(brouillon)),
      formationsPubliees: vi.fn(() => of([{ ...brouillon, id: 'base', titre: 'Premiers secours', statut: 'PUBLIEE' }])),
    };
    toast = { ok: vi.fn() };
    await TestBed.configureTestingModule({
      imports: [FormationCreateForm],
      providers: [
        { provide: TrainingApi, useValue: api },
        { provide: ToastService, useValue: toast },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(FormationCreateForm);
    if (formation) fixture.componentRef.setInput('formation', formation);
    fixture.detectChanges();
    return fixture;
  }

  it('applique les contraintes exactes du DTO et n’impose pas de valeur aux champs facultatifs', async () => {
    const fixture = await creer();
    const component = fixture.componentInstance;
    component['form'].controls.prerequis.setValue('   ');
    expect(component['form'].invalid).toBe(true);
    component['form'].controls.prerequis.setValue('Règles de sécurité');
    component['form'].controls.titre.setValue('t'.repeat(256));
    expect(component['form'].invalid).toBe(true);
    component['form'].controls.titre.setValue('t'.repeat(255));
    component['form'].controls.scenarioSimulation.setValue('s'.repeat(700));
    component['form'].controls.niveauSimulation.setValue(0);
    expect(component['form'].valid).toBe(true);
    component['form'].controls.niveauSimulation.setValue(2.5);
    expect(component['form'].controls.niveauSimulation.hasError('entier')).toBe(true);
  });

  it('envoie le DTO, reçoit le brouillon, notifie le succès et émet pour actualiser la liste', async () => {
    const fixture = await creer();
    const component = fixture.componentInstance;
    const emitted = vi.fn();
    component.created.subscribe(emitted);
    component['form'].setValue({ titre: null, prerequis: '  Secourisme  ', scenarioSimulation: null, niveauSimulation: null, prerequisFormationId: null });
    component['soumettre']();

    expect(api.creerFormation).toHaveBeenCalledWith({ titre: null, prerequis: 'Secourisme', scenarioSimulation: null, niveauSimulation: null, prerequisFormationId: null });
    expect(emitted).toHaveBeenCalledWith(brouillon);
    expect(toast.ok).toHaveBeenCalledWith('Formation créée en brouillon.');
    expect(component['enCours']()).toBe(false);
  });

  it.each([400, 401, 403])('réinitialise la soumission après une erreur HTTP %i', async (status) => {
    const fixture = await creer();
    const component = fixture.componentInstance;
    api.creerFormation.mockReturnValue(throwError(() => new HttpErrorResponse({ status })));
    component['form'].controls.prerequis.setValue('Secourisme');
    component['soumettre']();
    expect(component['erreur']()).toBe(true);
    expect(component['enCours']()).toBe(false);
  });

  it('ignore une seconde soumission pendant que la première requête est en attente', async () => {
    const fixture = await creer();
    const component = fixture.componentInstance;
    const pending = new Subject<typeof brouillon>();
    api.creerFormation.mockReturnValue(pending);
    component['form'].controls.prerequis.setValue('Secourisme');
    component['soumettre']();
    component['soumettre']();
    expect(api.creerFormation).toHaveBeenCalledTimes(1);
    pending.next(brouillon); pending.complete();
  });

  it('préremplit la modification, envoie le prérequis choisi et ne crée rien', async () => {
    const fixture = await creer({ ...brouillon, prerequisFormationId: 'base', prerequisFormationTitre: 'Premiers secours' });
    const component = fixture.componentInstance;
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Modifier la formation');
    expect(fixture.nativeElement.querySelector('#training-required').textContent).toContain('Premiers secours');
    component['form'].controls.titre.setValue('Formation revue');
    component['soumettre']();
    expect(api.modifierFormation).toHaveBeenCalledWith('f-1', expect.objectContaining({ titre: 'Formation revue', prerequisFormationId: 'base' }));
    expect(api.creerFormation).not.toHaveBeenCalled();
    expect(toast.ok).toHaveBeenCalledWith('Formation modifiée.');
  });

  it('conserve dans la liste un prérequis qui n’est plus publié', async () => {
    const fixture = await creer({ ...brouillon, prerequisFormationId: 'archive', prerequisFormationTitre: 'Ancienne base' });
    expect(fixture.nativeElement.querySelector('#training-required').textContent).toContain('Ancienne base');
  });

  it('refuse de retirer le titre d’une formation publiée', async () => {
    const fixture = await creer({ ...brouillon, statut: 'PUBLIEE' });
    const component = fixture.componentInstance;
    component['form'].controls.titre.setValue('  ');
    component['soumettre']();
    expect(component['titreManquant']()).toBe(true);
    expect(api.modifierFormation).not.toHaveBeenCalled();
  });
});
