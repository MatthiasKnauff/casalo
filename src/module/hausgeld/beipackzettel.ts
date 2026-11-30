// Modul Hausgeld: Wirtschaftsplan mit Einzelwirtschaftsplänen, Sollstellung der Vorschüsse, Konto je Einheit mit offenen Posten,
// SEPA-Lastschrift, Mahnwesen und Sonderumlagen.
import type { Beipackzettel } from '../../kern/modul';
import type { ObjektModell } from '../../kern/modell';
import { BUCHEN, FINANZEN_LESEN } from '../buchhaltung/beipackzettel';
import { SCHLUESSEL, geld, geldC, schluesselTitel, einheitenR, type Schluessel } from '../buchhaltung/rechnen';
import type { Druckquelle } from '../../kern/druck';
import { wirtschaftsplan as planRechnen, type KostenartR } from './rechnen';

export const wirtschaftsplan: ObjektModell = {
  name: 'wirtschaftsplan', titel: 'Wirtschaftsplan', titelMehrzahl: 'Wirtschaftspläne', anzeigeFeld: 'jahr', sortierFeld: 'jahr',
  projektFeld: 'projekt',
  rechte: { lesen: FINANZEN_LESEN, schreiben: BUCHEN, loeschen: BUCHEN },
  felder: [
    { name: 'projekt', titel: 'Gemeinschaft', art: 'verweis', ziel: 'projekt', pflicht: true },
    { name: 'jahr', titel: 'Wirtschaftsjahr', art: 'text', pflicht: true, inListe: true, breite: 90, kartenBreite: 2, gruppe: 'Wirtschaftsplan' },
    { name: 'stand', titel: 'Stand', art: 'auswahl', inListe: true, breite: 120, kartenBreite: 2, gruppe: 'Wirtschaftsplan', optionen: [
      { wert: 'entwurf', titel: 'Entwurf' }, { wert: 'beschlossen', titel: 'beschlossen' }] },
    { name: 'beschlossen_am', titel: 'beschlossen am', art: 'datum', inListe: true, breite: 110, kartenBreite: 2, gruppe: 'Wirtschaftsplan' },
    { name: 'ab_monat', titel: 'Vorschüsse ab Monat (1–12)', art: 'zahl', kartenBreite: 2, gruppe: 'Wirtschaftsplan' },
    { name: 'ruecklage', titel: 'Zuführung Erhaltungsrücklage im Jahr in €', art: 'zahl', inListe: true, breite: 140, kartenBreite: 4, gruppe: 'Wirtschaftsplan' },
    { name: 'fortgelten', titel: 'gilt fort, bis ein neuer Plan beschlossen ist (Fortgeltungsbeschluss)', art: 'ja_nein', gruppe: 'Wirtschaftsplan' },
    { name: 'notiz', titel: 'Notiz', art: 'langtext', gruppe: 'Notiz' },
  ],
};

export const wpAnsatz: ObjektModell = {
  name: 'wp_ansatz', titel: 'Ansatz', titelMehrzahl: 'Ansätze', anzeigeFeld: 'kostenart',
  projektFeld: 'projekt',
  rechte: { lesen: FINANZEN_LESEN, schreiben: BUCHEN, loeschen: BUCHEN },
  felder: [
    { name: 'projekt', titel: 'Gemeinschaft', art: 'verweis', ziel: 'projekt', pflicht: true },
    { name: 'wirtschaftsplan', titel: 'Wirtschaftsplan', art: 'verweis', ziel: 'wirtschaftsplan', pflicht: true },
    { name: 'kostenart', titel: 'Kostenart', art: 'verweis', ziel: 'kostenart', pflicht: true },
    { name: 'betrag', titel: 'Ansatz in €', art: 'zahl' },
  ],
};

export const FORDERUNG_ARTEN = [
  { wert: 'hausgeld', titel: 'Hausgeld' }, { wert: 'sonderumlage', titel: 'Sonderumlage' }, { wert: 'nachzahlung', titel: 'Nachzahlung Jahresabrechnung' },
  { wert: 'guthaben', titel: 'Guthaben Jahresabrechnung' }, { wert: 'mahngebuehr', titel: 'Mahngebühr / Zinsen' }, { wert: 'sonstig', titel: 'sonstige Forderung' },
];

