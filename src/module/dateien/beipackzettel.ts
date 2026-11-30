// Modul Pläne und Dateien: der Projektordner auf dem Dateiserver – die Ansicht dazu bringt die Oberfläche mit (ui/dateien.tsx).
import type { Ablagerolle } from '../../kern/ablageordner';
import type { Beipackzettel } from '../../kern/modul';
import type { ObjektModell } from '../../kern/modell';
import { ALLE } from '../../kern/rechte';
import { FORMEN, FORM_TITEL } from '../../kern/skizze';

const SKIZZIEREN = ['leitung', 'sachbearbeitung', 'hausmeister'];
const rechte = { lesen: ALLE, schreiben: ['leitung', 'sachbearbeitung', 'hausmeister'], loeschen: ['leitung', 'sachbearbeitung'] };

/** Ein abgelegtes Dokument (PDF, Scan, Foto): Das Original liegt im Projektordner (auf dem Testserver im Speicher des Bauportals),
 *  im Bauportal nur das Vorschaubild. Gehört es zu einem Eintrag (Rechnung, Angebot …), steht der als Bezug dabei. */
export const dokument: ObjektModell = {
  name: 'dokument', titel: 'Dokument', titelMehrzahl: 'Dokumente', anzeigeFeld: 'name', projektFeld: 'projekt', rechte,
  felder: [
    { name: 'projekt', titel: 'Gemeinschaft', art: 'verweis', ziel: 'projekt', pflicht: true },
    { name: 'name', titel: 'Dateiname', art: 'text', pflicht: true, inListe: true, breite: 320, gruppe: 'Dokument' },
    { name: 'art', titel: 'Art', art: 'text', inListe: true, breite: 160, gruppe: 'Dokument' },
    { name: 'eingang', titel: 'Eingang', art: 'datum', inListe: true, breite: 110, gruppe: 'Dokument' },
    { name: 'ort', titel: 'Original liegt', art: 'auswahl', inListe: true, breite: 170, gruppe: 'Ablage', optionen: [{ wert: 'ablage', titel: 'im Projektordner' }, { wert: 'bauportal', titel: 'in Casalo' }] },
    { name: 'pfad', titel: 'Pfad des Originals', art: 'text', gruppe: 'Ablage' },
    { name: 'groesse', titel: 'Größe (Bytes)', art: 'zahl', gruppe: 'Ablage' },
    { name: 'quelle', titel: 'Aus dem Eingangsordner', art: 'text', verborgen: true },
    { name: 'bezug_objekt', titel: 'Gehört zu (Art)', art: 'text', verborgen: true },
    { name: 'bezug', titel: 'Gehört zu', art: 'text', verborgen: true },
  ],
};

/** Ein Strich einer Skizze (E3/E4, 27.11.2026): eigene Ebene über einem Ausdruck oder einer PDF-Datei, je Strich ein Eintrag mit
 *  Absender und Zeit – so gilt Rückgängig je Strich und mehrere skizzieren gleichzeitig über den Abgleich. Maße: kern/skizze.ts. */
export const skizzenstrich: ObjektModell = {
  name: 'skizzenstrich', titel: 'Skizzenstrich', titelMehrzahl: 'Skizzenstriche', anzeigeFeld: 'form', sortierFeld: 'zeit', projektFeld: 'projekt',
  rechte: { lesen: ALLE, schreiben: SKIZZIEREN, loeschen: SKIZZIEREN },
  felder: [
    { name: 'projekt', titel: 'Gemeinschaft', art: 'verweis', ziel: 'projekt', pflicht: true },
    { name: 'ziel', titel: 'Skizziert auf', art: 'text', pflicht: true, inListe: true, breite: 240 },
    { name: 'anker', titel: 'Hängt an', art: 'text', pflicht: true },
    { name: 'form', titel: 'Form', art: 'auswahl', inListe: true, breite: 100, optionen: FORMEN.map((f) => ({ wert: f, titel: FORM_TITEL[f] })) },
    { name: 'farbe', titel: 'Farbe', art: 'text' },
    { name: 'punkte', titel: 'Punkte', art: 'langtext', verborgen: true },
    { name: 'text', titel: 'Text', art: 'text' },
    { name: 'bild', titel: 'Unterschrift (Bild)', art: 'text', verborgen: true },
    { name: 'von', titel: 'Von', art: 'verweis', ziel: 'benutzer', inListe: true, breite: 160 },
    { name: 'zeit', titel: 'Zeit', art: 'text', inListe: true, breite: 150 },
  ],
};

