// Stellschrauben: Hier steht, was ein Modul an den fertigen Bausteinen verändern darf.
// Ein Modul baut nichts über einen Baustein drüber – es stellt nur an diesen vorgesehenen Stellen.
// Fehlt eine Stellschraube, kommt sie HIER dazu (und gilt dann für alle Module), nicht im Modul.
import type { KartenReiter } from './kartenrahmen';
import type { AuswahlBefehl } from './auswahl';
import type { Spaltensatz } from './spalten';
/** Was der Baustein für die Auswahl bereitstellt: Excel, Drucken (wo es ein Verzeichnis gibt), ein Feld für alle setzen. */
export interface AuswahlHilfen { excel: (ids: string[]) => void; drucken?: (ids: string[]) => void; aendern: (ids: string[]) => void }
import type { JSX } from 'solid-js';
import type { Zeile } from '../../kern/befehl';
import type { Feld } from '../../kern/modell';
import type { Menuepunkt } from './kontextmenue';
import type { Knoten } from './baum';
import type { Knopf } from './menueleiste';
import type { Schritt } from './abfolgeleiste';

export interface Mitte {
  alle: () => Zeile[];                  // alle Einträge im Zusammenhang (Projekt, Version)
  zeilen: () => Zeile[];                // davon, was Suche und Baum gerade zeigen
  fest: () => Record<string, string | number | boolean | null>;
  gewaehlt: () => string | null;
  onWahl: (id: string | null) => void;
  onOeffnen: () => void;                // Karte zeigen, ins erste Feld
  setReihe: (ids: string[]) => void;    // Reihenfolge, in der die Mitte die Einträge zeigt – danach blättert die Karte
  setKnoepfe: (k: Knopf[]) => void;
  detailsZeigen?: () => void;           // die rechte Seite zeigen, wenn sie eingeklappt ist (z. B. „Assistent“ → Reiter „Planung“)
  setNeu: (f: () => void) => void;      // „Neu“ in der Menüleiste legt so an (z. B. Balkenplan: unterhalb der markierten Leistung)     // Befehle der Mitte für die Menüleiste (z. B. Kritischer Weg, Zoom im Balkenplan)
}

