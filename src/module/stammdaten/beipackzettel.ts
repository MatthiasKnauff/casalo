// Modul Stammdaten: Einheiten der Gemeinschaft (Wohnungen, Gewerbe, Stellplätze) mit Miteigentumsanteilen und Flächen,
// und wem sie wann gehören (Eigentum mit Zeitraum – so bleibt jeder Eigentümerwechsel nachvollziehbar und die Abrechnung
// geht an die Person, die am Stichtag Eigentümer:in ist). Eigentümer:innen selbst stehen in den Adressen.
import type { Beipackzettel } from '../../kern/modul';
import type { ObjektModell } from '../../kern/modell';

export const STAMM_SCHREIBEN = ['leitung', 'buchhaltung', 'sachbearbeitung'];
export const STAMM_LESEN = ['leitung', 'buchhaltung', 'sachbearbeitung', 'hausmeister'];

export const EINHEIT_ARTEN = [
  { wert: 'wohnung', titel: 'Wohnung' }, { wert: 'gewerbe', titel: 'Gewerbe' }, { wert: 'stellplatz', titel: 'Stellplatz / Garage' },
  { wert: 'keller', titel: 'Keller / Abstellraum' }, { wert: 'sonstiges', titel: 'sonstiges' },
];

export const einheit: ObjektModell = {
  name: 'einheit', titel: 'Einheit', titelMehrzahl: 'Einheiten', anzeigeFeld: 'nr', nameMit: ['lage'], sortierFeld: 'nr',
  projektFeld: 'projekt',
  rechte: { lesen: STAMM_LESEN, schreiben: STAMM_SCHREIBEN, loeschen: ['leitung'] },
  eingeklappt: ['Ausstattung'],
  felder: [
    { name: 'projekt', titel: 'Gemeinschaft', art: 'verweis', ziel: 'projekt', pflicht: true },
    { name: 'nr', titel: 'Nr. laut Teilungserklärung', art: 'text', pflicht: true, inListe: true, breite: 90, kartenBreite: 2, gruppe: 'Einheit' },
    { name: 'art', titel: 'Art', art: 'auswahl', inListe: true, breite: 130, kartenBreite: 2, gruppe: 'Einheit', optionen: EINHEIT_ARTEN },
    { name: 'lage', titel: 'Lage (z. B. 2. OG links)', art: 'text', inListe: true, breite: 150, kartenBreite: 2, gruppe: 'Einheit' },
    { name: 'mea', titel: 'Miteigentumsanteil', art: 'zahl', pflicht: true, inListe: true, breite: 110, kartenBreite: 2, gruppe: 'Einheit' },
    { name: 'flaeche', titel: 'Wohn-/Nutzfläche in m²', art: 'zahl', inListe: true, breite: 110, kartenBreite: 2, gruppe: 'Einheit' },
    { name: 'heizflaeche', titel: 'beheizte Fläche in m² (wenn anders)', art: 'zahl', spalte: true, kartenBreite: 2, gruppe: 'Einheit' },
    { name: 'personen', titel: 'Personen (für Umlagen nach Köpfen)', art: 'zahl', spalte: true, kartenBreite: 2, gruppe: 'Einheit' },
    { name: 'grundbuch', titel: 'Grundbuchblatt', art: 'text', spalte: true, kartenBreite: 2, gruppe: 'Einheit' },
    { name: 'zimmer', titel: 'Zimmer', art: 'zahl', spalte: true, kartenBreite: 2, gruppe: 'Ausstattung' },
    { name: 'sondernutzung', titel: 'Sondernutzungsrechte (Garten, Stellplatz …)', art: 'text', gruppe: 'Ausstattung' },
    { name: 'zaehler', titel: 'Zähler (Wasser, Wärme – Nr. und Ort)', art: 'langtext', gruppe: 'Ausstattung' },
    { name: 'notiz', titel: 'Notiz', art: 'langtext', gruppe: 'Notiz' },
    { name: 'kennung', titel: 'Kennung aus der Übernahme', art: 'text', verborgen: true },
  ],
};

