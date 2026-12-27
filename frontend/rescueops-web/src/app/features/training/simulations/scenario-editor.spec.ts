import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SimulationScenarioGestionResponse, SimulationScenarioRequest } from '../data/training.models';
import { ScenarioEditor } from './scenario-editor';

const brouillon: SimulationScenarioGestionResponse = {
  id: 'revision-1', scenarioKey: 'scenario-1', formationId: 'formation-1', revision: 1, titre: 'Zone inondée',
  description: 'Sécuriser', niveau: 2, statut: 'BROUILLON', creePar: 'formateur-1', creeLe: '2026-12-01T09:00:00Z', publieLe: null,
  situations: [
    { id: 'situation-1', ordre: 1, titre: 'Arrivée', consigne: 'L’eau monte', pointsMax: 10, actions: [
      { id: 'action-1', ordre: 1, libelle: 'Évaluer', feedback: 'Bon choix', points: 10 },
      { id: 'action-2', ordre: 2, libelle: 'Entrer', feedback: 'Risque', points: 0 },
    ] },
    { id: 'situation-2', ordre: 2, titre: 'Victime', consigne: 'Appel', pointsMax: 20, actions: [] },
  ],
};

describe('ScenarioEditor', () => {
  let fixture: ComponentFixture<ScenarioEditor>;
  let emis: SimulationScenarioRequest[];

  async function creer(source: SimulationScenarioGestionResponse | null = null, desactive = false) {
    await TestBed.configureTestingModule({ imports: [ScenarioEditor] }).compileComponents();
    fixture = TestBed.createComponent(ScenarioEditor);
    fixture.componentRef.setInput('source', source);
    fixture.componentRef.setInput('desactive', desactive);
    emis = [];
    fixture.componentInstance.enregistrer.subscribe(v => emis.push(v));
    fixture.detectChanges();
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  const saisir = (el: HTMLElement, selecteur: string, valeur: string) => {
    const champ = el.querySelector<HTMLInputElement | HTMLTextAreaElement>(selecteur)!;
    champ.value = valeur;
    champ.dispatchEvent(new Event('input'));
  };
  const soumettre = (el: HTMLElement) => {
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  };
  const bouton = (el: HTMLElement, texte: string) =>
    Array.from(el.querySelectorAll<HTMLButtonElement>('button')).filter(b => b.textContent?.trim() === texte);

  it('n’émet pas un titre vide et signale les champs invalides', async () => {
    const el = await creer();
    soumettre(el);
    expect(emis).toEqual([]);
    expect(el.textContent).toContain('Corrigez les champs signalés');
    expect(el.querySelector('input[formcontrolname="titre"]')?.getAttribute('aria-invalid')).toBe('true');
  });

  it('accepte un brouillon réduit au titre et émet un corps découpé sans score ni identifiant', async () => {
    const el = await creer();
    saisir(el, 'input[formcontrolname="titre"]', '  Feu de forêt  ');
    soumettre(el);
    expect(emis).toEqual([{ titre: 'Feu de forêt', description: null, niveau: null, situations: [] }]);
  });

  it('construit des situations et actions dans l’ordre saisi et respecte les bornes des DTO', async () => {
    const el = await creer();
    saisir(el, 'input[formcontrolname="titre"]', 'Feu');
    bouton(el, 'Ajouter une situation')[0].click();
    fixture.detectChanges();
    saisir(el, '#situation-0', 'Départ');
    saisir(el, 'textarea[formcontrolname="consigne"]', 'Fumée visible');
    saisir(el, 'input[formcontrolname="pointsMax"]', '101');
    bouton(el, 'Ajouter une action')[0].click();
    fixture.detectChanges();
    saisir(el, '#action-0-0', 'Alerter');
    saisir(el, 'textarea[formcontrolname="feedback"]', 'Réflexe correct');
    saisir(el, 'fieldset.action input[formcontrolname="points"]', '5');
    soumettre(el);
    expect(emis).toEqual([]);
    expect(el.textContent).toContain('Entier de 1 à 100 requis');

    saisir(el, 'input[formcontrolname="pointsMax"]', '4');
    soumettre(el);
    expect(emis).toEqual([]);
    expect(el.textContent).toContain('Maximum de cette situation dépassé');

    saisir(el, 'input[formcontrolname="pointsMax"]', '5');
    soumettre(el);
    expect(emis).toEqual([{
      titre: 'Feu', description: null, niveau: null,
      situations: [{ titre: 'Départ', consigne: 'Fumée visible', pointsMax: 5, actions: [{ libelle: 'Alerter', feedback: 'Réflexe correct', points: 5 }] }],
    }]);
  });

  it('pré-remplit depuis la révision, permet de réordonner et retirer, sans renvoyer les UUID', async () => {
    const el = await creer(brouillon);
    expect(el.querySelector<HTMLInputElement>('#situation-0')?.value).toBe('Arrivée');
    el.querySelector<HTMLButtonElement>('[aria-label="Descendre la situation 1"]')!.click();
    fixture.detectChanges();
    el.querySelector<HTMLButtonElement>('[aria-label="Descendre l’action 1"]')!.click();
    fixture.detectChanges();
    el.querySelectorAll<HTMLButtonElement>('fieldset.situation')[1]
      .querySelector<HTMLButtonElement>('[aria-label="Retirer l’action 1"]')!.click();
    fixture.detectChanges();
    soumettre(el);
    expect(emis.length).toBe(1);
    const corps = emis[0];
    expect(corps.situations?.map(s => s.titre)).toEqual(['Victime', 'Arrivée']);
    expect(corps.situations?.[1].actions).toEqual([{ libelle: 'Évaluer', feedback: 'Bon choix', points: 10 }]);
    expect(JSON.stringify(corps)).not.toContain('situation-1');
    expect(JSON.stringify(corps)).not.toContain('"id"');
  });

  it('n’émet rien lorsque l’éditeur est désactivé pendant un envoi', async () => {
    const el = await creer(brouillon, true);
    expect(el.querySelector<HTMLFieldSetElement>('fieldset.editor')?.disabled).toBe(true);
    soumettre(el);
    expect(emis).toEqual([]);
  });
});
