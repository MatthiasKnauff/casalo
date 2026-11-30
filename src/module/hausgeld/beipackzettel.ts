// Modul Hausgeld: Wirtschaftsplan mit Einzelwirtschaftsplänen, Sollstellung der Vorschüsse, Konto je Einheit mit offenen Posten,
// SEPA-Lastschrift, Mahnwesen und Sonderumlagen.
import type { Beipackzettel } from '../../kern/modul';
import type { ObjektModell } from '../../kern/modell';
import { BUCHEN, FINANZEN_LESEN } from '../buchhaltung/beipackzettel';
import { SCHLUESSEL } from '../buchhaltung/rechnen';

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
