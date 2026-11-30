// Modul Verwaltung: Benutzer, Rechte, Bürodaten, Ablage, Druckeinstellungen, KI-Anbindungen, Updates, Aufbau.
import type { Beipackzettel } from '../../kern/modul';
import type { Feld, ObjektModell } from '../../kern/modell';
import { ALLE, OHNE_GAST } from '../../kern/rechte';
import { STIL } from '../../kern/design';

// Benutzer, Rollen und Rechte darf nur die Rolle „admin“ ändern – das setzt die Datenbank fest durch,
// unabhängig von den einstellbaren Rechten.
export const rolle: ObjektModell = {
  name: 'rolle',
  titel: 'Rolle',
  titelMehrzahl: 'Rollen',
  anzeigeFeld: 'titel',
  rechte: { lesen: ALLE, schreiben: [], loeschen: [] },
  felder: [
    { name: 'titel', titel: 'Name der Rolle', art: 'text', pflicht: true, eindeutig: true, inListe: true },
    { name: 'erklaerung', titel: 'Erklärung', art: 'text', inListe: true },
    { name: 'alle_projekte', titel: 'Sieht alle Projekte (auch ohne Mitgliedschaft)', art: 'ja_nein' },
    { name: 'handy_anmeldung', titel: 'Außerhalb des Büronetzes mit dem Handy bestätigen (Passkey)', art: 'ja_nein' },
    { name: 'kennung', titel: 'Kennung ab Werk', art: 'text', verborgen: true },   // „admin“, „bueroleitung“ … – leer bei selbst angelegten
  ],
};

export const benutzer: ObjektModell = {
  name: 'benutzer',
  titel: 'Benutzer',
  titelMehrzahl: 'Benutzer',
  anzeigeFeld: 'name',
  rechte: { lesen: OHNE_GAST, schreiben: [], loeschen: [] },
  felder: [
    { name: 'name', titel: 'Name', art: 'text', pflicht: true, inListe: true, breite: 240, gruppe: 'Benutzer' },
    { name: 'anmeldename', titel: 'Anmeldename', art: 'text', pflicht: true, eindeutig: true, klein: true, inListe: true, breite: 220, gruppe: 'Benutzer' },
    { name: 'rolle', titel: 'Rolle', art: 'verweis', ziel: 'rolle', pflicht: true, inListe: true, breite: 170, gruppe: 'Benutzer' },
    { name: 'gesperrt', titel: 'Gesperrt (kann sich nicht anmelden)', art: 'ja_nein', inListe: true, breite: 110, gruppe: 'Benutzer' },
    { name: 'handy_anmeldung', titel: 'Handy-Anmeldung außerhalb des Büronetzes', art: 'auswahl', gruppe: 'Anmeldung', optionen: [{ wert: 'rolle', titel: 'wie bei der Rolle eingestellt' }, { wert: 'an', titel: 'immer (auch wenn die Rolle sie nicht verlangt)' }, { wert: 'aus', titel: 'nie (nur Kennwort)' }] },
    { name: 'email', titel: 'E-Mail (z. B. für „Kopie an mich“)', art: 'email', spalte: true, breite: 220, gruppe: 'Benutzer' },
    // wie bisher je Benutzer:in (Mein Konto): wer an Fristen erinnert wird, die man selbst setzt
    { name: 'erinnerung', titel: 'Erinnerungen zur Frist', art: 'auswahl', alsListe: true, gruppe: 'Benutzer',
      optionen: [{ wert: '', titel: 'nur an mich' }, { wert: 'projekt', titel: 'an mich und alle im Projekt' }] },
    { name: 'schritte_aus', titel: 'Bei „Schritt für Schritt“ ausgelassen', art: 'text', verborgen: true },   // je Benutzer:in (wie bisher), „Wetter,Bilder“
    { name: 'neu_gesehen', titel: '„Was ist neu“ gesehen bis', art: 'text', verborgen: true },   // Zeit des neuesten gesehenen Eintrags (kern/neuigkeiten)
  ],
};
/** Was jede:r am eigenen Konto selbst einstellt (server: /api/konto/einstellung) – sonst ändert Benutzer nur die Verwaltung. */
export const KONTO_FELDER = ['erinnerung', 'schritte_aus', 'neu_gesehen'];

export const recht: ObjektModell = {
  name: 'recht',
  titel: 'Recht',
  titelMehrzahl: 'Rechte',
  anzeigeFeld: 'objekt',
  rechte: { lesen: ALLE, schreiben: [], loeschen: [] },
  felder: [
    { name: 'rolle', titel: 'Rolle', art: 'verweis', ziel: 'rolle' },
    { name: 'benutzer', titel: 'Ausnahme für', art: 'verweis', ziel: 'benutzer' },   // gesetzt: gilt für diese Person statt ihrer Rolle (wie bisher ＋/−)
    // Art von Einträgen (Objektname), „app:<Modul>“ (Kachel: lesen = App zu sehen) oder „bereich:<Bereich der Verwaltung>“
    { name: 'objekt', titel: 'Objekt', art: 'text', pflicht: true },
    { name: 'lesen', titel: 'Sehen', art: 'ja_nein' },
    { name: 'schreiben', titel: 'Anlegen und ändern', art: 'ja_nein' },
    { name: 'loeschen', titel: 'Löschen', art: 'ja_nein' },
  ],
};

