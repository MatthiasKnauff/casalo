// Oberfläche der Hausverwaltung über die Bausteine hinaus: Salden und Festschreiben, Storno, Kontenrahmen, Kontoauszug einlesen
// und buchen, Wirtschaftsplan mit Einzelplänen und Sollstellung, Hausgeldkonten mit Mahnung, Lastschrift, Sonderumlage,
// Jahresabrechnung, Vermögensbericht, § 35a. Gerechnet wird in den Modulen – hier nur zeigen und als Befehle ausführen.
import { anredeVon } from '../module/verwaltung/versand';
import { For, Show, createMemo, createSignal, type JSX } from 'solid-js';
import type { Vorlage, Zeile } from '../kern/befehl';
import { cent, euro, geld, geldC, gewichte, verteile, einheitenR, schluesselTitel, eigentuemerAm, type Schluessel } from '../module/buchhaltung/rechnen';
import { KONTENRAHMEN } from '../module/buchhaltung/kontenrahmen';
import { datevBuchungsstapel, datevBytes, datevPruefen } from '../module/buchhaltung/datev';
import { umsaetzeLesen, vorschlagAusgang, vorschlagEingang, vorschlagMiete, type Kandidat, type Umsatz, type Vorschlag } from '../module/bank/einlesen';
import { monatsmiete } from '../module/miete/rechnen';
import { ibanGueltig, lastschriftDatei, pruefen as sepaPruefen, type Einzug } from '../module/hausgeld/sepa';
import { kontoEinheit, naechsteStufe, sollstellung } from '../module/hausgeld/rechnen';
import { ansaetzeAusJahr, jahresabrechnung, kontosaldo, planAus, steuer35a, vermoegensbericht } from '../module/abrechnung/rechnen';
import { datumPlus } from '../kern/datum';
import { ausfuehren, ausfuehrenMehrere, gemerkt, lebende, sicht } from './unterbau/abgleich';
import { darf, neueKennung } from './unterbau/api';
import { hinweis } from './unterbau/meldungen';
import { projektId } from './projekt';
import { Auswahlliste } from './baukasten/auswahlliste';
import { Datumsfeld } from './baukasten/datum';
import { Dialog } from './baukasten/dialog';
import { Rahmen } from './baukasten/rahmen';
import { herunterladen } from './baukasten/herunterladen';
import { dateiWaehlen } from './baukasten/dateiwahl';
import type { Knopf } from './baukasten/menueleiste';

const heute = () => new Date().toISOString().slice(0, 10);
const diesesJahr = () => new Date().getFullYear();
/** Einträge einer Objektart in der oben gewählten Gemeinschaft. */
export const hole = (o: string): Zeile[] => lebende(o).filter((z) => z.werte.projekt === projektId());
const gemeinschaft = () => sicht.projekt?.[projektId() ?? '']?.werte ?? {};
const einheitNr = (id: unknown) => String(sicht.einheit?.[String(id ?? '')]?.werte.nr ?? '');
const kontaktName = (id: unknown) => String(sicht.kontakt?.[String(id ?? '')]?.werte.name ?? '');
const eigentuemerName = (eigentumId: unknown) => kontaktName(sicht.eigentum?.[String(eigentumId ?? '')]?.werte.kontakt);
const nachNr = (a: Zeile, b: Zeile) => String(a.werte.nr ?? '').localeCompare(String(b.werte.nr ?? ''), 'de', { numeric: true });

function JahrWahl(p: { jahr: number; onJahr: (j: number) => void; jahre?: number[] }) {
  const jahre = () => p.jahre ?? [...new Set([diesesJahr() + 1, diesesJahr(), diesesJahr() - 1, diesesJahr() - 2, ...hole('buchung').map((b) => Number(String(b.werte.datum ?? '').slice(0, 4))).filter((j) => j > 1999)])].sort((a, b) => b - a);
  return <Auswahlliste titel="Jahr" aussehen="kapsel" vorsatz="Jahr" wert={String(p.jahr)} optionen={jahre().map((j) => ({ wert: String(j), titel: String(j) }))} onWert={(w) => p.onJahr(Number(w))} />;
}
const Ohne = () => <section class="blatt"><p class="still-text">Bitte oben eine Gemeinschaft wählen.</p></section>;

// ================= Versand an Eigentümer:innen und Mieter:innen =================

/** Eine Sendung: Kern des Briefs und welches Dokument dazugehört („Ihre Einzelabrechnung 2026“) – wo es liegt (Anhang oder Portal), ergänzt versenden. */
export interface Sendung { kontakt: string; betreff: string; kern: string; dokument: string; ausdruck: string; eintrag: string }
/**
 * Über die zentrale Versandstelle verschicken – je Empfänger:in, wie sie es wünscht (Adressen → „per“): E-Mail mit dem Ausdruck
 * als PDF; „Post“ (oder keine E-Mail-Adresse) kommt auf die Liste zum Drucken. Das Portal folgt – bis dahin geht es per E-Mail.
 */
export function versenden(liste: Sendung[], was: string): { mail: number; post: string[] } {
  const post: string[] = [];
  const vs: Vorlage[] = [];
  for (const x of liste) {
    const k = sicht.kontakt?.[x.kontakt]?.werte ?? {};
    const mail = String(k.email ?? '').trim();
    if (k.versand === 'post' || !mail.includes('@')) { post.push(String(k.name ?? '')); continue; }
    // Portal: nur der Hinweis per E-Mail – das Dokument selbst liegt im Eigentümerportal
    const portal = k.versand === 'portal';
    vs.push({ objekt: 'nachricht', art: 'anlegen', objektId: neueKennung(), werte: { an: mail, kontakt: x.kontakt, betreff: x.betreff,
      text: briefText(x.kontakt, `${x.kern}\n\n${portal ? `Für Sie im Eigentümerportal: ${x.dokument} – ${location.origin}/portal` : `Im Anhang (PDF): ${x.dokument}.`}`), anhaenge: portal ? '' : `druck|${x.ausdruck}|${x.eintrag}`,
      art: 'mitteilung', stand: 'wartet', projekt: projektId()!, quelle: `${x.ausdruck}|${x.eintrag}` } });
  }
  if (vs.length) ausfuehrenMehrere(vs, was);
  hinweis(`${vs.length} E-Mails liegen im Postausgang${post.length ? ` · per Post (bitte drucken): ${post.join(', ')}` : ''}.`);
  return { mail: vs.length, post };
}
export const briefText = (kontakt: string, kern: string) => `${anredeVon(sicht.kontakt?.[kontakt]?.werte ?? {})}\n\n${kern}\n\nMit freundlichen Grüßen\n${String(sicht.buero?.[Object.keys(sicht.buero ?? {})[0] ?? '']?.werte.name ?? 'Ihre Hausverwaltung')}`;

// ================= Buchhaltung =================

