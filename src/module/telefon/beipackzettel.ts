// Modul KI-Telefon: Anrufliste, Notfallregeln und die Einstellungen des Telefon-Containers (Asterisk an der Fritzbox,
// Spracherkennung, KI). Kennwörter und Schlüssel liegen verschlüsselt in der Datenbank (nie in Feldern, nie in Umgebungsvariablen);
// der Container holt sich alles über /api/telefon/konfig (server/telefon.ts).
import type { Beipackzettel } from '../../kern/modul';
import type { ObjektModell } from '../../kern/modell';

export const TELEFON_ID = '00000000-0000-4000-8000-0000000c0a11';

export const NOTFALLARTEN = [
  { wert: 'wasser', titel: 'Wasserschaden / Rohrbruch' }, { wert: 'heizung', titel: 'Heizungsausfall' }, { wert: 'sturm', titel: 'Sturmschaden' },
  { wert: 'strom', titel: 'Stromausfall im Gemeinschaftseigentum' }, { wert: 'aufzug', titel: 'Aufzug steckt fest' }, { wert: 'sonstiges', titel: 'sonstiger Notfall' },
];
export const AKTIONEN = [
  { wert: 'weiterleiten', titel: 'an eine Nummer weiterleiten' }, { wert: 'ansagen', titel: 'Notdienstnummer ansagen' }, { wert: 'aufnehmen', titel: 'nur aufnehmen (Vorgang als Notfall)' },
];

export const telefonEinstellung: ObjektModell = {
  name: 'telefon', titel: 'KI-Telefon', titelMehrzahl: 'KI-Telefon', anzeigeFeld: 'begruessung',
  einzeln: TELEFON_ID,
  rechte: { lesen: ['leitung', 'sachbearbeitung'], schreiben: ['leitung'], loeschen: [] },
  eingeklappt: ['Verbindung'],
  felder: [
    { name: 'aktiv', titel: 'KI-Telefon nimmt Anrufe an', art: 'ja_nein', gruppe: 'Gespräch' },
    { name: 'begruessung', titel: 'Begrüßung', art: 'langtext', gruppe: 'Gespräch' },
    { name: 'buerozeiten', titel: 'Bürozeiten (z. B. „Mo-Do 08:00-17:00; Fr 08:00-13:00“)', art: 'text', gruppe: 'Gespräch' },
    { name: 'anonymisieren', titel: 'Namen und Adressen vor der KI durch Platzhalter ersetzen', art: 'ja_nein', gruppe: 'Gespräch' },
    { name: 'hinweis_ki', titel: 'Anrufer:innen zu Beginn sagen, dass sie mit einer KI sprechen', art: 'ja_nein', gruppe: 'Gespräch' },
    { name: 'fritzbox', titel: 'Fritzbox (Adresse)', art: 'text', kartenBreite: 3, gruppe: 'Verbindung' },
    { name: 'sip_benutzer', titel: 'Benutzername des IP-Telefons in der Fritzbox', art: 'text', kartenBreite: 3, gruppe: 'Verbindung' },
    { name: 'sip_port', titel: 'SIP-Port auf dem Server', art: 'zahl', kartenBreite: 2, gruppe: 'Verbindung' },
    { name: 'rtp_von', titel: 'Sprachdaten (RTP) von Port', art: 'zahl', kartenBreite: 2, gruppe: 'Verbindung' },
    { name: 'rtp_bis', titel: 'bis Port', art: 'zahl', kartenBreite: 2, gruppe: 'Verbindung' },
    { name: 'deepgram_modell', titel: 'Spracherkennung (Deepgram-Modell)', art: 'text', kartenBreite: 3, gruppe: 'Verbindung' },
    { name: 'claude_modell', titel: 'KI-Modell (Claude)', art: 'text', kartenBreite: 3, gruppe: 'Verbindung' },
  ],
};

export const notfallregel: ObjektModell = {
  name: 'notfallregel', titel: 'Notfallregel', titelMehrzahl: 'Notfallregeln', anzeigeFeld: 'notfallart',
  rechte: { lesen: ['leitung', 'sachbearbeitung'], schreiben: ['leitung', 'sachbearbeitung'], loeschen: ['leitung', 'sachbearbeitung'] },
  felder: [
    { name: 'notfallart', titel: 'Notfall', art: 'auswahl', pflicht: true, inListe: true, breite: 220, kartenBreite: 3, gruppe: 'Regel', optionen: NOTFALLARTEN },
    { name: 'gemeinschaft', titel: 'nur für Gemeinschaft (leer = alle)', art: 'verweis', ziel: 'projekt', inListe: true, breite: 200, kartenBreite: 3, gruppe: 'Regel' },
    { name: 'aktion', titel: 'Außerhalb der Bürozeit', art: 'auswahl', pflicht: true, inListe: true, breite: 220, kartenBreite: 3, gruppe: 'Regel', optionen: AKTIONEN },
    { name: 'firma', titel: 'Notdienst des Dienstleisters (Nummer bleibt aktuell)', art: 'verweis', ziel: 'kontakt', inListe: true, breite: 200, kartenBreite: 3, gruppe: 'Regel' },
    { name: 'nummer', titel: 'oder feste Nummer', art: 'telefon', inListe: true, breite: 150, kartenBreite: 3, gruppe: 'Regel' },
    { name: 'ansage', titel: 'Ansage', art: 'langtext', gruppe: 'Regel' },
  ],
};