export const BUERO_ID = '00000000-0000-4000-8000-0000000b0e01';
export const BUNDESLAENDER = ['Baden-Württemberg', 'Bayern', 'Berlin', 'Brandenburg', 'Bremen', 'Hamburg', 'Hessen', 'Mecklenburg-Vorpommern',
  'Niedersachsen', 'Nordrhein-Westfalen', 'Rheinland-Pfalz', 'Saarland', 'Sachsen', 'Sachsen-Anhalt', 'Schleswig-Holstein', 'Thüringen'];

export const buero: ObjektModell = {
  name: 'buero',
  titel: 'Hausverwaltung',
  titelMehrzahl: 'Hausverwaltung',
  anzeigeFeld: 'name',
  einzeln: BUERO_ID,
  rechte: { lesen: ALLE, schreiben: ['leitung'], loeschen: [] },
  felder: [
    { name: 'name', titel: 'Name der Hausverwaltung', art: 'text', gruppe: 'Hausverwaltung' },
    { name: 'kurzname', titel: 'Kurzname (z. B. in der Kopfleiste)', art: 'text', gruppe: 'Hausverwaltung' },
    { name: 'inhaber', titel: 'Geschäftsführung / Inhaber:in', art: 'text', kartenBreite: 3, gruppe: 'Hausverwaltung' },
    { name: 'register', titel: 'Handelsregister', art: 'text', kartenBreite: 3, gruppe: 'Hausverwaltung' },
    { name: 'erlaubnis', titel: 'Erlaubnis nach § 34c GewO (Behörde, Datum)', art: 'text', kartenBreite: 3, gruppe: 'Hausverwaltung' },
    { name: 'ustid', titel: 'USt-IdNr. / Steuernummer', art: 'text', kartenBreite: 3, gruppe: 'Hausverwaltung' },
    { name: 'bundesland', titel: 'Bundesland (für die Feiertage)', art: 'auswahl', gruppe: 'Hausverwaltung',
      optionen: [{ wert: '', titel: 'noch nicht gewählt' }, ...BUNDESLAENDER.map((b) => ({ wert: b, titel: b }))] },
    { name: 'buero_netze', titel: 'Büronetz – hier reicht das Kennwort (IP-Bereiche, z. B. 192.168.1.0/24, mehrere mit Komma)', art: 'langtext', gruppe: 'Anmeldung' },
    { name: 'strasse', titel: 'Straße und Hausnummer', art: 'text', gruppe: 'Anschrift' },
    { name: 'plz', titel: 'PLZ', art: 'text', gruppe: 'Anschrift' },
    { name: 'ort', titel: 'Ort', art: 'text', gruppe: 'Anschrift' },
    { name: 'telefon', titel: 'Telefon', art: 'telefon', gruppe: 'Anschrift' },
    { name: 'email', titel: 'E-Mail', art: 'email', gruppe: 'Anschrift' },
    { name: 'web', titel: 'Internet', art: 'text', gruppe: 'Anschrift' },
    { name: 'fints_produkt', titel: 'FinTS-Produkt-ID (Registrierung bei der Deutschen Kreditwirtschaft)', art: 'text', gruppe: 'Bank' },
    { name: 'portal_aus', titel: 'Eigentümerportal abschalten (sonst melden sich Eigentümer:innen und Mieter:innen mit einem Link an ihre E-Mail-Adresse an)', art: 'ja_nein', gruppe: 'Portal' },
    { name: 'logo', titel: 'Logo', art: 'text', verborgen: true },   // Stand des Logos (Zeit) – das Bild selbst: Verwaltung → Hausverwaltung, /api/logo
    { name: 'nicht_aehnlich', titel: 'Adressen aufräumen: als nicht ähnlich gemerkte Werte', art: 'langtext', verborgen: true },   // {feld: ["a|b", …]}
    // Debugging-Modus: nur diese Rollen sehen in Verwaltung → Aufbau den Quelltext eines Bausteins
    { name: 'debugging', titel: 'Debugging-Modus: Quelltext im Aufbau sehen dürfen', art: 'mehrfach', ziel: 'rolle', gruppe: 'Entwicklung' },
  ],
};

// Verbindung zur Ablage auf dem Dateiserver. Das Kennwort steht nicht hier (und nie im Protokoll),
// sondern verschlüsselt in der Datenbank; der Schlüssel dazu liegt im Daten-Volume.
export const ABLAGE_ID = '00000000-0000-4000-8000-0000000ab1a6';
export const ablage: ObjektModell = {
  name: 'ablage',
  titel: 'Ablage',
  titelMehrzahl: 'Ablage',
  anzeigeFeld: 'freigabe',
  einzeln: ABLAGE_ID,
  rechte: { lesen: [], schreiben: [], loeschen: [] },
  felder: [
    { name: 'freigabe', titel: 'Freigabe, z. B. \\\\server\\projekte', art: 'text', gruppe: 'Dateiserver' },
    { name: 'benutzer', titel: 'Benutzer auf dem Dateiserver', art: 'text', gruppe: 'Dateiserver' },
    { name: 'domaene', titel: 'Domäne (meist leer)', art: 'text', gruppe: 'Dateiserver' },
    { name: 'eingang', titel: 'Eingangsordner für Scans (Pfad in der Freigabe, z. B. _Eingang/Kopierer)', art: 'text', gruppe: 'Eingangsordner' },
    { name: 'eingang_fertig', titel: 'Unterordner für verarbeitete Scans (leer: „verarbeitet“)', art: 'text', gruppe: 'Eingangsordner' },
  ],
};

