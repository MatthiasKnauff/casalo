// Modul Abrechnung: Verbrauchs- und Heizkostenwerte, Jahresabrechnung (Gesamt- und Einzelabrechnungen), Vermögensbericht,
// § 35a-Bescheinigungen. Die Einzelabrechnungen werden beim „Abrechnung erstellen“ festgehalten (so bleibt, was beschlossen wurde).
import type { Beipackzettel } from '../../kern/modul';
import type { ObjektModell } from '../../kern/modell';
import type { Druckquelle } from '../../kern/druck';
import { BUCHEN, FINANZEN_LESEN } from '../buchhaltung/beipackzettel';
import { geld } from '../buchhaltung/rechnen';

export const verbrauch: ObjektModell = {
  name: 'verbrauch', titel: 'Verbrauchswert', titelMehrzahl: 'Verbrauch & Heizkosten', anzeigeFeld: 'einheit', sortierFeld: 'jahr',
  projektFeld: 'projekt',
  rechte: { lesen: FINANZEN_LESEN, schreiben: BUCHEN, loeschen: BUCHEN },
  felder: [
    { name: 'projekt', titel: 'Gemeinschaft', art: 'verweis', ziel: 'projekt', pflicht: true },
    { name: 'jahr', titel: 'Jahr', art: 'text', pflicht: true, inListe: true, breite: 70, kartenBreite: 2, gruppe: 'Wert' },
    { name: 'kostenart', titel: 'Kostenart', art: 'verweis', ziel: 'kostenart', pflicht: true, inListe: true, breite: 200, kartenBreite: 4, gruppe: 'Wert' },
    { name: 'einheit', titel: 'Einheit', art: 'verweis', ziel: 'einheit', pflicht: true, inListe: true, breite: 100, kartenBreite: 2, gruppe: 'Wert' },
    { name: 'wert', titel: 'Verbrauch (Einheiten, m³, kWh …)', art: 'zahl', inListe: true, breite: 120, kartenBreite: 2, gruppe: 'Wert' },
    { name: 'betrag', titel: 'Betrag laut Messdienst in €', art: 'zahl', inListe: true, breite: 130, kartenBreite: 2, gruppe: 'Wert' },
  ],
};

export const abrechnung: ObjektModell = {
  name: 'abrechnung', titel: 'Jahresabrechnung', titelMehrzahl: 'Jahresabrechnungen', anzeigeFeld: 'jahr', sortierFeld: 'jahr',
  projektFeld: 'projekt',
  rechte: { lesen: FINANZEN_LESEN, schreiben: BUCHEN, loeschen: ['leitung'] },
  felder: [
    { name: 'projekt', titel: 'Gemeinschaft', art: 'verweis', ziel: 'projekt', pflicht: true },
    { name: 'jahr', titel: 'Jahr', art: 'text', pflicht: true, inListe: true, breite: 70, gruppe: 'Abrechnung' },
    { name: 'stand', titel: 'Stand', art: 'auswahl', inListe: true, breite: 130, gruppe: 'Abrechnung', optionen: [
      { wert: 'erstellt', titel: 'erstellt' }, { wert: 'versandt', titel: 'an Eigentümer:innen' }, { wert: 'beschlossen', titel: 'beschlossen' }] },
    { name: 'erstellt_am', titel: 'erstellt am', art: 'datum', inListe: true, breite: 110, gruppe: 'Abrechnung' },
    { name: 'beschlossen_am', titel: 'Spitzen beschlossen am', art: 'datum', inListe: true, breite: 110, gruppe: 'Abrechnung' },
    { name: 'faellig', titel: 'Nachzahlungen / Guthaben fällig am', art: 'datum', gruppe: 'Abrechnung' },
    { name: 'summe_kosten', titel: 'Gesamtkosten in €', art: 'zahl', inListe: true, breite: 120, gruppe: 'Abrechnung' },
    { name: 'hinweise', titel: 'Hinweise beim Erstellen', art: 'langtext', gruppe: 'Abrechnung' },
  ],
};

