// Modul Buchhaltung (GoBD): Bankkonten der Gemeinschaft, Kostenarten mit Verteilerschlüssel und das Buchungsjournal.
// Jede Buchung bekommt eine fortlaufende Nummer je Gemeinschaft und Jahr; festgeschriebene Buchungen lassen sich weder ändern
// noch löschen – korrigiert wird mit einer Gegenbuchung (Storno). Wer wann was gebucht hat, hält das Befehlsprotokoll fest.
// Gebucht wird nach Geldfluss auf den Konten der Gemeinschaft (Grundlage der Jahresabrechnung nach § 28 WEG).
import type { Beipackzettel } from '../../kern/modul';
import type { ObjektModell } from '../../kern/modell';
import { SCHLUESSEL } from './rechnen';

export const BUCHEN = ['leitung', 'buchhaltung'];
export const FINANZEN_LESEN = ['leitung', 'buchhaltung', 'sachbearbeitung'];

export const bankkonto: ObjektModell = {
  name: 'bankkonto', titel: 'Bankkonto', titelMehrzahl: 'Bankkonten', anzeigeFeld: 'name',
  projektFeld: 'projekt',
  rechte: { lesen: FINANZEN_LESEN, schreiben: BUCHEN, loeschen: ['leitung'] },
  eingeklappt: ['Abruf'],
  felder: [
    { name: 'projekt', titel: 'Gemeinschaft', art: 'verweis', ziel: 'projekt', pflicht: true },
    { name: 'name', titel: 'Name (z. B. Hausgeldkonto)', art: 'text', pflicht: true, inListe: true, breite: 200, gruppe: 'Konto' },
    { name: 'art', titel: 'Art', art: 'auswahl', inListe: true, breite: 140, kartenBreite: 3, gruppe: 'Konto', optionen: [
      { wert: 'hausgeld', titel: 'Hausgeldkonto' }, { wert: 'ruecklage', titel: 'Rücklagenkonto' }, { wert: 'sonstig', titel: 'sonstiges Konto' }] },
    { name: 'iban', titel: 'IBAN', art: 'text', inListe: true, breite: 220, kartenBreite: 3, gruppe: 'Konto' },
    { name: 'bic', titel: 'BIC', art: 'text', kartenBreite: 3, gruppe: 'Konto' },
    { name: 'bank', titel: 'Bank', art: 'text', inListe: true, breite: 160, kartenBreite: 3, gruppe: 'Konto' },
    { name: 'anfangssaldo', titel: 'Saldo bei Übernahme in €', art: 'zahl', kartenBreite: 3, gruppe: 'Konto' },
    { name: 'datev_konto', titel: 'DATEV-Finanzkonto (Vorgabe 1200 / 1210)', art: 'text', kartenBreite: 3, gruppe: 'Konto' },
    { name: 'anfangsdatum', titel: 'Stand vom', art: 'datum', kartenBreite: 3, gruppe: 'Konto' },
    { name: 'zugang', titel: 'Umsätze kommen', art: 'auswahl', kartenBreite: 6, gruppe: 'Abruf', optionen: [
      { wert: 'datei', titel: 'als Datei (CAMT.053, MT940 oder CSV aus dem Online-Banking)' },
      { wert: 'fints', titel: 'per FinTS/HBCI direkt von der Bank' },
      { wert: 'finapi', titel: 'über finAPI (Banken ohne FinTS)' }] },
    { name: 'fints_blz', titel: 'Bankleitzahl', art: 'text', kartenBreite: 2, gruppe: 'Abruf', wenn: { zugang: ['fints'] } },
    { name: 'fints_url', titel: 'FinTS-Adresse der Bank', art: 'text', kartenBreite: 4, gruppe: 'Abruf', wenn: { zugang: ['fints'] } },
    { name: 'fints_login', titel: 'Anmeldename / Legitimations-ID', art: 'text', kartenBreite: 3, gruppe: 'Abruf', wenn: { zugang: ['fints'] } },
    { name: 'letzter_abruf', titel: 'Zuletzt abgerufen', art: 'text', verborgen: true },
    { name: 'notiz', titel: 'Notiz', art: 'langtext', gruppe: 'Notiz' },
  ],
};

export const KOSTEN_GRUPPEN = [
  { wert: 'bewirtschaftung', titel: 'Bewirtschaftung' }, { wert: 'instandhaltung', titel: 'Instandhaltung' }, { wert: 'verwaltung', titel: 'Verwaltung' },
  { wert: 'einnahme', titel: 'Einnahmen (Zinsen, Miete Gemeinschaftseigentum …)' },
];