export const forderung: ObjektModell = {
  name: 'forderung', titel: 'Sollposten', titelMehrzahl: 'Sollstellung', anzeigeFeld: 'zeitraum', ersatzName: ['art', 'faellig'], sortierFeld: 'faellig',
  projektFeld: 'projekt',
  rechte: { lesen: FINANZEN_LESEN, schreiben: BUCHEN, loeschen: BUCHEN },
  felder: [
    { name: 'projekt', titel: 'Gemeinschaft', art: 'verweis', ziel: 'projekt', pflicht: true },
    { name: 'einheit', titel: 'Einheit', art: 'verweis', ziel: 'einheit', pflicht: true, inListe: true, breite: 90, kartenBreite: 2, gruppe: 'Sollposten' },
    { name: 'eigentum', titel: 'Schuldner:in', art: 'verweis', ziel: 'eigentum', inListe: true, breite: 200, kartenBreite: 4, gruppe: 'Sollposten' },
    { name: 'art', titel: 'Art', art: 'auswahl', inListe: true, breite: 150, kartenBreite: 2, gruppe: 'Sollposten', optionen: FORDERUNG_ARTEN },
    { name: 'zeitraum', titel: 'Zeitraum / Bezeichnung', art: 'text', inListe: true, breite: 160, kartenBreite: 2, gruppe: 'Sollposten' },
    { name: 'faellig', titel: 'fällig am', art: 'datum', pflicht: true, inListe: true, breite: 105, kartenBreite: 2, gruppe: 'Sollposten' },
    { name: 'betrag', titel: 'Betrag in € (− Gutschrift)', art: 'zahl', pflicht: true, inListe: true, breite: 110, kartenBreite: 3, gruppe: 'Sollposten' },
    { name: 'jahr', titel: 'Wirtschaftsjahr', art: 'text', spalte: true, kartenBreite: 3, gruppe: 'Sollposten' },
    { name: 'lauf', titel: 'Lastschriftlauf', art: 'verweis', ziel: 'lastschrift', spalte: true, gruppe: 'Sollposten' },
    { name: 'notiz', titel: 'Notiz', art: 'text', gruppe: 'Sollposten' },
    { name: 'kennung', titel: 'Kennung (Herkunft)', art: 'text', verborgen: true },
  ],
};

export const lastschrift: ObjektModell = {
  name: 'lastschrift', titel: 'Lastschriftlauf', titelMehrzahl: 'Lastschriftläufe', anzeigeFeld: 'name', sortierFeld: 'einzug',
  projektFeld: 'projekt',
  rechte: { lesen: FINANZEN_LESEN, schreiben: BUCHEN, loeschen: BUCHEN },
  felder: [
    { name: 'projekt', titel: 'Gemeinschaft', art: 'verweis', ziel: 'projekt', pflicht: true },
    { name: 'name', titel: 'Name (z. B. Hausgeld Januar 2027)', art: 'text', pflicht: true, inListe: true, breite: 220, gruppe: 'Lauf' },
    { name: 'einzug', titel: 'Einzug am', art: 'datum', pflicht: true, inListe: true, breite: 110, kartenBreite: 3, gruppe: 'Lauf' },
    { name: 'bankkonto', titel: 'Konto der Gemeinschaft', art: 'verweis', ziel: 'bankkonto', pflicht: true, inListe: true, breite: 160, kartenBreite: 3, gruppe: 'Lauf' },
    { name: 'stand', titel: 'Stand', art: 'auswahl', inListe: true, breite: 120, kartenBreite: 3, gruppe: 'Lauf', optionen: [
      { wert: 'entwurf', titel: 'Entwurf' }, { wert: 'datei', titel: 'Datei erzeugt' }, { wert: 'eingezogen', titel: 'eingezogen & gebucht' }] },
    { name: 'zweck', titel: 'Verwendungszweck ({zeitraum}, {einheit}, {name})', art: 'text', gruppe: 'Lauf' },
  ],
};

