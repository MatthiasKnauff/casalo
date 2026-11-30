// Modul Objektbetreuung: Vorgänge (Anliegen, Schäden, Notfälle – auch vom KI-Telefon), Aufträge an Dienstleister,
// Wartungs- und Prüfplan mit Fälligkeit (Verkehrssicherung) und die Versicherungen der Gemeinschaft.
import type { Beipackzettel } from '../../kern/modul';
import type { ObjektModell } from '../../kern/modell';

const LESEN = ['leitung', 'buchhaltung', 'sachbearbeitung', 'hausmeister'];
const SCHREIBEN = ['leitung', 'sachbearbeitung', 'hausmeister'];

export const vorgang: ObjektModell = {
  name: 'vorgang', titel: 'Vorgang', titelMehrzahl: 'Vorgänge', anzeigeFeld: 'titel', sortierFeld: 'eingang',
  projektFeld: 'projekt',
  rechte: { lesen: LESEN, schreiben: SCHREIBEN, loeschen: ['leitung', 'sachbearbeitung'] },
  eingeklappt: ['Schaden'],
  felder: [
    { name: 'projekt', titel: 'Gemeinschaft', art: 'verweis', ziel: 'projekt', pflicht: true },
    { name: 'titel', titel: 'Worum geht es?', art: 'text', pflicht: true, inListe: true, breite: 260, gruppe: 'Vorgang' },
    { name: 'art', titel: 'Art', art: 'auswahl', inListe: true, breite: 120, kartenBreite: 2, gruppe: 'Vorgang', optionen: [
      { wert: 'anliegen', titel: 'Anliegen' }, { wert: 'schaden', titel: 'Schaden' }, { wert: 'notfall', titel: 'Notfall' }, { wert: 'rueckruf', titel: 'Rückruf' }, { wert: 'beschwerde', titel: 'Beschwerde' }] },
    { name: 'stand', titel: 'Stand', art: 'auswahl', inListe: true, breite: 110, kartenBreite: 2, gruppe: 'Vorgang', optionen: [
      { wert: 'neu', titel: 'neu' }, { wert: 'in_arbeit', titel: 'in Arbeit' }, { wert: 'wartet', titel: 'wartet' }, { wert: 'erledigt', titel: 'erledigt' }] },
    { name: 'dringend', titel: 'Dringend', art: 'ja_nein', inListe: true, breite: 70, kartenBreite: 2, gruppe: 'Vorgang' },
    { name: 'eingang', titel: 'Eingegangen am', art: 'datum', inListe: true, breite: 105, kartenBreite: 2, gruppe: 'Vorgang' },
    { name: 'quelle', titel: 'Über', art: 'auswahl', inListe: true, breite: 90, kartenBreite: 2, gruppe: 'Vorgang', optionen: [
      { wert: 'telefon', titel: 'Telefon' }, { wert: 'ki_telefon', titel: 'KI-Telefon' }, { wert: 'mail', titel: 'E-Mail' }, { wert: 'portal', titel: 'Portal' }, { wert: 'begehung', titel: 'Begehung' }] },
    { name: 'faellig', titel: 'Erledigen bis', art: 'datum', inListe: true, breite: 105, kartenBreite: 2, gruppe: 'Vorgang' },
    { name: 'einheit', titel: 'Einheit (leer = Gemeinschaftseigentum)', art: 'verweis', ziel: 'einheit', inListe: true, breite: 90, kartenBreite: 3, gruppe: 'Vorgang' },
    { name: 'melder', titel: 'Gemeldet von', art: 'verweis', ziel: 'kontakt', inListe: true, breite: 180, kartenBreite: 3, gruppe: 'Vorgang' },
    { name: 'rueckruf', titel: 'Rückrufnummer', art: 'telefon', kartenBreite: 3, gruppe: 'Vorgang' },
    { name: 'zustaendig', titel: 'Zuständig', art: 'verweis', ziel: 'benutzer', inListe: true, breite: 150, kartenBreite: 3, gruppe: 'Vorgang' },
    { name: 'beschreibung', titel: 'Beschreibung', art: 'langtext', gruppe: 'Vorgang' },
    { name: 'verlauf', titel: 'Verlauf / Notizen', art: 'langtext', gruppe: 'Vorgang' },
    { name: 'police', titel: 'Versicherung', art: 'verweis', ziel: 'police', kartenBreite: 3, gruppe: 'Schaden', wenn: { art: ['schaden', 'notfall'] } },
    { name: 'schadennr', titel: 'Schaden-Nr. der Versicherung', art: 'text', kartenBreite: 3, gruppe: 'Schaden', wenn: { art: ['schaden', 'notfall'] } },
    { name: 'gemeldet_am', titel: 'der Versicherung gemeldet am', art: 'datum', kartenBreite: 3, gruppe: 'Schaden', wenn: { art: ['schaden', 'notfall'] } },
    { name: 'regulierung', titel: 'erstattet in €', art: 'zahl', kartenBreite: 3, gruppe: 'Schaden', wenn: { art: ['schaden', 'notfall'] } },
    { name: 'anruf', titel: 'Anruf', art: 'verweis', ziel: 'anruf', verborgen: true },
  ],
};

