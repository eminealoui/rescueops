import { FormArray, FormControl, FormGroup } from '@angular/forms';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { of, Subject, throwError } from 'rxjs';
import { ToastService } from '../../../core/ui/toast.service';
import { EvaluationApi } from '../api/evaluation.api';
import { EvaluationResponse, FormationResponse } from '../data/training.models';
import { EvaluationCreateForm } from './evaluation-create-form';

const formation: FormationResponse = { id: 'formation-a', titre: 'Gestes de secours', prerequis: 'Initiation', scenarioSimulation: null, niveauSimulation: null, statut: 'BROUILLON', creeLe: '2026-12-01T09:00:00Z' };
const response: EvaluationResponse = { id: 'evaluation-a', formationId: formation.id, scoreMinimal: 60, creeLe: '2026-12-02T10:00:00Z', questions: [] };

describe('EvaluationCreateForm', () => {
  let api: Record<'creer' | 'modifier', ReturnType<typeof vi.fn>>;
  let toast: { ok: ReturnType<typeof vi.fn> };
  let fixture: ComponentFixture<EvaluationCreateForm>;

  beforeEach(async () => {
    api = { creer: vi.fn(() => of(response)), modifier: vi.fn(() => of(response)) };
    toast = { ok: vi.fn() };
    await TestBed.configureTestingModule({
      imports: [EvaluationCreateForm],
      providers: [{ provide: EvaluationApi, useValue: api }, { provide: ToastService, useValue: toast }],
    }).compileComponents();
  });

  function creer() {
    fixture = TestBed.createComponent(EvaluationCreateForm);
    fixture.componentRef.setInput('formation', formation);
    fixture.detectChanges();
    return fixture;
  }

  function remplirValide() {
    const component = fixture.componentInstance as unknown as { form: FormGroup; choisirBonneReponse(question: FormGroup, index: number): void; soumettre(): void };
    const form = component.form;
    form.get('scoreMinimal')!.setValue(70);
    form.get('questions.0.enonce')!.setValue(' Quelle action ? ');
    form.get('questions.0.options.0.texte')!.setValue(' Option correcte ');
    form.get('questions.0.options.1.texte')!.setValue(' Option incorrecte ');
    component.choisirBonneReponse(form.get('questions.0') as FormGroup, 0);
    return component;
  }

  it('respecte les minima, limites, score entier et la règle d’une seule réponse correcte', () => {
    const f = creer();
    const component = f.componentInstance as unknown as { form: FormGroup; soumettre(): void };
    component.soumettre();
    f.detectChanges();
    expect(api.creer).not.toHaveBeenCalled();
    expect(f.nativeElement.querySelectorAll('fieldset.question').length).toBe(1);
    expect(f.nativeElement.querySelectorAll('.option-row').length).toBe(2);
    expect(f.nativeElement.textContent).toContain('exactement une bonne réponse');

    const form = component.form;
    form.get('scoreMinimal')!.setValue(101);
    expect(form.get('scoreMinimal')!.invalid).toBe(true);
    form.get('scoreMinimal')!.setValue(70.5);
    expect(form.get('scoreMinimal')!.invalid).toBe(true);
    form.get('scoreMinimal')!.setValue(70);
    form.get('questions.0.enonce')!.setValue('x'.repeat(1001));
    expect(form.invalid).toBe(true);
  });

  it('permet d’ajouter et de retirer des questions et propositions sans passer sous les contraintes backend', () => {
    const f = creer();
    const component = f.componentInstance as unknown as {
      form: FormGroup; ajouterQuestion(): void; retirerQuestion(index: number): void;
      ajouterOption(question: FormGroup): void; retirerOption(question: FormGroup, index: number): void;
    };
    const questions = component.form.get('questions') as FormArray;
    const first = questions.at(0) as FormGroup;
    component.ajouterQuestion();
    expect(questions.length).toBe(2);
    component.retirerQuestion(1);
    component.retirerQuestion(0);
    expect(questions.length).toBe(1);
    component.ajouterOption(first);
    const options = first.get('options') as FormArray;
    expect(options.length).toBe(3);
    component.retirerOption(first, 2);
    component.retirerOption(first, 1);
    expect(options.length).toBe(2);
    expect(f.nativeElement.querySelectorAll('.option-row').length).toBe(2);
  });

  it('envoie exactement le DTO de création et notifie le succès sans soumettre plusieurs fois', () => {
    const f = creer();
    const component = remplirValide();
    component.soumettre();
    component.soumettre();
    expect(api.creer).toHaveBeenCalledTimes(1);
    expect(api.creer).toHaveBeenCalledWith('formation-a', {
      scoreMinimal: 70, tentativesMax: null,
      questions: [{ enonce: 'Quelle action ?', options: [{ texte: 'Option correcte', correcte: true }, { texte: 'Option incorrecte', correcte: false }] }],
    });
    expect(toast.ok).toHaveBeenCalledWith('QCM créé.');
    expect(f.nativeElement.querySelector('#quiz-min-score')).not.toBeNull();
  });

  it('garde le formulaire verrouillé pendant la requête et affiche les détails 400/403 renvoyés par l’API', () => {
    const f = creer();
    const pending = new Subject<EvaluationResponse>();
    api.creer.mockReturnValue(pending);
    const component = remplirValide();
    component.soumettre(); component.soumettre();
    f.detectChanges();
    expect(api.creer).toHaveBeenCalledTimes(1);
    expect((f.nativeElement.querySelector('button[type="submit"]') as HTMLButtonElement).disabled).toBe(true);
    pending.error(new HttpErrorResponse({ status: 403, error: { detail: 'Formation hors périmètre.' } }));
    f.detectChanges();
    expect(f.nativeElement.querySelector('[role="alert"]').textContent).toContain('Formation hors périmètre.');

    api.creer.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 400, error: { detail: 'Seuil invalide.' } })));
    component.soumettre(); f.detectChanges();
    expect(f.nativeElement.querySelector('[role="alert"]').textContent).toContain('Seuil invalide.');
  });

  it('recharge le corrigé à modifier et enregistre sans créer de second QCM', () => {
    fixture = TestBed.createComponent(EvaluationCreateForm);
    fixture.componentRef.setInput('formation', formation);
    const questions = [{ enonce: 'Quel numéro ?', options: [{ texte: '198', correcte: true }, { texte: '000', correcte: false }] }];
    fixture.componentRef.setInput('edition', { id: 'evaluation-a', formationId: formation.id, scoreMinimal: 60, tentativesMax: 2, active: true, nombreTentatives: 0, questions });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Modifier le QCM');
    fixture.componentInstance['form'].controls.tentativesMax.setValue(3);
    fixture.componentInstance['soumettre']();
    expect(api.modifier).toHaveBeenCalledWith('evaluation-a', { scoreMinimal: 60, tentativesMax: 3, questions });
    expect(api.creer).not.toHaveBeenCalled();
    expect(toast.ok).toHaveBeenCalledWith('QCM modifié.');
  });
});
