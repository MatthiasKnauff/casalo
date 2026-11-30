// Baustein „Tabelle einlesen“: eine Excel- oder CSV-Datei als Einträge eines Objekts einlesen – Datei wählen → je Spalte das Feld
// zuordnen (Vorschlag aus Titel und Kurztitel der Felder, mit Beispielwert) → Vorschau → „Einlesen“ legt alles mit einem
// Rückgängig an. Werte wie getippt: Auswahl nach Titel, Ja/Nein aus „x“, Mehrfach aus Stichwörtern, Zahlen mit Komma (kern/werttext).
// Gelesen wird im Gerät – die Datei geht nirgends hin. Dieselbe Einlesung für jede Liste (Fenster- & Türliste, Adressen …).
// Stellschrauben: eigene Erkennung der Spalten, Nachbereiten je Zeile, schon Vorhandenes erkennen (dann ergänzen · überspringen ·
// doppelt anlegen – ergänzen füllt nur leere Felder), Hinweis, welche Spalte nicht fehlen darf.
import { For, Show, createMemo, createSignal } from 'solid-js';
import type { Vorlage } from '../../kern/befehl';
import type { Feld, ObjektModell, Werte } from '../../kern/modell';
import { tabelleLesen, type Tabelle } from '../../kern/tabellendatei';
import { nurLeereFuellen, wertAusText } from '../../kern/werttext';
import { ausfuehrenMehrere, sicht } from '../unterbau/abgleich';
import { neueKennung } from '../unterbau/api';
import { hinweis } from '../unterbau/meldungen';
import { Auswahlliste } from './auswahlliste';
import { Dialog } from './dialog';
import { TABELLEN, dateiWaehlen } from './dateiwahl';
import { anzeige } from './feld';

/** Was eingelesen wird: in welches Objekt, welche Felder zur Wahl stehen, was jeder neue Eintrag bekommt (Zusammenhang), welche
 *  Felder die Vorschau zeigt. */
export interface Einlesung {
  modell: ObjektModell; felder: Feld[]; fest: Werte; vorschau: string[];
  vorschlagen?: (kopf: string[]) => string[];          // Feld je Spalte (sonst nach Titel, Kurztitel, Name)
  nachbereiten?: (w: Werte) => Werte | null;           // je Zeile, nach dem Lesen der Werte – null: Zeile fällt weg
  vorhanden?: (w: Werte) => string | undefined;        // Kennung des Eintrags, den es schon gibt
  braucht?: { felder: string[]; text: string };        // mindestens eins dieser Felder muss zugeordnet sein
  hinweis?: string;                                    // unter der Vorschau
  titel?: string;                                      // „<titel> einlesen“ (sonst die Mehrzahl des Objekts, z. B. Türen)
}
export type Aktion = 'neu' | 'ergaenzen' | 'ueberspringen' | 'doppelt';
const AKTIONEN: { wert: Aktion; titel: string }[] = [{ wert: 'ergaenzen', titel: 'ergänzen' }, { wert: 'ueberspringen', titel: 'überspringen' }, { wert: 'doppelt', titel: 'doppelt anlegen' }];
const [offen, setOffen] = createSignal<{ name: string; t: Tabelle; e: Einlesung } | null>(null);

export function tabelleEinlesen(e: Einlesung): void {
  dateiWaehlen(TABELLEN, async (d) => {
    try { setOffen({ name: d.name, t: await tabelleLesen(d.name, new Uint8Array(await d.arrayBuffer())), e }); }
    catch (err) { hinweis((err as Error).message, { art: 'fehler' }); }
  });
}

const einfach = (s: string) => s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]/g, '');
/** Feld je Spalte vorschlagen: Spaltenkopf gleich Titel, Kurztitel oder Name – sonst der Anfang des Titels. */
export function zuordnungVorschlagen(kopf: string[], felder: Feld[]): string[] {
  const genommen = new Set<string>();
  return kopf.map((k) => {
    const x = einfach(k); if (!x) return '';
    const f = felder.find((f) => !genommen.has(f.name) && [f.titel, f.kurz ?? '', f.name].some((t) => einfach(t) === x))
      ?? felder.find((f) => !genommen.has(f.name) && x.length >= 3 && (einfach(f.titel).startsWith(x) || x.startsWith(einfach(f.kurz ?? f.titel))));
    if (f) genommen.add(f.name);
    return f?.name ?? '';
  });
}