export const kostenart: ObjektModell = {
  name: 'kostenart', titel: 'Kostenart', titelMehrzahl: 'Kostenarten', anzeigeFeld: 'name', sortierFeld: 'nr',
  projektFeld: 'projekt',
  rechte: { lesen: FINANZEN_LESEN, schreiben: BUCHEN, loeschen: BUCHEN },
  eingeklappt: ['Steuer & Vermietung'],
  felder: [
    { name: 'projekt', titel: 'Gemeinschaft', art: 'verweis', ziel: 'projekt', pflicht: true },
    { name: 'nr', titel: 'Konto-Nr.', art: 'text', inListe: true, breite: 80, kartenBreite: 2, gruppe: 'Kostenart' },
    { name: 'name', titel: 'Bezeichnung', art: 'text', pflicht: true, inListe: true, breite: 240, kartenBreite: 4, gruppe: 'Kostenart' },
    { name: 'gruppe', titel: 'Gruppe', art: 'auswahl', inListe: true, breite: 140, kartenBreite: 3, gruppe: 'Kostenart', optionen: KOSTEN_GRUPPEN },
    { name: 'schluessel', titel: 'Verteilerschlüssel', art: 'auswahl', inListe: true, breite: 190, kartenBreite: 3, gruppe: 'Kostenart', optionen: SCHLUESSEL },
    { name: 'stichworte', titel: 'Stichwörter für die Zuordnung von Bankumsätzen (Komma)', art: 'text', gruppe: 'Kostenart' },
    { name: 'umlagefaehig', titel: 'auf Mieter:innen umlegbar (BetrKV)', art: 'ja_nein', spalte: true, kartenBreite: 3, gruppe: 'Steuer & Vermietung' },
    { name: 'p35a', titel: '§ 35a EStG', art: 'auswahl', spalte: true, kartenBreite: 3, gruppe: 'Steuer & Vermietung', optionen: [
      { wert: '', titel: 'nicht begünstigt' }, { wert: 'dienstleistung', titel: 'haushaltsnahe Dienstleistung (Abs. 2)' }, { wert: 'handwerker', titel: 'Handwerkerleistung (Abs. 3)' }] },
    { name: 'p35a_anteil', titel: 'davon Arbeitskosten in % (wenn nicht je Rechnung)', art: 'zahl', kartenBreite: 3, gruppe: 'Steuer & Vermietung', wenn: { p35a: ['dienstleistung', 'handwerker'] } },
  ],
};

export const BUCHUNG_ARTEN = [
  { wert: 'kosten', titel: 'Kosten / Einnahme der Gemeinschaft' }, { wert: 'hausgeld', titel: 'Hausgeld / Zahlung Eigentümer:in' },
  { wert: 'ruecklage', titel: 'Erhaltungsrücklage' }, { wert: 'umbuchung', titel: 'Umbuchung zwischen Konten' }, { wert: 'miete', titel: 'Miete (Mietverwaltung)' }, { wert: 'sonstig', titel: 'sonstiges' },
];

export const buchung: ObjektModell = {
  name: 'buchung', titel: 'Buchung', titelMehrzahl: 'Buchungen', anzeigeFeld: 'text', ersatzName: ['nr', 'datum'], sortierFeld: 'datum',
  projektFeld: 'projekt',
  rechte: { lesen: FINANZEN_LESEN, schreiben: BUCHEN, loeschen: BUCHEN },
  eingeklappt: ['Beleg'],
  felder: [
    { name: 'projekt', titel: 'Gemeinschaft', art: 'verweis', ziel: 'projekt', pflicht: true },
    { name: 'nr', titel: 'Nr.', kurz: 'Nr.', art: 'text', inListe: true, breite: 90, kartenBreite: 2, gruppe: 'Buchung' },   // vergibt der Server: JJJJ-00001 je Gemeinschaft
    { name: 'datum', titel: 'Datum (Wertstellung)', art: 'datum', pflicht: true, inListe: true, breite: 105, kartenBreite: 2, gruppe: 'Buchung' },
    { name: 'art', titel: 'Art', art: 'auswahl', inListe: true, breite: 140, kartenBreite: 2, gruppe: 'Buchung', optionen: BUCHUNG_ARTEN },
    { name: 'betrag', titel: 'Betrag in € (+ Eingang, − Ausgang)', art: 'zahl', pflicht: true, inListe: true, breite: 110, kartenBreite: 2, gruppe: 'Buchung' },
    { name: 'bankkonto', titel: 'Konto', art: 'verweis', ziel: 'bankkonto', pflicht: true, inListe: true, breite: 150, kartenBreite: 2, gruppe: 'Buchung' },
    { name: 'gegenkonto', titel: 'auf Konto', art: 'verweis', ziel: 'bankkonto', kartenBreite: 2, gruppe: 'Buchung', wenn: { art: ['umbuchung'] } },
    { name: 'kostenart', titel: 'Kostenart', art: 'verweis', ziel: 'kostenart', inListe: true, breite: 180, kartenBreite: 3, gruppe: 'Buchung', wenn: { art: ['kosten'] } },
    { name: 'einheit', titel: 'Einheit', art: 'verweis', ziel: 'einheit', inListe: true, breite: 90, kartenBreite: 3, gruppe: 'Buchung' },
    { name: 'mietvertrag', titel: 'Mietvertrag', art: 'verweis', ziel: 'mietvertrag', kartenBreite: 3, gruppe: 'Buchung', wenn: { art: ['miete'] } },
    { name: 'text', titel: 'Buchungstext', art: 'text', inListe: true, breite: 260, gruppe: 'Buchung' },
    { name: 'arbeitskosten', titel: 'davon Arbeitskosten nach § 35a in €', art: 'zahl', spalte: true, kartenBreite: 3, gruppe: 'Beleg', wenn: { art: ['kosten'] } },
    { name: 'beleg', titel: 'Beleg-Nr. / Rechnungs-Nr.', art: 'text', spalte: true, kartenBreite: 3, gruppe: 'Beleg' },
    { name: 'belegdatum', titel: 'Belegdatum', art: 'datum', spalte: true, kartenBreite: 3, gruppe: 'Beleg' },
    { name: 'partner', titel: 'Zahlungspartner:in', art: 'verweis', ziel: 'kontakt', spalte: true, kartenBreite: 3, gruppe: 'Beleg' },
    { name: 'festgeschrieben', titel: 'Festgeschrieben (nicht mehr änderbar)', art: 'ja_nein', inListe: true, breite: 60, kurz: '🔒', gruppe: 'Beleg' },
    { name: 'storno_zu', titel: 'Storniert Buchung', art: 'verweis', ziel: 'buchung', spalte: true, gruppe: 'Beleg' },
    { name: 'umsatz', titel: 'Bankumsatz', art: 'verweis', ziel: 'umsatz', verborgen: true },
    { name: 'kennung', titel: 'Kennung (z. B. aus Lastschrift oder Übernahme)', art: 'text', verborgen: true },
  ],
};

