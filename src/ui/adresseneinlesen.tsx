// Adressen einlesen (wie im bisherigen Bauportal) – mit dem Baustein „Tabelle einlesen“: Spalten wie bisher erkannt, je Zeile ein
// Kontakt (Art Firma), schon vorhandene ergänzen · überspringen · doppelt anlegen; ein Rückgängig für alles.
import { ZIELE, kontaktNachbereiten, vorhandenFinden, zuordnungVorschlagen } from '../module/adressen/einlesen';
import { tabelleEinlesen } from './baukasten/tabelleeinlesen';
import { lebende } from './unterbau/abgleich';
import { modell } from './unterbau/api';

export function adressenEinlesen(): void {
  const m = modell('kontakt');
  tabelleEinlesen({
    titel: 'Adressen', modell: m, fest: { art: 'firma' }, vorschau: ['name', 'ort', 'email', 'gewerk'],
    felder: ZIELE.flatMap((z) => m.felder.filter((f) => f.name === z.feld).slice(0, 1).map((f) => ({ ...f, titel: z.titel, gruppe: undefined }))),
    vorschlagen: zuordnungVorschlagen, nachbereiten: kontaktNachbereiten, vorhanden: vorhandenFinden(lebende('kontakt')),
    braucht: { felder: ['name', 'ansprechpartner'], text: 'Eine Spalte muss „Firma / Name“ (oder „Ansprechpartner:in“) sein.' },
    hinweis: 'Danach hilft „Aufräumen“ bei doppelten Gewerken und Firmen.',
  });
}