/** Saldenliste: je Konto Anfang, Eingänge, Ausgänge, Ende; je Kostenart die Summe; Jahr festschreiben (GoBD). */
export function Salden() {
  const [jahr, setJahr] = createSignal(diesesJahr());
  const daten = createMemo(() => {
    const j = jahr(), von = `${j}-01-01`, bis = `${j}-12-31`, buchungen = hole('buchung');
    const imJahr = buchungen.filter((b) => String(b.werte.datum ?? '') >= von && String(b.werte.datum ?? '') <= bis);
    const konten = hole('bankkonto').map((k) => {
      const eigene = imJahr.filter((b) => b.werte.bankkonto === k.id || (b.werte.art === 'umbuchung' && b.werte.gegenkonto === k.id));
      const wirkung = (b: Zeile) => (b.werte.bankkonto === k.id ? cent(b.werte.betrag) : -cent(b.werte.betrag));
      return { k, anfang: kontosaldo(k, buchungen, `${j - 1}-12-31`), ein: eigene.map(wirkung).filter((x) => x > 0).reduce((s, x) => s + x, 0),
        aus: eigene.map(wirkung).filter((x) => x < 0).reduce((s, x) => s + x, 0), ende: kontosaldo(k, buchungen, bis) };
    });
    const kostenarten = hole('kostenart').sort(nachNr).map((ka) => ({ ka, summe: imJahr.filter((b) => b.werte.kostenart === ka.id).reduce((s, b) => s + cent(b.werte.betrag), 0) })).filter((x) => x.summe);
    const offen = imJahr.filter((b) => !b.werte.festgeschrieben);
    return { konten, kostenarten, offen, anzahl: imJahr.length };
  });
  const datev = () => {
    const h = datevPruefen(gemeinschaft(), hole);
    const d = datevBuchungsstapel(jahr(), gemeinschaft(), hole);
    herunterladen(new Blob([datevBytes(d.text) as BlobPart], { type: 'text/csv;charset=windows-1252' }), d.name);
    if (h.length) hinweis(`DATEV-Datei erstellt. Hinweise: ${h.slice(0, 3).join(' ')}${h.length > 3 ? ` (und ${h.length - 3} weitere)` : ''}`);
  };
  const festschreiben = () => {
    const o = daten().offen;
    if (!o.length) return;
    ausfuehrenMehrere(o.map((b) => ({ objekt: 'buchung', art: 'aendern' as const, objektId: b.id, werte: { festgeschrieben: true } })), `Buchungen ${jahr()} festschreiben`);
    hinweis(`${o.length} Buchungen ${jahr()} festgeschrieben – sie lassen sich nur noch stornieren.`);
  };
  return (
    <Rahmen schluessel="buchhaltung.salden" knoepfe={[...(darf('buchung', 'schreiben') ? [{ titel: 'Jahr festschreiben', zeichen: 'haken', gruppe: 'Buchhaltung', gesperrt: !daten().offen.length, tun: festschreiben }] : []),
      { titel: 'DATEV-Export', zeichen: 'datei_runter', gruppe: 'Buchhaltung', tun: datev }]}
      inhalt={<Show when={projektId()} fallback={<Ohne />}><section class="blatt">
        <div class="reihe"><h2>Konten & Salden {jahr()}</h2><JahrWahl jahr={jahr()} onJahr={setJahr} /></div>
        <p class="still-text">{daten().anzahl} Buchungen im Jahr · {daten().offen.length ? `${daten().offen.length} noch nicht festgeschrieben` : 'alle festgeschrieben 🔒'}</p>
        <table class="bericht">
          <thead><tr><th>Konto</th><th class="zahl">1. Januar</th><th class="zahl">Eingänge</th><th class="zahl">Ausgänge</th><th class="zahl">31. Dezember</th></tr></thead>
          <tbody><For each={daten().konten}>{(x) => <tr><td>{String(x.k.werte.name)}<div class="still-text klein-text">{String(x.k.werte.iban ?? '')}</div></td><td class="zahl">{geldC(x.anfang)}</td><td class="zahl">{geldC(x.ein)}</td><td class="zahl">{geldC(x.aus)}</td><td class="zahl">{geldC(x.ende)}</td></tr>}</For></tbody>
          <tfoot><tr><td>Zusammen</td><td class="zahl">{geldC(daten().konten.reduce((s, x) => s + x.anfang, 0))}</td><td class="zahl">{geldC(daten().konten.reduce((s, x) => s + x.ein, 0))}</td><td class="zahl">{geldC(daten().konten.reduce((s, x) => s + x.aus, 0))}</td><td class="zahl">{geldC(daten().konten.reduce((s, x) => s + x.ende, 0))}</td></tr></tfoot>
        </table>
        <table class="bericht">
          <thead><tr><th>Kostenart</th><th>Schlüssel</th><th class="zahl">Summe {jahr()}</th></tr></thead>
          <tbody><For each={daten().kostenarten}>{(x) => <tr><td>{String(x.ka.werte.nr ?? '')} {String(x.ka.werte.name)}</td><td>{schluesselTitel(x.ka.werte.schluessel)}</td><td class="zahl">{geldC(x.summe)}</td></tr>}</For></tbody>
        </table>
      </section></Show>} />
  );
}

/** Karte einer Buchung: festschreiben oder – wenn festgeschrieben – stornieren (Gegenbuchung). */
export function BuchungZusatz(p: { b: Zeile }) {
  const storniert = () => hole('buchung').some((x) => x.werte.storno_zu === p.b.id);
  const festschreiben = () => ausfuehren({ objekt: 'buchung', art: 'aendern', objektId: p.b.id, werte: { festgeschrieben: true } }, 'Buchung festschreiben');
  const stornieren = () => {
    const w = p.b.werte;
    ausfuehren({ objekt: 'buchung', art: 'anlegen', objektId: neueKennung(), werte: { projekt: String(w.projekt), datum: heute(), art: String(w.art ?? 'sonstig'), betrag: -Number(w.betrag ?? 0),
      bankkonto: String(w.bankkonto), ...(w.gegenkonto ? { gegenkonto: String(w.gegenkonto) } : {}), ...(w.kostenart ? { kostenart: String(w.kostenart) } : {}), ...(w.einheit ? { einheit: String(w.einheit) } : {}),
      text: `Storno zu ${String(w.nr ?? '')}: ${String(w.text ?? '')}`, storno_zu: p.b.id, festgeschrieben: true } }, 'Buchung stornieren');
  };
  return (
    <Show when={darf('buchung', 'schreiben')}>
      <fieldset><legend>GoBD</legend>
        <Show when={!p.b.werte.festgeschrieben} fallback={<Show when={!p.b.werte.storno_zu && !storniert()} fallback={<p class="still-text">{p.b.werte.storno_zu ? 'Diese Buchung ist eine Stornobuchung.' : 'Diese Buchung ist storniert.'}</p>}>
          <p class="still-text">Festgeschrieben – Änderungen nur über eine Gegenbuchung.</p><button class="knopf" onClick={stornieren}>Stornieren</button></Show>}>
          <p class="still-text">Noch änderbar. Festgeschriebene Buchungen lassen sich nur noch stornieren.</p><button class="knopf" onClick={festschreiben}>Festschreiben</button>
        </Show>
      </fieldset>
    </Show>
  );
}

/** Kontenrahmen: die üblichen Kostenarten einer WEG für die gewählte Gemeinschaft anlegen (was es schon gibt, bleibt). */
export function kontenrahmenAnlegen(projekt = projektId()): void {
  if (!projekt) { hinweis('Bitte oben eine Gemeinschaft wählen.', { art: 'fehler' }); return; }
  const da = new Set(lebende('kostenart').filter((k) => k.werte.projekt === projekt).map((k) => String(k.werte.name).toLowerCase()));
  const neu = KONTENRAHMEN.filter((k) => !da.has(k.name.toLowerCase()));
  if (!neu.length) { hinweis('Alle Kostenarten des Kontenrahmens sind schon da.'); return; }
  ausfuehrenMehrere(neu.map((k) => ({ objekt: 'kostenart', art: 'anlegen' as const, objektId: neueKennung(), werte: { projekt, ...k } })), 'Kontenrahmen anlegen');
  hinweis(`${neu.length} Kostenarten angelegt.`);
}

// ================= Bank =================