// Zentrale Versandstelle (Regel „Nie zu viele Meldungen“): jede Mail des Bauportals geht als Nachricht in den Postausgang
// und von dort über den Mailserver – Erinnerungen gebündelt (ab Werk einmal am Tag), Mitteilungen gleich. Das Kennwort steht
// wie bei der Ablage nicht hier, sondern verschlüsselt in der Datenbank. Der Testserver verschickt nie etwas.
export const MAILSERVER_ID = '00000000-0000-4000-8000-0000000e0a11';
export const BUENDELN = [{ wert: 'tag', titel: 'einmal am Tag (empfohlen)' }, { wert: 'stunde', titel: 'einmal in der Stunde' }, { wert: 'sofort', titel: 'sofort' }];
// Wie ein Postfach verschickt (28.11.2026, je Adresse wählbar – Büro und jede:r Benutzer:in): ein gängiger Mailserver über SMTP
// (gesendete Mails per IMAP in „Gesendet“) oder Microsoft 365 mit Microsoft-Anmeldung – dann ist kein Kennwort gespeichert.
// Kennwort bzw. Anmeldung stehen verschlüsselt in der Datenbank (server/postfach.ts), nie in diesen Feldern.
export const POSTFACH_ARTEN = [{ wert: '', titel: 'Mailserver (SMTP / IMAP)' }, { wert: 'm365', titel: 'Microsoft 365 (Anmeldung mit Microsoft)' }];
const VERBINDUNG: Feld[] = [
  { name: 'art', titel: 'Art des Postfachs', art: 'auswahl', optionen: POSTFACH_ARTEN, gruppe: 'Postfach' },
  { name: 'host', titel: 'Server für ausgehende Mails (SMTP), z. B. smtp.ionos.de', art: 'text', gruppe: 'Mailserver', wenn: { art: [''] } },
  { name: 'port', titel: 'Port (meist 587)', art: 'zahl', kartenBreite: 2, gruppe: 'Mailserver', wenn: { art: [''] } },
  { name: 'sicherheit', titel: 'Verschlüsselung', art: 'auswahl', kartenBreite: 4, gruppe: 'Mailserver', wenn: { art: [''] },
    optionen: [{ wert: 'starttls', titel: 'STARTTLS (Port 587)' }, { wert: 'ssl', titel: 'SSL/TLS (Port 465)' }] },
  { name: 'benutzer', titel: 'Benutzer am Mailserver', art: 'text', gruppe: 'Mailserver', wenn: { art: [''] } },
  { name: 'imap_host', titel: 'IMAP-Server (für „Gesendet“, leer: ohne Kopie)', art: 'text', gruppe: 'Mailserver', wenn: { art: [''] } },
  { name: 'imap_port', titel: 'IMAP-Port (meist 993)', art: 'zahl', kartenBreite: 2, gruppe: 'Mailserver', wenn: { art: [''] } },
  { name: 'm365_konto', titel: 'Angemeldet als (Microsoft 365)', art: 'text', gruppe: 'Postfach', wenn: { art: ['m365'] } },   // trägt die Anmeldung ein
];
export const mailserver: ObjektModell = {
  name: 'mailserver',
  titel: 'Mailserver',
  titelMehrzahl: 'Mailserver',
  anzeigeFeld: 'host',
  einzeln: MAILSERVER_ID,
  rechte: { lesen: [], schreiben: [], loeschen: [] },
  felder: [
    ...VERBINDUNG,
    { name: 'absender_name', titel: 'Absender (Name), z. B. GK3 Casalo', art: 'text', gruppe: 'Absender' },
    { name: 'absender', titel: 'Absender (E-Mail-Adresse des Büros)', art: 'email', gruppe: 'Absender' },
    // Microsoft 365: die App des Büros in Entra ID (einmal eingetragen, gilt für das Büro und alle Benutzer:innen); das Geheimnis verschlüsselt
    { name: 'm365_mandant', titel: 'Microsoft 365: Mandant (Tenant-ID oder Domäne)', art: 'text', gruppe: 'Microsoft 365' },
    { name: 'm365_app', titel: 'Microsoft 365: Anwendungs-ID (Client-ID) der App', art: 'text', gruppe: 'Microsoft 365' },
    { name: 'buendeln', titel: 'Erinnerungen bündeln', art: 'auswahl', optionen: BUENDELN, kartenBreite: 4, gruppe: 'Zurückhaltend' },
    { name: 'uhrzeit', titel: 'täglich um (z. B. 07:00)', art: 'text', kartenBreite: 2, gruppe: 'Zurückhaltend' },
    { name: 'letzter_lauf', titel: 'Zuletzt gebündelt', art: 'text', verborgen: true },   // „2026-11-27“ bzw. „2026-11-27T07“ – führt die Versandstelle selbst
  ],
};

