// DATEV-Export für den Steuerberater: Buchungsstapel im Format EXTF (Version 700, Kategorie 21).
// Jede Buchung wird vom Bankkonto der Gemeinschaft aus gebucht: Konto = Finanzkonto der Bank, Gegenkonto = Sachkonto
// (Konto-Nr. der Kostenart, Erlöskonto Hausgeld bzw. Umlagen, sonst Sammelkonto). Soll = Geld kommt aufs Bankkonto, Haben = geht ab.
import { cent } from './rechnen';

type Z = { id: string; werte: Record<string, unknown> };
export const DATEV_SPALTEN = ['Umsatz (ohne Soll/Haben-Kz)', 'Soll/Haben-Kennzeichen', 'WKZ Umsatz', 'Kurs', 'Basis-Umsatz', 'WKZ Basis-Umsatz',
  'Konto', 'Gegenkonto (ohne BU-Schlüssel)', 'BU-Schlüssel', 'Belegdatum', 'Belegfeld 1', 'Belegfeld 2', 'Skonto', 'Buchungstext'];
const STANDARD = { hausgeld: '1200', ruecklage: '1210', sonstig: '1220', erloesHausgeld: '8100', erloesUmlage: '8110', kosten: '4900', sammel: '1590' };

const text = (t: unknown, laenge: number) => `"${String(t ?? '').replace(/"/g, "'").replace(/[\r\n;]+/g, ' ').slice(0, laenge)}"`;
const betrag = (c: number) => `${Math.floor(Math.abs(c) / 100)},${String(Math.abs(c) % 100).padStart(2, '0')}`;
const zahlen = (s: unknown) => String(s ?? '').replace(/\D/g, '');

/** Was der Steuerberater sonst nachfragt. */
export function datevPruefen(gemeinschaft: Record<string, unknown>, hole: (o: string) => Z[]): string[] {
  const h: string[] = [];
  if (!zahlen(gemeinschaft.datev_berater) || !zahlen(gemeinschaft.datev_mandant)) h.push('Beraternummer und Mandantennummer fehlen (Gemeinschaft → DATEV).');
  for (const k of hole('kostenart')) if (!zahlen(k.werte.nr)) h.push(`Kostenart „${String(k.werte.name)}“ hat keine Konto-Nr. – es wird ${STANDARD.kosten} verwendet.`);
  return h;
}

/** Buchungsstapel eines Jahres als Text (CRLF) – zum Speichern in Windows-1252 (datevBytes). */
export function datevBuchungsstapel(jahr: number, gemeinschaft: Record<string, unknown>, hole: (o: string) => Z[], jetzt = new Date()): { name: string; text: string } {
  const konten = new Map(hole('bankkonto').map((k) => [k.id, k.werte]));
  const ka = new Map(hole('kostenart').map((k) => [k.id, k.werte]));
  const einheit = new Map(hole('einheit').map((e) => [e.id, String(e.werte.nr ?? '')]));
  const zeilen: string[] = [];
  for (const b of hole('buchung').filter((x) => String(x.werte.datum ?? '').startsWith(String(jahr))).sort((a, c) => String(a.werte.nr ?? '').localeCompare(String(c.werte.nr ?? '')))) {
    const c = cent(b.werte.betrag);
    if (!c) continue;
    const k = konten.get(String(b.werte.bankkonto)) ?? {};
    const bank = zahlen(k.datev_konto) || STANDARD[(String(k.art || 'hausgeld')) as 'hausgeld' | 'ruecklage' | 'sonstig'] || STANDARD.hausgeld;
    let gegen: string;
    if (b.werte.art === 'kosten') gegen = zahlen(ka.get(String(b.werte.kostenart))?.nr) || STANDARD.kosten;
    else if (b.werte.art === 'hausgeld') gegen = zahlen(gemeinschaft.datev_hausgeld) || STANDARD.erloesHausgeld;
    else if (b.werte.art === 'umbuchung') { const g = konten.get(String(b.werte.gegenkonto)) ?? {}; gegen = zahlen(g.datev_konto) || STANDARD[(String(g.art || 'ruecklage')) as 'hausgeld' | 'ruecklage' | 'sonstig'] || STANDARD.ruecklage; }
    else gegen = zahlen(gemeinschaft.datev_sonstig) || STANDARD.sammel;
    const [, mm, tt] = String(b.werte.datum).split('-');
    zeilen.push([betrag(c), c > 0 ? '"S"' : '"H"', '"EUR"', '', '', '', bank, gegen, '', `${tt}${mm}`, text(b.werte.beleg || b.werte.nr, 36), text(einheit.get(String(b.werte.einheit)) ?? '', 12), '', text(b.werte.text, 60)].join(';'));
  }
  const p = (n: number, l = 2) => String(n).padStart(l, '0');
  const stempel = `${jetzt.getFullYear()}${p(jetzt.getMonth() + 1)}${p(jetzt.getDate())}${p(jetzt.getHours())}${p(jetzt.getMinutes())}${p(jetzt.getSeconds())}${p(jetzt.getMilliseconds(), 3)}`;
  const kopf = ['"EXTF"', '700', '21', '"Buchungsstapel"', '13', stempel, '', '"CA"', '""', '""', zahlen(gemeinschaft.datev_berater) || '0', zahlen(gemeinschaft.datev_mandant) || '0',
    `${jahr}0101`, '4', `${jahr}0101`, `${jahr}1231`, text(`Casalo ${String(gemeinschaft.name ?? '')} ${jahr}`, 30), '""', '1', '0', '0', '"EUR"', '', '""', '', '', '""', '""'];
  const name = `EXTF_Buchungsstapel_${String(gemeinschaft.nummer || gemeinschaft.name || 'WEG')}_${jahr}.csv`.replace(/[\s/\\]+/g, '_');
  return { name, text: [kopf.join(';'), DATEV_SPALTEN.join(';'), ...zeilen].join('\r\n') + '\r\n' };
}

/** Text → Windows-1252 (wie DATEV es erwartet); was es dort nicht gibt, wird „?“. */
export function datevBytes(t: string): Uint8Array {
  const sonder: Record<string, number> = { '€': 0x80, '‚': 0x82, '„': 0x84, '…': 0x85, '–': 0x96, '—': 0x97, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94 };
  const aus = new Uint8Array(t.length);
  for (let i = 0; i < t.length; i++) { const ch = t[i]!, c = t.charCodeAt(i); aus[i] = c < 0x80 || (c >= 0xa0 && c <= 0xff) ? c : sonder[ch] ?? 0x3f; }
  return aus;
}
