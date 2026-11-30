// Modul Mietverwaltung: Mietverträge (Mietverwaltung eines Objekts oder Sondereigentumsverwaltung einer Wohnung), Mietkonto,
// Betriebskostenabrechnung nach BetrKV mit Frist (§ 556 BGB) als Ausdruck. Mietzahlungen sind Buchungen der Art „Miete“.
import type { Beipackzettel } from '../../kern/modul';
import type { ObjektModell } from '../../kern/modell';
import type { Druckquelle } from '../../kern/druck';
import { geld } from '../buchhaltung/rechnen';

const LESEN = ['leitung', 'buchhaltung', 'sachbearbeitung'];
const SCHREIBEN = ['leitung', 'buchhaltung', 'sachbearbeitung'];

export const mietvertrag: ObjektModell = {
  name: 'mietvertrag', titel: 'Mietvertrag', titelMehrzahl: 'Mietverträge', anzeigeFeld: 'mieter', nameMit: ['einheit'], sortierFeld: 'beginn',
  projektFeld: 'projekt',
  rechte: { lesen: LESEN, schreiben: SCHREIBEN, loeschen: ['leitung'] },
  eingeklappt: ['Kaution & Zahlung'],
  felder: [
    { name: 'projekt', titel: 'Gemeinschaft / Objekt', art: 'verweis', ziel: 'projekt', pflicht: true },
    { name: 'einheit', titel: 'Einheit', art: 'verweis', ziel: 'einheit', pflicht: true, inListe: true, breite: 100, kartenBreite: 3, gruppe: 'Vertrag' },
    { name: 'mieter', titel: 'Mieter:in (aus den Adressen)', art: 'verweis', ziel: 'kontakt', pflicht: true, inListe: true, breite: 220, kartenBreite: 3, gruppe: 'Vertrag', neuAnlegen: { art: 'mieter' } },
    { name: 'vermieter', titel: 'Vermieter:in (bei Sondereigentumsverwaltung)', art: 'verweis', ziel: 'kontakt', kartenBreite: 3, gruppe: 'Vertrag' },
    { name: 'art', titel: 'Art', art: 'auswahl', inListe: true, breite: 110, kartenBreite: 3, gruppe: 'Vertrag', optionen: [
      { wert: 'wohnraum', titel: 'Wohnraum' }, { wert: 'gewerbe', titel: 'Gewerbe' }, { wert: 'stellplatz', titel: 'Stellplatz' }] },
    { name: 'beginn', titel: 'Mietbeginn', art: 'datum', pflicht: true, inListe: true, breite: 105, kartenBreite: 3, gruppe: 'Vertrag' },
    { name: 'ende', titel: 'Mietende (leer = läuft)', art: 'datum', inListe: true, breite: 105, kartenBreite: 3, gruppe: 'Vertrag' },
    { name: 'kaltmiete', titel: 'Nettokaltmiete im Monat in €', art: 'zahl', inListe: true, breite: 110, kartenBreite: 2, gruppe: 'Miete' },
    { name: 'nk_vz', titel: 'Betriebskosten-Vorauszahlung in €', art: 'zahl', inListe: true, breite: 110, kartenBreite: 2, gruppe: 'Miete' },
    { name: 'hk_vz', titel: 'Heizkosten-Vorauszahlung in €', art: 'zahl', inListe: true, breite: 110, kartenBreite: 2, gruppe: 'Miete' },
    { name: 'personen', titel: 'Personen im Haushalt', art: 'zahl', kartenBreite: 2, gruppe: 'Miete' },
    { name: 'anpassung', titel: 'Staffel / Index / letzte Erhöhung', art: 'text', kartenBreite: 4, gruppe: 'Miete' },
    { name: 'kaution', titel: 'Kaution in € (höchstens drei Nettokaltmieten, § 551 BGB)', art: 'zahl', kartenBreite: 3, gruppe: 'Kaution & Zahlung' },
    { name: 'kaution_konto', titel: 'Kaution angelegt bei (getrennt vom Vermögen, § 551 Abs. 3 BGB)', art: 'text', kartenBreite: 3, gruppe: 'Kaution & Zahlung' },
    { name: 'zahlart', titel: 'Miete per', art: 'auswahl', kartenBreite: 3, gruppe: 'Kaution & Zahlung', optionen: [{ wert: 'ueberweisung', titel: 'Überweisung' }, { wert: 'lastschrift', titel: 'SEPA-Lastschrift' }] },
    { name: 'iban', titel: 'IBAN der Mieter:in', art: 'text', kartenBreite: 3, gruppe: 'Kaution & Zahlung' },
    { name: 'notiz', titel: 'Notiz', art: 'langtext', gruppe: 'Notiz' },
  ],
};