export const eigentum: ObjektModell = {
  name: 'eigentum', titel: 'Eigentum', titelMehrzahl: 'Eigentümer:innen', anzeigeFeld: 'kontakt', sortierFeld: 'von',
  projektFeld: 'projekt',
  rechte: { lesen: ['leitung', 'buchhaltung', 'sachbearbeitung'], schreiben: STAMM_SCHREIBEN, loeschen: ['leitung'] },
  eingeklappt: ['Zahlung'],
  felder: [
    { name: 'projekt', titel: 'Gemeinschaft', art: 'verweis', ziel: 'projekt', pflicht: true },
    { name: 'einheit', titel: 'Einheit', art: 'verweis', ziel: 'einheit', pflicht: true, inListe: true, breite: 120, kartenBreite: 3, gruppe: 'Eigentum' },
    { name: 'kontakt', titel: 'Eigentümer:in (aus den Adressen)', art: 'verweis', ziel: 'kontakt', pflicht: true, inListe: true, breite: 220, kartenBreite: 3, gruppe: 'Eigentum',
      neuAnlegen: { art: 'eigentuemer' } },
    { name: 'von', titel: 'Eigentümer:in seit (Grundbucheintrag)', art: 'datum', pflicht: true, inListe: true, breite: 110, kartenBreite: 3, gruppe: 'Eigentum' },
    { name: 'bis', titel: 'bis (leer = heute)', art: 'datum', inListe: true, breite: 110, kartenBreite: 3, gruppe: 'Eigentum' },
    { name: 'anteil', titel: 'Anteil an der Einheit in % (bei mehreren Eigentümer:innen)', art: 'zahl', spalte: true, kartenBreite: 3, gruppe: 'Eigentum' },
    { name: 'selbst', titel: 'Selbst bewohnt', art: 'ja_nein', spalte: true, kartenBreite: 3, gruppe: 'Eigentum' },
    { name: 'zahlart', titel: 'Hausgeld', art: 'auswahl', inListe: true, breite: 120, kartenBreite: 3, gruppe: 'Zahlung', optionen: [
      { wert: 'ueberweisung', titel: 'Überweisung' }, { wert: 'lastschrift', titel: 'SEPA-Lastschrift' }] },
    { name: 'iban', titel: 'IBAN', art: 'text', kartenBreite: 3, gruppe: 'Zahlung' },
    { name: 'bic', titel: 'BIC (freiwillig)', art: 'text', kartenBreite: 3, gruppe: 'Zahlung', wenn: { zahlart: ['lastschrift'] } },
    { name: 'kontoinhaber', titel: 'Kontoinhaber:in (wenn anders)', art: 'text', kartenBreite: 3, gruppe: 'Zahlung', wenn: { zahlart: ['lastschrift'] } },
    { name: 'mandat_ref', titel: 'Mandatsreferenz', art: 'text', kartenBreite: 3, gruppe: 'Zahlung', wenn: { zahlart: ['lastschrift'] } },
    { name: 'mandat_datum', titel: 'Mandat erteilt am', art: 'datum', kartenBreite: 3, gruppe: 'Zahlung', wenn: { zahlart: ['lastschrift'] } },
    { name: 'notiz', titel: 'Notiz (z. B. Kaufvertrag, Übergang Nutzen/Lasten)', art: 'langtext', gruppe: 'Notiz' },
    { name: 'kennung', titel: 'Kennung aus der Übernahme', art: 'text', verborgen: true },
  ],
};

export const stammdaten: Beipackzettel = {
  id: 'stammdaten',
  handy: 'ansicht',
  zeichen: 'projekte',
  farbe: '#1c7ed6',
  name: 'Stammdaten',
  version: '0.1.0',
  beschreibung: 'Einheiten mit Miteigentumsanteilen und Flächen, Eigentümer:innen mit Zeitraum und Zahlweg.',
  braucht: ['projekte', 'adressen'],
  objekte: [einheit, eigentum],
  ansichten: [
    { id: 'einheiten', titel: 'Einheiten', abschnitt: 'Gemeinschaft', zeichen: 'gebaeude', objekt: 'einheit', brauchtProjekt: true,
      linksFilter: [{ feld: 'art', titel: 'Art', alle: 'Alle Einheiten' }],
      hilfe: 'Alle Einheiten der oben gewählten Gemeinschaft laut Teilungserklärung. Die Miteigentumsanteile (MEA) und Flächen sind die Grundlage jeder Verteilung im Wirtschaftsplan und in der Jahresabrechnung – unten in der Tabelle steht die Summe.\n\nUnter jeder Einheit siehst du ihre Eigentümer:innen mit Zeitraum.' },
    { id: 'eigentuemer', titel: 'Eigentümer:innen', abschnitt: 'Gemeinschaft', zeichen: 'personen', objekt: 'eigentum', brauchtProjekt: true,
      linksFilter: [{ feld: 'zahlart', titel: 'Hausgeld', alle: 'Alle' }],
      hilfe: 'Wem welche Einheit wann gehört. Bei einem Verkauf bekommt die bisherige Eintragung ein Ende („bis“) und die neue Eigentümerin einen neuen Eintrag ab dem Tag des Grundbucheintrags – so bleibt die Geschichte erhalten, und Abrechnungen gehen an die richtige Person.\n\nHier steht auch, ob das Hausgeld überwiesen oder per SEPA-Lastschrift eingezogen wird (mit Mandat).' },
  ],
};