function EinlesenFenster(p: { name: string; t: Tabelle; e: Einlesung }) {
  const [zuordnung, setZuordnung] = createSignal(p.e.vorschlagen?.(p.t.kopf) ?? zuordnungVorschlagen(p.t.kopf, p.e.felder));
  const [aktion, setAktion] = createSignal<Record<number, Aktion>>({});   // geänderte Aktion bei „schon da“
  const [aus, setAus] = createSignal<Set<number>>(new Set());   // abgewählte Zeilen
  const feld = (n: string) => p.e.felder.find((f) => f.name === n);
  const zeilen = createMemo(() => p.t.zeilen.flatMap((z) => {
    const roh: Werte = {}, falsch: string[] = [];
    zuordnung().forEach((n, i) => { const f = feld(n); if (!f || !z[i]?.trim()) return; const w = wertAusText(f, z[i]!); if (w === undefined) falsch.push(`${f.titel}: „${z[i]}“`); else roh[n] = w; });
    const werte = p.e.nachbereiten ? p.e.nachbereiten(roh) : roh;
    if (!werte) return [];
    const vorhanden = p.e.vorhanden?.(werte);
    return [{ werte, falsch, vorhanden, aktion: (vorhanden ? 'ergaenzen' : 'neu') as Aktion }];
  }));
  const aktionVon = (i: number) => aktion()[i] ?? zeilen()[i]!.aktion;
  const zaehl = createMemo(() => {
    const z = { neu: 0, ergaenzen: 0, ueberspringen: 0 };
    zeilen().forEach((_, i) => { if (aus().has(i)) return; const a = aktionVon(i); if (a === 'ueberspringen') z.ueberspringen++; else if (a === 'ergaenzen') z.ergaenzen++; else z.neu++; });
    return z;
  });
  const anzahl = () => zaehl().neu + zaehl().ergaenzen;
  const beispiel = (i: number) => p.t.zeilen.find((z) => z[i])?.[i] ?? '';
  const einlesen = () => {
    const befehle: Vorlage[] = zeilen().flatMap((z, i): Vorlage[] => {
      if (aus().has(i)) return [];
      const a = aktionVon(i);
      if (a === 'ueberspringen') return [];
      if (a === 'ergaenzen' && z.vorhanden) {
        const w = nurLeereFuellen(sicht[p.e.modell.name]?.[z.vorhanden]?.werte ?? {}, z.werte, Object.keys(p.e.fest));
        return Object.keys(w).length ? [{ objekt: p.e.modell.name, art: 'aendern', objektId: z.vorhanden, werte: w }] : [];
      }
      return [{ objekt: p.e.modell.name, art: 'anlegen', objektId: neueKennung(), werte: { ...z.werte, ...p.e.fest } }];
    });
    if (befehle.length) ausfuehrenMehrere(befehle, `${p.name} eingelesen`);
    const z = zaehl();
    hinweis(p.e.vorhanden ? `${z.neu} angelegt, ${z.ergaenzen} ergänzt${z.ueberspringen ? `, ${z.ueberspringen} übersprungen` : ''} – ein Rückgängig nimmt alles zurück.`
      : `${befehle.length} ${befehle.length === 1 ? 'Zeile' : 'Zeilen'} eingelesen – ein Rückgängig nimmt alles zurück.`);
    setOffen(null);
  };
  const fehlt = () => !!p.e.braucht && !p.e.braucht.felder.some((n) => zuordnung().includes(n));
  const optionen = [{ wert: '', titel: '– nicht einlesen –' }, ...p.e.felder.map((f) => ({ wert: f.name, titel: f.gruppe ? `${f.gruppe}: ${f.titel}` : f.titel }))];
  return (
    <Dialog titel={`${p.e.titel ?? p.e.modell.titelMehrzahl} einlesen – ${p.name}`} gross onAbbrechen={() => setOffen(null)} geaendert={() => true}
      knoepfe={<><button class="knopf" onClick={() => setOffen(null)}>Abbrechen</button><button class="knopf haupt" disabled={!anzahl() || fehlt()} onClick={einlesen}>{p.e.vorhanden ? `Einlesen (${zaehl().neu} neu${zaehl().ergaenzen ? `, ${zaehl().ergaenzen} ergänzen` : ''})` : `Einlesen (${anzahl()})`}</button></>}>
      <div class="einlesen">
        <h3>Spalten zuordnen</h3>
        <div class="einlesen-spalten">
          <For each={p.t.kopf}>{(k, i) => (
            <div class="einlesen-spalte" classList={{ leer: !zuordnung()[i()] }}>
              <b>{k || `Spalte ${i() + 1}`}</b><small>{beispiel(i())}</small>
              <Auswahlliste titel={`Spalte ${k || i() + 1}`} wert={zuordnung()[i()] ?? ''} optionen={optionen}
                onWert={(w) => setZuordnung(zuordnung().map((x, j) => (j === i() ? w : x === w && w ? '' : x)))} />
            </div>
          )}</For>
        </div>
        <Show when={fehlt()}><p class="feld-fehler">{p.e.braucht!.text}</p></Show>
        <h3>Vorschau – {zeilen().length} {zeilen().length === 1 ? p.e.modell.titel : p.e.modell.titelMehrzahl}</h3>
        <div class="einlesen-liste">
          <table class="einlesen-tabelle">
            <thead><tr><th /><For each={p.e.vorschau.map(feld).filter((f): f is Feld => !!f)}>{(f) => <th>{f.kurz ?? f.titel}</th>}</For><th /></tr></thead>
            <tbody>
              <For each={zeilen()}>{(z, i) => (
                <tr classList={{ aus: aus().has(i()), schon: !!z.vorhanden }}>
                  <td><input type="checkbox" checked={!aus().has(i())} aria-label={`Zeile ${i() + 1} einlesen`} onChange={(e) => { const s = new Set(aus()); if (e.currentTarget.checked) s.delete(i()); else s.add(i()); setAus(s); }} /></td>
                  <For each={p.e.vorschau.map(feld).filter((f): f is Feld => !!f)}>{(f) => <td>{anzeige(f, z.werte[f.name])}</td>}</For>
                  <td><div class="einlesen-aktion">
                    <Show when={z.falsch.length}><span class="feld-fehler klein-text" title={z.falsch.join(' · ')}>{z.falsch.length} Wert{z.falsch.length === 1 ? '' : 'e'} passt nicht </span></Show>
                    <Show when={p.e.vorhanden}><Show when={z.vorhanden} fallback={<span class="still-text klein-text">neu</span>}>
                      <span class="still-text klein-text">schon da · </span>
                      <Auswahlliste titel={`Zeile ${i() + 1}: schon da`} wert={aktionVon(i())} optionen={AKTIONEN} onWert={(w) => setAktion({ ...aktion(), [i()]: w as Aktion })} />
                    </Show></Show></div></td>
                </tr>
              )}</For>
            </tbody>
          </table>
        </div>
        <p class="still-text klein-text">Werte wie getippt: Auswahl nach ihrem Titel, Ja/Nein aus „x“ oder „ja“, mehrere Angaben mit Komma getrennt. Was nicht passt, bleibt leer.{p.e.vorhanden ? ' „Ergänzen“ füllt nur leere Felder – was in Casalo schon steht, bleibt.' : ''}{p.e.hinweis ? ` ${p.e.hinweis}` : ''}</p>
      </div>
    </Dialog>
  );
}

export function TabelleEinlesen() {
  return <Show when={offen()}>{(o) => <EinlesenFenster name={o().name} t={o().t} e={o().e} />}</Show>;
}