export const auftrag: ObjektModell = {
  name: 'auftrag', titel: 'Auftrag', titelMehrzahl: 'Aufträge', anzeigeFeld: 'titel', sortierFeld: 'erteilt',
  projektFeld: 'projekt',
  rechte: { lesen: ['leitung', 'buchhaltung', 'sachbearbeitung', 'hausmeister'], schreiben: ['leitung', 'sachbearbeitung', 'buchhaltung'], loeschen: ['leitung', 'sachbearbeitung'] },
  felder: [
    { name: 'projekt', titel: 'Gemeinschaft', art: 'verweis', ziel: 'projekt', pflicht: true },
    { name: 'titel', titel: 'Leistung', art: 'text', pflicht: true, inListe: true, breite: 240, gruppe: 'Auftrag' },
    { name: 'firma', titel: 'Dienstleister', art: 'verweis', ziel: 'kontakt', pflicht: true, inListe: true, breite: 200, kartenBreite: 3, gruppe: 'Auftrag', neuAnlegen: { art: 'firma' } },
    { name: 'stand', titel: 'Stand', art: 'auswahl', inListe: true, breite: 120, kartenBreite: 3, gruppe: 'Auftrag', optionen: [
      { wert: 'angefragt', titel: 'Angebot angefragt' }, { wert: 'erteilt', titel: 'erteilt' }, { wert: 'erledigt', titel: 'ausgeführt' }, { wert: 'abgerechnet', titel: 'abgerechnet' }, { wert: 'storniert', titel: 'storniert' }] },
    { name: 'erteilt', titel: 'erteilt am', art: 'datum', inListe: true, breite: 105, kartenBreite: 2, gruppe: 'Auftrag' },
    { name: 'termin', titel: 'Ausführung bis', art: 'datum', inListe: true, breite: 105, kartenBreite: 2, gruppe: 'Auftrag' },
    { name: 'betrag', titel: 'Auftragssumme brutto in €', art: 'zahl', inListe: true, breite: 120, kartenBreite: 2, gruppe: 'Auftrag' },
    { name: 'kostenart', titel: 'Kostenart', art: 'verweis', ziel: 'kostenart', kartenBreite: 3, gruppe: 'Auftrag' },
    { name: 'vorgang', titel: 'zum Vorgang', art: 'verweis', ziel: 'vorgang', kartenBreite: 3, gruppe: 'Auftrag' },
    { name: 'beschluss', titel: 'Grundlage (Beschluss)', art: 'verweis', ziel: 'beschluss', kartenBreite: 3, gruppe: 'Auftrag' },
    { name: 'aus_ruecklage', titel: 'aus der Erhaltungsrücklage', art: 'ja_nein', kartenBreite: 3, gruppe: 'Auftrag' },
    { name: 'beschreibung', titel: 'Leistungsbeschreibung', art: 'langtext', gruppe: 'Auftrag' },
    { name: 'rechnung', titel: 'Rechnung (Betrag in €)', art: 'zahl', inListe: true, breite: 110, kartenBreite: 3, gruppe: 'Rechnung' },
    { name: 'arbeitskosten', titel: 'davon Arbeitskosten (§ 35a) in €', art: 'zahl', kartenBreite: 3, gruppe: 'Rechnung' },
    { name: 'rechnung_nr', titel: 'Rechnungs-Nr.', art: 'text', kartenBreite: 3, gruppe: 'Rechnung' },
    { name: 'rechnung_datum', titel: 'Rechnungsdatum', art: 'datum', kartenBreite: 3, gruppe: 'Rechnung' },
    { name: 'freigegeben', titel: 'sachlich geprüft und zur Zahlung freigegeben', art: 'ja_nein', inListe: true, breite: 80, gruppe: 'Rechnung' },
  ],
};