export const anruf: ObjektModell = {
  name: 'anruf', titel: 'Anruf', titelMehrzahl: 'Anrufe', anzeigeFeld: 'anliegen', ersatzName: ['nummer', 'beginn'], sortierFeld: 'beginn',
  rechte: { lesen: ['leitung', 'sachbearbeitung'], schreiben: ['leitung', 'sachbearbeitung'], loeschen: ['leitung'] },
  felder: [
    { name: 'beginn', titel: 'Beginn', art: 'text', inListe: true, breite: 140, kartenBreite: 3, gruppe: 'Anruf' },
    { name: 'nummer', titel: 'Rufnummer', art: 'telefon', inListe: true, breite: 140, kartenBreite: 3, gruppe: 'Anruf' },
    { name: 'kontakt', titel: 'Anrufer:in', art: 'verweis', ziel: 'kontakt', inListe: true, breite: 180, kartenBreite: 3, gruppe: 'Anruf' },
    { name: 'gemeinschaft', titel: 'Gemeinschaft', art: 'verweis', ziel: 'projekt', inListe: true, breite: 180, kartenBreite: 3, gruppe: 'Anruf' },
    { name: 'einheit', titel: 'Einheit', art: 'verweis', ziel: 'einheit', kartenBreite: 3, gruppe: 'Anruf' },
    { name: 'erkannt', titel: 'Erkannt', art: 'auswahl', inListe: true, breite: 120, kartenBreite: 3, gruppe: 'Anruf', optionen: [
      { wert: 'nein', titel: 'unbekannt' }, { wert: 'nummer', titel: 'an der Nummer' }, { wert: 'eindeutig', titel: 'mit Rückfrage' }] },
    { name: 'fehlversuche', titel: 'Fehlversuche bei der Rückfrage', art: 'zahl', kartenBreite: 3, gruppe: 'Anruf' },
    { name: 'stand', titel: 'Ergebnis', art: 'auswahl', inListe: true, breite: 120, kartenBreite: 3, gruppe: 'Anruf', optionen: [
      { wert: 'laeuft', titel: 'läuft' }, { wert: 'beantwortet', titel: 'beantwortet' }, { wert: 'vorgang', titel: 'Vorgang angelegt' }, { wert: 'weitergeleitet', titel: 'weitergeleitet' }, { wert: 'aufgelegt', titel: 'aufgelegt' }] },
    { name: 'dauer', titel: 'Dauer in Sekunden', art: 'zahl', inListe: true, breite: 80, kartenBreite: 3, gruppe: 'Anruf' },
    { name: 'anliegen', titel: 'Anliegen', art: 'text', inListe: true, breite: 260, gruppe: 'Anruf' },
    { name: 'vorgang', titel: 'Vorgang', art: 'verweis', ziel: 'vorgang', kartenBreite: 3, gruppe: 'Anruf' },
    { name: 'weiterleitung', titel: 'Weitergeleitet an', art: 'text', kartenBreite: 3, gruppe: 'Anruf' },
    { name: 'verlauf', titel: 'Gesprächsverlauf', art: 'langtext', gruppe: 'Verlauf' },
    { name: 'ki', titel: 'An die KI gesendet (pseudonymisiert)', art: 'langtext', gruppe: 'Verlauf' },
  ],
};

export const telefonModul: Beipackzettel = {
  id: 'telefon',
  handy: 'lesen',
  zeichen: 'telefon',
  farbe: '#1098ad',
  name: 'KI-Telefon',
  version: '0.1.0',
  beschreibung: 'Anrufliste, Notfallregeln und Einstellungen des KI-Telefons (Asterisk an der Fritzbox).',
  braucht: ['betreuung'],
  objekte: [telefonEinstellung, notfallregel, anruf],
  ansichten: [
    { id: 'anrufe', titel: 'Anrufe', abschnitt: 'KI-Telefon', zeichen: 'telefon', objekt: 'anruf',
      linksFilter: [{ feld: 'stand', titel: 'Ergebnis', alle: 'Alle' }, { feld: 'erkannt', titel: 'Erkannt' }],
      hilfe: 'Alle Anrufe beim KI-Telefon mit Verlauf. Wer anruft, erkennt Casalo an der Nummer; Persönliches (Hausgeld, Rückstand, Abrechnung) sagt die KI nur nach richtiger Rückfrage (Einheit und Postleitzahl). Was gemeldet wird, landet als Vorgang in der Objektbetreuung.' },
    { id: 'notfall', titel: 'Notfallregeln', abschnitt: 'KI-Telefon', zeichen: 'mangel', objekt: 'notfallregel',
      hilfe: 'Was das Telefon außerhalb der Bürozeit bei einem Notfall tut: weiterleiten, die Notdienstnummer ansagen oder nur aufnehmen. Eine Regel für eine bestimmte Gemeinschaft geht vor der allgemeinen.' },
    { id: 'einstellungen', titel: 'Einstellungen', abschnitt: 'KI-Telefon', zeichen: 'einstellungen', objekt: 'telefon',
      hilfe: 'Begrüßung, Bürozeiten und Datenschutz – und die Verbindung: Fritzbox, IP-Telefon und die Schlüssel für Spracherkennung und KI. Kennwort und Schlüssel liegen verschlüsselt in Casalo; der Telefon-Container holt sie sich jede Minute.' },
  ],
};