// Rollen im Ordner der Gemeinschaft (Hausverwaltung): „{projekt}“ ist die Objekt-Nr. der Gemeinschaft, {datum} das Jahr bzw. Datum.
// Alle Apps nennen diese Rollen; die Verwaltung kann je Rolle einen eigenen Ordner einstellen.
export const ABLAGEROLLEN: Ablagerolle[] = [
  { id: 'stammdaten', titel: 'Teilungserklärung, Grundbuch, Gemeinschaftsordnung', ordner: '{projekt} 1. Stammdaten' },
  { id: 'versammlung', titel: 'Versammlungen (Einladung, Protokoll, Umlauf)', ordner: '{projekt} 2. Versammlungen' },
  { id: 'abrechnung', titel: 'Wirtschaftspläne und Jahresabrechnungen', ordner: '{projekt} 3. Abrechnungen' },
  { id: 'belege', titel: 'Rechnungen und Belege', ordner: '{projekt} 4. Buchhaltung/Belege' },
  { id: 'bank', titel: 'Kontoauszüge', ordner: '{projekt} 4. Buchhaltung/Kontoauszüge' },
  { id: 'mahnung', titel: 'Mahnungen und Forderungen', ordner: '{projekt} 4. Buchhaltung/Mahnungen' },
  { id: 'vertraege', titel: 'Verträge mit Dienstleistern', ordner: '{projekt} 5. Verträge {firma}' },
  { id: 'versicherung', titel: 'Versicherung und Schäden', ordner: '{projekt} 6. Versicherung + Schäden' },
  { id: 'technik', titel: 'Technik, Wartung und Prüfberichte', ordner: '{projekt} 7. Technik + Wartung' },
  { id: 'korrespondenz', titel: 'Schriftverkehr', ordner: '{projekt} 8. Schriftverkehr' },
  { id: 'plaene', titel: 'Pläne', ordner: '{projekt} 9. Pläne' },
  { id: 'eingang', titel: 'Sonstiges (Eingang)', ordner: 'Eingang' },
];

/** Was die Verwaltung je Rolle eingestellt hat: eigener Ordner (Platzhalter wie ab Werk), auf Wunsch fest. */
export const ablageregel: ObjektModell = {
  name: 'ablageregel', titel: 'Ablageordner', titelMehrzahl: 'Ablageordner', anzeigeFeld: 'rolle',
  rechte: { lesen: ALLE, schreiben: ['leitung'], loeschen: ['leitung'] },
  felder: [
    { name: 'rolle', titel: 'Rolle', art: 'text', pflicht: true, inListe: true, breite: 220 },
    { name: 'ordner', titel: 'Ordner im Projektordner', art: 'text', inListe: true, breite: 360 },
    { name: 'fest', titel: 'fest (nicht nur Vorschlag)', art: 'ja_nein', inListe: true, breite: 90 },
  ],
};
/** Eine andere Wahl beim Ablegen: das Projekt merkt sie sich je Dokumentart (und je Firma/Gewerk) und schlägt sie wieder vor. */
export const ablagewahl: ObjektModell = {
  name: 'ablagewahl', titel: 'Gemerkter Ablageordner', titelMehrzahl: 'Gemerkte Ablageordner', anzeigeFeld: 'ordner', projektFeld: 'projekt', rechte,
  felder: [
    { name: 'projekt', titel: 'Gemeinschaft', art: 'verweis', ziel: 'projekt', pflicht: true },
    { name: 'art', titel: 'Dokumentart', art: 'text', pflicht: true, inListe: true, breite: 160 },
    { name: 'bezug', titel: 'Firma bzw. Gewerk', art: 'text', inListe: true, breite: 160 },
    { name: 'ordner', titel: 'Ordner', art: 'text', pflicht: true, inListe: true, breite: 360 },
  ],
};

