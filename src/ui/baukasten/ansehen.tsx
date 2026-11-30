// Baustein „Ansehen“: Fotos und PDFs im Fenster des Bauportals ansehen und blättern – nie ein neuer Tab oder der Betrachter des
// Browsers (wie im bisherigen Bauportal: am Handy käme man sonst nicht zurück). ‹ › , Pfeiltasten und Wischen gehen durch die Reihe,
// Esc oder × schließt, „Herunterladen“ holt das Original. Aufruf: ansehen([{ url, name, typ }], start).
import { Show, createEffect, createResource, createSignal, onCleanup, onMount } from 'solid-js';
import { PdfAnsicht } from './pdfansicht';
import { Zeichen } from './zeichen';
import { Dialog } from './dialog';
import { darf, ruf, zustand } from '../unterbau/api';
import { base64 } from './bilder';
import { hinweis } from '../unterbau/meldungen';
import { angeheftet } from '../../kern/skizze';
import { Skizzenwerkzeug, WERKZEUG_AB_WERK, auswahl, gemeinsam, nachStrich, pdfMitSkizze, Skizzenebene, strichSpeichern, striche, zeigerAlsStriche, type Zeiger } from './skizze';

/** skizze: auf dieses PDF lässt sich skizzieren (E3, 27.11.2026) – die Striche liegen als eigene Ebene darauf (Ziel, Projekt). */
export interface Ansehbar { url: string; name: string; typ: 'bild' | 'pdf'; skizze?: { projekt: string; ziel: string } }
const [reihe, setReihe] = createSignal<{ l: Ansehbar[]; i: number } | null>(null);
export const ansehen = (l: Ansehbar[], start = 0) => { if (l.length) setReihe({ l, i: Math.max(0, Math.min(l.length - 1, start)) }); };
/** Art nach dem Dateinamen: Bild, PDF – sonst nichts zum Ansehen (dann lädt der Aufrufer die Datei herunter). */
export const ansehArt = (name: string): Ansehbar['typ'] | null => (/\.(jpe?g|png|webp|gif)$/i.test(name) ? 'bild' : /\.pdf$/i.test(name) ? 'pdf' : null);

/** Eine Datei öffnen wie überall im Bauportal: Fotos und PDFs ansehen (mit den übrigen der Liste zum Blättern), alles andere herunterladen. */
export function dateiZeigen(liste: { name: string; url: string; laden: string; skizze?: Ansehbar['skizze'] }[], name: string): void {
  const d = liste.find((x) => x.name === name); if (!d) return;
  if (!ansehArt(name)) { const a = document.createElement('a'); a.href = d.laden; a.download = name; a.click(); return; }
  const l = liste.filter((x) => ansehArt(x.name));
  ansehen(l.map((x) => ({ url: x.url, name: x.name, typ: ansehArt(x.name)!, skizze: x.skizze })), l.indexOf(d));
}

