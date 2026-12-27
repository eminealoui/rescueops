/** Convertit la valeur locale d'un input datetime-local vers l'Instant UTC attendu par Java. */
export function dateLocaleVersInstant(value: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?$/.exec(value);
  if (!match) return null;

  const [, annee, mois, jour, heure, minute, seconde = '0', milliseconde = '0'] = match;
  const composantes = [annee, mois, jour, heure, minute, seconde, milliseconde].map(Number);
  const [y, m, d, h, min, sec, ms] = composantes;
  const date = new Date(0);
  date.setFullYear(y!, m! - 1, d!);
  date.setHours(h!, min!, sec!, ms!);

  // Les champs localement inexistants (date impossible ou saut d'heure DST) ne sont pas normalisés en silence.
  if (date.getFullYear() !== y || date.getMonth() !== m! - 1 || date.getDate() !== d
      || date.getHours() !== h || date.getMinutes() !== min || date.getSeconds() !== sec) return null;
  return date.toISOString();
}