export const nkabrechnung: ObjektModell = {
  name: 'nkabrechnung', titel: 'Betriebskostenabrechnung', titelMehrzahl: 'Betriebskostenabrechnungen', anzeigeFeld: 'jahr', sortierFeld: 'jahr',
  projektFeld: 'projekt',
  rechte: { lesen: LESEN, schreiben: SCHREIBEN, loeschen: SCHREIBEN },
  felder: [
    { name: 'projekt', titel: 'Gemeinschaft / Objekt', art: 'verweis', ziel: 'projekt', pflicht: true },
    { name: 'mietvertrag', titel: 'Mietvertrag', art: 'verweis', ziel: 'mietvertrag', pflicht: true, inListe: true, breite: 220, gruppe: 'Abrechnung' },
    { name: 'jahr', titel: 'Abrechnungsjahr', art: 'text', inListe: true, breite: 80, kartenBreite: 2, gruppe: 'Abrechnung' },
    { name: 'zeitraum', titel: 'Mietzeit im Jahr', art: 'text', inListe: true, breite: 180, kartenBreite: 4, gruppe: 'Abrechnung' },
    { name: 'kosten', titel: 'Umlegbare Kosten in €', art: 'zahl', inListe: true, breite: 110, kartenBreite: 2, gruppe: 'Abrechnung' },
    { name: 'vorauszahlung', titel: 'Vorauszahlungen in €', art: 'zahl', inListe: true, breite: 110, kartenBreite: 2, gruppe: 'Abrechnung' },
    { name: 'ergebnis', titel: 'Nachzahlung (+) / Guthaben (−) in €', art: 'zahl', inListe: true, breite: 120, kartenBreite: 2, gruppe: 'Abrechnung' },
    { name: 'frist', titel: 'Muss zugehen bis (§ 556 Abs. 3 BGB)', art: 'datum', inListe: true, breite: 110, kartenBreite: 3, gruppe: 'Abrechnung' },
    { name: 'versandt', titel: 'versandt am', art: 'datum', inListe: true, breite: 105, kartenBreite: 3, gruppe: 'Abrechnung' },
    { name: 'zeilen', titel: 'Aufstellung', art: 'langtext', verborgen: true },
  ],
};

export const DRUCKQUELLEN: Record<string, Druckquelle> = {
  'miete.nk': {
    braucht: [],
    tabellen: (_hole, e) => {
      let zeilen: { name: string; schluessel: string; einheit: number; anteil: number }[] = [];
      try { zeilen = JSON.parse(String(e.werte.zeilen || '[]')); } catch { zeilen = []; }
      const erg = Number(e.werte.ergebnis ?? 0);
      return [{ spalten: [{ titel: 'Betriebskostenart' }, { titel: 'Verteilt nach' }, { titel: 'Kosten der Wohnung', rechts: true }, { titel: 'Ihr Anteil (Mietzeit)', rechts: true }], zeilen: [
        ...zeilen.map((z) => ({ zellen: [z.name, z.schluessel, geld(z.einheit), geld(z.anteil)] })),
        { zellen: ['Summe Ihrer Betriebskosten', '', '', geld(e.werte.kosten)], art: 'summe' as const },
        { zellen: ['abzüglich Ihrer Vorauszahlungen', '', '', geld(-Number(e.werte.vorauszahlung ?? 0))] },
        { zellen: [erg >= 0 ? 'Nachzahlung' : 'Guthaben', '', '', geld(Math.abs(erg))], art: 'summe' as const },
      ] }];
    },
  },
};

export const miete: Beipackzettel = {
  id: 'miete',
  handy: 'lesen',
  zeichen: 'haus',
  farbe: '#5c940d',
  name: 'Mietverwaltung',
  version: '0.1.0',
  beschreibung: 'Mietverträge, Mietkonten und Betriebskostenabrechnung nach BetrKV – für Mietobjekte und Sondereigentumsverwaltung.',
  braucht: ['abrechnung'],
  objekte: [mietvertrag, nkabrechnung],
  ausdrucke: [{
    id: 'miete.nk', titel: 'Betriebskostenabrechnung', objekt: 'nkabrechnung', dateiname: 'Betriebskostenabrechnung {jahr} {mietvertrag}', fuss: '{buero} · Betriebskostenabrechnung {jahr}', rolle: 'abrechnung',
    bloecke: [
      { id: 'kopf', art: 'briefkopf' },
      { id: 'titel', art: 'titel', text: 'Betriebskostenabrechnung {jahr}', unter: '{projekt.name}' },
      { id: 'daten', art: 'felder', felder: ['mietvertrag', 'zeitraum'] },
      { id: 'aufstellung', art: 'berechnet', quelle: 'miete.nk', titel: 'Aufstellung' },
      { id: 'hinweis', art: 'absatz', text: 'Die Kosten sind nach § 556 BGB in Verbindung mit der Betriebskostenverordnung umgelegt, für die Zeit Ihres Mietverhältnisses im Abrechnungsjahr. Die Belege können Sie nach Absprache bei uns einsehen. Eine Nachzahlung ist innerhalb von 30 Tagen nach Zugang fällig; ein Guthaben erstatten wir auf Ihr Konto.' },
    ],
  }],
  ansichten: [
    { id: 'vertraege', titel: 'Mietverträge', abschnitt: 'Miete', zeichen: 'vertrag', objekt: 'mietvertrag', brauchtProjekt: true,
      hilfe: 'Die Mietverträge der Einheiten – bei Mietverwaltung des ganzen Objekts oder bei Sondereigentumsverwaltung einzelner Wohnungen. In der Karte steht das Mietkonto; „Betriebskostenabrechnung“ rechnet die umlegbaren Kosten (Kostenarten mit Haken „auf Mieter:innen umlegbar“) anteilig nach Mietzeit.' },
    { id: 'mietkonten', titel: 'Mietkonten', abschnitt: 'Miete', zeichen: 'kosten', brauchtProjekt: true,
      hilfe: 'Je Mietvertrag: Soll aus der Monatsmiete (Kaltmiete und Vorauszahlungen), gezahlte Miete (Buchungen der Art „Miete“) und der Saldo – ein Rückstand rot.' },
    { id: 'nk', titel: 'Betriebskostenabrechnungen', abschnitt: 'Miete', zeichen: 'bericht', objekt: 'nkabrechnung', brauchtProjekt: true },
  ],
};
