// KI-Telefon: reine Hilfen – Rufnummern vergleichbar machen, Bürozeit prüfen, Rückruf-Frist, Notfallregel wählen, Rückfrage prüfen.

/** Rufnummer vergleichbar machen: +49 / 0049 → 0, nur Ziffern. */
export function nummerNormal(n: unknown): string {
  let d = String(n ?? '').replace(/\(0\)/g, '').replace(/[^\d+]/g, '');
  if (d.startsWith('+49')) d = '0' + d.slice(3);
  else if (d.startsWith('0049')) d = '0' + d.slice(4);
  else if (d.startsWith('+')) d = '00' + d.slice(1);
  return d.replace(/\D/g, '');
}

const TAGE: Record<string, number> = { mo: 1, di: 2, mi: 3, do: 4, fr: 5, sa: 6, so: 0 };
const tagIndex = (t: number) => (t + 6) % 7;   // Mo=0 … So=6

/** „Mo-Fr 08:00-17:00; Sa 09:00-12:00“ – ist der Zeitpunkt in der Bürozeit? (Ortszeit) */
export function istBuerozeit(text: unknown, z: Date = new Date()): boolean {
  for (const teil of String(text ?? '').split(';')) {
    const m = /^\s*([A-Za-z]{2})(?:\s*-\s*([A-Za-z]{2}))?\s+(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})/.exec(teil);
    if (!m) continue;
    const t1 = TAGE[m[1]!.toLowerCase()], t2 = TAGE[(m[2] ?? m[1])!.toLowerCase()];
    if (t1 === undefined || t2 === undefined) continue;
    const heute = tagIndex(z.getDay());
    if (heute < tagIndex(t1) || heute > tagIndex(t2)) continue;
    const min = z.getHours() * 60 + z.getMinutes();
    if (min >= Number(m[3]) * 60 + Number(m[4]) && min < Number(m[5]) * 60 + Number(m[6])) return true;
  }
  return false;
}

/** Rückruf bis: nach höchstens vier Bürostunden, spätestens zum Ende der nächsten Bürozeit. */
export function naechsterRueckruf(buero: unknown, z: Date = new Date()): Date {
  const t = new Date(z); t.setSeconds(0, 0);
  let stunden = 0;
  for (let i = 0; i < 24 * 14 * 4; i++) {   // je Viertelstunde: zählt, wenn sie in der Bürozeit beginnt
    const drin = istBuerozeit(buero, t);
    if (!drin && stunden > 0) return t;   // Ende der Bürozeit
    t.setMinutes(t.getMinutes() + 15);
    if (drin && (stunden += 0.25) >= 4) return t;
  }
  return new Date(z.getTime() + 86400000);
}

const ziffern = (t: unknown) => String(t ?? '').replace(/\D/g, '').replace(/^0+/, '');

/** Rückfrage: stimmt „Einheit“ (z. B. „Wohnung 3“, „W03“) und Postleitzahl zu einer Einheit der Person? */
export function rueckfrageStimmt(einheit: unknown, plz: unknown, kandidaten: { nr: string; plz: string }[]): number {
  const e = ziffern(einheit), p = String(plz ?? '').replace(/\D/g, '');
  if (!e || !p) return -1;
  return kandidaten.findIndex((k) => ziffern(k.nr) === e && k.plz.replace(/\D/g, '') === p);
}

/** Notfallregel: zuerst die der Gemeinschaft, dann die allgemeine, dann „sonstiges“. */
export function regelWaehlen<T extends { werte: Record<string, unknown> }>(regeln: T[], gemeinschaft: string | null, art: string): T | undefined {
  const passt = (g: string | null, a: string) => regeln.find((r) => (r.werte.gemeinschaft ? String(r.werte.gemeinschaft) : null) === g && r.werte.notfallart === a);
  return (gemeinschaft ? passt(gemeinschaft, art) : undefined) ?? passt(null, art) ?? (gemeinschaft ? passt(gemeinschaft, 'sonstiges') : undefined) ?? passt(null, 'sonstiges');
}