export const mahnung: ObjektModell = {
  name: 'mahnung', titel: 'Mahnung', titelMehrzahl: 'Mahnungen', anzeigeFeld: 'stufe', ersatzName: ['datum'], sortierFeld: 'datum',
  projektFeld: 'projekt',
  rechte: { lesen: FINANZEN_LESEN, schreiben: BUCHEN, loeschen: BUCHEN },
  felder: [
    { name: 'projekt', titel: 'Gemeinschaft', art: 'verweis', ziel: 'projekt', pflicht: true },
    { name: 'einheit', titel: 'Einheit', art: 'verweis', ziel: 'einheit', pflicht: true, inListe: true, breite: 90, kartenBreite: 2, gruppe: 'Mahnung' },
    { name: 'eigentum', titel: 'an', art: 'verweis', ziel: 'eigentum', inListe: true, breite: 200, kartenBreite: 4, gruppe: 'Mahnung' },
    { name: 'stufe', titel: 'Stufe', art: 'auswahl', inListe: true, breite: 160, kartenBreite: 2, gruppe: 'Mahnung', optionen: [
      { wert: '1', titel: 'Zahlungserinnerung' }, { wert: '2', titel: 'Mahnung' }, { wert: '3', titel: 'letzte Mahnung' }] },
    { name: 'datum', titel: 'vom', art: 'datum', pflicht: true, inListe: true, breite: 105, kartenBreite: 2, gruppe: 'Mahnung' },
    { name: 'frist', titel: 'zahlbar bis', art: 'datum', inListe: true, breite: 105, kartenBreite: 2, gruppe: 'Mahnung' },
    { name: 'rueckstand', titel: 'Rückstand in €', art: 'zahl', inListe: true, breite: 110, kartenBreite: 3, gruppe: 'Mahnung' },
    { name: 'gebuehr', titel: 'Mahngebühr in €', art: 'zahl', kartenBreite: 3, gruppe: 'Mahnung' },
    { name: 'aufstellung', titel: 'Offene Posten', art: 'langtext', gruppe: 'Mahnung' },
    { name: 'stand', titel: 'Stand', art: 'auswahl', inListe: true, breite: 110, kartenBreite: 3, gruppe: 'Mahnung', optionen: [
      { wert: 'offen', titel: 'offen' }, { wert: 'bezahlt', titel: 'erledigt' }, { wert: 'storniert', titel: 'storniert' }] },
  ],
};

export const sonderumlage: ObjektModell = {
  name: 'sonderumlage', titel: 'Sonderumlage', titelMehrzahl: 'Sonderumlagen', anzeigeFeld: 'titel', sortierFeld: 'faellig',
  projektFeld: 'projekt',
  rechte: { lesen: FINANZEN_LESEN, schreiben: BUCHEN, loeschen: BUCHEN },
  felder: [
    { name: 'projekt', titel: 'Gemeinschaft', art: 'verweis', ziel: 'projekt', pflicht: true },
    { name: 'titel', titel: 'Wofür (z. B. Dachsanierung)', art: 'text', pflicht: true, inListe: true, breite: 240, gruppe: 'Sonderumlage' },
    { name: 'betrag', titel: 'Gesamtbetrag in €', art: 'zahl', pflicht: true, inListe: true, breite: 120, kartenBreite: 2, gruppe: 'Sonderumlage' },
    { name: 'schluessel', titel: 'Verteilt nach', art: 'auswahl', inListe: true, breite: 160, kartenBreite: 2, gruppe: 'Sonderumlage',
      optionen: SCHLUESSEL.filter((s) => ['mea', 'flaeche', 'einheiten'].includes(s.wert)) },
    { name: 'faellig', titel: 'fällig am', art: 'datum', pflicht: true, inListe: true, breite: 105, kartenBreite: 2, gruppe: 'Sonderumlage' },
    { name: 'beschlossen_am', titel: 'beschlossen am', art: 'datum', kartenBreite: 3, gruppe: 'Sonderumlage' },
    { name: 'zweck', titel: 'fließt in', art: 'auswahl', kartenBreite: 3, gruppe: 'Sonderumlage', optionen: [
      { wert: 'ruecklage', titel: 'Erhaltungsrücklage' }, { wert: 'hausgeld', titel: 'laufende Bewirtschaftung' }] },
    { name: 'angefordert', titel: 'angefordert (Sollposten angelegt)', art: 'ja_nein', inListe: true, breite: 90, gruppe: 'Sonderumlage' },
  ],
};

const PLAN_BRAUCHT = ['einheit', 'kostenart', 'wirtschaftsplan', 'wp_ansatz', 'verbrauch'].map((objekt) => ({ objekt, feld: 'projekt', wert: 'projekt' }));

