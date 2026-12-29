import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { Confirm } from '../../../core/ui/confirm';
import { ToastService } from '../../../core/ui/toast.service';
import { EvaluationApi } from '../api/evaluation.api';
import { EvaluationResponse } from '../data/training.models';
import { QuizRunnerDialog } from './quiz-runner-dialog';

const evaluation: EvaluationResponse = {
  id: 'evaluation-a', formationId: 'formation-a', scoreMinimal: 70, creeLe: '2026-12-02T10:00:00Z',
  questions: [
    { id: 'question-a', enonce: 'Premier geste ?', ordre: 1, options: [{ id: 'option-a', texte: 'Option une', ordre: 1 }, { id: 'option-b', texte: 'Option deux', ordre: 2 }] },
    { id: 'question-b', enonce: 'Puis quoi ?', ordre: 2, options: [{ id: 'option-c', texte: 'Option trois', ordre: 1 }, { id: 'option-d', texte: 'Option quatre', ordre: 2 }] },
  ],
};

describe('QuizRunnerDialog', () => {
  let api: { detail: ReturnType<typeof vi.fn>; passer: ReturnType<typeof vi.fn> };
  let confirm: { demander: ReturnType<typeof vi.fn> };
  let toast: { ok: ReturnType<typeof vi.fn> };
  let dialogRef: { close: ReturnType<typeof vi.fn> };
  let fixture: ComponentFixture<QuizRunnerDialog>;

  beforeEach(async () => {
    api = { detail: vi.fn(() => of(evaluation)), passer: vi.fn(() => of({ id: 'attempt-a', evaluationId: evaluation.id, scoreSur100: 82.35, reussie: true, soumiseLe: '2026-12-03T11:00:00Z' })) };
    confirm = { demander: vi.fn(() => of('Soumettre')) };
    toast = { ok: vi.fn() };
    dialogRef = { close: vi.fn() };
    await TestBed.configureTestingModule({
      imports: [QuizRunnerDialog],
      providers: [
        provideRouter([]),
        { provide: DIALOG_DATA, useValue: { evaluationId: evaluation.id } },
        { provide: DialogRef, useValue: dialogRef },
        { provide: EvaluationApi, useValue: api },
        { provide: Confirm, useValue: confirm },
        { provide: ToastService, useValue: toast },
      ],
    }).compileComponents();
  });

  function creer() {
    fixture = TestBed.createComponent(QuizRunnerDialog);
    fixture.detectChanges();
    return fixture;
  }

  it('charge le DTO apprenant sans réponse correcte et rend les options comme choix non précochés', () => {
    const f = creer();
    expect(api.detail).toHaveBeenCalledWith(evaluation.id);
    expect(f.nativeElement.textContent).toContain('Premier geste ?');
    expect(f.nativeElement.textContent).toContain('Option une');
    expect(f.nativeElement.querySelector('.correct-choice')).toBeNull();
    expect(Array.from(f.nativeElement.querySelectorAll('input[type="radio"]')).every((radio) => !(radio as HTMLInputElement).checked)).toBe(true);
    expect(f.nativeElement.textContent).not.toContain('correcte');
    expect((f.nativeElement.querySelector('#quiz-progress') as HTMLProgressElement).value).toBe(0);
  });

  it('permet de parcourir les questions, confirmer puis envoie uniquement leurs identifiants sélectionnés', () => {
    const f = creer();
    const instance = f.componentInstance as unknown as { choisir(q: string, o: string): void; suivant(): void; confirmerSoumission(): void };
    instance.choisir('question-a', 'option-b');
    instance.suivant();
    instance.choisir('question-b', 'option-c');
    f.detectChanges();
    expect(f.nativeElement.textContent).toContain('2 sur 2 répondues');

    instance.confirmerSoumission();
    f.detectChanges();
    expect(confirm.demander).toHaveBeenCalledTimes(1);
    expect(api.passer).toHaveBeenCalledWith(evaluation.id, {
      reponses: [{ questionId: 'question-a', optionId: 'option-b' }, { questionId: 'question-b', optionId: 'option-c' }],
    });
    f.detectChanges();
    expect(f.nativeElement.textContent).toContain('82.35');
    expect(f.nativeElement.textContent).toContain('Évaluation réussie');
    expect(f.nativeElement.textContent).toContain('70 / 100');
    expect(toast.ok).toHaveBeenCalledWith('Tentative enregistrée.');
  });

  it('refuse la confirmation tant que toutes les questions ne sont pas répondues', () => {
    const f = creer();
    (f.componentInstance as unknown as { confirmerSoumission(): void }).confirmerSoumission();
    f.detectChanges();
    expect(confirm.demander).not.toHaveBeenCalled();
    expect(api.passer).not.toHaveBeenCalled();
    expect(f.nativeElement.textContent).toContain('Répondez à chaque question');
  });

  it('bloque une double soumission après une réponse réseau incertaine et ne relance pas le POST', () => {
    const f = creer();
    api.passer.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 0 })));
    const instance = f.componentInstance as unknown as { choisir(q: string, o: string): void; confirmerSoumission(): void };
    instance.choisir('question-a', 'option-a');
    instance.choisir('question-b', 'option-c');
    instance.confirmerSoumission();
    f.detectChanges();
    expect(f.nativeElement.textContent).toContain('Résultat de l’envoi incertain');
    instance.confirmerSoumission();
    expect(api.passer).toHaveBeenCalledTimes(1);
    expect(confirm.demander).toHaveBeenCalledTimes(1);
  });

  it('affiche un refus métier sans montrer de trace technique', () => {
    const f = creer();
    api.detail.mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 422, error: { detail: 'Inscription requise.' } })));
    (f.componentInstance as unknown as { charger(): void }).charger();
    f.detectChanges();
    expect(f.nativeElement.querySelector('[role="alert"]').textContent).toContain('Inscription requise.');
    expect(f.nativeElement.textContent).not.toContain('java.lang');
  });
});
