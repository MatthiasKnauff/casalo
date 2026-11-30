// Eigentümerversammlung und Umlaufbeschluss: Stimmen zählen nach dem Stimmprinzip der Gemeinschaft, Mehrheiten prüfen,
// Einberufungsfrist. Rein gerechnet – Oberfläche und Tests rechnen gleich.

export type Stimmprinzip = 'kopf' | 'mea' | 'objekt';
export type Mehrheit = 'einfach' | 'qualifiziert' | 'allstimmig' | 'keine';
export const MEHRHEITEN: { wert: Mehrheit; titel: string }[] = [
  { wert: 'einfach', titel: 'einfache Mehrheit (§ 25 Abs. 1 WEG)' },
  { wert: 'qualifiziert', titel: 'mehr als ⅔ der abgegebenen Stimmen und mehr als die Hälfte aller MEA (§ 21 Abs. 2 WEG)' },
  { wert: 'allstimmig', titel: 'Zustimmung aller Eigentümer:innen' },
  { wert: 'keine', titel: 'keine Abstimmung (Information)' },
];

export interface Stimmrecht { schluessel: string; gewicht: number; mea: number }

/**
 * Stimmrechte am Tag: Kopfprinzip – jede Person (bzw. jede Personenmehrheit) eine Stimme, egal wie viele Einheiten;
 * MEA – Gewicht = Miteigentumsanteile; Objektprinzip – je Einheit eine Stimme.
 */
export function stimmrechte(prinzip: Stimmprinzip, einheiten: { id: string; werte: Record<string, unknown> }[], eigentum: { id: string; werte: Record<string, unknown> }[], tag: string): Stimmrecht[] {
  const am = eigentum.filter((e) => String(e.werte.von ?? '') <= tag && (!e.werte.bis || String(e.werte.bis) >= tag));
  const mea = (id: unknown) => Number(einheiten.find((e) => e.id === id)?.werte.mea ?? 0);
  if (prinzip === 'objekt') return einheiten.map((e) => ({ schluessel: e.id, gewicht: 1, mea: mea(e.id) }));
  if (prinzip === 'mea') return einheiten.map((e) => ({ schluessel: e.id, gewicht: mea(e.id), mea: mea(e.id) }));
  // Kopf: je Kontakt eine Stimme (Bruchteilseigentümer:innen einer Einheit zählen zusammen als eine)
  const je = new Map<string, number>();
  for (const e of am) { const k = String(e.werte.kontakt); je.set(k, (je.get(k) ?? 0) + mea(e.werte.einheit)); }
  return [...je.entries()].map(([k, m]) => ({ schluessel: k, gewicht: 1, mea: m }));
}

export interface Auszaehlung { ja: number; nein: number; enthaltung: number; jaMea?: number; gesamtMea?: number; alle?: number }

/** Ist der Beschluss angenommen? Enthaltungen zählen nicht (BGH). */
export function angenommen(m: Mehrheit, a: Auszaehlung): boolean | null {
  if (m === 'keine') return null;
  if (m === 'einfach') return a.ja > a.nein;
  if (m === 'qualifiziert') return a.ja * 3 > (a.ja + a.nein) * 2 && (a.jaMea ?? 0) * 2 > (a.gesamtMea ?? Infinity);
  return a.alle !== undefined && a.ja === a.alle && a.nein === 0 && a.enthaltung === 0;
}

/** Einberufungsfrist: mindestens drei Wochen zwischen Zugang der Einladung und Versammlung (§ 24 Abs. 4 WEG), außer bei besonderer Dringlichkeit. */
export function fristGewahrt(einladung: string, versammlung: string, zugangTage = 3): boolean {
  if (!einladung || !versammlung) return false;
  const zugang = Date.parse(einladung) + zugangTage * 86400000;
  return Date.parse(versammlung) - zugang >= 21 * 86400000;
}

/** Stimmen eines Umlaufbeschlusses auszählen – nach Stimmprinzip, je Stimmrecht die letzte Stimme. */
export function umlaufAuszaehlen(rechte: Stimmrecht[], stimmen: { schluessel: string; stimme: string }[]): Auszaehlung {
  const a: Auszaehlung = { ja: 0, nein: 0, enthaltung: 0, jaMea: 0, gesamtMea: rechte.reduce((s, r) => s + r.mea, 0), alle: rechte.reduce((s, r) => s + r.gewicht, 0) };
  for (const r of rechte) {
    const s = stimmen.filter((x) => x.schluessel === r.schluessel).at(-1)?.stimme;
    if (s === 'ja') { a.ja += r.gewicht; a.jaMea! += r.mea; } else if (s === 'nein') a.nein += r.gewicht; else if (s === 'enthaltung') a.enthaltung += r.gewicht;
  }
  return a;
}
