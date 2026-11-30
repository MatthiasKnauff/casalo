// Rechenkern der Hausverwaltung: Geld in ganzen Cent, Verteilen nach Schlüsseln (ohne verlorene Rundungscent),
// Salden. Reine Funktionen – Browser, Druckwerk und Tests rechnen gleich.

/** Euro (Zahl aus dem Feld) → ganze Cent. */
export const cent = (euro: unknown): number => Math.round(Number(euro ?? 0) * 100) || 0;
/** Cent → Euro (Zahl für ein Feld). */
export const euro = (c: number): number => Math.round(c) / 100;

const fmt = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** Euro-Betrag als Text: 1.234,56 € */
export const geld = (e: unknown): string => `${fmt.format(Number(e ?? 0) || 0).replace('-', '−')} €`;
/** Cent als Text: 1.234,56 € */
export const geldC = (c: number): string => geld(c / 100);

/** Betrag aus Text: „1.234,56“, „1234.56“, „-12 €“ → Euro. Leer → 0. Unlesbar → null. */
export function betragAusText(t: unknown): number | null {
  let s = String(t ?? '').trim().replace(/€|\s/g, '').replace('−', '-');
  if (!s) return 0;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if ((s.match(/\./g) ?? []).length > 1) s = s.replace(/\./g, '');
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}

/** Verteilt `gesamt` Cent nach Gewichten (Verfahren der größten Reste): die Teile ergeben immer genau den Gesamtbetrag. */
export function verteile(gesamt: number, gewichte: Record<string, number>): Record<string, number> {
  const ids = Object.keys(gewichte);
  const g = ids.map((i) => Math.max(0, Number(gewichte[i]) || 0));
  const summe = g.reduce((s, x) => s + x, 0);
  const aus: Record<string, number> = {};
  if (!ids.length) return aus;
  if (summe <= 0) { for (const i of ids) aus[i] = 0; return aus; }
  const vz = gesamt < 0 ? -1 : 1, rest = Math.abs(Math.round(gesamt));
  const roh = g.map((x) => (rest * x) / summe), basis = roh.map(Math.floor);
  let fehlt = rest - basis.reduce((s, x) => s + x, 0);
  const folge = ids.map((_, k) => k).sort((a, b) => (roh[b]! - basis[b]!) - (roh[a]! - basis[a]!) || a - b);
  for (const k of folge) { if (fehlt <= 0) break; basis[k]! += 1; fehlt--; }
  ids.forEach((i, k) => { aus[i] = vz * basis[k]!; });
  return aus;
}

export type Schluessel = 'mea' | 'flaeche' | 'einheiten' | 'personen' | 'verbrauch' | 'heizung' | 'direkt';
export const SCHLUESSEL: { wert: Schluessel; titel: string }[] = [
  { wert: 'mea', titel: 'Miteigentumsanteile' }, { wert: 'flaeche', titel: 'Wohnfläche' }, { wert: 'einheiten', titel: 'je Einheit' },
  { wert: 'personen', titel: 'Personen' }, { wert: 'verbrauch', titel: 'Verbrauch (Zähler)' }, { wert: 'heizung', titel: 'Heizkosten (HeizkostenV / Messdienst)' },
  { wert: 'direkt', titel: 'direkt der Einheit zugeordnet' },
];
export const schluesselTitel = (s: unknown) => SCHLUESSEL.find((x) => x.wert === s)?.titel ?? String(s ?? '');

export interface EinheitR { id: string; mea: number; flaeche: number; personen?: number; heizflaeche?: number }

/** Gewichte je Einheit für einen Schlüssel; Verbrauch/Heizung/direkt aus den übergebenen Werten je Einheit. */
export function gewichte(s: Schluessel | string, einheiten: EinheitR[], werte: Record<string, number> = {}): Record<string, number> {
  const g: Record<string, number> = {};
  for (const e of einheiten) g[e.id] = s === 'mea' ? e.mea : s === 'flaeche' ? e.flaeche : s === 'einheiten' ? 1 : s === 'personen' ? Number(e.personen ?? 0) : Number(werte[e.id] ?? 0);
  return g;
}

export const summeVon = (o: Record<string, number>) => Object.values(o).reduce((s, x) => s + x, 0);

/** Monatlicher Vorschuss: Jahresbetrag / 12, auf volle Cent aufgerundet. */
export const vorschussMonat = (jahrCent: number) => (jahrCent <= 0 ? 0 : Math.ceil(jahrCent / 12));

/** Einheiten einer Gemeinschaft als Rechen-Einheiten. */
export const einheitenR = (zeilen: { id: string; werte: Record<string, unknown> }[]): EinheitR[] =>
  zeilen.map((z) => ({ id: z.id, mea: Number(z.werte.mea ?? 0), flaeche: Number(z.werte.flaeche ?? 0), personen: Number(z.werte.personen ?? 0),
    heizflaeche: Number(z.werte.heizflaeche || z.werte.flaeche || 0) }))
    .sort((a, b) => a.id.localeCompare(b.id));

/** Wer ist an einem Tag Eigentümer:in einer Einheit? (von ≤ Tag ≤ bis; mehrere bei Bruchteilseigentum) */
export function eigentuemerAm<T extends { werte: Record<string, unknown> }>(eigentum: T[], einheitId: string, tag: string): T[] {
  return eigentum.filter((x) => x.werte.einheit === einheitId && String(x.werte.von ?? '') <= tag && (!x.werte.bis || String(x.werte.bis) >= tag));
}
