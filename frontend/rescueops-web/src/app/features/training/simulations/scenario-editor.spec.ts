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
      situations: [{ titre: 'Départ', consigne: 'Fumée visible', pointsMax: 5, actions: [{
        libelle: 'Alerter', feedback: 'Réflexe correct', points: 5, transitionType: 'SUIVANTE', situationCibleOrdre: null,
      }] }],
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
    expect(corps.situations?.[1].actions).toEqual([{
      libelle: 'Évaluer', feedback: 'Bon choix', points: 10, transitionType: 'SUIVANTE', situationCibleOrdre: null,
    }]);
    expect(JSON.stringify(corps)).not.toContain('situation-1');
    expect(JSON.stringify(corps)).not.toContain('"id"');
  });

  it('conserve la situation cible quand son ordre change et permet de suivre la branche dans l’aperçu', async () => {
    const action = (id: string, ordre: number, libelle: string, transitionType: 'SUIVANTE' | 'SITUATION' | 'FIN', cible: number | null) => ({
      id, ordre, libelle, feedback: 'Retour pédagogique', points: 5, transitionType, situationCibleOrdre: cible,
    });
    const ciblePreservee: SimulationScenarioGestionResponse = {
      ...brouillon,
      situations: [
        { ...brouillon.situations[0], actions: [
          action('branch-a', 1, 'Coordonner les renforts', 'SITUATION', 3),
          action('branch-b', 2, 'Terminer', 'FIN', null),
        ] },
        { ...brouillon.situations[1], id: 'step-middle', ordre: 2, titre: 'Évaluer les besoins', actions: [
          action('middle-a', 1, 'Poursuivre', 'FIN', null), action('middle-b', 2, 'Conclure', 'FIN', null),
        ] },
        { ...brouillon.situations[1], id: 'step-target', ordre: 3, titre: 'Renforts reçus', actions: [
          action('target-a', 1, 'Bilan complet', 'FIN', null), action('target-b', 2, 'Bilan bref', 'FIN', null),
        ] },
      ],
    };
    const el = await creer(ciblePreservee);
    expect(el.textContent).toContain('Situation 3 · Renforts reçus');
    const choixApercu = Array.from(el.querySelectorAll<HTMLButtonElement>('.preview-option'))
      .find(button => button.textContent?.includes('Coordonner les renforts'))!;
    choixApercu.click();
    fixture.detectChanges();
    expect(el.textContent).toContain('Renforts reçus');

    el.querySelector<HTMLButtonElement>('[aria-label="Monter la situation 3"]')!.click();
    fixture.detectChanges();
    soumettre(el);
    expect(emis[0].situations?.map(s => s.titre)).toEqual(['Arrivée', 'Renforts reçus', 'Évaluer les besoins']);
    expect(emis[0].situations?.[0]?.actions?.[0]).toMatchObject({ transitionType: 'SITUATION', situationCibleOrdre: 2 });
  });

  it('bloque une référence cible qui disparaît au lieu d’envoyer une transition incohérente', async () => {
    const source = {
      ...brouillon,
      situations: brouillon.situations.map((situation, index) => ({
        ...situation,
        actions: index === 0 ? situation.actions.map((action, actionIndex) => actionIndex === 0
          ? { ...action, transitionType: 'SITUATION' as const, situationCibleOrdre: 2 } : action)
          : [{ id: 'end-a', ordre: 1, libelle: 'Fin A', feedback: 'Fin', points: 5 },
              { id: 'end-b', ordre: 2, libelle: 'Fin B', feedback: 'Fin', points: 1 }],
      })),
    };
    const el = await creer(source);
    el.querySelector<HTMLButtonElement>('[aria-label="Retirer la situation 2"]')!.click();
    fixture.detectChanges();
    soumettre(el);
    expect(emis).toEqual([]);
    expect(el.textContent).toContain('La situation cible n’existe plus');
  });

  it('n’émet rien lorsque l’éditeur est désactivé pendant un envoi', async () => {
    const el = await creer(brouillon, true);
    expect(el.querySelector<HTMLFieldSetElement>('fieldset.editor')?.disabled).toBe(true);
    soumettre(el);
    expect(emis).toEqual([]);
  });
});
