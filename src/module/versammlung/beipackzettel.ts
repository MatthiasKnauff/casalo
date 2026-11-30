// Modul Versammlung: Eigentümerversammlung (Einladung mit Tagesordnung und Frist, Anwesenheit und Vollmachten, Abstimmung nach
// dem Stimmprinzip der Gemeinschaft, Protokoll), Beschluss-Sammlung nach § 24 Abs. 7 WEG mit fortlaufender Nummer (vergibt der
// Server) und Umlaufbeschlüsse nach § 23 Abs. 3 WEG (Textform).
import type { Beipackzettel } from '../../kern/modul';
import type { ObjektModell } from '../../kern/modell';
import { MEHRHEITEN } from './rechnen';

const LESEN = ['leitung', 'buchhaltung', 'sachbearbeitung', 'gast'];
const SCHREIBEN = ['leitung', 'sachbearbeitung'];

export const versammlung: ObjektModell = {
  name: 'versammlung', titel: 'Versammlung', titelMehrzahl: 'Versammlungen', anzeigeFeld: 'titel', ersatzName: ['datum'], sortierFeld: 'datum',
  projektFeld: 'projekt',
  rechte: { lesen: LESEN, schreiben: SCHREIBEN, loeschen: ['leitung'] },
  eingeklappt: ['Protokoll'],
  felder: [
    { name: 'projekt', titel: 'Gemeinschaft', art: 'verweis', ziel: 'projekt', pflicht: true },
    { name: 'titel', titel: 'Bezeichnung', art: 'text', pflicht: true, inListe: true, breite: 240, gruppe: 'Versammlung' },
    { name: 'art', titel: 'Art', art: 'auswahl', inListe: true, breite: 150, kartenBreite: 3, gruppe: 'Versammlung', optionen: [
      { wert: 'ordentlich', titel: 'ordentliche Versammlung' }, { wert: 'ausserordentlich', titel: 'außerordentliche Versammlung' }, { wert: 'wiederholung', titel: 'Wiederholungsversammlung' }] },
    { name: 'datum', titel: 'Datum', art: 'datum', pflicht: true, inListe: true, breite: 105, kartenBreite: 3, gruppe: 'Versammlung' },
    { name: 'uhrzeit', titel: 'Beginn (Uhrzeit)', art: 'text', inListe: true, breite: 80, kartenBreite: 2, gruppe: 'Versammlung' },
    { name: 'ort', titel: 'Ort', art: 'text', inListe: true, breite: 200, kartenBreite: 4, gruppe: 'Versammlung' },
    { name: 'online', titel: 'Online-Teilnahme möglich (§ 23 Abs. 1a WEG)', art: 'ja_nein', kartenBreite: 3, gruppe: 'Versammlung' },
    { name: 'link', titel: 'Zugang zur Online-Teilnahme', art: 'text', kartenBreite: 3, gruppe: 'Versammlung' },
    { name: 'einladung_am', titel: 'Einladung versandt am', art: 'datum', inListe: true, breite: 110, kartenBreite: 3, gruppe: 'Versammlung' },
    { name: 'stand', titel: 'Stand', art: 'auswahl', inListe: true, breite: 120, kartenBreite: 3, gruppe: 'Versammlung', optionen: [
      { wert: 'geplant', titel: 'in Vorbereitung' }, { wert: 'eingeladen', titel: 'eingeladen' }, { wert: 'durchgefuehrt', titel: 'durchgeführt' }, { wert: 'protokolliert', titel: 'Protokoll versandt' }] },
    { name: 'leitung', titel: 'Versammlungsleitung', art: 'text', kartenBreite: 3, gruppe: 'Protokoll' },
    { name: 'protokollfuehrung', titel: 'Protokollführung', art: 'text', kartenBreite: 3, gruppe: 'Protokoll' },
    { name: 'anwesend', titel: 'Anwesend / vertreten (Einheiten, Vollmachten)', art: 'langtext', gruppe: 'Protokoll' },
    { name: 'mea_anwesend', titel: 'vertretene Miteigentumsanteile', art: 'zahl', kartenBreite: 3, gruppe: 'Protokoll' },
    { name: 'ende', titel: 'Ende (Uhrzeit)', art: 'text', kartenBreite: 3, gruppe: 'Protokoll' },
    { name: 'protokoll', titel: 'Weitere Notizen zum Protokoll', art: 'langtext', gruppe: 'Protokoll' },
    { name: 'unterschrift', titel: 'Unterschrieben von (Leitung, ein:e Eigentümer:in, Beirat – § 24 Abs. 6 WEG)', art: 'text', gruppe: 'Protokoll' },
  ],
};