export function Ansehen() {
  const jetzt = () => { const r = reihe(); return r ? r.l[r.i] : undefined; };
  const schritt = (d: -1 | 1) => { const r = reihe(); if (r && r.l[r.i + d]) { setSkizzieren(false); setReihe({ ...r, i: r.i + d }); } };
  const zu = () => { setSkizzieren(false); setReihe(null); };
  // Ansehen · Skizzieren (E1): je Seite eine Ebene mit den Strichen, gezeichnet in Tausendsteln der Seitenbreite
  const [skizzieren, setSkizzieren] = createSignal(false);
  const [werkzeug, setWerkzeug] = createSignal(WERKZEUG_AB_WERK);
  const skizze = () => (jetzt()?.typ === 'pdf' ? jetzt()!.skizze : undefined);
  const kannSkizzieren = () => !!skizze() && darf('skizzenstrich', 'schreiben');
  const aufDatei = () => (skizze() ? striche(skizze()!.ziel) : []);
  const [mit, setMit] = createSignal<{ zeiger: () => Zeiger[]; zeigen: (anker: string, x: number, y: number) => void } | null>(null);
  createEffect(() => { const s = skizze(); if (!skizzieren() || !s) { setMit(null); return; } setMit(gemeinsam(s.ziel)); onCleanup(() => setMit(null)); });
  // Skizzieren: die Zeichenebene über den Seiten (Maße in Tausendsteln der Seitenbreite) – die Seiten selbst werden nie neu gezeichnet
  const zeichenebene = () => <Skizzenebene an={skizzieren} werkzeug={werkzeug} dicke={2.5} jePx={(a) => 1000 / a.getBoundingClientRect().width}
    striche={() => angeheftet(aufDatei()).map((x) => ({ ...x, gewaehlt: !!x.id && auswahl().has(x.id) }))} zeiger={() => zeigerAlsStriche(mit()?.zeiger() ?? [], 6)}
    onStrich={(anker, st) => { const s = skizze(); if (s) strichSpeichern(s.projekt, s.ziel, anker, st); setWerkzeug(nachStrich(werkzeug())); }} onZeigen={(anker, x, y) => mit()?.zeigen(anker, x, y)} />;
  const [frage, setFrage] = createSignal(false);
  const taste = (e: KeyboardEvent) => {
    if (!reihe()) return;
    if (e.key === 'Escape') { e.preventDefault(); zu(); } else if (e.key === 'ArrowLeft') { e.preventDefault(); schritt(-1); } else if (e.key === 'ArrowRight') { e.preventDefault(); schritt(1); }
  };
  onMount(() => { addEventListener('keydown', taste, true); onCleanup(() => removeEventListener('keydown', taste, true)); });
  let wischX = 0;
  const [pdf] = createResource(() => (jetzt()?.typ === 'pdf' ? jetzt()!.url : false), async (url) => (await fetch(url)).blob());
  const original = () => { const j = jetzt(); if (!j) return; const a = document.createElement('a'); a.href = j.url + (j.url.includes('?') ? '&' : '?') + 'laden=1'; a.download = j.name; a.click(); };
  // „mit Skizze?“ (E4): nur, wenn auf dem PDF skizziert ist – dann entsteht das PDF mit den Strichen hier auf dem Gerät
  const laden = () => (aufDatei().length ? setFrage(true) : original());
  const mitSkizze = async () => {
    setFrage(false);
    const j = jetzt(), b = pdf(); if (!j || !b) return;
    let neu: Uint8Array;
    try { neu = await pdfMitSkizze(new Uint8Array(await b.arrayBuffer()), aufDatei()); }
    catch (err) { hinweis(`Das PDF mit Skizze ließ sich nicht erzeugen: ${(err as Error).message}`, { art: 'fehler' }); return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([neu as BlobPart], { type: 'application/pdf' })); a.download = j.name.replace(/\.pdf$/i, ' (mit Skizze).pdf'); a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  };
  // „In den Plan übernehmen“ (E3): das PDF mit den Kommentaren neben den Plan im Projektordner – nur für Dateien dort
  const planPfad = () => { const z = skizze()?.ziel ?? ''; return z.startsWith('datei:') && !z.startsWith('datei:dokument/') ? z.slice(6) : ''; };
  const test = () => zustand()?.umgebung === 'test';
  const [laeuft, setLaeuft] = createSignal(false);
  const uebernehmen = async () => {
    const s = skizze(), b = pdf(); if (!s || !b) return;
    setLaeuft(true);
    try {
      const neu = await pdfMitSkizze(new Uint8Array(await b.arrayBuffer()), aufDatei());
      const r = await ruf<{ pfad: string }>('/api/ablage/kommentiert', { projekt: s.projekt, pfad: planPfad(), inhalt: await base64(new Blob([neu as BlobPart])) });
      hinweis(`Neben den Plan gelegt: ${r.pfad}`);
    } catch (err) { hinweis((err as Error).message, { art: 'fehler' }); }
    finally { setLaeuft(false); }
  };
  return (
    <Show when={reihe() && jetzt()}>{(_) => (
      <div class="ansehen" role="dialog" aria-modal="true" aria-label={`Ansehen: ${jetzt()!.name}`}
        onPointerDown={(e) => { wischX = e.clientX; }} onPointerUp={(e) => { const d = e.clientX - wischX; if (!skizzieren() && e.pointerType !== 'mouse' && Math.abs(d) > 60) schritt(d < 0 ? 1 : -1); }}>
        <div class="ansehen-kopf">
          <button class="knopf still auf-dunkel ohne-rand" aria-label="Voriges" disabled={reihe()!.i <= 0} onClick={() => schritt(-1)}><Zeichen name="links" groesse={20} /></button>
          <span class="ansehen-zahl">{reihe()!.i + 1} von {reihe()!.l.length}</span>
          <button class="knopf still auf-dunkel ohne-rand" aria-label="Nächstes" disabled={reihe()!.i >= reihe()!.l.length - 1} onClick={() => schritt(1)}><Zeichen name="rechts" groesse={20} /></button>
          <span class="ansehen-name">{jetzt()!.name}</span>
          <Show when={kannSkizzieren()}>
            <button class="knopf still auf-dunkel ohne-rand" aria-pressed={skizzieren()} title={skizzieren() ? 'Zurück zum Ansehen' : 'Auf dem PDF skizzieren'} onClick={() => setSkizzieren(!skizzieren())}>{skizzieren() ? 'Ansehen' : '✏️ Skizzieren'}</button>
          </Show>
          <button class="knopf still auf-dunkel ohne-rand" aria-label="Herunterladen" title="Original herunterladen" onClick={laden}><Zeichen name="export" groesse={18} /></button>
          <button class="knopf still auf-dunkel ohne-rand" aria-label="Schließen" title="Schließen (Esc)" onClick={zu}><Zeichen name="schliessen" groesse={20} /></button>
        </div>
        <div class="ansehen-inhalt">
          <Show when={jetzt()!.typ === 'bild'} fallback={<Show when={pdf()} fallback={<p class="still-text">PDF wird geladen …</p>}>{(b) => <PdfAnsicht inhalt={b()} titel={jetzt()!.name} darueber={skizze() ? zeichenebene() : undefined} />}</Show>}>
            <img src={jetzt()!.url} alt={jetzt()!.name} />
          </Show>
          <Show when={skizzieren() && skizze()}>{(s) => <div class="ansehen-skizze"><Skizzenwerkzeug ziel={s().ziel} wert={werkzeug()} onWert={setWerkzeug} />
            <Show when={planPfad()}><button class="knopf" disabled={laeuft() || !aufDatei().length || test()} title={test() ? 'Der Testserver darf den Dateiserver nur lesen – übernehmen geht auf dem Produktivserver' : 'Ein PDF mit den Kommentaren neben den Plan legen (kein neuer Planindex)'}
              onClick={() => void uebernehmen()}>{laeuft() ? 'Wird übernommen …' : 'In den Plan übernehmen'}</button></Show></div>}</Show>
        </div>
        <Show when={frage()}>
          <Dialog titel="Mit Skizze?" ueberAnsehen onAbbrechen={() => setFrage(false)} knoepfe={<>
            <button class="knopf" onClick={() => setFrage(false)}>Abbrechen</button>
            <button class="knopf" onClick={() => { setFrage(false); original(); }}>Ohne Skizze</button>
            <button class="knopf haupt" onClick={() => void mitSkizze()}>Mit Skizze</button></>}>
            <p>Auf diesem PDF ist skizziert ({aufDatei().length} {aufDatei().length === 1 ? 'Strich' : 'Striche'}). Soll die Skizze mit ins PDF?</p>
          </Dialog>
        </Show>
      </div>
    )}</Show>
  );
}