export const buchhaltung: Beipackzettel = {
  id: 'buchhaltung',
  handy: 'lesen',
  zeichen: 'rechnung',
  farbe: '#2f9e44',
  name: 'Buchhaltung',
  version: '0.1.0',
  beschreibung: 'Bankkonten, Kostenarten mit Verteilerschlüssel und das Buchungsjournal nach GoBD (fortlaufend, festschreibbar, Storno).',
  braucht: ['projekte', 'stammdaten'],
  objekte: [bankkonto, kostenart, buchung],
  ansichten: [
    { id: 'buchungen', titel: 'Buchungsjournal', abschnitt: 'Buchhaltung', zeichen: 'rechnung', objekt: 'buchung', brauchtProjekt: true,
      linksFilter: [{ feld: 'bankkonto', titel: 'Konten', art: 'Konto', alle: 'Alle Konten' }, { feld: 'art', titel: 'Art' }, { feld: 'kostenart', titel: 'Kostenarten', art: 'Kostenart', suche: true }],
      hilfe: 'Alle Buchungen der Gemeinschaft in der Reihenfolge ihrer Nummer. Die Nummer vergibt Casalo fortlaufend je Jahr.\n\nGebucht wird nach Geldfluss: + ist ein Eingang auf dem Konto, − ein Ausgang. Kosten bekommen eine Kostenart (die bestimmt den Verteilerschlüssel), Zahlungen von Eigentümer:innen die Einheit.\n\nFestgeschriebene Buchungen (🔒) lassen sich nicht mehr ändern oder löschen. Ein Fehler wird mit „Stornieren“ korrigiert: Casalo legt eine Gegenbuchung an, danach kann richtig neu gebucht werden.' },
    { id: 'salden', titel: 'Konten & Salden', abschnitt: 'Buchhaltung', zeichen: 'kosten', brauchtProjekt: true,
      hilfe: 'Je Bankkonto der Saldo bei Übernahme, die Ein- und Ausgänge des Jahres und der Stand am Jahresende – dazu der Abgleich mit dem Kontoauszug und die Summen je Kostenart.\n\n„Jahr festschreiben“ schreibt alle Buchungen eines Jahres fest (GoBD). Danach wird nur noch mit Gegenbuchungen korrigiert.' },
    { id: 'kostenarten', titel: 'Kostenarten', abschnitt: 'Einstellungen', zeichen: 'einstellungen', objekt: 'kostenart', brauchtProjekt: true,
      hilfe: 'Die Kostenarten der Gemeinschaft mit Verteilerschlüssel. „Kontenrahmen anlegen“ legt die üblichen Kostenarten einer WEG an (mit Schlüssel, BetrKV und § 35a) – danach lässt sich alles anpassen.' },
    { id: 'bankkonten', titel: 'Bankkonten', abschnitt: 'Einstellungen', zeichen: 'einstellungen', objekt: 'bankkonto', brauchtProjekt: true },
  ],
};