export const einzelabrechnung: ObjektModell = {
  name: 'einzelabrechnung', titel: 'Einzelabrechnung', titelMehrzahl: 'Einzelabrechnungen', anzeigeFeld: 'einheit',
  projektFeld: 'projekt',
  rechte: { lesen: FINANZEN_LESEN, schreiben: BUCHEN, loeschen: BUCHEN },
  felder: [
    { name: 'projekt', titel: 'Gemeinschaft', art: 'verweis', ziel: 'projekt', pflicht: true },
    { name: 'abrechnung', titel: 'Jahresabrechnung', art: 'verweis', ziel: 'abrechnung', pflicht: true },
    { name: 'jahr', titel: 'Jahr', art: 'text', inListe: true, breite: 70, kartenBreite: 2, gruppe: 'Einzelabrechnung' },
    { name: 'einheit', titel: 'Einheit', art: 'verweis', ziel: 'einheit', pflicht: true, inListe: true, breite: 100, kartenBreite: 2, gruppe: 'Einzelabrechnung' },
    { name: 'eigentum', titel: 'an', art: 'verweis', ziel: 'eigentum', inListe: true, breite: 200, kartenBreite: 2, gruppe: 'Einzelabrechnung' },
    { name: 'kosten', titel: 'Kostenanteil in €', art: 'zahl', inListe: true, breite: 110, kartenBreite: 2, gruppe: 'Einzelabrechnung' },
    { name: 'ruecklage', titel: 'Zuführung Rücklage in €', art: 'zahl', inListe: true, breite: 110, kartenBreite: 2, gruppe: 'Einzelabrechnung' },
    { name: 'vorschuss', titel: 'Vorschüsse laut Wirtschaftsplan in €', art: 'zahl', inListe: true, breite: 110, kartenBreite: 2, gruppe: 'Einzelabrechnung' },
    { name: 'spitze', titel: 'Abrechnungsspitze in € (+ Nachzahlung, − Guthaben)', art: 'zahl', inListe: true, breite: 120, kartenBreite: 3, gruppe: 'Einzelabrechnung' },
    { name: 'gezahlt', titel: 'tatsächlich gezahlt in € (zur Information)', art: 'zahl', spalte: true, kartenBreite: 3, gruppe: 'Einzelabrechnung' },
    { name: 'zeilen', titel: 'Aufstellung', art: 'langtext', verborgen: true },   // JSON: [{name, schluessel, gesamt, anteil}]
  ],
};

/** Aufstellung der Einzelabrechnung für den Ausdruck – aus dem festgehaltenen Stand. */
export const DRUCKQUELLEN: Record<string, Druckquelle> = {
  'abrechnung.einzeln': {
    braucht: [],
    tabellen: (_hole, e) => {
      let zeilen: { name: string; schluessel: string; gesamt: number; anteil: number }[] = [];
      try { zeilen = JSON.parse(String(e.werte.zeilen || '[]')); } catch { zeilen = []; }
      const w = e.werte;
      return [{ spalten: [{ titel: 'Kostenart' }, { titel: 'Verteilt nach' }, { titel: 'Gesamt', rechts: true }, { titel: 'Ihr Anteil', rechts: true }], zeilen: [
        ...zeilen.map((z) => ({ zellen: [z.name, z.schluessel, geld(z.gesamt), geld(z.anteil)] })),
        { zellen: ['Summe Kosten', '', '', geld(w.kosten)], art: 'summe' as const },
        { zellen: ['Zuführung zur Erhaltungsrücklage', 'Miteigentumsanteile', '', geld(w.ruecklage)] },
        { zellen: ['abzüglich Vorschüsse laut Wirtschaftsplan', '', '', geld(-Number(w.vorschuss ?? 0))] },
        { zellen: [Number(w.spitze ?? 0) >= 0 ? 'Nachzahlung (Abrechnungsspitze)' : 'Guthaben (Abrechnungsspitze)', '', '', geld(w.spitze)], art: 'summe' as const },
      ] }];
    },
  },
};