function kandidaten(): Kandidat[] {
  const plan = planAus(diesesJahr(), hole).ergebnis;
  const eig = hole('eigentum');
  return hole('einheit').map((e) => {
    const es = eig.filter((x) => x.werte.einheit === e.id && (!x.werte.bis || String(x.werte.bis) >= `${diesesJahr() - 1}-01-01`));
    return { einheit: e.id, nr: String(e.werte.nr ?? ''), namen: es.map((x) => kontaktName(x.werte.kontakt)), ibans: es.map((x) => String(x.werte.iban ?? '')).filter(Boolean), monat: (plan.einheiten[e.id]?.monat ?? 0) / 100 };
  });
}
function frueher(): Record<string, string> {
  const umsatzName = new Map(hole('umsatz').map((u) => [u.id, String(u.werte.name ?? '').trim().toLowerCase()]));
  const aus: Record<string, string> = {};
  for (const b of hole('buchung')) if (b.werte.art === 'kosten' && b.werte.kostenart && b.werte.umsatz) { const n = umsatzName.get(String(b.werte.umsatz)); if (n) aus[n] = String(b.werte.kostenart); }
  return aus;
}
const alsUmsatz = (u: Zeile): Umsatz => ({ datum: String(u.werte.datum ?? ''), betrag: Number(u.werte.betrag ?? 0), name: String(u.werte.name ?? ''), iban: String(u.werte.iban ?? ''), zweck: String(u.werte.zweck ?? ''), eigeneIban: '', ref: String(u.werte.ref ?? '') });
export function vorschlagFuer(u: Umsatz, k = kandidaten(), f = frueher()): Vorschlag | null {
  const kostenarten = hole('kostenart').map((x) => ({ id: x.id, name: String(x.werte.name ?? ''), stichworte: String(x.werte.stichworte ?? '') }));
  const vertraege = hole('mietvertrag').filter((v) => !v.werte.ende || String(v.werte.ende) >= u.datum).map((v) => ({ id: v.id, einheit: String(v.werte.einheit), nr: einheitNr(v.werte.einheit),
    namen: [kontaktName(v.werte.mieter)], ibans: [String(v.werte.iban ?? '')].filter(Boolean), monat: monatsmiete(v.werte) / 100 }));
  return u.betrag > 0 ? (vorschlagMiete(u, vertraege) ?? vorschlagEingang(u, k) ?? vorschlagAusgang(u, kostenarten, f)) : vorschlagAusgang(u, kostenarten, f);
}
export const vorschlagText = (v: Vorschlag | null) => (v ? `${v.text} · ${v.sicherheit}` : '');
/** Vorschlag eines offenen Umsatzes für die Spalte „Vorschlag“ – gerechnet, solange er offen ist (Grundlagen gemerkt, bis sich etwas ändert). */
export function vorschlagSpalte(u: Zeile): string {
  if (u.werte.stand !== 'neu') return '';
  const g = gemerkt(['einheit', 'eigentum', 'wirtschaftsplan', 'wp_ansatz', 'kostenart', 'verbrauch', 'buchung', 'umsatz', 'kontakt'], `casalo:vorschlag:${projektId()}`, () => ({ k: kandidaten(), f: frueher() }));
  return vorschlagText(vorschlagFuer(alsUmsatz(u), g.k, g.f));
}

/** Kontoauszug (CAMT.053, MT940, CSV) einlesen: Konto am IBAN erkennen, neue Umsätze mit Vorschlag anlegen. */
export function kontoauszugEinlesen(): void {
  const projekt = projektId();
  if (!projekt) { hinweis('Bitte oben eine Gemeinschaft wählen.', { art: 'fehler' }); return; }
  const konten = hole('bankkonto');
  if (!konten.length) { hinweis('Erst ein Bankkonto anlegen (Buchhaltung → Bankkonten).', { art: 'fehler' }); return; }
  dateiWaehlen('.xml,.camt,.sta,.mt940,.txt,.csv', async (d) => {
    const buf = new Uint8Array(await d.arrayBuffer());
    let text = new TextDecoder('utf-8').decode(buf);
    if (text.includes('�')) text = new TextDecoder('windows-1252').decode(buf);
    const liste = umsaetzeLesen(text);
    if (!liste.length) { hinweis('In der Datei stehen keine Umsätze.', { art: 'fehler' }); return; }
    const vorhanden = new Set(lebende('umsatz').map((u) => String(u.werte.ref)));
    const k = kandidaten(), f = frueher();
    const vs: Vorlage[] = [];
    let fremd = 0;
    for (const u of liste) {
      const konto = konten.find((x) => u.eigeneIban && String(x.werte.iban ?? '').replace(/\s/g, '').toUpperCase() === u.eigeneIban) ?? (u.eigeneIban ? undefined : konten.find((x) => x.werte.art === 'hausgeld') ?? konten[0]);
      if (!konto) { fremd++; continue; }
      if (vorhanden.has(u.ref)) continue;
      vorhanden.add(u.ref);
      vs.push({ objekt: 'umsatz', art: 'anlegen', objektId: neueKennung(), werte: { projekt, bankkonto: konto.id, datum: u.datum, betrag: u.betrag, name: u.name, iban: u.iban, zweck: u.zweck, stand: 'neu', ref: u.ref, vorschlag: vorschlagText(vorschlagFuer(u, k, f)) } });
    }
    if (vs.length) ausfuehrenMehrere(vs, `Kontoauszug „${d.name}“ einlesen`);
    hinweis(`${vs.length} neue Umsätze eingelesen${liste.length - vs.length - fremd ? `, ${liste.length - vs.length - fremd} waren schon da` : ''}${fremd ? `, ${fremd} gehören zu einem Konto, das diese Gemeinschaft nicht hat` : ''}.`);
  });
}

function buchungAusUmsatz(u: Zeile, v: { art: string; einheit?: string; kostenart?: string; mietvertrag?: string; text?: string }): Vorlage[] {
  const bid = neueKennung();
  return [
    { objekt: 'buchung', art: 'anlegen', objektId: bid, werte: { projekt: String(u.werte.projekt), datum: String(u.werte.datum), art: v.art, betrag: Number(u.werte.betrag), bankkonto: String(u.werte.bankkonto),
      ...(v.einheit ? { einheit: v.einheit } : {}), ...(v.kostenart ? { kostenart: v.kostenart } : {}), ...(v.mietvertrag ? { mietvertrag: v.mietvertrag } : {}), text: v.text || `${String(u.werte.name ?? '')} ${String(u.werte.zweck ?? '')}`.trim().slice(0, 200), umsatz: u.id } },
    { objekt: 'umsatz', art: 'aendern', objektId: u.id, werte: { stand: 'gebucht' } },
  ];
}

/** Alle offenen Umsätze mit sicherem Vorschlag auf einmal buchen. */
export function vorschlaegeBuchen(): void {
  const k = kandidaten(), f = frueher();
  const vs: Vorlage[] = [];
  for (const u of hole('umsatz').filter((x) => x.werte.stand === 'neu')) {
    const v = vorschlagFuer(alsUmsatz(u), k, f);
    if (v?.sicherheit === 'sicher') vs.push(...buchungAusUmsatz(u, { art: v.art, einheit: v.einheit, kostenart: v.kostenart, mietvertrag: v.mietvertrag, text: v.art !== 'kosten' ? `${v.text} ${String(u.werte.name ?? '')}` : undefined }));
  }
  if (!vs.length) { hinweis('Kein offener Umsatz mit sicherem Vorschlag.'); return; }
  ausfuehrenMehrere(vs, 'Sichere Vorschläge buchen');
  hinweis(`${vs.length / 2} Umsätze gebucht.`);
}

/** Karte eines Umsatzes: Vorschlag ansehen, Art/Einheit/Kostenart wählen, buchen oder „nicht buchen“. */
export function UmsatzBuchen(p: { u: Zeile }) {
  const v = createMemo(() => vorschlagFuer(alsUmsatz(p.u)));
  const [art, setArt] = createSignal<string>(v()?.art ?? (Number(p.u.werte.betrag) > 0 ? 'hausgeld' : 'kosten'));
  const [einheit, setEinheit] = createSignal(v()?.einheit ?? '');
  const [kostenart, setKostenart] = createSignal(v()?.kostenart ?? '');
  const [vertrag, setVertrag] = createSignal(v()?.mietvertrag ?? '');
  const buchen = () => {
    if (art() === 'hausgeld' && !einheit()) { hinweis('Bitte die Einheit wählen.', { art: 'fehler' }); return; }
    if (art() === 'kosten' && !kostenart()) { hinweis('Bitte die Kostenart wählen.', { art: 'fehler' }); return; }
    if (art() === 'miete' && !vertrag()) { hinweis('Bitte den Mietvertrag wählen.', { art: 'fehler' }); return; }
    const mv = art() === 'miete' ? hole('mietvertrag').find((x) => x.id === vertrag()) : undefined;
    ausfuehrenMehrere(buchungAusUmsatz(p.u, { art: art(), einheit: mv ? String(mv.werte.einheit) : einheit() || undefined, kostenart: art() === 'kosten' ? kostenart() : undefined, mietvertrag: mv?.id }), 'Umsatz buchen');
  };
  return (
    <Show when={darf('buchung', 'schreiben') && p.u.werte.stand === 'neu'} fallback={<Show when={p.u.werte.stand === 'gebucht'}><p class="still-text">Gebucht: {hole('buchung').filter((b) => b.werte.umsatz === p.u.id).map((b) => String(b.werte.nr ?? '')).join(', ')}</p></Show>}>
      <fieldset><legend>Buchen</legend>
        <Show when={v()}>{(x) => <p class="still-text">Vorschlag: <b>{x().text}</b> ({x().sicherheit}) – {x().gruende.join(', ')}</p>}</Show>
        <div class="reihe">
          <Auswahlliste titel="Art" wert={art()} optionen={[{ wert: 'hausgeld', titel: 'Hausgeld / Eigentümer:in' }, { wert: 'kosten', titel: 'Kosten / Einnahme' }, { wert: 'ruecklage', titel: 'Rücklage' }, ...(hole('mietvertrag').length ? [{ wert: 'miete', titel: 'Miete' }] : []), { wert: 'sonstig', titel: 'sonstiges' }]} onWert={setArt} />
          <Show when={art() === 'miete'}><Auswahlliste titel="Mietvertrag" platzhalter="Mietvertrag …" wert={vertrag() || null} optionen={hole('mietvertrag').map((m) => ({ wert: m.id, titel: `${einheitNr(m.werte.einheit)} ${kontaktName(m.werte.mieter)}` }))} onWert={setVertrag} /></Show>
          <Show when={art() !== 'kosten' && art() !== 'miete'}><Auswahlliste titel="Einheit" platzhalter="Einheit …" wert={einheit() || null} optionen={hole('einheit').sort(nachNr).map((e) => ({ wert: e.id, titel: `${String(e.werte.nr)} ${eigentuemerName(eigentuemerAm(hole('eigentum'), e.id, String(p.u.werte.datum))[0]?.id)}` }))} onWert={setEinheit} /></Show>
          <Show when={art() === 'kosten'}><Auswahlliste titel="Kostenart" platzhalter="Kostenart …" wert={kostenart() || null} optionen={hole('kostenart').sort(nachNr).map((k) => ({ wert: k.id, titel: `${String(k.werte.nr ?? '')} ${String(k.werte.name)}` }))} onWert={setKostenart} /></Show>
        </div>
        <div class="reihe"><button class="knopf still" onClick={() => ausfuehren({ objekt: 'umsatz', art: 'aendern', objektId: p.u.id, werte: { stand: 'ignoriert' } }, 'Umsatz nicht buchen')}>Nicht buchen</button>
          <button class="knopf haupt" onClick={buchen}>Buchen</button></div>
      </fieldset>
    </Show>
  );
}