// Eigenes Postfach einer Benutzer:in (28.11.2026): Projektmails gehen ab Werk über das Büro; wer ein eigenes Postfach einrichtet,
// kann im Mail-Dialog „von mir“ wählen. Einrichten unter Mein Konto (nur das eigene) oder durch die Verwaltung.
export const postfach: ObjektModell = {
  name: 'postfach',
  titel: 'Postfach',
  titelMehrzahl: 'Postfächer',
  anzeigeFeld: 'absender',
  rechte: { lesen: OHNE_GAST, schreiben: [], loeschen: [] },   // ohne Geheimnisse – die stehen verschlüsselt woanders
  felder: [
    { name: 'inhaber', titel: 'Benutzer:in', art: 'verweis', ziel: 'benutzer', pflicht: true, eindeutig: true, inListe: true, breite: 200, gruppe: 'Postfach' },
    { name: 'absender', titel: 'E-Mail-Adresse', art: 'email', inListe: true, breite: 240, gruppe: 'Postfach' },
    ...VERBINDUNG,
  ],
};
export const NACHRICHT_STAENDE = [{ wert: 'wartet', titel: 'wartet' }, { wert: 'verschickt', titel: 'verschickt' }, { wert: 'zurueckgehalten', titel: 'zurückgehalten (Testserver)' },
  { wert: 'fehler', titel: 'Fehler' }, { wert: 'verworfen', titel: 'verworfen' }];
export const nachricht: ObjektModell = {
  name: 'nachricht',
  titel: 'Nachricht',
  titelMehrzahl: 'Postausgang',
  anzeigeFeld: 'betreff',
  sortierFeld: 'faellig',
  rechte: { lesen: OHNE_GAST, schreiben: ['leitung', 'buchhaltung', 'sachbearbeitung', 'hausmeister'], loeschen: ['leitung', 'sachbearbeitung'] },
  felder: [
    { name: 'an', titel: 'An (E-Mail)', art: 'email', pflicht: true, inListe: true, breite: 220, gruppe: 'Nachricht' },
    { name: 'kontakt', titel: 'Kontakt', art: 'verweis', ziel: 'kontakt', spalte: true, breite: 200, gruppe: 'Nachricht' },
    { name: 'betreff', titel: 'Betreff', art: 'text', pflicht: true, inListe: true, breite: 320, gruppe: 'Nachricht' },
    { name: 'text', titel: 'Text', art: 'langtext', gruppe: 'Nachricht' },
    { name: 'anhaenge', titel: 'Anhänge (entstehen beim Versand)', art: 'langtext', verborgen: true },   // je Zeile „druck|Ausdruck|Kennung“ oder „x83|LV“ (versand.ts)
    { name: 'art', titel: 'Art', art: 'auswahl', inListe: true, breite: 110, kartenBreite: 2, gruppe: 'Versand',
      optionen: [{ wert: 'mitteilung', titel: 'Mitteilung (gleich)' }, { wert: 'erinnerung', titel: 'Erinnerung (gebündelt)' }] },
    { name: 'faellig', titel: 'Fällig ab (leer: gleich)', art: 'datum', inListe: true, breite: 110, kartenBreite: 2, gruppe: 'Versand' },
    { name: 'stand', titel: 'Stand', art: 'auswahl', optionen: NACHRICHT_STAENDE, inListe: true, breite: 130, kartenBreite: 2, gruppe: 'Versand' },
    { name: 'verschickt_am', titel: 'Verschickt am', art: 'text', spalte: true, breite: 150, gruppe: 'Versand' },
    { name: 'fehler', titel: 'Fehler beim Versand', art: 'text', spalte: true, breite: 220, gruppe: 'Versand' },
    { name: 'projekt', titel: 'Gemeinschaft', art: 'verweis', ziel: 'projekt', spalte: true, breite: 180, gruppe: 'Herkunft' },
    { name: 'quelle', titel: 'Aus (Objekt|Kennung)', art: 'text', verborgen: true },
    { name: 'postfach', titel: 'Verschickt über', art: 'verweis', ziel: 'postfach', spalte: true, breite: 180, gruppe: 'Versand' },   // leer: über das Büro
  ],
};

// Fehler melden und Frage stellen (wie bisher am „?“): jede:r darf melden – angelegt vom Server (/api/meldung), lesen und
// antworten nur, wer den Bereich „System“ sieht. Das Bildschirmfoto liegt verkleinert in kern_meldung_bild, nicht hier.
export const MELDUNG_STAENDE = [{ wert: 'neu', titel: 'neu' }, { wert: 'in_arbeit', titel: 'in Arbeit' }, { wert: 'beantwortet', titel: 'beantwortet' }, { wert: 'erledigt', titel: 'erledigt' }, { wert: 'beendet', titel: 'beendet (Live-Hilfe)' }];
export const meldung: ObjektModell = {
  name: 'meldung',
  titel: 'Meldung',
  titelMehrzahl: 'Fehler & Fragen',
  anzeigeFeld: 'kurz',
  sortierFeld: 'zeit',
  rechte: { lesen: [], schreiben: [], loeschen: [] },
  felder: [
    { name: 'art', titel: 'Art', art: 'auswahl', inListe: true, breite: 110, kartenBreite: 2, gruppe: 'Meldung', optionen: [{ wert: 'fehler', titel: 'Fehler' }, { wert: 'frage', titel: 'Frage' }, { wert: 'live', titel: 'Live-Hilfe' }] },
    { name: 'kurz', titel: 'Kurz', art: 'text', inListe: true, breite: 320, gruppe: 'Meldung' },
    { name: 'text', titel: 'Beschreibung', art: 'langtext', gruppe: 'Meldung' },
    { name: 'stand', titel: 'Stand', art: 'auswahl', optionen: MELDUNG_STAENDE, inListe: true, breite: 120, kartenBreite: 2, gruppe: 'Meldung' },
    { name: 'antwort', titel: 'Antwort (sieht, wer gefragt hat)', art: 'langtext', gruppe: 'Antwort' },
    { name: 'helfer', titel: 'Geholfen hat', art: 'verweis', ziel: 'benutzer', gruppe: 'Antwort', wenn: { art: ['live'] } },
    { name: 'verlauf', titel: 'Chat der Live-Hilfe', art: 'langtext', gruppe: 'Antwort', wenn: { art: ['live'] } },
    { name: 'von', titel: 'Von', art: 'verweis', ziel: 'benutzer', inListe: true, breite: 160, gruppe: 'Herkunft' },
    { name: 'zeit', titel: 'Gemeldet am', art: 'text', inListe: true, breite: 150, gruppe: 'Herkunft' },
    { name: 'app', titel: 'App', art: 'text', inListe: true, breite: 140, gruppe: 'Herkunft' },
    { name: 'projekt', titel: 'Projekt', art: 'text', spalte: true, breite: 180, gruppe: 'Herkunft' },
    { name: 'kontext', titel: 'Automatisch mitgeschickt', art: 'langtext', gruppe: 'Herkunft' },
    { name: 'bild', titel: 'Bildschirmfoto', art: 'ja_nein', verborgen: true },
    { name: 'gelesen', titel: 'Antwort gelesen', art: 'ja_nein', verborgen: true },
  ],
};