export const WARTUNG_VORLAGEN = [
  { titel: 'Rauchwarnmelder prüfen', intervall: 12, pflicht: true, grundlage: 'Landesbauordnung, DIN 14676', stichwort: 'rauchwarnmelder' },
  { titel: 'Aufzug: Hauptprüfung (ZÜS)', intervall: 24, pflicht: true, grundlage: 'BetrSichV § 16 – mit Zwischenprüfung nach 12 Monaten', stichwort: 'aufzug' },
  { titel: 'Aufzug: Zwischenprüfung (ZÜS)', intervall: 24, pflicht: true, grundlage: 'BetrSichV § 16', stichwort: 'aufzug' },
  { titel: 'Trinkwasser: Legionellenprüfung', intervall: 36, pflicht: true, grundlage: 'TrinkwV § 31 (Großanlage, Duschen)', stichwort: 'trinkwasser' },
  { titel: 'Heizungsanlage warten', intervall: 12, pflicht: false, grundlage: 'Herstellervorgaben, GEG', stichwort: 'heizung' },
  { titel: 'Feuerstättenschau / Messung', intervall: 12, pflicht: true, grundlage: 'Feuerstättenbescheid (SchfHwG)', stichwort: 'schornstein' },
  { titel: 'Feuerlöscher prüfen', intervall: 24, pflicht: true, grundlage: 'ASR A2.2 / DIN 14406-4', stichwort: 'feuerlöscher' },
  { titel: 'Brandschutztüren / RWA prüfen', intervall: 12, pflicht: true, grundlage: 'Bauordnung, Herstellervorgaben', stichwort: 'brandschutz' },
  { titel: 'Elektroanlage Gemeinschaftseigentum prüfen', intervall: 48, pflicht: false, grundlage: 'DGUV V3 / VDE 0105-100 (Empfehlung)', stichwort: 'elektro' },
  { titel: 'Blitzschutz prüfen', intervall: 48, pflicht: false, grundlage: 'DIN EN 62305-3', stichwort: 'blitzschutz' },
  { titel: 'Spielplatz-Sichtkontrolle und Hauptinspektion', intervall: 12, pflicht: true, grundlage: 'DIN EN 1176-7 (Verkehrssicherung)', stichwort: 'spielplatz' },
  { titel: 'Baumkontrolle', intervall: 12, pflicht: true, grundlage: 'Verkehrssicherungspflicht (FLL-Baumkontrollrichtlinie)', stichwort: 'baum' },
  { titel: 'Dachrinnen und Dach begehen', intervall: 12, pflicht: false, grundlage: 'Instandhaltung', stichwort: 'dach' },
  { titel: 'Dichtheit Grundstücksentwässerung', intervall: 240, pflicht: false, grundlage: 'Landesrecht/Satzung (z. B. NRW: SüwVO Abw)', stichwort: 'kanal' },
];