export interface Anpassung {
  // --- Details (rechts) ---
  /** Weitere Abschnitte unter den Feldern der Detailkarte. */
  kartenZusatz?: (z: Zeile) => JSX.Element;
  /** Über den Angaben der Karte (z. B. Anrufen, E-Mail, Route) und nach einer Gruppe eingeschoben (z. B. weitere Kontaktwege nach „Kontakt“). */
  kartenOben?: (z: Zeile) => JSX.Element;
  /** Kacheln statt Tabelle als erste Form (z. B. Fotos als Vorschaubilder) und ihre Mindestbreite in px. */
  kachelnZuerst?: boolean; kachelBreite?: number;
  kartenEinschub?: Record<string, (z: Zeile) => JSX.Element>;
  /** Weitere Reiter der Detailkarte neben den Angaben (z. B. „Projekte“ eines Kontakts). */
  kartenReiter?: (z: Zeile) => { titel: string; inhalt: () => JSX.Element }[];
  /** Andere Zeichen für die Knöpfe im Kopf der Detailkarte. */
  kartenSymbole?: Partial<Record<'schliessen' | 'zuklappen' | 'fenster', string>>;
  // --- Ganz oben (über der Menüleiste) ---
  /** Kopf der Ansicht über Abfolge und Menüleiste (z. B. das gewählte LV mit Stand und Vergabe). */
  kopf?: (p: Mitte) => JSX.Element;
  /** Mitte der Menüleiste statt Suchfeld und Zähler (z. B. Kennzahlen der AVA, wenn die eigene Mitte selbst sucht). */
  menueMitte?: (p: Mitte) => JSX.Element;
  /** Abfolge-Leiste: die Schritte (id = Ansicht der App, die der Schritt öffnet), wie weit der Eintrag ist (stand) und welcher Schritt
   *  zur offenen Ansicht gehört (hier). Ein Klick öffnet die Ansicht des Schritts. */
  abfolge?: (p: Mitte, ansicht: string) => { schritte: Schritt[]; stand: string; hier?: string } | undefined;
  /** Zusammenhang der Ansicht, zusätzlich zu Projekt und Version: nur Einträge mit diesen Werten, neue bekommen sie (z. B. das gewählte LV). */
  fest?: () => Record<string, string>;
  // --- Oben (unter der Menüleiste) ---
  /** Einstellungen, die für alle Einträge der Ansicht gelten (z. B. Arbeitszeit des Plans). Bekommt den Zusammenhang (Projekt, Version). */
  oben?: (zusammenhang: Record<string, string | number | boolean | null>) => JSX.Element;
  // --- Inhalt (Mitte) ---
  /** Statt der Tabelle eine eigene Darstellung in der Mitte (z. B. der Balkenplan) – Rahmen, Suche, Karte und Anlegen bleiben. */
  mitte?: (p: Mitte) => JSX.Element;
  /** Beschriftung des Neu-Knopfs, wenn die eigene Mitte etwas anderes anlegt (z. B. „Gewerk“ statt „Beteiligte:r“) – mit setNeu der Mitte. */
  neuTitel?: string;
  /** kein allgemeiner „Neu“-Knopf (die eigene Mitte bringt ihre eigenen, z. B. „Bieter:in“) */
  ohneNeu?: boolean;
  /** Die Einträge auch als Kacheln: was in einer Kachel steht. Die Ansicht bietet dann Tabelle oder Kacheln zum Umschalten (am Handy zuerst Kacheln). */
  kachel?: (z: Zeile) => JSX.Element;
  /** Die Tabelle wie eine Liste zum Ausfüllen (z. B. die Türliste): Spaltensätze als Reiter über der Tabelle (der letzte ohne Spalten
   *  = alle Felder in ihrer Reihenfolge), Gruppen über den Spaltenköpfen, Zeilennummern, feste Spalten, ohne Filterzeile, Hinweis darunter. */
  tabelle?: { saetze?: Spaltensatz[]; excel?: boolean /* Bedienung wie in Excel */; gruppenKopf?: boolean; zeilenNummern?: boolean; festeSpalten?: string[]; ohneFilterzeile?: boolean; hinweis?: string };
  /** Eigene Darstellung einer Tabellenzelle; ohne Rückgabe gilt die übliche. */
  zelle?: (f: Feld, z: Zeile) => JSX.Element | undefined;
  /** Zusätzliche Punkte im Kontextmenü einer Zeile (insgesamt bleiben es höchstens 9). */
  /** Mehrere wählen (Haken, schwebende Leiste unten): die Befehle des Moduls für die Gewählten – dazu kommen Excel und Papierkorb. */
  auswahl?: (h: AuswahlHilfen) => AuswahlBefehl[];
  zeilenMenue?: (z: Zeile) => Menuepunkt[];
  // --- Links ---
  /** Statt des Baums eine eigene Darstellung links (z. B. Kalender und Abschnitte im Bautagebuch). */
  links?: (p: Mitte) => JSX.Element;
  linksTitel?: string | ((p: Mitte) => string);   // Überschrift links (Funktion: z. B. Projekt und Anzahl)
  /** Die eigene Darstellung links steht über den Ansichten der App (wie im bisherigen Bautagebuch: Kalender und Berichte oben). */
  linksZuerst?: boolean;
  // --- Details (rechts), eigene ---
  /** Statt der Detailkarte des gewählten Eintrags etwas anderes rechts; ohne Rückgabe bleibt der Platz rechts leer. */
  details?: (z: Zeile, heftzwecke: () => JSX.Element, standard: () => JSX.Element) => JSX.Element | undefined;   // heftzwecke: die eine Heftzwecke der rechten Seite (in den eigenen Kopf setzen); standard: die Karte, die sonst stünde
  /** Was rechts steht, solange nichts gewählt ist (Vorgabe: „Einen Eintrag anklicken …“). */
  detailsHinweis?: string;
  /** Weitere Reiter rechts neben „Details“ (wie bisher im Bauzeitenplan „Planung“) – auch ohne gewählten Eintrag da; wahl/onWahl: welcher gilt.
   *  Wird ein Eintrag gewählt, springt die Ansicht auf „Details“. */
  detailsReiter?: (p: Mitte) => { reiter: KartenReiter[]; wahl: () => string | null; onWahl: (titel: string | null) => void };   // wahl: Titel des Reiters, null = Details
  // --- Baum (links) ---
  /** Zeichen vor einem Knoten im Baum. */
  baumSymbol?: (k: Knoten) => string | undefined;
  // --- Anlegen ---
  /** Vorbelegung für einen neuen Eintrag (z. B. nächste Nummer, heutiges Datum). Bekommt die Einträge, die gerade zur Auswahl gehören. */
  neuVorgabe?: (vorhandene: Zeile[], schon: Record<string, unknown>) => Record<string, string | number | boolean | null>;   // schon: was der neue Eintrag ohnehin bekommt (Zusammenhang, Ast des Baums)
  // --- Menüleiste ---
  /** Zusätzliche Knöpfe in der Menüleiste dieser Ansicht. Bekommt den Zusammenhang (Projekt, Version). */
  knoepfe?: (zusammenhang: Record<string, string | number | boolean | null>) => Knopf[];
  /** Seite statt der leeren Liste (wie im bisherigen Bauportal: großer Titel, ein Satz, Knöpfe); neu = „von Hand anlegen“. */
  leer?: (zusammenhang: Record<string, string | number | boolean | null>, neu: () => void) => JSX.Element;
}