// ================= Hausgeld =================

/** Karte eines Wirtschaftsplans: Ansätze je Kostenart, Einzelwirtschaftspläne, Vorschlag aus dem Vorjahr, Sollstellung. */
export function PlanBearbeiten(p: { plan: Zeile }) {
  const jahr = () => Number(p.plan.werte.jahr);
  const schreiben = () => darf('wp_ansatz', 'schreiben');
  const rechnung = createMemo(() => planAus(jahr(), hole).ergebnis);
  const ansatz = (ka: string) => hole('wp_ansatz').find((x) => x.werte.wirtschaftsplan === p.plan.id && x.werte.kostenart === ka);
  const setzen = (ka: string, betrag: number) => {
    const a = ansatz(ka);
    if (a) ausfuehren({ objekt: 'wp_ansatz', art: 'aendern', objektId: a.id, werte: { betrag } }, 'Ansatz ändern');
    else ausfuehren({ objekt: 'wp_ansatz', art: 'anlegen', objektId: neueKennung(), werte: { projekt: String(p.plan.werte.projekt), wirtschaftsplan: p.plan.id, kostenart: ka, betrag } }, 'Ansatz eintragen');
  };
  const ausVorjahr = () => {
    const v = ansaetzeAusJahr(jahr() - 1, hole);
    if (!Object.keys(v).length) { hinweis(`Für ${jahr() - 1} gibt es keine gebuchten Kosten.`, { art: 'fehler' }); return; }
    ausfuehrenMehrere(Object.entries(v).map(([ka, betrag]): Vorlage => { const a = ansatz(ka); return a ? { objekt: 'wp_ansatz', art: 'aendern', objektId: a.id, werte: { betrag } }
      : { objekt: 'wp_ansatz', art: 'anlegen', objektId: neueKennung(), werte: { projekt: String(p.plan.werte.projekt), wirtschaftsplan: p.plan.id, kostenart: ka, betrag } }; }), `Ansätze aus ${jahr() - 1}`);
  };
  const soll = createMemo(() => sollstellung(jahr(), rechnung(), hole('eigentum'), new Set(hole('forderung').map((f) => String(f.werte.kennung ?? ''))), Number(gemeinschaft().hausgeld_tag || 3), Number(p.plan.werte.ab_monat || 1)));
  const sollAnlegen = () => {
    const s = soll();
    if (!s.neu.length) { hinweis('Alle Vorschüsse sind schon gestellt.'); return; }
    ausfuehrenMehrere(s.neu.map((f) => ({ objekt: 'forderung', art: 'anlegen' as const, objektId: neueKennung(), werte: { projekt: String(p.plan.werte.projekt), ...f } })), `Sollstellung ${jahr()}`);
    hinweis(`${s.neu.length} Monatsvorschüsse angelegt${s.ohneEigentuemer.length ? ` – ohne Eigentümer:in: ${s.ohneEigentuemer.map(einheitNr).join(', ')}` : ''}.`);
  };
  return (
    <>
      <fieldset><legend>Ansätze {jahr()}</legend>
        <table class="bericht">
          <thead><tr><th>Kostenart</th><th>Schlüssel</th><th class="zahl">Ansatz €</th></tr></thead>
          <tbody><For each={hole('kostenart').sort(nachNr)}>{(ka) => <tr><td>{String(ka.werte.nr ?? '')} {String(ka.werte.name)}</td><td>{schluesselTitel(ka.werte.schluessel)}</td>
            <td class="zahl"><input class="zahl-eingabe" type="text" inputmode="decimal" aria-label={`Ansatz ${String(ka.werte.name)}`} disabled={!schreiben()} value={ansatz(ka.id) ? String(ansatz(ka.id)!.werte.betrag ?? '') : ''}
              onChange={(e) => { const n = Number(e.currentTarget.value.replace(/\./g, '').replace(',', '.')); if (Number.isFinite(n)) setzen(ka.id, Math.round(n * 100) / 100); }} /></td></tr>}</For></tbody>
          <tfoot><tr><td>Zuführung Erhaltungsrücklage</td><td>Miteigentumsanteile</td><td class="zahl">{geld(p.plan.werte.ruecklage)}</td></tr>
            <tr><td>Summe</td><td /><td class="zahl">{geldC(rechnung().summe)}</td></tr></tfoot>
        </table>
        <Show when={schreiben()}><div class="reihe"><button class="knopf" onClick={ausVorjahr}>Vorschlag aus {jahr() - 1}</button></div></Show>
        <For each={rechnung().hinweise}>{(h) => <p class="hinweis-kasten">{h}</p>}</For>
      </fieldset>
      <fieldset><legend>Einzelwirtschaftspläne</legend>
        <table class="bericht">
          <thead><tr><th>Einheit</th><th>Eigentümer:in</th><th class="zahl">Jahr</th><th class="zahl">Monat</th></tr></thead>
          <tbody><For each={hole('einheit').sort(nachNr)}>{(e) => <tr><td>{String(e.werte.nr)}</td><td>{eigentuemerName(eigentuemerAm(hole('eigentum'), e.id, `${jahr()}-01-01`)[0]?.id)}</td>
            <td class="zahl">{geldC(rechnung().einheiten[e.id]?.jahr ?? 0)}</td><td class="zahl">{geldC(rechnung().einheiten[e.id]?.monat ?? 0)}</td></tr>}</For></tbody>
        </table>
        <Show when={darf('forderung', 'schreiben')}>
          <p class="still-text">{p.plan.werte.stand === 'beschlossen' ? `${soll().neu.length} Monatsvorschüsse noch nicht gestellt.` : 'Die Sollstellung geht, sobald der Plan beschlossen ist.'}</p>
          <div class="reihe"><button class="knopf haupt" disabled={p.plan.werte.stand !== 'beschlossen' || !soll().neu.length} onClick={sollAnlegen}>Sollstellung {jahr()}</button>
            <Show when={p.plan.werte.stand === 'beschlossen' && darf('nachricht', 'schreiben')}><button class="knopf" onClick={() => versenden(eigentuemerFuer(`${jahr()}-01-01`).map((x) => ({ kontakt: String(x.werte.kontakt), ausdruck: 'hausgeld.einzelplan', eintrag: x.id,
              betreff: `Einzelwirtschaftsplan ${jahr()} – ${String(gemeinschaft().name ?? '')}, Einheit ${einheitNr(x.werte.einheit)}`,
              kern: `der Wirtschaftsplan ${jahr()} ist beschlossen. Daraus ergibt sich Ihr monatliches Hausgeld für die Einheit ${einheitNr(x.werte.einheit)}.`, dokument: `Ihr Einzelwirtschaftsplan ${jahr()}` })), `Einzelpläne ${jahr()} senden`)}>Einzelpläne senden</button></Show></div>
        </Show>
      </fieldset>
    </>
  );
}