export const wartung: ObjektModell = {
  name: 'wartung', titel: 'Wartung / Prüfung', titelMehrzahl: 'Wartung & Prüfungen', anzeigeFeld: 'titel', sortierFeld: 'naechste',
  projektFeld: 'projekt',
  rechte: { lesen: LESEN, schreiben: SCHREIBEN, loeschen: ['leitung', 'sachbearbeitung'] },
  felder: [
    { name: 'projekt', titel: 'Gemeinschaft', art: 'verweis', ziel: 'projekt', pflicht: true },
    { name: 'titel', titel: 'Was', art: 'text', pflicht: true, inListe: true, breite: 260, gruppe: 'Wartung' },
    { name: 'pflicht', titel: 'gesetzliche Pflicht / Verkehrssicherung', art: 'ja_nein', inListe: true, breite: 70, kartenBreite: 3, gruppe: 'Wartung' },
    { name: 'intervall', titel: 'alle … Monate', art: 'zahl', inListe: true, breite: 80, kartenBreite: 3, gruppe: 'Wartung' },
    { name: 'letzte', titel: 'zuletzt am', art: 'datum', inListe: true, breite: 105, kartenBreite: 3, gruppe: 'Wartung' },
    { name: 'naechste', titel: 'nächste fällig', art: 'datum', inListe: true, breite: 105, kartenBreite: 3, gruppe: 'Wartung' },
    { name: 'firma', titel: 'Dienstleister', art: 'verweis', ziel: 'kontakt', inListe: true, breite: 180, kartenBreite: 3, gruppe: 'Wartung', neuAnlegen: { art: 'firma' } },
    { name: 'vertrag_bis', titel: 'Wartungsvertrag bis', art: 'datum', kartenBreite: 3, gruppe: 'Wartung' },
    { name: 'kosten', titel: 'Kosten im Jahr in €', art: 'zahl', kartenBreite: 3, gruppe: 'Wartung' },
    { name: 'kostenart', titel: 'Kostenart', art: 'verweis', ziel: 'kostenart', kartenBreite: 3, gruppe: 'Wartung' },
    { name: 'grundlage', titel: 'Grundlage', art: 'text', gruppe: 'Wartung' },
    { name: 'befund', titel: 'Letzter Befund', art: 'langtext', gruppe: 'Wartung' },
  ],
};

export const police: ObjektModell = {
  name: 'police', titel: 'Versicherung', titelMehrzahl: 'Versicherungen', anzeigeFeld: 'art', nameMit: ['nummer'], sortierFeld: 'ablauf',
  projektFeld: 'projekt',
  rechte: { lesen: ['leitung', 'buchhaltung', 'sachbearbeitung'], schreiben: ['leitung', 'sachbearbeitung'], loeschen: ['leitung'] },
  felder: [
    { name: 'projekt', titel: 'Gemeinschaft', art: 'verweis', ziel: 'projekt', pflicht: true },
    { name: 'art', titel: 'Versicherung', art: 'auswahl', pflicht: true, inListe: true, breite: 220, kartenBreite: 3, gruppe: 'Versicherung', eigeneWerte: true, optionen: [
      { wert: 'gebaeude', titel: 'Wohngebäude (Feuer, Leitungswasser, Sturm/Hagel)' }, { wert: 'elementar', titel: 'Elementarschäden' },
      { wert: 'haftpflicht', titel: 'Haus- und Grundbesitzerhaftpflicht' }, { wert: 'glas', titel: 'Glasversicherung' }, { wert: 'gewaesser', titel: 'Gewässerschaden (Öltank)' },
      { wert: 'vermoegen', titel: 'Vermögensschaden Verwaltungsbeirat' }] },
    { name: 'versicherer', titel: 'Versicherer', art: 'verweis', ziel: 'kontakt', inListe: true, breite: 200, kartenBreite: 3, gruppe: 'Versicherung' },
    { name: 'nummer', titel: 'Versicherungsschein-Nr.', art: 'text', inListe: true, breite: 150, kartenBreite: 3, gruppe: 'Versicherung' },
    { name: 'beitrag', titel: 'Jahresbeitrag in €', art: 'zahl', inListe: true, breite: 110, kartenBreite: 3, gruppe: 'Versicherung' },
    { name: 'selbstbehalt', titel: 'Selbstbehalt in €', art: 'zahl', kartenBreite: 3, gruppe: 'Versicherung' },
    { name: 'ablauf', titel: 'Hauptfälligkeit / Ablauf', art: 'datum', inListe: true, breite: 110, kartenBreite: 3, gruppe: 'Versicherung' },
    { name: 'summe', titel: 'Versicherungssumme / Wert 1914', art: 'text', kartenBreite: 3, gruppe: 'Versicherung' },
    { name: 'notiz', titel: 'Notiz (Makler, Besonderheiten)', art: 'langtext', gruppe: 'Versicherung' },
  ],
};