export const top: ObjektModell = {
  name: 'top', titel: 'Tagesordnungspunkt', titelMehrzahl: 'Tagesordnung', anzeigeFeld: 'titel', nameMit: ['nr'], sortierFeld: 'nr',
  projektFeld: 'projekt',
  rechte: { lesen: LESEN, schreiben: SCHREIBEN, loeschen: SCHREIBEN },
  felder: [
    { name: 'projekt', titel: 'Gemeinschaft', art: 'verweis', ziel: 'projekt', pflicht: true },
    { name: 'versammlung', titel: 'Versammlung', art: 'verweis', ziel: 'versammlung', pflicht: true, inListe: true, breite: 200, gruppe: 'TOP' },
    { name: 'nr', titel: 'TOP', art: 'zahl', inListe: true, breite: 60, kartenBreite: 2, gruppe: 'TOP' },
    { name: 'titel', titel: 'Gegenstand', art: 'text', pflicht: true, inListe: true, breite: 260, kartenBreite: 4, gruppe: 'TOP' },
    { name: 'antrag', titel: 'Beschlussvorschlag (Wortlaut)', art: 'langtext', gruppe: 'TOP' },
    { name: 'mehrheit', titel: 'nötige Mehrheit', art: 'auswahl', inListe: true, breite: 150, kartenBreite: 6, gruppe: 'TOP', optionen: MEHRHEITEN },
    { name: 'erlaeuterung', titel: 'Erläuterung für die Einladung', art: 'langtext', gruppe: 'TOP' },
    { name: 'ja', titel: 'Ja', art: 'zahl', inListe: true, breite: 60, kartenBreite: 2, gruppe: 'Abstimmung' },
    { name: 'nein', titel: 'Nein', art: 'zahl', inListe: true, breite: 60, kartenBreite: 2, gruppe: 'Abstimmung' },
    { name: 'enthaltung', titel: 'Enthaltung', art: 'zahl', inListe: true, breite: 60, kartenBreite: 2, gruppe: 'Abstimmung' },
    { name: 'ja_mea', titel: 'Ja-Stimmen in MEA (für ⅔-Beschlüsse)', art: 'zahl', kartenBreite: 3, gruppe: 'Abstimmung' },
    { name: 'ergebnis', titel: 'Ergebnis (verkündet)', art: 'auswahl', inListe: true, breite: 120, kartenBreite: 3, gruppe: 'Abstimmung', optionen: [
      { wert: 'angenommen', titel: 'angenommen' }, { wert: 'abgelehnt', titel: 'abgelehnt' }, { wert: 'vertagt', titel: 'vertagt' }, { wert: 'info', titel: 'nur Information' }] },
    { name: 'verlauf', titel: 'Aussprache / Notizen', art: 'langtext', gruppe: 'Abstimmung' },
  ],
};

