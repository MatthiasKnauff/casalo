// Modul Bank: Umsätze der Bankkonten (aus Datei, FinTS oder finAPI), Vorschlag zur Zuordnung und Buchen mit einem Klick.
import type { Beipackzettel } from '../../kern/modul';
import type { ObjektModell } from '../../kern/modell';
import { BUCHEN, FINANZEN_LESEN } from '../buchhaltung/beipackzettel';

export const umsatz: ObjektModell = {
  name: 'umsatz', titel: 'Bankumsatz', titelMehrzahl: 'Bankumsätze', anzeigeFeld: 'name', ersatzName: ['datum', 'betrag'], sortierFeld: 'datum',
  projektFeld: 'projekt',
  rechte: { lesen: FINANZEN_LESEN, schreiben: BUCHEN, loeschen: BUCHEN },
  felder: [
    { name: 'projekt', titel: 'Gemeinschaft', art: 'verweis', ziel: 'projekt', pflicht: true },
    { name: 'bankkonto', titel: 'Konto', art: 'verweis', ziel: 'bankkonto', pflicht: true, inListe: true, breite: 140, kartenBreite: 3, gruppe: 'Umsatz' },
    { name: 'datum', titel: 'Buchungstag', art: 'datum', pflicht: true, inListe: true, breite: 105, kartenBreite: 3, gruppe: 'Umsatz' },
    { name: 'betrag', titel: 'Betrag in €', art: 'zahl', pflicht: true, inListe: true, breite: 110, kartenBreite: 3, gruppe: 'Umsatz' },
    { name: 'stand', titel: 'Stand', art: 'auswahl', inListe: true, breite: 110, kartenBreite: 3, gruppe: 'Umsatz', optionen: [
      { wert: 'neu', titel: 'offen' }, { wert: 'gebucht', titel: 'gebucht' }, { wert: 'ignoriert', titel: 'nicht buchen' }] },
    { name: 'name', titel: 'Auftraggeber:in / Empfänger:in', art: 'text', inListe: true, breite: 220, gruppe: 'Umsatz' },
    { name: 'iban', titel: 'IBAN', art: 'text', spalte: true, gruppe: 'Umsatz' },
    { name: 'zweck', titel: 'Verwendungszweck', art: 'langtext', inListe: true, breite: 320, gruppe: 'Umsatz' },
    { name: 'vorschlag', titel: 'Vorschlag', art: 'text', inListe: true, breite: 200, gruppe: 'Umsatz' },
    { name: 'ref', titel: 'Kennung des Umsatzes', art: 'text', verborgen: true, eindeutig: true },
  ],
};

export const bank: Beipackzettel = {
  id: 'bank',
  handy: 'lesen',
  zeichen: 'import',
  farbe: '#0c8599',
  name: 'Bank',
  version: '0.1.0',
  beschreibung: 'Kontoumsätze einlesen oder abrufen, automatisch Einheiten und Kostenarten vorschlagen, mit einem Klick buchen.',
  braucht: ['buchhaltung'],
  objekte: [umsatz],
  ansichten: [
    { id: 'umsaetze', titel: 'Bankumsätze', abschnitt: 'Bank', zeichen: 'import', objekt: 'umsatz', brauchtProjekt: true,
      linksFilter: [{ feld: 'stand', titel: 'Stand', alle: 'Alle' }, { feld: 'bankkonto', titel: 'Konten', art: 'Konto' }],
      hilfe: 'Die Umsätze der Bankkonten. „Kontoauszug einlesen“ nimmt die Datei aus dem Online-Banking (CAMT.053, MT940 oder CSV) – ein Umsatz, der schon da ist, kommt nicht doppelt.\n\nCasalo schlägt für jeden Umsatz vor, wohin er gehört: Eingänge zu einer Einheit (IBAN, Name, Wohnungsnummer im Verwendungszweck, Betrag = Hausgeld), Ausgänge zu einer Kostenart (wie früher beim selben Empfänger oder über Stichwörter). „Vorschläge buchen“ bucht alle sicheren Vorschläge auf einmal; die übrigen buchst du in der Karte.' },
  ],
};
