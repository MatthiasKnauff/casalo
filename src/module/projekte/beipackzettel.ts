// Modul Gemeinschaften: die verwalteten Gemeinschaften (im Kern „Projekt“ – oben in der Kopfleiste gewählt), wer sie betreut (wer sieht was),
// Beteiligte aus den Adressen (Dienstleister, Versorger, Beirat) und die Versionen aller Module.
import type { Beipackzettel } from '../../kern/modul';
import type { ObjektModell } from '../../kern/modell';
import { ALLE } from '../../kern/rechte';

export const projekt: ObjektModell = {
  name: 'projekt',
  titel: 'Gemeinschaft',
  titelMehrzahl: 'Gemeinschaften',
  anzeigeFeld: 'name',
  projektFeld: 'id',
  // Anlegen können nur Rollen, die alle Gemeinschaften sehen. Ändern: wer schreiben darf UND der Gemeinschaft zugeordnet ist.
  rechte: { lesen: ALLE, schreiben: ['leitung', 'buchhaltung', 'sachbearbeitung'], loeschen: ['leitung'] },
  eingeklappt: ['Abrechnung', 'Versammlung', 'DATEV', 'Ablage'],
  felder: [
    { name: 'name', titel: 'Name (z. B. WEG Musterstraße 12)', art: 'text', pflicht: true, inListe: true, breite: 260, gruppe: 'Gemeinschaft' },
    { name: 'nummer', titel: 'Objekt-Nr.', art: 'text', inListe: true, breite: 90, kartenBreite: 2, gruppe: 'Gemeinschaft' },
    { name: 'art', titel: 'Art', art: 'auswahl', inListe: true, breite: 150, kartenBreite: 2, gruppe: 'Gemeinschaft', optionen: [
      { wert: 'weg', titel: 'WEG-Verwaltung' }, { wert: 'miet', titel: 'Mietverwaltung' }, { wert: 'sev', titel: 'Sondereigentumsverwaltung' },
    ] },
    { name: 'status', titel: 'Status', art: 'auswahl', inListe: true, breite: 110, kartenBreite: 2, gruppe: 'Gemeinschaft', optionen: [
      { wert: 'aktiv', titel: 'Aktiv' }, { wert: 'uebernahme', titel: 'In Übernahme' }, { wert: 'beendet', titel: 'Verwaltung beendet' },
    ] },
    { name: 'strasse', titel: 'Straße und Hausnummer', art: 'text', inListe: true, breite: 200, gruppe: 'Gemeinschaft' },
    { name: 'plz', titel: 'PLZ', art: 'text', kartenBreite: 2, gruppe: 'Gemeinschaft' },
    { name: 'ort', titel: 'Ort', art: 'text', inListe: true, breite: 120, kartenBreite: 4, gruppe: 'Gemeinschaft' },
    { name: 'verantwortlich', titel: 'Objektbetreuung', art: 'verweis', ziel: 'benutzer', inListe: true, breite: 160, kartenBreite: 3, gruppe: 'Gemeinschaft' },
    { name: 'baujahr', titel: 'Baujahr', art: 'zahl', spalte: true, kartenBreite: 3, gruppe: 'Gemeinschaft' },
    { name: 'verwalter_seit', titel: 'Verwalter:in bestellt seit', art: 'datum', spalte: true, kartenBreite: 3, gruppe: 'Gemeinschaft' },
    { name: 'bestellt_bis', titel: 'Bestellt bis (höchstens 5 Jahre, § 26 WEG)', art: 'datum', spalte: true, kartenBreite: 3, gruppe: 'Gemeinschaft' },
    // Abrechnung
    { name: 'hausgeld_tag', titel: 'Hausgeld fällig am … des Monats', art: 'zahl', kartenBreite: 3, gruppe: 'Abrechnung' },
    { name: 'glaeubiger_id', titel: 'SEPA-Gläubiger-ID der Gemeinschaft', art: 'text', kartenBreite: 3, gruppe: 'Abrechnung' },
    { name: 'heizkosten', titel: 'Heizkosten', art: 'auswahl', kartenBreite: 3, gruppe: 'Abrechnung', optionen: [
      { wert: 'messdienst', titel: 'Abrechnung des Messdienstes einlesen' }, { wert: 'selbst', titel: 'selbst nach HeizkostenV verteilen' }, { wert: 'keine', titel: 'keine zentrale Heizung' },
    ] },
    { name: 'heiz_grundanteil', titel: 'Grundkosten nach Wohnfläche in % (30–50)', art: 'zahl', kartenBreite: 3, gruppe: 'Abrechnung', wenn: { heizkosten: ['selbst'] } },
    { name: 'mahngebuehr', titel: 'Mahngebühr ab der 2. Stufe in €', art: 'zahl', kartenBreite: 3, gruppe: 'Abrechnung' },
    { name: 'verzugszins', titel: 'Verzugszinsen berechnen (5 Prozentpunkte über Basiszins, § 288 BGB)', art: 'ja_nein', gruppe: 'Abrechnung' },
    // Versammlung
    { name: 'stimmprinzip', titel: 'Stimmprinzip', art: 'auswahl', kartenBreite: 3, gruppe: 'Versammlung', optionen: [
      { wert: 'kopf', titel: 'Kopfprinzip (§ 25 Abs. 2 WEG)' }, { wert: 'mea', titel: 'nach Miteigentumsanteilen' }, { wert: 'objekt', titel: 'je Einheit (Objektprinzip)' },
    ] },
    { name: 'hybrid', titel: 'Online-Teilnahme beschlossen (§ 23 Abs. 1a WEG)', art: 'ja_nein', kartenBreite: 3, gruppe: 'Versammlung' },
    { name: 'beirat', titel: 'Verwaltungsbeirat', art: 'mehrfach', ziel: 'kontakt', gruppe: 'Versammlung' },
    { name: 'datev_berater', titel: 'DATEV-Beraternummer', art: 'text', kartenBreite: 3, gruppe: 'DATEV' },
    { name: 'datev_mandant', titel: 'DATEV-Mandantennummer', art: 'text', kartenBreite: 3, gruppe: 'DATEV' },
    { name: 'datev_hausgeld', titel: 'Erlöskonto Hausgeld (Vorgabe 8100)', art: 'text', kartenBreite: 3, gruppe: 'DATEV' },
    { name: 'datev_sonstig', titel: 'Sammelkonto Sonstiges (Vorgabe 1590)', art: 'text', kartenBreite: 3, gruppe: 'DATEV' },
    { name: 'ordner', titel: 'Ordner auf dem Dateiserver', art: 'text', gruppe: 'Ablage' },
    { name: 'notiz', titel: 'Notiz', art: 'langtext', gruppe: 'Notiz' },
    { name: 'kennung', titel: 'Kennung aus der Übernahme', art: 'text', verborgen: true },
  ],
};

