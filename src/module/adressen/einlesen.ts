// Adressen einlesen (wie im bisherigen Bauportal) mit dem Baustein „Tabelle einlesen“: was dafür eigen ist – an welchen
// Spaltennamen die Felder eines Kontakts erkannt werden, der Name aus der Ansprechperson, schon vorhandene (gleicher Name oder
// gleiche E-Mail). Reine Rechnung, im Browser und in den Tests gleich.
import type { Werte } from '../../kern/modell';

/** Felder, in die eine Spalte gehen kann – mit Spaltennamen, an denen sie erkannt werden (klein geschrieben). */
export const ZIELE: { feld: string; titel: string; namen: string[] }[] = [
  { feld: 'name', titel: 'Firma / Name', namen: ['firma', 'name', 'firmenname', 'unternehmen', 'name1', 'bezeichnung', 'kontakt'] },
  { feld: 'ansprechpartner', titel: 'Ansprechpartner:in', namen: ['ansprechpartner', 'ansprechpartner:in', 'ansprechpartnerin', 'kontaktperson', 'vorname name', 'person'] },
  { feld: 'anrede', titel: 'Anrede', namen: ['anrede'] },
  { feld: 'gewerk', titel: 'Gewerk bzw. Amt', namen: ['gewerk', 'branche', 'gewerke', 'amt', 'leistung'] },
  { feld: 'strasse', titel: 'Straße, Nr.', namen: ['straße', 'strasse', 'str', 'str.', 'adresse', 'anschrift', 'straße und hausnummer'] },
  { feld: 'plz', titel: 'PLZ', namen: ['plz', 'postleitzahl'] },
  { feld: 'ort', titel: 'Ort', namen: ['ort', 'stadt', 'wohnort'] },
  { feld: 'telefon', titel: 'Telefon', namen: ['telefon', 'tel', 'tel.', 'telefonnummer', 'fon', 'festnetz'] },
  { feld: 'mobil', titel: 'Mobil', namen: ['mobil', 'handy', 'mobiltelefon', 'mobilnummer'] },
  { feld: 'email', titel: 'E-Mail', namen: ['e-mail', 'email', 'mail', 'e-mail-adresse'] },
  { feld: 'web', titel: 'Internet', namen: ['internet', 'web', 'webseite', 'homepage', 'www', 'url'] },
  { feld: 'stichworte', titel: 'Stichwörter', namen: ['stichwörter', 'stichworte', 'schlagworte'] },
  { feld: 'notiz', titel: 'Notiz', namen: ['notiz', 'bemerkung', 'kommentar', 'hinweis'] },
];

/** Vorschlag: je Spalte das Feld, dessen Name passt ('' = nicht einlesen); jedes Feld höchstens einmal. */
export function zuordnungVorschlagen(kopf: string[]): string[] {
  const vergeben = new Set<string>();
  return kopf.map((k) => {
    const n = k.trim().toLowerCase().replace(/\s+/g, ' ');
    const z = ZIELE.find((x) => !vergeben.has(x.feld) && x.namen.includes(n));
    if (z) vergeben.add(z.feld);
    return z?.feld ?? '';
  });
}

const gleich = (a: unknown, b: unknown) => String(a ?? '').trim().toLowerCase() === String(b ?? '').trim().toLowerCase() && String(a ?? '').trim() !== '';

/** Je Zeile: ohne Firma der Name der Ansprechperson; ganz ohne Namen fällt die Zeile weg. */
export function kontaktNachbereiten(w: Werte): Werte | null {
  const werte = { ...w };
  if (!werte.name && werte.ansprechpartner) werte.name = werte.ansprechpartner;
  return werte.name ? werte : null;
}

/** Gibt es den Kontakt schon (gleicher Name oder gleiche E-Mail)? Dann wird „ergänzen“ vorgeschlagen. */
export const vorhandenFinden = (vorhanden: { id: string; werte: Werte }[]) => (w: Werte): string | undefined =>
  vorhanden.find((k) => gleich(k.werte.name, w.name) || (w.email && gleich(k.werte.email, w.email)))?.id;