/** Wer an einem Tag Eigentümer:in ist (alle Einheiten der Gemeinschaft). */
const eigentuemerFuer = (tag: string) => hole('eigentum').filter((x) => String(x.werte.von ?? '') <= tag && (!x.werte.bis || String(x.werte.bis) >= tag));

/** Hausgeldkonten: je Einheit Soll, Gezahlt, Saldo, offene Posten; Mahnung der nächsten Stufe. */
export function Hausgeldkonten() {
  const [stichtag, setStichtag] = createSignal(heute());
  const zeilen = createMemo(() => {
    const zahl = hole('buchung').filter((b) => b.werte.art === 'hausgeld'), ford = hole('forderung');
    return hole('einheit').sort(nachNr).map((e) => ({ e, eig: eigentuemerAm(hole('eigentum'), e.id, stichtag())[0], ...kontoEinheit(ford.filter((f) => f.werte.einheit === e.id), zahl.filter((z) => z.werte.einheit === e.id), stichtag()) }));
  });
  const letzteMahnung = (e: string) => hole('mahnung').filter((m) => m.werte.einheit === e && m.werte.stand === 'offen').sort((a, b) => String(b.werte.datum).localeCompare(String(a.werte.datum)))[0];
  const mahnen = (x: ReturnType<typeof zeilen>[number]) => {
    const l = letzteMahnung(x.e.id);
    const stufe = naechsteStufe(l ? { stufe: Number(l.werte.stufe), frist: String(l.werte.frist ?? '') } : undefined, heute());
    if (!stufe) { hinweis(l && Number(l.werte.stufe) >= 3 ? 'Die letzte Mahnung ist schon raus – jetzt gerichtlich (Mahnbescheid) weiter.' : 'Die Frist der letzten Mahnung läuft noch.', { art: 'fehler' }); return; }
    const gebuehr = stufe >= 2 ? Number(gemeinschaft().mahngebuehr ?? 0) : 0;
    const aufstellung = x.offenePosten.map((o) => `${o.zeitraum || o.art} fällig ${o.faellig.split('-').reverse().join('.')}: ${geldC(o.offen)}`).join('\n');
    const vs: Vorlage[] = [{ objekt: 'mahnung', art: 'anlegen', objektId: neueKennung(), werte: { projekt: projektId()!, einheit: x.e.id, ...(x.eig ? { eigentum: x.eig.id } : {}), stufe: String(stufe), datum: heute(),
      frist: datumPlus(heute(), { tage: 14 }), rueckstand: euro(x.saldo), gebuehr, aufstellung, stand: 'offen' } }];
    if (gebuehr > 0) vs.push({ objekt: 'forderung', art: 'anlegen', objektId: neueKennung(), werte: { projekt: projektId()!, einheit: x.e.id, ...(x.eig ? { eigentum: x.eig.id } : {}), art: 'mahngebuehr', zeitraum: `Mahngebühr Stufe ${stufe}`, faellig: datumPlus(heute(), { tage: 14 }), betrag: gebuehr, jahr: String(diesesJahr()) } });
    ausfuehrenMehrere(vs, `${['', 'Zahlungserinnerung', 'Mahnung', 'Letzte Mahnung'][stufe]} ${String(x.e.werte.nr)}`);
  };
  return (
    <Rahmen schluessel="hausgeld.konten" inhalt={<Show when={projektId()} fallback={<Ohne />}><section class="blatt">
      <div class="reihe"><h2>Hausgeldkonten</h2><div class="feld quer"><label for="hg-stichtag">Stichtag</label><Datumsfeld id="hg-stichtag" titel="Stichtag" wert={stichtag()} sofort onWert={(w) => setStichtag(w || heute())} /></div></div>
      <table class="bericht">
        <thead><tr><th>Einheit</th><th>Eigentümer:in</th><th class="zahl">Soll</th><th class="zahl">Gezahlt</th><th class="zahl">Saldo</th><th>Mahnstand</th><th /></tr></thead>
        <tbody><For each={zeilen()}>{(x) => <tr>
          <td>{String(x.e.werte.nr)}</td><td>{x.eig ? kontaktName(x.eig.werte.kontakt) : '–'}</td>
          <td class="zahl">{geldC(x.soll)}</td><td class="zahl">{geldC(x.gezahlt)}</td>
          <td class="zahl" classList={{ rot: x.saldo > 0 }} title={x.offenePosten.map((o) => `${o.zeitraum}: ${geldC(o.offen)}`).join('\n')}>{geldC(x.saldo)}</td>
          <td>{(() => { const l = letzteMahnung(x.e.id); return l ? `${['', 'Erinnerung', 'Mahnung', 'letzte Mahnung'][Number(l.werte.stufe)]} vom ${String(l.werte.datum).split('-').reverse().join('.')}` : ''; })()}</td>
          <td><Show when={x.saldo > 0 && darf('mahnung', 'schreiben')}><button class="knopf klein" onClick={() => mahnen(x)}>Mahnen</button></Show></td>
        </tr>}</For></tbody>
        <tfoot><tr><td colSpan={2}>Zusammen</td><td class="zahl">{geldC(zeilen().reduce((s, x) => s + x.soll, 0))}</td><td class="zahl">{geldC(zeilen().reduce((s, x) => s + x.gezahlt, 0))}</td><td class="zahl">{geldC(zeilen().reduce((s, x) => s + x.saldo, 0))}</td><td /><td /></tr></tfoot>
      </table>
    </section></Show>} />
  );
}