export const beschluss: ObjektModell = {
  name: 'beschluss', titel: 'Beschluss', titelMehrzahl: 'Beschluss-Sammlung', anzeigeFeld: 'gegenstand', nameMit: ['nr'], sortierFeld: 'nr',
  projektFeld: 'projekt',
  rechte: { lesen: LESEN, schreiben: SCHREIBEN, loeschen: [] },   // die Beschluss-Sammlung wird nur ergänzt (Vermerke), nie gelöscht
  felder: [
    { name: 'projekt', titel: 'Gemeinschaft', art: 'verweis', ziel: 'projekt', pflicht: true },
    { name: 'nr', titel: 'Nr.', art: 'zahl', inListe: true, breite: 60, kartenBreite: 2, gruppe: 'Beschluss' },   // vergibt der Server fortlaufend je Gemeinschaft
    { name: 'datum', titel: 'Datum der Verkündung', art: 'datum', pflicht: true, inListe: true, breite: 110, kartenBreite: 2, gruppe: 'Beschluss' },
    { name: 'art', titel: 'Art', art: 'auswahl', inListe: true, breite: 130, kartenBreite: 2, gruppe: 'Beschluss', optionen: [
      { wert: 'versammlung', titel: 'Versammlung' }, { wert: 'umlauf', titel: 'Umlaufbeschluss' }, { wert: 'urteil', titel: 'gerichtliche Entscheidung' }] },
    { name: 'ort', titel: 'Ort / Versammlung', art: 'text', inListe: true, breite: 180, gruppe: 'Beschluss' },
    { name: 'gegenstand', titel: 'Gegenstand', art: 'text', pflicht: true, inListe: true, breite: 240, gruppe: 'Beschluss' },
    { name: 'wortlaut', titel: 'Wortlaut', art: 'langtext', pflicht: true, gruppe: 'Beschluss' },
    { name: 'ergebnis', titel: 'Ergebnis', art: 'auswahl', inListe: true, breite: 110, kartenBreite: 3, gruppe: 'Beschluss', optionen: [
      { wert: 'angenommen', titel: 'angenommen' }, { wert: 'abgelehnt', titel: 'abgelehnt' }] },
    { name: 'stimmen', titel: 'Stimmen (ja / nein / Enthaltung)', art: 'text', kartenBreite: 3, gruppe: 'Beschluss' },
    { name: 'vermerk', titel: 'Vermerke (Anfechtung, Aufhebung, Urteil – mit Datum)', art: 'langtext', inListe: true, breite: 200, gruppe: 'Beschluss' },
    { name: 'eingetragen', titel: 'eingetragen am', art: 'datum', spalte: true, kartenBreite: 3, gruppe: 'Beschluss' },
    { name: 'top', titel: 'aus TOP', art: 'verweis', ziel: 'top', verborgen: true },
    { name: 'umlauf', titel: 'aus Umlaufbeschluss', art: 'verweis', ziel: 'umlauf', verborgen: true },
  ],
};

export const umlauf: ObjektModell = {
  name: 'umlauf', titel: 'Umlaufbeschluss', titelMehrzahl: 'Umlaufbeschlüsse', anzeigeFeld: 'gegenstand', sortierFeld: 'frist',
  projektFeld: 'projekt',
  rechte: { lesen: LESEN, schreiben: SCHREIBEN, loeschen: SCHREIBEN },
  felder: [
    { name: 'projekt', titel: 'Gemeinschaft', art: 'verweis', ziel: 'projekt', pflicht: true },
    { name: 'gegenstand', titel: 'Gegenstand', art: 'text', pflicht: true, inListe: true, breite: 240, gruppe: 'Umlauf' },
    { name: 'antrag', titel: 'Beschlussvorschlag (Wortlaut)', art: 'langtext', pflicht: true, gruppe: 'Umlauf' },
    { name: 'mehrheit', titel: 'nötige Mehrheit', art: 'auswahl', kartenBreite: 6, gruppe: 'Umlauf', optionen: [
      { wert: 'allstimmig', titel: 'Zustimmung aller Eigentümer:innen (§ 23 Abs. 3 Satz 1 WEG)' }, { wert: 'einfach', titel: 'einfache Mehrheit – nur nach Beschluss für diesen Gegenstand (§ 23 Abs. 3 Satz 2 WEG)' }] },
    { name: 'versandt', titel: 'versandt am', art: 'datum', inListe: true, breite: 105, kartenBreite: 3, gruppe: 'Umlauf' },
    { name: 'frist', titel: 'Stimmen bis', art: 'datum', inListe: true, breite: 105, kartenBreite: 3, gruppe: 'Umlauf' },
    { name: 'stand', titel: 'Stand', art: 'auswahl', inListe: true, breite: 120, kartenBreite: 3, gruppe: 'Umlauf', optionen: [
      { wert: 'entwurf', titel: 'Entwurf' }, { wert: 'laeuft', titel: 'läuft' }, { wert: 'zustande', titel: 'zustande gekommen' }, { wert: 'gescheitert', titel: 'nicht zustande' }] },
  ],
};