// Favoriten und „Zuletzt benutzt“ der Projektwahl – je Benutzer, nur für ihn sichtbar
export const projektMerker: ObjektModell = {
  name: 'projekt_merker',
  titel: 'Projekt-Merker',
  titelMehrzahl: 'Projekt-Merker',
  anzeigeFeld: 'projekt',
  projektFeld: 'projekt',
  eigenFeld: 'benutzer',
  rechte: { lesen: ALLE, schreiben: ALLE, loeschen: ALLE },
  felder: [
    { name: 'projekt', titel: 'Gemeinschaft', art: 'verweis', ziel: 'projekt', pflicht: true },
    { name: 'benutzer', titel: 'Benutzer', art: 'verweis', ziel: 'benutzer', pflicht: true },
    { name: 'favorit', titel: 'Favorit', art: 'ja_nein' },
    { name: 'zuletzt', titel: 'Zuletzt benutzt', art: 'text' },   // Zeitpunkt (ISO) – sortiert richtig
  ],
};

export const projektMitglied: ObjektModell = {
  name: 'projekt_mitglied',
  titel: 'Zuständige:r',
  titelMehrzahl: 'Zuständige',
  anzeigeFeld: 'benutzer',
  projektFeld: 'projekt',
  rechte: { lesen: ALLE, schreiben: ['leitung'], loeschen: ['leitung'] },
  felder: [
    { name: 'projekt', titel: 'Gemeinschaft', art: 'verweis', ziel: 'projekt', pflicht: true },
    { name: 'benutzer', titel: 'Benutzer', art: 'verweis', ziel: 'benutzer', pflicht: true },
  ],
};