// Was das Büro an einem Ausdruck eingestellt hat – je Stelle ein Eintrag (Druckwerk, kern/druck.ts).
export const druckeinstellung: ObjektModell = {
  name: 'druckeinstellung',
  titel: 'Druckeinstellung',
  titelMehrzahl: 'Druckeinstellungen',
  anzeigeFeld: 'stelle',
  rechte: { lesen: ALLE, schreiben: ['leitung'], loeschen: ['leitung'] },
  felder: [
    { name: 'ausdruck', titel: 'Ausdruck', art: 'text', pflicht: true },
    { name: 'stelle', titel: 'Stelle', art: 'text', pflicht: true },
    { name: 'wert', titel: 'Wert', art: 'text' },
  ],
};

// Layouts des Büros (Layouteditor, entschieden 29.11.2026): je Ausdruck benannte Layouts – Felder der Seite (JSON, kern/druck.ts
// Layoutfeld), ab wo der Inhalt fließt, Reihenfolge seiner Blöcke. Bearbeitet in der Druckvorschau (Art „Layout“) und unter Verwaltung → Vorlagen.
export const drucklayout: ObjektModell = {
  name: 'drucklayout',
  titel: 'Layout',
  titelMehrzahl: 'Layouts',
  anzeigeFeld: 'name',
  rechte: { lesen: ALLE, schreiben: ['leitung'], loeschen: ['leitung'] },
  felder: [
    { name: 'name', titel: 'Name', art: 'text', pflicht: true, inListe: true, breite: 240, gruppe: 'Layout' },
    { name: 'ausdruck', titel: 'Ausdruck', art: 'text', pflicht: true, inListe: true, breite: 240, gruppe: 'Layout' },
    { name: 'grundlage', titel: 'Auf Grundlage der Vorlage', art: 'text', spalte: true, gruppe: 'Layout' },
    { name: 'inhalt_oben', titel: 'Inhalt beginnt auf Seite 1 bei (mm von oben)', art: 'zahl', gruppe: 'Layout' },
    { name: 'felder', titel: 'Felder', art: 'langtext', verborgen: true },
    { name: 'reihenfolge', titel: 'Reihenfolge der Blöcke', art: 'text', verborgen: true },
  ],
};

// Eigene Variablen des Büros: {eigen.<name>} in jedem Layout und jedem Text des Druckwerks – fester Text oder aus Platzhaltern.
export const druckvariable: ObjektModell = {
  name: 'druckvariable',
  titel: 'Eigene Variable',
  titelMehrzahl: 'Eigene Variablen',
  anzeigeFeld: 'name',
  rechte: { lesen: ALLE, schreiben: ['leitung'], loeschen: ['leitung'] },
  felder: [
    { name: 'name', titel: 'Name (als {eigen.name})', art: 'text', pflicht: true, inListe: true, breite: 200, gruppe: 'Variable' },
    { name: 'text', titel: 'Text (auch mit Platzhaltern, z. B. {buero.ort}, {heute})', art: 'langtext', inListe: true, breite: 420, gruppe: 'Variable' },
  ],
};