export const stimme: ObjektModell = {
  name: 'stimme', titel: 'Stimme', titelMehrzahl: 'Stimmen', anzeigeFeld: 'stimme', sortierFeld: 'datum',
  projektFeld: 'projekt',
  rechte: { lesen: LESEN, schreiben: SCHREIBEN, loeschen: SCHREIBEN },
  felder: [
    { name: 'projekt', titel: 'Gemeinschaft', art: 'verweis', ziel: 'projekt', pflicht: true },
    { name: 'umlauf', titel: 'Umlaufbeschluss', art: 'verweis', ziel: 'umlauf', pflicht: true },
    { name: 'kontakt', titel: 'Eigentümer:in', art: 'verweis', ziel: 'kontakt', pflicht: true, inListe: true, breite: 200, gruppe: 'Stimme' },
    { name: 'einheit', titel: 'für Einheit (beim Objekt- oder MEA-Prinzip)', art: 'verweis', ziel: 'einheit', gruppe: 'Stimme' },
    { name: 'stimme', titel: 'Stimme', art: 'auswahl', pflicht: true, inListe: true, breite: 110, gruppe: 'Stimme', optionen: [
      { wert: 'ja', titel: 'Ja' }, { wert: 'nein', titel: 'Nein' }, { wert: 'enthaltung', titel: 'Enthaltung' }] },
    { name: 'datum', titel: 'eingegangen am', art: 'datum', inListe: true, breite: 105, gruppe: 'Stimme' },
    { name: 'weg', titel: 'in Textform per', art: 'auswahl', inListe: true, breite: 100, gruppe: 'Stimme', optionen: [
      { wert: 'email', titel: 'E-Mail' }, { wert: 'brief', titel: 'Brief' }, { wert: 'portal', titel: 'Portal' }] },
  ],
};

