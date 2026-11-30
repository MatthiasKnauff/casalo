// Bankumsätze einlesen (CAMT.053/052, MT940, CSV-Export der Bank) und Buchungsvorschläge machen.
// Reine Textfunktionen: der Browser liest die Datei, Tests prüfen dasselbe.
import { kind, kinder, xmlLesen, type XmlKnoten } from '../../kern/xml';
import { csvLesen } from '../../kern/tabellendatei';
import { betragAusText } from '../buchhaltung/rechnen';
import { ibanRein } from '../hausgeld/sepa';

export interface Umsatz { datum: string; betrag: number; name: string; iban: string; zweck: string; eigeneIban: string; ref: string }

/** Eindeutiger Schlüssel eines Umsatzes – derselbe Umsatz aus zwei Abrufen wird nicht doppelt angelegt. */
export function umsatzRef(u: Omit<Umsatz, 'ref'>, extra = ''): string {
  const roh = `${u.datum}|${u.betrag.toFixed(2)}|${u.name.trim()}|${u.zweck.trim()}|${extra}`;
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let i = 0; i < roh.length; i++) { const c = roh.charCodeAt(i); h1 = Math.imul(h1 ^ c, 16777619) >>> 0; h2 = Math.imul(h2 ^ c, 2246822519) >>> 0; }
  return `${u.datum}-${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

const t = (k: XmlKnoten | undefined, ...pfad: string[]) => (kind(k, ...pfad)?.text ?? '').trim();

/** CAMT.053 (Kontoauszug) oder CAMT.052 (Umsatzmeldung). Vorgemerkte Umsätze (PDNG) bleiben draußen. */
export function camtLesen(text: string): Umsatz[] {
  const wurzel = xmlLesen(text);
  const aus: Umsatz[] = [];
  const auszuege: XmlKnoten[] = [];
  const suche = (k: XmlKnoten) => { for (const c of k.kinder) { if (c.name === 'Stmt' || c.name === 'Rpt') auszuege.push(c); else suche(c); } };
  suche(wurzel);
  for (const st of auszuege) {
    const eigeneIban = ibanRein(t(st, 'Acct', 'Id', 'IBAN'));
    for (const n of kinder(st, 'Ntry')) {
      if (t(n, 'Sts') === 'PDNG' || t(n, 'Sts', 'Cd') === 'PDNG') continue;
      const soll = t(n, 'CdtDbtInd') === 'DBIT';
      const betrag = (betragAusText(t(n, 'Amt').replace(',', '.')) ?? 0) * (soll ? -1 : 1);
      const datum = t(n, 'BookgDt', 'Dt') || t(n, 'BookgDt', 'DtTm').slice(0, 10) || t(n, 'ValDt', 'Dt');
      const txs = kinder(kind(n, 'NtryDtls'), 'TxDtls');
      for (const tx of txs.length ? txs : [n]) {
        const seite = soll ? 'Cdtr' : 'Dbtr';
        const name = t(tx, 'RltdPties', seite, 'Nm') || t(tx, 'RltdPties', seite, 'Pty', 'Nm');
        const iban = ibanRein(t(tx, 'RltdPties', `${seite}Acct`, 'Id', 'IBAN'));
        const zweck = kinder(kind(tx, 'RmtInf'), 'Ustrd').map((x) => x.text.trim()).join(' ') || t(n, 'AddtlNtryInf');
        const teil = txs.length > 1 && t(tx, 'AmtDtls', 'TxAmt', 'Amt') ? (betragAusText(t(tx, 'AmtDtls', 'TxAmt', 'Amt').replace(',', '.')) ?? 0) * (soll ? -1 : 1) : betrag;
        const u = { datum, betrag: Math.round(teil * 100) / 100, name, iban, zweck: zweck.replace(/\s+/g, ' ').trim(), eigeneIban };
        aus.push({ ...u, ref: umsatzRef(u, t(n, 'AcctSvcrRef') + t(tx, 'Refs', 'EndToEndId')) });
      }
    }
  }
  return aus;
}

/** MT940 (SWIFT-Kontoauszug, älteres Format vieler Banken). */
export function mt940Lesen(text: string): Umsatz[] {
  const aus: Umsatz[] = [];
  let eigeneIban = '';
  const bloecke = text.replace(/\r/g, '').split(/\n(?=:\d{2}[A-Z]?:)/);
  for (let i = 0; i < bloecke.length; i++) {
    const b = bloecke[i]!;
    if (b.startsWith(':25:')) { const k = b.slice(4).trim(); eigeneIban = /^[A-Z]{2}\d{2}/.test(k) ? ibanRein(k) : ''; }
    if (!b.startsWith(':61:')) continue;
    const m = /^:61:(\d{2})(\d{2})(\d{2})(\d{4})?(R?[CD])[A-Z]?(\d+,\d{0,2})/.exec(b.replace(/\n/g, ''));
    if (!m) continue;
    const datum = `20${m[1]}-${m[2]}-${m[3]}`;
    const betrag = (betragAusText(m[6]) ?? 0) * (m[5]!.endsWith('D') !== m[5]!.startsWith('R') ? -1 : 1);
    const n86 = bloecke[i + 1]?.startsWith(':86:') ? bloecke[i + 1]!.slice(4).replace(/\n/g, '') : '';
    const feld = (nr: string) => [...n86.matchAll(new RegExp(`\\?(${nr})([^?]*)`, 'g'))].map((x) => x[2]).join('');
    const zweck = (feld('2[0-9]') || n86).replace(/(EREF|KREF|MREF|CRED|SVWZ|ABWA)\+/g, ' ').replace(/\s+/g, ' ').trim();
    const u = { datum, betrag: Math.round(betrag * 100) / 100, name: (feld('3[23]')).trim(), iban: ibanRein(feld('31')), zweck, eigeneIban };
    aus.push({ ...u, ref: umsatzRef(u, String(i)) });
  }
  return aus;
}

const CSV_SPALTEN: Record<'datum' | 'betrag' | 'name' | 'iban' | 'zweck', string[]> = {
  datum: ['buchungstag', 'buchungsdatum', 'datum', 'valutadatum', 'wertstellung', 'valuta'],
  betrag: ['betrag', 'betrag (€)', 'betrag (eur)', 'umsatz', 'betrag in eur'],
  name: ['beguenstigter/zahlungspflichtiger', 'begünstigter/zahlungspflichtiger', 'name zahlungsbeteiligter', 'auftraggeber/empfänger', 'empfänger', 'auftraggeber', 'zahlungsempfänger', 'name', 'zahlungspflichtige*r', 'zahlungsempfänger*in'],
  iban: ['kontonummer/iban', 'iban zahlungsbeteiligter', 'iban', 'kontonummer', 'iban auftraggeber'],
  zweck: ['verwendungszweck', 'buchungstext', 'zweck'],
};
const norm = (s: string) => s.trim().replace(/^"|"$/g, '').toLowerCase().normalize('NFC');
function datumAus(s: string): string | null {
  const x = s.trim();
  let m = /^(\d{1,2})\.(\d{1,2})\.(\d{2}|\d{4})$/.exec(x);
  if (m) return `${m[3]!.length === 2 ? `20${m[3]}` : m[3]}-${m[2]!.padStart(2, '0')}-${m[1]!.padStart(2, '0')}`;
  m = /^(\d{4})-(\d{2})-(\d{2})/.exec(x);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

/** CSV-Export der Bank (Sparkasse, Volksbank, Postbank …): Spalten werden am Namen erkannt, Vorspann übersprungen. */
export function csvUmsaetze(text: string): Umsatz[] {
  const zeilen = csvLesen(text);
  const kopfIdx = zeilen.slice(0, 30).findIndex((z) => z.some((c) => CSV_SPALTEN.betrag.includes(norm(c))) && z.some((c) => CSV_SPALTEN.datum.includes(norm(c))));
  if (kopfIdx < 0) throw new Error('In der Datei fehlen erkennbare Spalten für Datum und Betrag.');
  const kopf = zeilen[kopfIdx]!.map(norm);
  const idx = Object.fromEntries(Object.entries(CSV_SPALTEN).map(([k, namen]) => [k, namen.map((n) => kopf.indexOf(n)).find((i) => i >= 0) ?? -1])) as Record<keyof typeof CSV_SPALTEN, number>;
  const aus: Umsatz[] = [];
  zeilen.slice(kopfIdx + 1).forEach((z, n) => {
    const w = (k: keyof typeof CSV_SPALTEN) => (idx[k] >= 0 ? (z[idx[k]] ?? '').trim() : '');
    const datum = datumAus(w('datum')), betrag = betragAusText(w('betrag'));
    if (!datum || betrag === null) return;
    const u = { datum, betrag, name: w('name'), iban: ibanRein(w('iban')), zweck: w('zweck').replace(/\s+/g, ' '), eigeneIban: '' };
    aus.push({ ...u, ref: umsatzRef(u, String(n)) });
  });
  return aus;
}

/** Erkennt das Format am Inhalt. */
export function umsaetzeLesen(text: string): Umsatz[] {
  const s = text.trimStart();
  if (s.startsWith('<')) return camtLesen(text);
  if (/^:20:|\n:61:/.test(s)) return mt940Lesen(text);
  return csvUmsaetze(text);
}

// ---------- Buchungsvorschläge ----------
export type Sicherheit = 'sicher' | 'wahrscheinlich' | 'unklar';
export interface Vorschlag { art: 'hausgeld' | 'kosten' | 'miete'; einheit?: string; kostenart?: string; mietvertrag?: string; text: string; sicherheit: Sicherheit; gruende: string[] }
export interface Kandidat { einheit: string; nr: string; namen: string[]; ibans: string[]; monat: number }

const woerter = (s: string) => new Set((s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().match(/[a-z]{3,}/g) ?? []));
function nrImZweck(zweck: string, nr: string): boolean {
  const kompakt = zweck.toLowerCase().replace(/[\s.\-/:#]+/g, '');
  const ziffern = nr.replace(/\D/g, '').replace(/^0+/, '') || '0';
  const nk = nr.toLowerCase().replace(/\s+/g, '');
  const varianten = new Set([nk, nk.replace(/0+(\d)/g, '$1'), ...['w', 'we', 'wohnung', 'whg', 'einheit', 'nr', 'tg', 'sp'].map((p) => p + ziffern)]);
  return [...varianten].some((v) => v.length >= 2 && new RegExp(`${v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?!\\d)`).test(kompakt));
}

/** Eingang einer Einheit zuordnen: IBAN der Eigentümer:in, Name, Einheit im Verwendungszweck, Betrag = Hausgeld. */
export function vorschlagEingang(u: Umsatz, kandidaten: Kandidat[]): Vorschlag | null {
  const nameW = woerter(u.name);
  const bewertet = kandidaten.map((k) => {
    let p = 0; const g: string[] = [];
    if (u.iban && k.ibans.map(ibanRein).includes(u.iban)) { p += 60; g.push('IBAN der Eigentümer:in'); }
    if (k.namen.some((n) => [...woerter(n)].some((w) => nameW.has(w)))) { p += 25; g.push('Name'); }
    if (nrImZweck(u.zweck, k.nr)) { p += 25; g.push('Einheit im Verwendungszweck'); }
    const m = Math.round(k.monat * 100), b = Math.round(u.betrag * 100);
    if (m > 0 && b > 0 && b % m === 0 && b / m <= 12) { p += 20; g.push(b === m ? 'Betrag = Hausgeld' : `Betrag = ${b / m} × Hausgeld`); }
    return { p, k, g };
  }).filter((x) => x.p > 0).sort((a, b) => b.p - a.p);
  if (!bewertet.length) return null;
  const [erst, zweit] = bewertet;
  const sicherheit: Sicherheit = erst!.p >= 80 && erst!.p - (zweit?.p ?? 0) >= 30 ? 'sicher' : erst!.p >= 45 && erst!.p > (zweit?.p ?? 0) ? 'wahrscheinlich' : 'unklar';
  return { art: 'hausgeld', einheit: erst!.k.einheit, text: `Hausgeld ${erst!.k.nr}`, sicherheit, gruende: erst!.g };
}

/** Ausgang einer Kostenart zuordnen: wie früher beim selben Empfänger gebucht, sonst über Stichwörter. */
export function vorschlagAusgang(u: Umsatz, kostenarten: { id: string; name: string; stichworte: string }[], frueher: Record<string, string>): Vorschlag | null {
  const name = u.name.trim().toLowerCase();
  const fk = name ? kostenarten.find((k) => k.id === frueher[name]) : undefined;
  if (fk) return { art: 'kosten', kostenart: fk.id, text: fk.name, sicherheit: 'sicher', gruende: ['schon früher so gebucht'] };
  const text = `${u.name} ${u.zweck}`.toLowerCase();
  const treffer = kostenarten.map((k) => ({ k, n: [...k.stichworte.split(','), k.name].map((w) => w.trim().toLowerCase()).filter((w) => w.length > 2 && text.includes(w)).length }))
    .filter((x) => x.n).sort((a, b) => b.n - a.n);
  if (!treffer.length) return null;
  const eindeutig = treffer.length === 1 || treffer[1]!.n < treffer[0]!.n;
  return { art: 'kosten', kostenart: treffer[0]!.k.id, text: treffer[0]!.k.name, sicherheit: eindeutig ? 'wahrscheinlich' : 'unklar', gruende: ['Stichwort'] };
}

/** Mieteingang einem Mietvertrag zuordnen: IBAN bzw. Name der Mieter:in und Betrag = Monatsmiete. */
export function vorschlagMiete(u: Umsatz, vertraege: { id: string; einheit: string; nr: string; namen: string[]; ibans: string[]; monat: number }[]): Vorschlag | null {
  if (u.betrag <= 0) return null;
  const nameW = woerter(u.name);
  const b = vertraege.map((v) => {
    let p = 0; const g: string[] = [];
    if (u.iban && v.ibans.map(ibanRein).includes(u.iban)) { p += 60; g.push('IBAN der Mieter:in'); }
    if (v.namen.some((n) => [...woerter(n)].some((w) => nameW.has(w)))) { p += 25; g.push('Name'); }
    if (Math.round(v.monat * 100) > 0 && Math.round(u.betrag * 100) === Math.round(v.monat * 100)) { p += 25; g.push('Betrag = Monatsmiete'); }
    return { p, v, g };
  }).filter((x) => x.p >= 45).sort((x, y) => y.p - x.p);
  if (!b.length) return null;
  return { art: 'miete', einheit: b[0]!.v.einheit, mietvertrag: b[0]!.v.id, text: `Miete ${b[0]!.v.nr}`, sicherheit: b[0]!.p >= 80 && (b[1]?.p ?? 0) < b[0]!.p ? 'sicher' : 'wahrscheinlich', gruende: b[0]!.g };
}