// KI-Anbindungen: die KI im Büro (Ollama) und KIs außerhalb. Der Zugangsschlüssel steht nicht hier (und nie im
// Protokoll), sondern verschlüsselt in der Datenbank. Einrichten dürfen nur Administrator:innen; Gäste nutzen keine KI.
export const KI_ARTEN = [
  { wert: 'ollama', titel: 'KI im Büro (Ollama)' }, { wert: 'claude', titel: 'Claude (Anthropic)' },
  { wert: 'openai', titel: 'ChatGPT (OpenAI)' }, { wert: 'gemini', titel: 'Gemini (Google)' },
];
const EXTERN = KI_ARTEN.map((a) => a.wert).filter((w) => w !== 'ollama');
export const ki_anbindung: ObjektModell = {
  name: 'ki_anbindung',
  titel: 'KI-Anbindung',
  titelMehrzahl: 'KI-Anbindungen',
  anzeigeFeld: 'name',
  rechte: { lesen: OHNE_GAST, schreiben: [], loeschen: [] },
  felder: [
    { name: 'name', titel: 'Bezeichnung', art: 'text', pflicht: true, inListe: true, breite: 220, gruppe: 'Anbindung' },
    { name: 'art', titel: 'Art', art: 'auswahl', optionen: KI_ARTEN, inListe: true, breite: 190, gruppe: 'Anbindung' },
    { name: 'adresse', titel: 'Adresse von Ollama, z. B. http://192.168.1.20:11434', art: 'text', gruppe: 'Anbindung', wenn: { art: ['ollama'] } },
    { name: 'modell', titel: 'Modell', art: 'text', inListe: true, breite: 220, gruppe: 'Anbindung' },
    { name: 'aktiv', titel: 'Eingeschaltet', art: 'ja_nein', inListe: true, breite: 120, gruppe: 'Anbindung' },
    // Kosten (Anbieter außerhalb): Preise laut Anbieter, Kostendeckel je Monat (danach lehnt der KI-Ausgang ab), aufgeladenes Guthaben
    { name: 'preis_ein', titel: 'Preis Eingabe in € je 1 Mio. Tokens', art: 'zahl', gruppe: 'Kosten', wenn: { art: EXTERN } },
    { name: 'preis_aus', titel: 'Preis Ausgabe in € je 1 Mio. Tokens', art: 'zahl', gruppe: 'Kosten', wenn: { art: EXTERN } },
    { name: 'deckel', titel: 'Kostendeckel je Monat in € (leer: keiner)', art: 'zahl', gruppe: 'Kosten', wenn: { art: EXTERN } },
    { name: 'aufgeladen', titel: 'Guthaben zuletzt aufgeladen in €', art: 'zahl', gruppe: 'Kosten', wenn: { art: EXTERN } },
    { name: 'aufgeladen_am', titel: 'aufgeladen am', art: 'datum', gruppe: 'Kosten', wenn: { art: EXTERN } },
  ],
};

// Prüf-KI: eine andere KI kontrolliert und berät – sie liest Aufbau, Prüfung, Quelltext und Betrieb (nie Projektdaten)
// und schickt Ratschläge zurück. Zugang nur mit eigenem Schlüssel, den die Verwaltung erzeugt und widerrufen kann.
export const pruefzugang: ObjektModell = {
  name: 'pruefzugang',
  titel: 'Prüf-Zugang',
  titelMehrzahl: 'Prüf-Zugänge',
  anzeigeFeld: 'name',
  rechte: { lesen: [], schreiben: [], loeschen: [] },
  felder: [
    { name: 'name', titel: 'Bezeichnung, z. B. „Prüf-KI Gemini“', art: 'text', pflicht: true, inListe: true, breite: 260, gruppe: 'Zugang' },
    { name: 'aktiv', titel: 'Eingeschaltet', art: 'ja_nein', inListe: true, breite: 120, gruppe: 'Zugang' },
    { name: 'notiz', titel: 'Notiz', art: 'langtext', gruppe: 'Zugang' },
  ],
};
export const RAT_STAENDE = [
  { wert: 'offen', titel: 'Offen' }, { wert: 'angenommen', titel: 'Angenommen' }, { wert: 'umgesetzt', titel: 'Umgesetzt' }, { wert: 'abgelehnt', titel: 'Abgelehnt' },
];
export const pruefrat: ObjektModell = {
  name: 'pruefrat',
  titel: 'Ratschlag',
  titelMehrzahl: 'Ratschläge',
  anzeigeFeld: 'titel',
  rechte: { lesen: [], schreiben: [], loeschen: [] },
  felder: [
    { name: 'titel', titel: 'Ratschlag', art: 'text', pflicht: true, inListe: true, breite: 360, gruppe: 'Ratschlag' },
    { name: 'stand', titel: 'Stand', art: 'auswahl', optionen: RAT_STAENDE, inListe: true, breite: 130, gruppe: 'Ratschlag' },
    { name: 'baustein', titel: 'Betrifft (Datei oder Objekt)', art: 'text', inListe: true, breite: 240, gruppe: 'Ratschlag' },
    { name: 'regel', titel: 'Regel', art: 'text', gruppe: 'Ratschlag' },
    { name: 'text', titel: 'Begründung der Prüf-KI', art: 'langtext', gruppe: 'Ratschlag' },
    { name: 'antwort', titel: 'Unsere Antwort (liest die Prüf-KI mit)', art: 'langtext', gruppe: 'Antwort' },
    { name: 'eingang', titel: 'Eingegangen', art: 'datum', inListe: true, breite: 120, gruppe: 'Herkunft' },
    { name: 'zugang', titel: 'Von', art: 'verweis', ziel: 'pruefzugang', inListe: true, breite: 180, gruppe: 'Herkunft' },
  ],
};

// Designs des Büros (eingefügt im shadcn-Format, übersetzt in kern/design) und die Wahl je Benutzer
export const design: ObjektModell = {
  name: 'design', titel: 'Design', titelMehrzahl: 'Designs', anzeigeFeld: 'name',
  rechte: { lesen: ALLE, schreiben: ALLE, loeschen: ['leitung'] },
  felder: [
    { name: 'name', titel: 'Name', art: 'text', pflicht: true, inListe: true, breite: 220 },
    { name: 'hell', titel: 'Variablen hell (JSON)', art: 'langtext' },
    { name: 'dunkel', titel: 'Variablen dunkel (JSON)', art: 'langtext' },
    { name: 'quelle', titel: 'Herkunft', art: 'text', inListe: true, breite: 220 },
    { name: 'gruppe', titel: 'Gruppe in der Auswahl', art: 'text' },
    { name: 'beschreibung', titel: 'Beschreibung', art: 'text' },
  ],
};