export const projektKontakt: ObjektModell = {
  name: 'projekt_kontakt',
  titel: 'Beteiligte:r',
  titelMehrzahl: 'Projektbeteiligte',
  anzeigeFeld: 'kontakt',
  projektFeld: 'projekt',
  rechte: { lesen: ALLE, schreiben: ['leitung', 'sachbearbeitung'], loeschen: ['leitung', 'sachbearbeitung'] },
  felder: [
    { name: 'projekt', titel: 'Gemeinschaft', art: 'verweis', ziel: 'projekt', pflicht: true },
    { name: 'kontakt', titel: 'Kontakt', art: 'verweis', ziel: 'kontakt', pflicht: true },
    { name: 'aufgabe', spalte: true, titel: 'Aufgabe für die Gemeinschaft (z. B. Hausmeisterdienst, Versicherung)', art: 'text' },
    { name: 'vergabe', spalte: true, titel: 'Vergabe', art: 'auswahl', optionen: [
      { wert: '', titel: '–' }, { wert: 'offen', titel: 'offen' }, { wert: 'angefragt', titel: 'angefragt' }, { wert: 'angebot', titel: 'Angebot liegt vor' },
      { wert: 'beauftragt', titel: 'beauftragt' }, { wert: 'abgeschlossen', titel: 'abgeschlossen' },
    ] },
    { name: 'notiz', titel: 'Notiz', art: 'text' },
  ],
};

// Versionen: benannte, unabhängig bearbeitbare Stände je Projekt und Bereich (z. B. Bauzeitenplan „Startversion“).
// Genau eine Version je Projekt und Bereich ist gültig – darauf zeigen später die Verknüpfungen.
export const version: ObjektModell = {
  name: 'version',
  titel: 'Version',
  titelMehrzahl: 'Versionen',
  anzeigeFeld: 'name',
  projektFeld: 'projekt',
  rechte: { lesen: ALLE, schreiben: ['leitung', 'sachbearbeitung'], loeschen: ['leitung', 'sachbearbeitung'] },
  felder: [
    { name: 'projekt', titel: 'Gemeinschaft', art: 'verweis', ziel: 'projekt', pflicht: true },
    { name: 'bereich', titel: 'Bereich', art: 'text', pflicht: true },
    { name: 'name', titel: 'Name der Version', art: 'text', pflicht: true },
    { name: 'gueltig', titel: 'Gültige Version', art: 'ja_nein' },
    { name: 'notiz', titel: 'Notiz', art: 'langtext' },
    { name: 'kennung', titel: 'Kennung aus der Übernahme', art: 'text', verborgen: true },
    { name: 'netz', titel: '3D-Ansicht gerechnet', art: 'text', verborgen: true },   // Stand des 3D-Netzes (Zeit) – setzt der Server, offene 3D-Ansichten laden dann neu
  ],
};

export const projekte: Beipackzettel = {
  id: 'projekte',
  zeichen: 'projekte',
  farbe: '#9a9c9e',
  name: 'Gemeinschaften',
  version: '0.1.0',
  beschreibung: 'Die verwalteten Gemeinschaften (WEG, Mietobjekte) und wer sie betreut.',
  braucht: ['verwaltung', 'adressen'],
  objekte: [projekt, projektMitglied, projektKontakt, projektMerker, version],
  ansichten: [],   // Projekte stehen wie im bisherigen Bauportal in der Verwaltung (Büro → Projekte), gewählt wird oben in der Kopfleiste
};