/** Karte eines Lastschriftlaufs: fällige Posten der Lastschrift-Zahler:innen übernehmen, SEPA-Datei, als eingezogen buchen. */
export function Lastschriftlauf(p: { lauf: Zeile }) {
  const schreiben = () => darf('forderung', 'schreiben');
  const imLauf = () => hole('forderung').filter((f) => f.werte.lauf === p.lauf.id);
  const offene = () => {
    const zahl = hole('buchung').filter((b) => b.werte.art === 'hausgeld');
    const offenIds = new Set<string>();
    for (const e of hole('einheit')) for (const o of kontoEinheit(hole('forderung').filter((f) => f.werte.einheit === e.id), zahl.filter((z) => z.werte.einheit === e.id)).offenePosten) offenIds.add(o.id);
    return hole('forderung').filter((f) => offenIds.has(f.id) && !f.werte.lauf && String(f.werte.faellig ?? '') <= String(p.lauf.werte.einzug ?? '')
      && sicht.eigentum?.[String(f.werte.eigentum ?? '')]?.werte.zahlart === 'lastschrift');
  };
  const konto = () => sicht.bankkonto?.[String(p.lauf.werte.bankkonto ?? '')]?.werte ?? {};
  const einzuege = (): Einzug[] => {
    const je = new Map<string, Zeile[]>();
    for (const f of imLauf()) je.set(String(f.werte.eigentum), [...(je.get(String(f.werte.eigentum)) ?? []), f]);
    return [...je.entries()].map(([eid, fs]) => {
      const e = sicht.eigentum?.[eid]?.werte ?? {};
      const zweck = String(p.lauf.werte.zweck || 'Hausgeld {zeitraum} Einheit {einheit}').replace('{zeitraum}', fs.map((f) => String(f.werte.zeitraum ?? '')).join(', '))
        .replace('{einheit}', einheitNr(e.einheit)).replace('{name}', kontaktName(e.kontakt));
      return { endToEnd: `${einheitNr(e.einheit)}-${String(p.lauf.werte.einzug ?? '')}`, betrag: fs.reduce((s, f) => s + Number(f.werte.betrag ?? 0), 0), mandat: String(e.mandat_ref ?? ''),
        mandatDatum: String(e.mandat_datum ?? ''), name: String(e.kontoinhaber || kontaktName(e.kontakt)), iban: String(e.iban ?? ''), bic: String(e.bic ?? ''), zweck };
    });
  };
  const glaeubiger = () => ({ name: String(gemeinschaft().name ?? ''), iban: String(konto().iban ?? ''), bic: String(konto().bic ?? ''), glaeubigerId: String(gemeinschaft().glaeubiger_id ?? '') });
  const fehler = createMemo(() => sepaPruefen(glaeubiger(), einzuege()));
  const summe = () => imLauf().reduce((s, f) => s + cent(f.werte.betrag), 0);
  const dazu = () => ausfuehrenMehrere(offene().map((f) => ({ objekt: 'forderung', art: 'aendern' as const, objektId: f.id, werte: { lauf: p.lauf.id } })), 'Fällige Posten in den Lauf');
  const datei = () => {
    herunterladen(lastschriftDatei(glaeubiger(), einzuege(), String(p.lauf.werte.einzug), `${String(p.lauf.werte.name)} ${String(p.lauf.werte.einzug)}`), `Lastschrift ${String(p.lauf.werte.name)}.xml`, 'application/xml');
    if (p.lauf.werte.stand !== 'eingezogen') ausfuehren({ objekt: 'lastschrift', art: 'aendern', objektId: p.lauf.id, werte: { stand: 'datei' } }, 'SEPA-Datei erzeugt');
  };
  // eingezogen: je Eigentümer:in eine Zahlung auf das Konto des Laufs (Hausgeld, mit Einheit) – ein Schritt, auch rückgängig
  const buchen = () => ausfuehrenMehrere([
    ...einzuege().map((x, i) => { const f = imLauf().find((y) => einheitNr(sicht.eigentum?.[String(y.werte.eigentum)]?.werte.einheit) === x.endToEnd.split('-')[0]);
      return { objekt: 'buchung', art: 'anlegen' as const, objektId: neueKennung(), werte: { projekt: projektId()!, datum: String(p.lauf.werte.einzug), art: 'hausgeld', betrag: Math.round(x.betrag * 100) / 100,
        bankkonto: String(p.lauf.werte.bankkonto), einheit: String(f?.werte.einheit ?? ''), text: `Lastschrift ${String(p.lauf.werte.name)} – ${x.name}`, kennung: `lastschrift|${p.lauf.id}|${i}` } }; }),
    { objekt: 'lastschrift', art: 'aendern' as const, objektId: p.lauf.id, werte: { stand: 'eingezogen' } },
  ], `Lastschrift „${String(p.lauf.werte.name)}“ als eingezogen buchen`);
  return (
    <fieldset>
      <legend>Posten im Lauf<span class="anzahl">{imLauf().length}</span></legend>
      <p class="still-text">Summe {geldC(summe())}{offene().length ? ` · ${offene().length} weitere fällige Posten von Lastschrift-Zahler:innen` : ''}</p>
      <Show when={schreiben() && p.lauf.werte.stand !== 'eingezogen'}>
        <div class="reihe">
          <Show when={offene().length}><button class="knopf" onClick={dazu}>Fällige Posten übernehmen</button></Show>
          <button class="knopf haupt" disabled={!!fehler().length} onClick={datei}>SEPA-Datei</button>
        </div>
      </Show>
      <Show when={fehler().length && imLauf().length}><ul class="feld-fehler"><For each={fehler().slice(0, 8)}>{(f) => <li>{f}</li>}</For></ul></Show>
      <ul class="kontakt-projekte"><For each={einzuege()}>{(x) => <li><span>{x.name} · {x.zweck} · {geld(x.betrag)}{ibanGueltig(x.iban) ? '' : ' · IBAN fehlt'}</span></li>}</For></ul>
      <Show when={schreiben() && p.lauf.werte.stand === 'datei' && darf('buchung', 'schreiben')}>
        <div class="reihe"><button class="knopf haupt" onClick={buchen}>Als eingezogen buchen</button></div>
      </Show>
    </fieldset>
  );
}

/** Karte einer Sonderumlage: Verteilung je Einheit und „Anfordern“ (Sollposten je Einheit). */
export function SonderumlageZusatz(p: { s: Zeile }) {
  const verteilung = createMemo(() => verteile(cent(p.s.werte.betrag), gewichte(String(p.s.werte.schluessel || 'mea') as Schluessel, einheitenR(hole('einheit')))));
  const anfordern = () => {
    const faellig = String(p.s.werte.faellig ?? heute());
    const vs: Vorlage[] = [];
    for (const [e, c] of Object.entries(verteilung())) {
      if (!c) continue;
      const eig = eigentuemerAm(hole('eigentum'), e, faellig)[0];
      vs.push({ objekt: 'forderung', art: 'anlegen', objektId: neueKennung(), werte: { projekt: projektId()!, einheit: e, ...(eig ? { eigentum: eig.id } : {}), art: 'sonderumlage', zeitraum: String(p.s.werte.titel ?? 'Sonderumlage'),
        faellig, betrag: euro(c), jahr: faellig.slice(0, 4), kennung: `sonderumlage|${p.s.id}|${e}` } });
    }
    vs.push({ objekt: 'sonderumlage', art: 'aendern', objektId: p.s.id, werte: { angefordert: true } });
    ausfuehrenMehrere(vs, `Sonderumlage „${String(p.s.werte.titel)}“ anfordern`);
  };
  return (
    <fieldset><legend>Verteilung</legend>
      <table class="bericht"><thead><tr><th>Einheit</th><th class="zahl">Anteil</th></tr></thead>
        <tbody><For each={hole('einheit').sort(nachNr)}>{(e) => <tr><td>{String(e.werte.nr)} {eigentuemerName(eigentuemerAm(hole('eigentum'), e.id, String(p.s.werte.faellig ?? heute()))[0]?.id)}</td><td class="zahl">{geldC(verteilung()[e.id] ?? 0)}</td></tr>}</For></tbody></table>
      <Show when={darf('forderung', 'schreiben') && !p.s.werte.angefordert}><div class="reihe"><button class="knopf haupt" onClick={anfordern}>Anfordern</button></div></Show>
    </fieldset>
  );
}