/** Einzelwirtschaftsplan einer Einheit (§ 28 Abs. 1 WEG) für den jüngsten beschlossenen Plan – gerechnet wie in der Oberfläche. */
export const DRUCKQUELLEN: Record<string, Druckquelle> = {
  'hausgeld.einzelplan': {
    braucht: PLAN_BRAUCHT,
    tabellen: (hole, e) => {
      const p = String(e.werte.projekt);
      const plaene = hole('wirtschaftsplan', 'projekt', p).filter((w) => w.werte.stand === 'beschlossen').sort((a, b) => String(b.werte.jahr).localeCompare(String(a.werte.jahr)));
      const plan = plaene[0];
      if (!plan) return [{ spalten: [{ titel: 'Hinweis' }], zeilen: [{ zellen: ['Es gibt noch keinen beschlossenen Wirtschaftsplan.'] }] }];
      const jahr = Number(plan.werte.jahr);
      const kostenarten: KostenartR[] = hole('kostenart', 'projekt', p).sort((a, b) => String(a.werte.nr ?? '').localeCompare(String(b.werte.nr ?? ''), 'de', { numeric: true }))
        .map((k) => ({ id: k.id, name: String(k.werte.name ?? ''), schluessel: String(k.werte.schluessel || 'mea') as Schluessel, gruppe: String(k.werte.gruppe ?? '') }));
      const ansaetze = Object.fromEntries(hole('wp_ansatz', 'projekt', p).filter((a) => a.werte.wirtschaftsplan === plan.id).map((a) => [String(a.werte.kostenart), Math.round(Number(a.werte.betrag ?? 0) * 100)]));
      const vorjahr: Record<string, Record<string, number>> = {};
      for (const v of hole('verbrauch', 'projekt', p).filter((x) => String(x.werte.jahr) === String(jahr - 1))) (vorjahr[String(v.werte.kostenart)] ??= {})[String(v.werte.einheit)] = Number(v.werte.betrag || v.werte.wert || 0);
      const r = planRechnen(einheitenR(hole('einheit', 'projekt', p)), kostenarten, ansaetze, Math.round(Number(plan.werte.ruecklage ?? 0) * 100), vorjahr);
      const d = r.einheiten[String(e.werte.einheit)];
      if (!d) return [];
      const anteil = Number(e.werte.anteil || 100) / 100;
      return [{ spalten: [{ titel: `Wirtschaftsplan ${jahr}` }, { titel: 'Verteilt nach' }, { titel: 'Gesamt', rechts: true }, { titel: 'Ihr Anteil', rechts: true }], zeilen: [
        ...r.zeilen.map((z) => ({ zellen: [z.kostenart.name, schluesselTitel(z.kostenart.schluessel), geldC(z.betrag), geldC(d.anteile[z.kostenart.id] ?? 0)] })),
        { zellen: ['Zuführung zur Erhaltungsrücklage', 'Miteigentumsanteile', geldC(r.ruecklage), geldC(d.anteile.ruecklage ?? 0)] },
        { zellen: ['Summe im Jahr', '', geldC(r.summe), geldC(d.jahr)], art: 'summe' as const },
        { zellen: [`Monatlicher Vorschuss ab ${String(plan.werte.ab_monat || 1).padStart(2, '0')}/${jahr}${anteil < 1 ? ` (Ihr Anteil ${Math.round(anteil * 100)} %)` : ''}`, '', '', geldC(Math.round(d.monat * anteil))], art: 'summe' as const },
      ] }];
    },
  },
  'hausgeld.mahnung': {
    braucht: [],
    tabellen: (_hole, e) => [{ spalten: [{ titel: 'Offener Posten' }, { titel: 'Betrag', rechts: true }], zeilen: [
      ...String(e.werte.aufstellung ?? '').split('\n').filter(Boolean).map((z) => { const [t, b] = z.split(': '); return { zellen: [t ?? z, b ?? ''] }; }),
      ...(Number(e.werte.gebuehr) ? [{ zellen: ['Mahngebühr', geld(e.werte.gebuehr)] }] : []),
      { zellen: ['Zu zahlen', geld(Number(e.werte.rueckstand ?? 0) + Number(e.werte.gebuehr ?? 0))], art: 'summe' as const },
    ] }],
  },
};