export const abrechnungModul: Beipackzettel = {
  id: 'abrechnung',
  handy: 'lesen',
  zeichen: 'bericht',
  farbe: '#7048e8',
  name: 'Abrechnung',
  version: '0.1.0',
  beschreibung: 'Jahresabrechnung nach § 28 WEG mit Heizkosten, Vermögensbericht und § 35a-Bescheinigungen.',
  braucht: ['hausgeld'],
  objekte: [verbrauch, abrechnung, einzelabrechnung],
  ausdrucke: [{
    id: 'abrechnung.einzeln', titel: 'Einzelabrechnung', objekt: 'einzelabrechnung', dateiname: 'Einzelabrechnung {jahr} {einheit}', fuss: '{buero} · Einzelabrechnung {jahr}',
    bloecke: [
      { id: 'kopf', art: 'briefkopf' },
      { id: 'titel', art: 'titel', text: 'Einzelabrechnung {jahr}', unter: 'Jahresabrechnung nach § 28 Abs. 2 WEG – Einheit {einheit}' },
      { id: 'an', art: 'felder', felder: ['eigentum', 'einheit', 'jahr'] },
      { id: 'aufstellung', art: 'berechnet', quelle: 'abrechnung.einzeln', titel: 'Aufstellung' },
      { id: 'hinweis', art: 'absatz', text: 'Beschlossen wird nach § 28 Abs. 2 WEG nur die Abrechnungsspitze (Nachzahlung oder Guthaben). Die Gesamtabrechnung und die Belege können Sie bei der Verwaltung einsehen.' },
    ],
  }],
  ansichten: [
    { id: 'jahresabrechnung', titel: 'Jahresabrechnung', abschnitt: 'Abrechnung', zeichen: 'bericht', brauchtProjekt: true,
      hilfe: 'Die Jahresabrechnung aus den Buchungen des Jahres: oben die Prüfungen (alles gebucht? alles zugeordnet?), dann die Gesamtabrechnung je Kostenart mit Schlüssel und darunter je Einheit Kostenanteil, Rücklage, Vorschuss-Soll und die Abrechnungsspitze.\n\n„Abrechnung erstellen“ hält die Einzelabrechnungen fest – sie lassen sich dann drucken und versenden. Nach dem Beschluss legt „Spitzen anfordern“ Nachzahlungen und Guthaben als Sollposten an.' },
    { id: 'vermoegen', titel: 'Vermögensbericht', abschnitt: 'Abrechnung', zeichen: 'kosten', brauchtProjekt: true,
      hilfe: 'Der Vermögensbericht nach § 28 Abs. 4 WEG: Stand der Konten am Jahresende, Entwicklung der Erhaltungsrücklage, Forderungen und Guthaben gegenüber Eigentümer:innen.' },
    { id: 'steuer', titel: '§ 35a-Bescheinigung', abschnitt: 'Abrechnung', zeichen: 'rechnung', brauchtProjekt: true,
      hilfe: 'Je Einheit der Anteil an haushaltsnahen Dienstleistungen und Handwerkerleistungen (Arbeitskosten) – für die Steuererklärung der Eigentümer:innen. Welche Kostenart begünstigt ist, steht an der Kostenart; die Arbeitskosten je Rechnung an der Buchung.' },
    { id: 'verbrauch', titel: 'Verbrauch & Heizkosten', abschnitt: 'Abrechnung', zeichen: 'tabelle', objekt: 'verbrauch', brauchtProjekt: true,
      linksFilter: [{ feld: 'jahr', titel: 'Jahr', alle: 'Alle' }, { feld: 'kostenart', titel: 'Kostenart' }],
      hilfe: 'Zählerstände bzw. Verbrauch je Einheit (Wasser, Wärme) und – bei Heizkosten über den Messdienst – die Beträge laut Messdienst. „Tabelle einlesen“ nimmt die Datei des Messdienstes (Spalten Einheit und Betrag bzw. Verbrauch).' },
    { id: 'abrechnungen', titel: 'Erstellte Abrechnungen', abschnitt: 'Abrechnung', zeichen: 'liste', objekt: 'abrechnung', brauchtProjekt: true },
    { id: 'einzelabrechnungen', titel: 'Einzelabrechnungen', abschnitt: 'Abrechnung', zeichen: 'personen', objekt: 'einzelabrechnung', brauchtProjekt: true, imMenue: false,
      linksFilter: [{ feld: 'jahr', titel: 'Jahr', alle: 'Alle' }] },
  ],
};