export const designWahl: ObjektModell = {
  name: 'design_wahl', titel: 'Design-Wahl', titelMehrzahl: 'Design-Wahlen', anzeigeFeld: 'benutzer', eigenFeld: 'benutzer',
  rechte: { lesen: ALLE, schreiben: ALLE, loeschen: ALLE },
  felder: [
    { name: 'benutzer', titel: 'Benutzer', art: 'verweis', ziel: 'benutzer', pflicht: true },
    { name: 'design', titel: 'Design', art: 'verweis', ziel: 'design' },   // leer = Standard
    { name: 'modus', titel: 'Hell oder dunkel', art: 'auswahl', optionen: [{ wert: 'system', titel: 'Wie das Gerät' }, { wert: 'hell', titel: 'Hell' }, { wert: 'dunkel', titel: 'Dunkel' }] },
    { name: 'rund', titel: 'Rundung der Ecken', art: 'zahl' },   // leer = wie das Design
    { name: 'akzent', titel: 'Akzentfarbe', art: 'text' },   // leer = wie das Design, sonst #rrggbb
    // Schrift und Stil wie im bisherigen Bauportal (Werte: kern/design SCHRIFTWAHL, GROESSEN, STIL) – leer = Vorgabe
    { name: 'schrift', titel: 'Schrift', art: 'auswahl', optionen: [{ wert: '', titel: 'wie das Design' }, { wert: 'system', titel: 'Systemschrift' }, { wert: 'arial', titel: 'Arial' }, { wert: 'verdana', titel: 'Verdana' }, { wert: 'calibri', titel: 'Calibri' }, { wert: 'georgia', titel: 'Georgia' }] },
    { name: 'schriftmass', titel: 'Schriftgröße in Prozent', art: 'zahl' },   // leer = 100 %
    ...STIL.map((x): ObjektModell['felder'][number] => ({ name: x.feld, titel: x.titel, art: 'auswahl', optionen: x.werte.map(([wert, titel]) => ({ wert, titel })) })),
    { name: 'handyleiste', titel: 'Leiste unten am Handy', art: 'text' },   // bis zu fünf Plätze, z. B. „start,bautagebuch,adressen,dateien,suche“ – leer = Vorgabe
  ],
};