/** Karte einer Einheit: ihre Eigentümer:innen mit Zeitraum – und der Eigentümerwechsel (Verkauf, Erbfall) in einem Schritt. */
export function EinheitEigentuemer(p: { e: Zeile }) {
  const liste = () => hole('eigentum').filter((x) => x.werte.einheit === p.e.id).sort((a, b) => String(b.werte.von ?? '').localeCompare(String(a.werte.von ?? '')));
  const [wechsel, setWechsel] = createSignal(false);
  const [kaeufer, setKaeufer] = createSignal('');
  const [tag, setTag] = createSignal(heute());
  const aktuelle = () => liste().filter((x) => !x.werte.bis || String(x.werte.bis) >= tag());
  /** Wechsel zum Tag des Grundbucheintrags: die bisherigen enden am Vortag, die neue Eigentümer:in beginnt; Sollposten ab dem Tag gehen auf sie über. */
  const eintragen = () => {
    if (!kaeufer()) { hinweis('Bitte die neue Eigentümer:in wählen (vorher in den Adressen anlegen).', { art: 'fehler' }); return; }
    const vortag = datumPlus(tag(), { tage: -1 }), neu = neueKennung();
    const vs: Vorlage[] = [
      ...aktuelle().map((x): Vorlage => ({ objekt: 'eigentum', art: 'aendern', objektId: x.id, werte: { bis: vortag } })),
      { objekt: 'eigentum', art: 'anlegen', objektId: neu, werte: { projekt: projektId()!, einheit: p.e.id, kontakt: kaeufer(), von: tag(), zahlart: 'ueberweisung' } },
      ...hole('forderung').filter((f) => f.werte.einheit === p.e.id && String(f.werte.faellig ?? '') >= tag() && !f.werte.lauf && aktuelle().some((x) => x.id === f.werte.eigentum))
        .map((f): Vorlage => ({ objekt: 'forderung', art: 'aendern', objektId: f.id, werte: { eigentum: neu } })),
    ];
    ausfuehrenMehrere(vs, `Eigentümerwechsel ${String(p.e.werte.nr)}`);
    setWechsel(false);
    hinweis('Eingetragen. Offene Posten vor dem Stichtag bleiben bei den bisherigen Eigentümer:innen; für die Lastschrift braucht es ein neues Mandat.');
  };
  return (
    <fieldset><legend>Eigentümer:innen<span class="anzahl">{liste().length}</span></legend>
      <ul class="kontakt-projekte"><For each={liste()} fallback={<li class="still-text">Noch niemand eingetragen (Stammdaten → Eigentümer:innen).</li>}>{(x) =>
        <li><span>{kontaktName(x.werte.kontakt)} · seit {String(x.werte.von ?? '').split('-').reverse().join('.')}{x.werte.bis ? ` bis ${String(x.werte.bis).split('-').reverse().join('.')}` : ''}{x.werte.zahlart === 'lastschrift' ? ' · Lastschrift' : ''}</span></li>}</For></ul>
      <Show when={darf('eigentum', 'schreiben')}><div class="reihe"><button class="knopf" onClick={() => setWechsel(true)}>Eigentümerwechsel …</button></div></Show>
      <Show when={wechsel()}>
        <Dialog titel={`Eigentümerwechsel ${String(p.e.werte.nr)}`} onAbbrechen={() => setWechsel(false)}
          knoepfe={<><button class="knopf" onClick={() => setWechsel(false)}>Abbrechen</button><button class="knopf haupt" onClick={eintragen}>Eintragen</button></>}>
          <p class="still-text">Stichtag ist der Tag der Eintragung im Grundbuch (§ 16 WEG: bis dahin haftet die bisherige Eigentümer:in für das Hausgeld). Sollposten ab dem Stichtag gehen auf die neue Eigentümer:in über; die Abrechnungsspitze geht an die, die beim Beschluss Eigentümer:in ist.</p>
          <div class="feld"><label for="ew-tag">Stichtag (Grundbucheintrag)</label><Datumsfeld id="ew-tag" titel="Stichtag" wert={tag()} sofort onWert={(w) => setTag(w || heute())} /></div>
          <div class="feld"><Auswahlliste titel="Neue Eigentümer:in" platzhalter="aus den Adressen …" wert={kaeufer() || null}
            optionen={lebende('kontakt').filter((k) => k.werte.art === 'eigentuemer' || !k.werte.art).sort((a, b) => String(a.werte.name).localeCompare(String(b.werte.name), 'de')).map((k) => ({ wert: k.id, titel: String(k.werte.name) }))} onWert={setKaeufer} /></div>
        </Dialog>
      </Show>
    </fieldset>
  );
}

// ================= Abrechnung =================

export function Jahresabrechnung() {
  const [jahr, setJahr] = createSignal(diesesJahr() - 1);
  const a = createMemo(() => jahresabrechnung(jahr(), hole, gemeinschaft()));
  const erstellt = () => hole('abrechnung').find((x) => String(x.werte.jahr) === String(jahr()));
  const einheiten = () => hole('einheit').sort(nachNr);
  const erstellen = () => {
    const alt = erstellt();
    if (alt && alt.werte.stand === 'beschlossen') { hinweis('Die Abrechnung ist schon beschlossen – sie bleibt, wie sie ist.', { art: 'fehler' }); return; }
    const aid = alt?.id ?? neueKennung(), stichtag = heute();
    const vs: Vorlage[] = [
      ...hole('einzelabrechnung').filter((x) => x.werte.abrechnung === aid).map((x) => ({ objekt: 'einzelabrechnung', art: 'loeschen' as const, objektId: x.id })),
      alt ? { objekt: 'abrechnung', art: 'aendern', objektId: aid, werte: { stand: 'erstellt', erstellt_am: stichtag, summe_kosten: euro(a().summeKosten), hinweise: a().hinweise.join('\n') } }
        : { objekt: 'abrechnung', art: 'anlegen', objektId: aid, werte: { projekt: projektId()!, jahr: String(jahr()), stand: 'erstellt', erstellt_am: stichtag, summe_kosten: euro(a().summeKosten), hinweise: a().hinweise.join('\n') } },
    ];
    for (const e of einheiten()) {
      const d = a().einheiten[e.id]; if (!d) continue;
      const eig = eigentuemerAm(hole('eigentum'), e.id, stichtag)[0];
      const zeilen = a().zeilen.map((z) => ({ name: z.kostenart.name, schluessel: schluesselTitel(z.kostenart.schluessel), gesamt: euro(z.gesamt), anteil: euro(z.anteile[e.id] ?? 0) }));
      vs.push({ objekt: 'einzelabrechnung', art: 'anlegen', objektId: neueKennung(), werte: { projekt: projektId()!, abrechnung: aid, jahr: String(jahr()), einheit: e.id, ...(eig ? { eigentum: eig.id } : {}),
        kosten: euro(d.summeKosten), ruecklage: euro(d.ruecklage), vorschuss: euro(d.vorschuss), spitze: euro(d.spitze), gezahlt: euro(d.gezahlt), zeilen: JSON.stringify(zeilen) } });
    }
    ausfuehrenMehrere(vs, `Jahresabrechnung ${jahr()} erstellen`);
    hinweis('Erstellt – die Einzelabrechnungen lassen sich jetzt drucken (Abrechnung → Erstellte Abrechnungen).');
  };
  const anfordern = () => {
    const ab = erstellt(); if (!ab) return;
    const faellig = String(ab.werte.faellig || datumPlus(heute(), { monate: 1 }));
    const vs: Vorlage[] = hole('einzelabrechnung').filter((x) => x.werte.abrechnung === ab.id && Number(x.werte.spitze)).map((x) => ({ objekt: 'forderung', art: 'anlegen' as const, objektId: neueKennung(),
      werte: { projekt: projektId()!, einheit: String(x.werte.einheit), ...(x.werte.eigentum ? { eigentum: String(x.werte.eigentum) } : {}), art: Number(x.werte.spitze) > 0 ? 'nachzahlung' : 'guthaben',
        zeitraum: `Abrechnung ${String(ab.werte.jahr)}`, faellig, betrag: Number(x.werte.spitze), jahr: String(ab.werte.jahr), kennung: `abrechnung|${ab.id}|${String(x.werte.einheit)}` } }));
    vs.push({ objekt: 'abrechnung', art: 'aendern', objektId: ab.id, werte: { stand: 'beschlossen', beschlossen_am: String(ab.werte.beschlossen_am || heute()), faellig } });
    ausfuehrenMehrere(vs, `Abrechnungsspitzen ${String(ab.werte.jahr)} anfordern`);
  };
  const senden = () => {
    const ab = erstellt(); if (!ab) return;
    const liste = hole('einzelabrechnung').filter((x) => x.werte.abrechnung === ab.id && x.werte.eigentum).map((x) => {
      const kontakt = String(sicht.eigentum?.[String(x.werte.eigentum)]?.werte.kontakt ?? '');
      return { kontakt, ausdruck: 'abrechnung.einzeln', eintrag: x.id, betreff: `Jahresabrechnung ${String(ab.werte.jahr)} – ${String(gemeinschaft().name ?? '')}, Einheit ${einheitNr(x.werte.einheit)}`,
        kern: `die Jahresabrechnung ${String(ab.werte.jahr)} ist erstellt. Über die Abrechnungsspitze beschließt die nächste Eigentümerversammlung.`, dokument: `Ihre Einzelabrechnung für die Einheit ${einheitNr(x.werte.einheit)}` };
    }).filter((x) => x.kontakt);
    versenden(liste, `Jahresabrechnung ${String(ab.werte.jahr)} versenden`);
    if (ab.werte.stand === 'erstellt') ausfuehren({ objekt: 'abrechnung', art: 'aendern', objektId: ab.id, werte: { stand: 'versandt' } }, 'Abrechnung versandt');
  };
  const knoepfe = (): Knopf[] => darf('abrechnung', 'schreiben') ? [
    { titel: erstellt() ? 'Neu erstellen' : 'Abrechnung erstellen', zeichen: 'bericht_neu', gruppe: 'Abrechnung', haupt: !erstellt(), tun: erstellen, gesperrt: erstellt()?.werte.stand === 'beschlossen' },
    { titel: 'Spitzen anfordern', zeichen: 'kosten', gruppe: 'Abrechnung', tun: anfordern, gesperrt: !erstellt() || erstellt()!.werte.stand === 'beschlossen' },
    { titel: 'An Eigentümer:innen senden', zeichen: 'senden', gruppe: 'Abrechnung', gesperrt: !erstellt() || !darf('nachricht', 'schreiben'), tun: senden },
  ] : [];
  return (
    <Rahmen schluessel="abrechnung.jahresabrechnung" knoepfe={knoepfe()} inhalt={<Show when={projektId()} fallback={<Ohne />}><section class="blatt">
      <div class="reihe"><h2>Jahresabrechnung {jahr()}</h2><JahrWahl jahr={jahr()} onJahr={setJahr} /></div>
      <Show when={erstellt()}>{(x) => <p class="still-text">Erstellt am {String(x().werte.erstellt_am ?? '').split('-').reverse().join('.')} · Stand: {String(x().werte.stand)}</p>}</Show>
      <ul class="pruefungen"><For each={a().pruefungen}>{(p) => <li classList={{ ok: p.ok, rot: !p.ok }}>{p.ok ? '✓' : '✗'} {p.text}</li>}</For></ul>
      <For each={a().hinweise}>{(h) => <p class="hinweis-kasten">{h}</p>}</For>
      <h3>Gesamtabrechnung</h3>
      <table class="bericht">
        <thead><tr><th>Kostenart</th><th>Verteilt nach</th><th class="zahl">Betrag</th></tr></thead>
        <tbody><For each={a().zeilen}>{(z) => <tr><td>{z.kostenart.name}</td><td>{schluesselTitel(z.kostenart.schluessel)}</td><td class="zahl">{geldC(z.gesamt)}</td></tr>}</For></tbody>
        <tfoot><tr><td>Summe der Kosten</td><td /><td class="zahl">{geldC(a().summeKosten)}</td></tr>
          <tr><td>Zuführung Erhaltungsrücklage (Soll)</td><td>Miteigentumsanteile</td><td class="zahl">{geldC(a().ruecklageSoll)}</td></tr></tfoot>
      </table>
      <Show when={a().entnahmen.length}><h3>Entnahmen aus der Erhaltungsrücklage</h3>
        <table class="bericht"><tbody><For each={a().entnahmen}>{(x) => <tr><td>{x.text}</td><td class="zahl">{geldC(x.betrag)}</td></tr>}</For></tbody></table></Show>
      <h3>Einzelabrechnungen</h3>
      <table class="bericht">
        <thead><tr><th>Einheit</th><th>Eigentümer:in</th><th class="zahl">Kosten</th><th class="zahl">Rücklage</th><th class="zahl">Vorschuss-Soll</th><th class="zahl">Spitze</th><th class="zahl">gezahlt</th></tr></thead>
        <tbody><For each={einheiten()}>{(e) => { const d = () => a().einheiten[e.id]; return <tr><td>{String(e.werte.nr)}</td><td>{eigentuemerName(eigentuemerAm(hole('eigentum'), e.id, heute())[0]?.id)}</td>
          <td class="zahl">{geldC(d()?.summeKosten ?? 0)}</td><td class="zahl">{geldC(d()?.ruecklage ?? 0)}</td><td class="zahl">{geldC(d()?.vorschuss ?? 0)}</td>
          <td class="zahl" classList={{ rot: (d()?.spitze ?? 0) > 0 }}>{geldC(d()?.spitze ?? 0)}</td><td class="zahl">{geldC(d()?.gezahlt ?? 0)}</td></tr>; }}</For></tbody>
      </table>
    </section></Show>} />
  );
}

