// Mietverwaltung: Mietzeit im Jahr, Mietkonto (Soll aus dem Vertrag gegen Zahlungen) und Betriebskostenabrechnung nach BetrKV –
// die umlegbaren Kosten der Einheit (aus der Jahresabrechnung der Gemeinschaft bzw. des Objekts) anteilig nach Mietzeit,
// abzüglich der vereinbarten Vorauszahlungen. Rein gerechnet in Cent.
import { cent } from '../buchhaltung/rechnen';
import { jahresabrechnung, type Hole } from '../abrechnung/rechnen';
import { schluesselTitel } from '../buchhaltung/rechnen';

type Z = { id: string; werte: Record<string, unknown> };
const tageImJahr = (j: number) => ((j % 4 === 0 && j % 100 !== 0) || j % 400 === 0 ? 366 : 365);
const tag = (iso: string) => Math.round(Date.parse(`${iso}T00:00:00Z`) / 86400000);

/** Mietzeit eines Vertrags im Jahr: Tage und Anteil am Jahr (für die Umlage nach Zeit). */
export function mietzeit(v: Record<string, unknown>, jahr: number): { von: string; bis: string; tage: number; anteil: number } {
  const von = [String(v.beginn ?? ''), `${jahr}-01-01`].sort().at(-1)!, bis = [String(v.ende || '9999-12-31'), `${jahr}-12-31`].sort()[0]!;
  const tage = Math.max(0, tag(bis) - tag(von) + 1);
  return { von, bis, tage, anteil: tage / tageImJahr(jahr) };
}

/** Monate (angefangen) eines Vertrags zwischen zwei Tagen – für das Mietsoll. */
export function mietmonate(v: Record<string, unknown>, von: string, bis: string): string[] {
  const start = [String(v.beginn ?? ''), von].sort().at(-1)!, ende = [String(v.ende || '9999-12-31'), bis].sort()[0]!;
  const aus: string[] = [];
  for (let [j, m] = start.split('-').map(Number) as [number, number]; `${j}-${String(m).padStart(2, '0')}` <= ende.slice(0, 7); m === 12 ? (j++, m = 1) : m++) aus.push(`${j}-${String(m).padStart(2, '0')}`);
  return aus;
}

export const monatsmiete = (v: Record<string, unknown>) => cent(v.kaltmiete) + cent(v.nk_vz) + cent(v.hk_vz);

/** Mietkonto: Soll (Monatsmiete je Monat bis zum Stichtag, fällig am 3.) gegen Zahlungen (Buchungen Art „miete“ mit diesem Vertrag). */
export function mietkonto(v: Z, buchungen: Z[], stichtag: string) {
  const monate = mietmonate(v.werte, '1900-01-01', stichtag).filter((m) => `${m}-03` <= stichtag);
  const soll = monate.length * monatsmiete(v.werte);
  const gezahlt = buchungen.filter((b) => b.werte.art === 'miete' && b.werte.mietvertrag === v.id && String(b.werte.datum ?? '') <= stichtag).reduce((s, b) => s + cent(b.werte.betrag), 0);
  return { monate: monate.length, soll, gezahlt, saldo: soll - gezahlt };
}

export interface NkZeile { name: string; schluessel: string; einheit: number; anteil: number }

/**
 * Betriebskostenabrechnung eines Mietvertrags für ein Jahr: je umlegbarer Kostenart der Anteil der Einheit (wie in der
 * Jahresabrechnung verteilt), davon der Anteil der Mietzeit; Heizkosten mit verbrauchsabhängigem Anteil wie in der Abrechnung.
 * Vorauszahlungen = vereinbarte NK- und Heizkosten-Vorauszahlung je Monat der Mietzeit.
 */
export function betriebskosten(jahr: number, hole: Hole, vertrag: Z, gemeinschaft: Record<string, unknown>) {
  const a = jahresabrechnung(jahr, hole, gemeinschaft);
  const umlegbar = new Set(hole('kostenart').filter((k) => k.werte.umlagefaehig).map((k) => k.id));
  const z = mietzeit(vertrag.werte, jahr), e = String(vertrag.werte.einheit);
  const zeilen: NkZeile[] = a.zeilen.filter((x) => umlegbar.has(x.kostenart.id) && x.anteile[e])
    .map((x) => ({ name: x.kostenart.name, schluessel: schluesselTitel(x.kostenart.schluessel), einheit: x.anteile[e]!, anteil: Math.round(x.anteile[e]! * z.anteil) }));
  const kosten = zeilen.reduce((s, x) => s + x.anteil, 0);
  const vz = mietmonate(vertrag.werte, `${jahr}-01-01`, `${jahr}-12-31`).length * (cent(vertrag.werte.nk_vz) + cent(vertrag.werte.hk_vz));
  const frist = `${jahr + 1}-12-31`;   // § 556 Abs. 3 BGB: spätestens zwölf Monate nach Ende des Abrechnungszeitraums
  return { zeilen, kosten, vorauszahlung: vz, ergebnis: kosten - vz, mietzeit: z, frist, hinweise: a.hinweise };
}