export const verwaltung: Beipackzettel = {
  id: 'verwaltung',
  handy: 'keine',
  zeichen: 'einstellungen',
  farbe: '#868e96',
  name: 'Verwaltung',
  version: '0.1.0',
  beschreibung: 'Benutzer, Rollen und Rechte, Daten der Hausverwaltung, Ablage, Mail, KI, Updates und Aufbau.',
  braucht: [],
  objekte: [rolle, benutzer, recht, buero, ablage, mailserver, postfach, nachricht, meldung, druckeinstellung, drucklayout, druckvariable, ki_anbindung, pruefzugang, pruefrat, design, designWahl],
  abgesetzt: ['Für mich'],   // wie im bisherigen Bauportal: „Für mich – <Name>“ farbig abgesetzt
  // Bereiche der Verwaltung (wie bisher je Rolle „– · sehen · ändern“, Entscheidung 28.11.2026); ab Werk nur Administrator:innen
  bereiche: [
    { id: 'mitarbeiter', titel: 'Benutzer & Rechte', erklaerung: 'Benutzer:innen, Rollen und Rechte – ändern nur Administrator:innen', stufen: 2 },
    { id: 'buero', titel: 'Büro & Standort', erklaerung: 'Name, Anschrift, Logo, Bundesland, Einstellungen fürs ganze Büro', stufen: 3, objekte: ['buero', 'drucklayout', 'druckvariable'] },
    { id: 'ablage', titel: 'Ablage & Server', erklaerung: 'Verbindung zum Dateiserver, Ordner der Projektordner', stufen: 3, objekte: ['ablage'] },
    { id: 'mail', titel: 'Mail & Versand', erklaerung: 'Mailserver, Absender, Bündeln der Erinnerungen', stufen: 3, objekte: ['mailserver'] },
    { id: 'postausgang', titel: 'Postausgang', erklaerung: 'alle Mails von Casalo ansehen', stufen: 2 },
    { id: 'ki', titel: 'KI', erklaerung: 'KI-Anbindungen an/aus, Modell, Kostendeckel – die Schlüssel setzt, wer „Zugänge“ hat', stufen: 3, objekte: ['ki_anbindung'] },
    { id: 'pruefung', titel: 'Prüfung', erklaerung: 'Ratschläge und Zugänge der Prüf-KI', stufen: 3, objekte: ['pruefrat', 'pruefzugang'] },
    { id: 'system', titel: 'System', erklaerung: 'Updates, Aufbau, Übernahme aus dem alten Bauportal, Fehler & Fragen – ändern nur Administrator:innen', stufen: 2, objekte: ['meldung'] },
    { id: 'zugaenge', titel: 'Zugänge: Schlüssel & Kennwörter', erklaerung: 'Kennwörter von Dateiserver und Mailserver, KI-Schlüssel neu setzen – den Wert sieht niemand', stufen: 1 },
  ],
  ansichten: [
    // „Für mich“: für jede:n – eigenes Konto und Darstellung (wie im bisherigen Bauportal)
    { id: 'konto', titel: 'Mein Konto', abschnitt: 'Für mich', zeichen: 'schluessel', hilfe: 'Dein Name, deine Anmeldung und dein Kennwort. Kennwort ändern: altes und neues Kennwort eintragen.' },
    { id: 'darstellung', titel: 'Darstellung', abschnitt: 'Für mich', zeichen: 'kacheln', hilfe: 'Wie Casalo für dich aussieht: hell oder dunkel, Akzentfarbe (auch eine eigene Farbe), Design, Schrift und Schriftgröße, Ecken, Handyleiste. Gilt sofort und nur für dich.' },
    { id: 'buero', titel: 'Büro & Standort', abschnitt: 'Büro', zeichen: 'einstellungen', einstellungen: 'buero', bereich: 'buero', hilfe: 'Name, Anschrift, Telefon und E-Mail des Büros, Bundesland für die Feiertage und das Logo für den Briefkopf der Ausdrucke.' },
    { id: 'projekte', titel: 'Projekte', abschnitt: 'Büro', zeichen: 'projekte', objekt: 'projekt', baum: ['status'] },
    { id: 'benutzer', titel: 'Benutzer', abschnitt: 'Einstellungen', zeichen: 'personen', objekt: 'benutzer', baum: ['rolle'], bereich: 'mitarbeiter' },
    { id: 'rechte', titel: 'Rollen & Rechte', abschnitt: 'Einstellungen', zeichen: 'schluessel', bereich: 'mitarbeiter', hilfe: 'Wer darf was: je Rolle und App „an · nur lesen · aus“, aufklappbar je Art von Eintrag sehen, ändern, löschen. Unter „Wer darf was?“ Ausnahmen für einzelne Personen (＋ zusätzlich, − entzogen). Unter „Verwaltung“ je Rolle, welche Bereiche der Verwaltung sie sehen oder ändern darf. Rollen lassen sich anlegen (als Kopie einer vorhandenen), umbenennen und löschen, solange niemand sie hat.' },
    { id: 'ablage', titel: 'Ablage & Server', abschnitt: 'Einstellungen', zeichen: 'dateien', bereich: 'ablage', einstellungen: 'ablage', hilfe: 'Verbindung zum Dateiserver (Freigabe, Benutzer, Kennwort) für Pläne & Dateien und die Projektordner.' },
    { id: 'mail', titel: 'Mail & Versand', abschnitt: 'Einstellungen', zeichen: 'senden', bereich: 'mail', einstellungen: 'mailserver', hilfe: 'Die zentrale Versandstelle: Mailserver (SMTP, Kennwort), Absender und wie zurückhaltend Erinnerungen gebündelt werden.' },
    { id: 'vorlagen', titel: 'Vorlagen', abschnitt: 'Büro', zeichen: 'drucken', objekt: 'drucklayout', baum: ['ausdruck'], bereich: 'buero',
      hilfe: 'Die Layouts der Ausdrucke: je Ausdruck benannte Layouts mit frei verschiebbaren Feldern (Logo, Absender, Empfänger, Datum, Betreff …) und dem Bereich, in dem der Inhalt fließt. „Layout bearbeiten“ öffnet den Ausdruck mit dem jüngsten Eintrag als Muster; dasselbe geht in jeder Druckvorschau unter „Layout“. Gewählt wird ein Layout wie eine Vorlage unter „Einstellungen der Seite“.' },
    { id: 'variablen', titel: 'Eigene Variablen', abschnitt: 'Büro', zeichen: 'liste', objekt: 'druckvariable', bereich: 'buero',
      hilfe: 'Texte, die in jedem Ausdruck als {eigen.name} stehen können – z. B. {eigen.bank} für die Bankverbindung oder {eigen.gruss} für die Grußformel. Auch mit Platzhaltern wie {buero.ort} oder {datum}.' },
    { id: 'postausgang', titel: 'Postausgang', abschnitt: 'Büro', zeichen: 'senden', objekt: 'nachricht', baum: ['stand'], bereich: 'postausgang', hilfe: 'Alle Mails von Casalo – was wartet, was verschickt ist, was nicht ging. Nichts verlässt Casalo an dieser Stelle vorbei.' },
    { id: 'ki', titel: 'KI', abschnitt: 'Einstellungen', zeichen: 'assistent', objekt: 'ki_anbindung', bereich: 'ki' },
    { id: 'ratschlaege', titel: 'Ratschläge', abschnitt: 'Prüfung', zeichen: 'liste_aufgaben', objekt: 'pruefrat', bereich: 'pruefung', baum: ['stand'] },
    { id: 'pruefki', titel: 'Prüf-KI', abschnitt: 'Prüfung', zeichen: 'pruefung', objekt: 'pruefzugang', bereich: 'pruefung' },
    { id: 'meldungen', titel: 'Fehler & Fragen', abschnitt: 'System', zeichen: 'liste_aufgaben', objekt: 'meldung', baum: ['stand'], bereich: 'system', hilfe: 'Was über „?“ → „Fehler melden“ und „Frage stellen“ hereinkommt – mit Bildschirmfoto und den automatisch mitgeschickten Angaben. Eine Antwort sieht, wer gefragt hat.' },
    { id: 'updates', titel: 'Updates', abschnitt: 'System', zeichen: 'aktualisieren', bereich: 'system', hilfe: 'Kataloge einspielen und aktualisieren (Leistungen, Positionen, Gewerke, Baupreisindex) und der Stand des Programms.' },
    { id: 'aufbau', titel: 'Aufbau', abschnitt: 'System', zeichen: 'bausteine', bereich: 'system' },
    { id: 'uebernahme', titel: 'Übernahme', abschnitt: 'System', zeichen: 'import', bereich: 'system' },
  ],
};