export const hausgeld: Beipackzettel = {
  id: 'hausgeld',
  handy: 'lesen',
  zeichen: 'kosten',
  farbe: '#e8590c',
  name: 'Hausgeld',
  version: '0.1.0',
  beschreibung: 'Wirtschaftsplan mit Einzelplänen, Sollstellung, Konto je Einheit, SEPA-Lastschrift, Mahnwesen und Sonderumlagen.',
  braucht: ['buchhaltung'],
  objekte: [wirtschaftsplan, wpAnsatz, forderung, lastschrift, mahnung, sonderumlage],
  ausdrucke: [
    { id: 'hausgeld.einzelplan', titel: 'Einzelwirtschaftsplan', objekt: 'eigentum', dateiname: 'Einzelwirtschaftsplan {einheit} {kontakt}', fuss: '{buero} · Einzelwirtschaftsplan', rolle: 'abrechnung',
      bloecke: [
        { id: 'kopf', art: 'briefkopf' },
        { id: 'titel', art: 'titel', text: 'Einzelwirtschaftsplan', unter: '{projekt.name} – Einheit {einheit}' },
        { id: 'an', art: 'felder', felder: ['kontakt', 'einheit', 'zahlart'] },
        { id: 'plan', art: 'berechnet', quelle: 'hausgeld.einzelplan', titel: 'Ihr Anteil am Wirtschaftsplan' },
        { id: 'hinweis', art: 'absatz', text: 'Die Vorschüsse sind jeweils zum Fälligkeitstag des Monats auf das Hausgeldkonto der Gemeinschaft zu zahlen bzw. werden – bei erteiltem SEPA-Mandat – eingezogen. Sie gelten, bis ein neuer Wirtschaftsplan beschlossen ist, wenn die Gemeinschaft das so beschlossen hat.' },
      ] },
    { id: 'hausgeld.mahnung', titel: 'Mahnung', objekt: 'mahnung', dateiname: 'Mahnung {einheit} {datum}', fuss: '{buero} · Hausgeld', rolle: 'mahnung',
      bloecke: [
        { id: 'kopf', art: 'briefkopf' },
        { id: 'titel', art: 'titel', text: '{stufe}', unter: '{projekt.name} – Einheit {einheit}' },
        { id: 'an', art: 'felder', felder: ['eigentum', 'datum', 'frist'] },
        { id: 'text', art: 'absatz', text: 'Sehr geehrte Damen und Herren,\n\nauf dem Hausgeldkonto Ihrer Einheit sind die folgenden Beträge offen. Bitte überweisen Sie den Betrag bis zum genannten Datum auf das Hausgeldkonto der Gemeinschaft. Sollte sich Ihre Zahlung mit diesem Schreiben überschnitten haben, betrachten Sie es bitte als gegenstandslos.' },
        { id: 'posten', art: 'berechnet', quelle: 'hausgeld.mahnung', titel: 'Offene Posten' },
        { id: 'gruss', art: 'absatz', text: 'Mit freundlichen Grüßen\n{buero}' },
      ] },
  ],
  ansichten: [
    { id: 'plaene', titel: 'Wirtschaftspläne', abschnitt: 'Hausgeld', zeichen: 'plan', objekt: 'wirtschaftsplan', brauchtProjekt: true,
      hilfe: 'Der Wirtschaftsplan eines Jahres: in der Karte je Kostenart der Ansatz, darunter die Einzelwirtschaftspläne mit dem monatlichen Vorschuss je Einheit. Verbrauchs- und Heizkosten verteilt Casalo nach den Werten des Vorjahres.\n\n„Vorschlag aus dem Vorjahr“ übernimmt die tatsächlichen Kosten des Vorjahres als Ansätze. Ist der Plan beschlossen, legt „Sollstellung“ die Monatsvorschüsse je Einheit an.' },
    { id: 'konten', titel: 'Hausgeldkonten', abschnitt: 'Hausgeld', zeichen: 'personen', brauchtProjekt: true,
      hilfe: 'Je Einheit: was gefordert war, was gezahlt ist, und der Saldo – ein Rückstand rot. Zahlungen tilgen die ältesten Posten zuerst.\n\nVon hier aus gehen Zahlungserinnerung und Mahnungen (drei Stufen, Gebühr und Verzugszinsen nach den Einstellungen der Gemeinschaft).' },
    { id: 'soll', titel: 'Sollstellung', abschnitt: 'Hausgeld', zeichen: 'liste', objekt: 'forderung', brauchtProjekt: true,
      linksFilter: [{ feld: 'art', titel: 'Art', alle: 'Alle' }, { feld: 'jahr', titel: 'Jahr' }, { feld: 'einheit', titel: 'Einheiten', art: 'Einheit' }] },
    { id: 'lastschriften', titel: 'Lastschriften', abschnitt: 'Hausgeld', zeichen: 'senden', objekt: 'lastschrift', brauchtProjekt: true,
      hilfe: 'Ein Lauf sammelt die fälligen Posten aller Einheiten, die per Lastschrift zahlen. „SEPA-Datei“ erzeugt die Datei für das Online-Banking (pain.008, Basislastschrift). Nach dem Einzug „Als eingezogen buchen“: je Einheit eine Zahlung auf dem Hausgeldkonto.' },
    { id: 'mahnungen', titel: 'Mahnungen', abschnitt: 'Hausgeld', zeichen: 'mangel', objekt: 'mahnung', brauchtProjekt: true },
    { id: 'sonderumlagen', titel: 'Sonderumlagen', abschnitt: 'Hausgeld', zeichen: 'kosten', objekt: 'sonderumlage', brauchtProjekt: true,
      hilfe: 'Eine beschlossene Sonderumlage verteilt Casalo nach dem gewählten Schlüssel; „Anfordern“ legt je Einheit den Sollposten an (Schuldner:in ist, wer bei Fälligkeit Eigentümer:in ist).' },
  ],
};