export const betreuung: Beipackzettel = {
  id: 'betreuung',
  handy: 'voll',
  zeichen: 'aufgabe',
  farbe: '#f08c00',
  name: 'Objektbetreuung',
  version: '0.1.0',
  beschreibung: 'Vorgänge und Schäden, Aufträge an Dienstleister, Wartungs- und Prüfplan, Versicherungen.',
  braucht: ['stammdaten'],
  objekte: [vorgang, auftrag, wartung, police],
  ansichten: [
    { id: 'vorgaenge', titel: 'Vorgänge', abschnitt: 'Objektbetreuung', zeichen: 'aufgabe', objekt: 'vorgang', brauchtProjekt: true,
      linksFilter: [{ feld: 'stand', titel: 'Stand', alle: 'Alle' }, { feld: 'art', titel: 'Art' }, { feld: 'zustaendig', titel: 'Zuständig' }],
      hilfe: 'Alles, was gemeldet wird: Anliegen, Schäden, Notfälle, Rückrufbitten – auch, was das KI-Telefon aufnimmt. In der Karte „Auftrag erteilen“ für den passenden Dienstleister; bei Schäden Versicherung und Schaden-Nr. eintragen.' },
    { id: 'auftraege', titel: 'Aufträge', abschnitt: 'Objektbetreuung', zeichen: 'vertrag', objekt: 'auftrag', brauchtProjekt: true,
      linksFilter: [{ feld: 'stand', titel: 'Stand', alle: 'Alle' }, { feld: 'firma', titel: 'Dienstleister' }],
      hilfe: 'Aufträge an Dienstleister mit Summe, Termin und Grundlage (Beschluss). Kommt die Rechnung, Betrag und Arbeitskosten eintragen und freigeben – „Rechnung buchen“ legt die Kostenbuchung an (vom Rücklagenkonto, wenn der Auftrag aus der Rücklage bezahlt wird).' },
    { id: 'wartung', titel: 'Wartung & Prüfungen', abschnitt: 'Objektbetreuung', zeichen: 'kalender', objekt: 'wartung', brauchtProjekt: true,
      linksFilter: [{ feld: 'pflicht', titel: 'Pflicht' }, { feld: 'firma', titel: 'Dienstleister' }],
      hilfe: 'Der Wartungs- und Prüfplan der Gemeinschaft. „Übliche Prüfungen anlegen“ legt die typischen Pflichten an (Rauchwarnmelder, Aufzug, Legionellen, Feuerlöscher, Spielplatz, Bäume …). „Erledigt“ in der Karte setzt das Datum und rechnet die nächste Fälligkeit; zwei Wochen vorher erinnert Casalo die Objektbetreuung.' },
    { id: 'versicherungen', titel: 'Versicherungen', abschnitt: 'Objektbetreuung', zeichen: 'pruefung', objekt: 'police', brauchtProjekt: true },
  ],
};
