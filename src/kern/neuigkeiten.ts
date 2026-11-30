// Was ist neu (wie im bisherigen Bauportal, Wunsch 28.11.2026: „bei jedem Push sofort“): je Push ein paar Einträge – was dazukam,
// wo man es findet (App und Ansicht, „Zeigen ›“) und worauf man schauen soll. Jede:r sieht Neues einmal (gemerkt am eigenen Konto,
// also auf allen Geräten); wer zum ersten Mal kommt, bekommt nur, was höchstens 14 Tage alt ist.
// Wird mit jedem Push nachgeführt – neueste zuerst. stand: Kurzkennung des Commits (leer, solange er noch nicht gepusht ist).

export interface Neuigkeit {
  id: string;          // eindeutig, bleibt (z. B. „2026-11-28-bt-fotos“)
  zeit: string;        // JJJJ-MM-TTTHH:MM – wann es auf den Testserver kam
  stand?: string;      // Commit, mit dem es kam
  app?: string;        // Modul (leer: gilt überall)
  ansicht?: string;    // Ansicht im Modul, zu der „Zeigen ›“ springt
  ziel?: string;       // Stelle, auf die der Rundgang den Scheinwerfer richtet (CSS-Auswahl) – ohne: Karte in der Mitte
  titel: string;
  text: string;        // was es ist und worauf man schauen soll
}

export const NEUIGKEITEN: Neuigkeit[] = [
  { id: '2026-11-30-casalo-neu', zeit: '2026-11-30T16:00', app: 'buchhaltung', ansicht: 'buchungen', titel: 'Casalo ist neu gebaut',
    text: 'Casalo steht jetzt auf dem Kern des neuen Bauportals: dieselbe Bedienung (Baum links, Tabelle in der Mitte, Karte rechts), Rückgängig für alles, Rechte je Rolle. Erster Stand: Stammdaten (Einheiten, Eigentümer:innen mit Zeitraum), Buchhaltung nach GoBD (fortlaufende Nummern, Festschreiben, Storno), Bank (Kontoauszug einlesen mit Vorschlägen), Hausgeld (Wirtschaftsplan, Sollstellung, Lastschrift, Mahnung, Sonderumlage) und die Jahresabrechnung mit Vermögensbericht und § 35a. Zum Ausprobieren gibt es die Muster-WEG Lindenallee 7.' },
];

/** Was für diese Person neu ist: nach dem, was sie zuletzt gesehen hat; beim ersten Mal nur die letzten 14 Tage. */
export function neuFuer(liste: Neuigkeit[], gesehen: string, jetzt = new Date()): Neuigkeit[] {
  const grenze = gesehen || new Date(jetzt.getTime() - 14 * 86400000).toISOString().slice(0, 16);
  return liste.filter((n) => n.zeit > grenze);
}
export const neuesteZeit = (liste: Neuigkeit[]) => liste.reduce((m, n) => (n.zeit > m ? n.zeit : m), '');