// Die Originale bleiben auf dem Dateiserver. Dieses Modul zeigt den Ordner des gewählten Projekts;
// es bringt keine eigenen Objekte mit. Sichtbar ist, was der Benutzer am Projekt sehen darf.
export const dateien: Beipackzettel = {
  id: 'dateien',
  handy: 'ansicht',
  zeichen: 'dateien',
  farbe: '#0c9c8c',
  name: 'Pläne und Dateien',
  version: '0.1.0',
  beschreibung: 'Der Ordner der Gemeinschaft auf dem Dateiserver: durchblättern, ansehen, herunterladen, ablegen.',
  braucht: ['projekte'],
  objekte: [dokument, ablageregel, ablagewahl, skizzenstrich],
  ablagerollen: ABLAGEROLLEN,
  // Arten ohne eigene App (Entscheidung E2, 27.11.2026) – „Schaden / Versicherung“ bleibt Sonstiges Dokument mit Ordnerwahl
  dokumentarten: [
    { art: 'dokument', titel: 'Sonstiges Dokument', rolle: 'eingang', ansichten: ['dateien', 'alle', 'dokumente'], merkmale: [] },
    { art: 'rechnung', titel: 'Rechnung / Beleg', rolle: 'belege', merkmale: ['rechnung', 'rechnungsnummer', 'zahlbar', 'ust-id', 'netto', 'mwst', 'umsatzsteuer'] },
    { art: 'kontoauszug', titel: 'Kontoauszug', rolle: 'bank', merkmale: ['kontoauszug', 'alter kontostand', 'neuer kontostand', 'buchungstag'] },
    { art: 'versicherung', titel: 'Versicherung / Schadenmeldung', rolle: 'versicherung', merkmale: ['versicherungsschein', 'schadennummer', 'schadenmeldung', 'police', 'gebäudeversicherung'] },
    { art: 'vertrag', titel: 'Vertrag', rolle: 'vertraege', merkmale: ['vertrag', 'vertragslaufzeit', 'kündigungsfrist', 'auftraggeber', 'auftragnehmer'] },
    { art: 'pruefbericht', titel: 'Prüf- und Wartungsbericht', rolle: 'technik', merkmale: ['prüfbericht', 'wartungsprotokoll', 'prüfplakette', 'sachverständig', 'tüv', 'dguv'] },
    { art: 'protokoll', titel: 'Protokoll / Beschluss', rolle: 'versammlung', merkmale: ['protokoll', 'eigentümerversammlung', 'beschluss', 'tagesordnung', 'niederschrift'] },
    { art: 'teilungserklaerung', titel: 'Teilungserklärung / Grundbuch', rolle: 'stammdaten', merkmale: ['teilungserklärung', 'gemeinschaftsordnung', 'grundbuch', 'miteigentumsanteil', 'aufteilungsplan'] },
    { art: 'plan', titel: 'Plan', rolle: 'plaene', merkmale: ['grundriss', 'maßstab', 'schnitt', 'ansicht'] },
  ],
  ansichten: [
    { id: 'dateien', titel: 'Ordner', abschnitt: 'Dateien', zeichen: 'dateien', brauchtProjekt: true },
    { id: 'alle', titel: 'Alle Dateien', abschnitt: 'Dateien', zeichen: 'liste', brauchtProjekt: true,
      hilfe: 'Alle Dateien des Projektordners mit allen Unterordnern – links filtern nach Art, Zeitraum und Ordner – mehrere Werte verknüpfen (ODER, UND), ein Klick auf einen Filter im Kasten schließt ihn aus (NICHT); oben suchen (Name oder Ordner) oder beim Tippen einen Filter vorschlagen lassen. Neueste zuerst. Ein Klick zeigt rechts die Datei, ein Doppelklick öffnet sie.' },
    { id: 'eingang', titel: 'Eingang (Scans)', abschnitt: 'Dateien', zeichen: 'datei_hoch',
      hilfe: 'Der Eingangsordner auf dem Dateiserver (Verwaltung → Ablage), z. B. Scans vom Kopierer: je Datei „Ablegen“ – erkannt wird wie beim Hineinziehen; danach wandert der Scan in den Unterordner „verarbeitet“.' },
    { id: 'dokumente', titel: 'Abgelegte Dokumente', abschnitt: 'Dateien', zeichen: 'datei_hoch', objekt: 'dokument', baum: ['art'], brauchtProjekt: true,
      hilfe: 'Alles, was ins Fenster gezogen oder aus dem Eingangsordner übernommen wurde – mit Vorschau und Original.' },
  ],
};