export function Vermoegensbericht() {
  const [jahr, setJahr] = createSignal(diesesJahr() - 1);
  const v = createMemo(() => vermoegensbericht(jahr(), hole));
  return (
    <Rahmen schluessel="abrechnung.vermoegen" inhalt={<Show when={projektId()} fallback={<Ohne />}><section class="blatt">
      <div class="reihe"><h2>Vermögensbericht {jahr()}</h2><JahrWahl jahr={jahr()} onJahr={setJahr} /></div>
      <p class="still-text">nach § 28 Abs. 4 WEG – Stand 31.12.{jahr()}</p>
      <table class="bericht"><thead><tr><th>Konto</th><th class="zahl">1. Januar</th><th class="zahl">31. Dezember</th></tr></thead>
        <tbody><For each={v().konten}>{(k) => <tr><td>{k.name}</td><td class="zahl">{geldC(k.anfang)}</td><td class="zahl">{geldC(k.ende)}</td></tr>}</For></tbody></table>
      <h3>Erhaltungsrücklage</h3>
      <table class="bericht"><tbody>
        <tr><td>Stand der Rücklagenkonten am 1. Januar</td><td class="zahl">{geldC(v().ruecklage.anfang)}</td></tr>
        <tr><td>beschlossene Zuführung (Soll)</td><td class="zahl">{geldC(v().ruecklage.soll)}</td></tr>
        <tr><td>Entnahmen</td><td class="zahl">{geldC(-v().ruecklage.entnahmen)}</td></tr>
        <tr><td><b>Stand der Rücklagenkonten am 31. Dezember</b></td><td class="zahl"><b>{geldC(v().ruecklage.ende)}</b></td></tr>
      </tbody></table>
      <h3>Forderungen und Guthaben gegenüber Eigentümer:innen</h3>
      <table class="bericht"><thead><tr><th>Einheit</th><th class="zahl">Saldo</th></tr></thead>
        <tbody><For each={v().rueckstaende} fallback={<tr><td colSpan={2} class="still-text">alles ausgeglichen</td></tr>}>{(x) => <tr><td>{String(x.einheit.werte.nr)}</td><td class="zahl" classList={{ rot: x.saldo > 0 }}>{geldC(x.saldo)}</td></tr>}</For></tbody>
        <tfoot><tr><td>Forderungen / Guthaben</td><td class="zahl">{geldC(v().forderungen)} / {geldC(v().guthaben)}</td></tr></tfoot></table>
    </section></Show>} />
  );
}

export function Steuer35a() {
  const [jahr, setJahr] = createSignal(diesesJahr() - 1);
  const s = createMemo(() => steuer35a(jahr(), hole));
  return (
    <Rahmen schluessel="abrechnung.steuer" inhalt={<Show when={projektId()} fallback={<Ohne />}><section class="blatt">
      <div class="reihe"><h2>§ 35a EStG {jahr()}</h2><JahrWahl jahr={jahr()} onJahr={setJahr} /></div>
      <table class="bericht"><thead><tr><th>Kostenart</th><th>Art</th><th class="zahl">Kosten</th><th class="zahl">Arbeitskosten</th></tr></thead>
        <tbody><For each={s().posten} fallback={<tr><td colSpan={4} class="still-text">Keine begünstigten Kosten – an der Kostenart „§ 35a“ einstellen.</td></tr>}>{(x) =>
          <tr><td>{x.name}</td><td>{x.art === 'handwerker' ? 'Handwerker' : 'haushaltsnahe Dienstleistung'}</td><td class="zahl">{geldC(x.gesamt)}</td><td class="zahl">{geldC(x.arbeit)}</td></tr>}</For></tbody></table>
      <h3>Anteile je Einheit</h3>
      <table class="bericht"><thead><tr><th>Einheit</th><th>Eigentümer:in</th><th class="zahl">Dienstleistungen (Abs. 2)</th><th class="zahl">Handwerker (Abs. 3)</th></tr></thead>
        <tbody><For each={hole('einheit').sort(nachNr)}>{(e) => <tr><td>{String(e.werte.nr)}</td><td>{eigentuemerName(eigentuemerAm(hole('eigentum'), e.id, `${jahr()}-12-31`)[0]?.id)}</td>
          <td class="zahl">{geldC(s().je[e.id]?.dienstleistung ?? 0)}</td><td class="zahl">{geldC(s().je[e.id]?.handwerker ?? 0)}</td></tr>}</For></tbody></table>
    </section></Show>} />
  );
}

/** Kleine Kennzahlen am Kopf einer Gemeinschaft (Kachel): Einheiten, MEA-Summe, Rückstände. */
export function GemeinschaftKurz(p: { projekt: Zeile }): JSX.Element {
  const einh = () => lebende('einheit').filter((e) => e.werte.projekt === p.projekt.id);
  return <span class="still-text">{einh().length} Einheiten · MEA {einh().reduce((s, e) => s + Number(e.werte.mea ?? 0), 0)}</span>;
}