export const versammlungModul: Beipackzettel = {
  id: 'versammlung',
  handy: 'lesen',
  zeichen: 'protokoll',
  farbe: '#ae3ec9',
  name: 'Versammlung',
  version: '0.1.0',
  beschreibung: 'Eigentümerversammlung mit Einladung, Abstimmung und Protokoll, Beschluss-Sammlung und Umlaufbeschlüsse.',
  braucht: ['stammdaten'],
  objekte: [versammlung, top, beschluss, umlauf, stimme],
  ausdrucke: [
    { id: 'versammlung.einladung', titel: 'Einladung', objekt: 'versammlung', dateiname: 'Einladung {titel} {datum}', fuss: '{buero} · Einladung {datum}', rolle: 'versammlung',
      bloecke: [
        { id: 'kopf', art: 'briefkopf' },
        { id: 'titel', art: 'titel', text: 'Einladung zur {titel}', unter: '{projekt.name}' },
        { id: 'wann', art: 'felder', felder: ['datum', 'uhrzeit', 'ort', 'link'] },
        { id: 'anrede', art: 'absatz', text: 'Sehr geehrte Eigentümerinnen und Eigentümer,\n\nhiermit laden wir Sie zur Eigentümerversammlung ein. Die Tagesordnung mit den Beschlussvorschlägen finden Sie unten. Wenn Sie nicht teilnehmen können, können Sie sich durch eine Vollmacht in Textform vertreten lassen. Jede ordnungsgemäß einberufene Versammlung ist beschlussfähig (§ 25 WEG).' },
        { id: 'to', art: 'liste', objekt: 'top', ueber: 'versammlung', titel: 'Tagesordnung', spalten: ['nr', 'titel', 'antrag'], spaltenTitel: { nr: 'TOP', titel: 'Gegenstand', antrag: 'Beschlussvorschlag' } },
        { id: 'gruss', art: 'absatz', text: 'Mit freundlichen Grüßen\n{buero}' },
      ] },
    { id: 'versammlung.protokoll', titel: 'Protokoll', objekt: 'versammlung', dateiname: 'Protokoll {titel} {datum}', fuss: '{buero} · Protokoll {datum}', rolle: 'versammlung',
      bloecke: [
        { id: 'kopf', art: 'formularkopf', text: 'Protokoll' },
        { id: 'titel', art: 'titel', text: '{titel}', unter: '{projekt.name}' },
        { id: 'daten', art: 'felder', felder: ['datum', 'uhrzeit', 'ende', 'ort', 'leitung', 'protokollfuehrung', 'mea_anwesend'] },
        { id: 'anwesend', art: 'text', feld: 'anwesend' },
        { id: 'to', art: 'liste', objekt: 'top', ueber: 'versammlung', titel: 'Beschlüsse', spalten: ['nr', 'titel', 'antrag', 'ja', 'nein', 'enthaltung', 'ergebnis'], spaltenTitel: { nr: 'TOP', antrag: 'Wortlaut' } },
        { id: 'notiz', art: 'text', feld: 'protokoll' },
        { id: 'unterschriften', art: 'unterschriften', parteien: ['Versammlungsleitung', 'Eigentümer:in', 'Verwaltungsbeirat'] },
      ] },
    { id: 'beschluss.sammlung', titel: 'Beschluss-Sammlung', objekt: 'beschluss', dateiname: 'Beschluss-Sammlung {datum}', fuss: '{buero} · Beschluss-Sammlung nach § 24 Abs. 7 WEG · Stand {datum}', verzeichnis: true, format: 'quer',
      bloecke: [
        { id: 'kopf', art: 'formularkopf', text: 'Beschluss-Sammlung' },
        { id: 'liste', art: 'verzeichnis', titel: '', spalten: ['nr', 'datum', 'ort', 'gegenstand', 'wortlaut', 'ergebnis', 'vermerk'] },
      ] },
    { id: 'umlauf.stimmzettel', titel: 'Stimmzettel', objekt: 'umlauf', dateiname: 'Umlaufbeschluss {gegenstand}', fuss: '{buero} · Umlaufbeschluss', rolle: 'versammlung',
      bloecke: [
        { id: 'kopf', art: 'briefkopf' },
        { id: 'titel', art: 'titel', text: 'Umlaufbeschluss: {gegenstand}', unter: '{projekt.name} – bitte bis {frist} zurück' },
        { id: 'antrag', art: 'text', feld: 'antrag', titel: 'Beschlussvorschlag' },
        { id: 'hinweis', art: 'absatz', text: 'Ein Beschluss ohne Versammlung kommt nur zustande, wenn alle Eigentümerinnen und Eigentümer in Textform zustimmen (§ 23 Abs. 3 WEG). Bitte kreuzen Sie an und senden Sie den Stimmzettel per E-Mail oder Post zurück.\n\n☐ Ja      ☐ Nein      ☐ Enthaltung' },
        { id: 'unterschriften', art: 'unterschriften', parteien: ['Eigentümer:in (Name, Einheit)'] },
      ] },
  ],
  ansichten: [
    { id: 'versammlungen', titel: 'Versammlungen', abschnitt: 'Versammlung', zeichen: 'protokoll', objekt: 'versammlung', brauchtProjekt: true,
      linksFilter: [{ feld: 'stand', titel: 'Stand', alle: 'Alle' }],
      hilfe: 'Die Eigentümerversammlungen der Gemeinschaft. In der Karte stehen die Tagesordnungspunkte: anlegen, Beschlussvorschlag schreiben, „Einladung“ drucken (Casalo prüft die Frist von drei Wochen, § 24 Abs. 4 WEG).\n\nIn der Versammlung trägst du je TOP die Stimmen ein – Casalo sagt nach der nötigen Mehrheit, ob er angenommen ist, und „In die Beschluss-Sammlung“ trägt ihn mit der nächsten Nummer ein. Danach „Protokoll“ drucken.' },
    { id: 'tops', titel: 'Tagesordnungspunkte', abschnitt: 'Versammlung', zeichen: 'liste', objekt: 'top', brauchtProjekt: true, imMenue: false },
    { id: 'beschluesse', titel: 'Beschluss-Sammlung', abschnitt: 'Versammlung', zeichen: 'pruefung', objekt: 'beschluss', brauchtProjekt: true,
      linksFilter: [{ feld: 'art', titel: 'Art', alle: 'Alle' }, { feld: 'ergebnis', titel: 'Ergebnis' }],
      hilfe: 'Die Beschluss-Sammlung nach § 24 Abs. 7 WEG: jeder Beschluss mit fortlaufender Nummer, Datum, Wortlaut und Ergebnis. Die Nummer vergibt Casalo; gelöscht wird nichts – Anfechtungen, Aufhebungen und Urteile kommen als Vermerk dazu.' },
    { id: 'umlaeufe', titel: 'Umlaufbeschlüsse', abschnitt: 'Versammlung', zeichen: 'senden', objekt: 'umlauf', brauchtProjekt: true,
      hilfe: 'Beschluss ohne Versammlung (§ 23 Abs. 3 WEG): Stimmzettel drucken oder per Mail senden, die eingehenden Stimmen (Textform) in der Karte eintragen. Zustande kommt er nur, wenn alle zustimmen – oder mit einfacher Mehrheit, wenn die Gemeinschaft das für diesen Gegenstand beschlossen hat.' },
  ],
};
