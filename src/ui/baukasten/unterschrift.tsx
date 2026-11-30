// Baustein „Unterschrift“ (wie bisher „✍ Unterschreiben“): mit Maus oder Finger zeichnen oder die gespeicherte nehmen („Meine
// Unterschrift“ aus Mein Konto), auch für eine andere Person am Gerät (z. B. die Bieter:in in der Angebotsbesprechung).
// Ergebnis: ein Bild auf dem Server (server/bild.ts) – gesetzt wird es als Skizzenstrich der Form „bild“ (Baustein Skizze).
import { Show, createEffect, createResource, createSignal, onMount } from 'solid-js';
import { Dialog } from './dialog';
import { FeldEingabe } from './feld';
import { ich, ruf } from '../unterbau/api';
import { hinweis } from '../unterbau/meldungen';

const pngSenden = async (pfad: string, png: Blob): Promise<{ id?: string }> => {
  const r = await fetch(pfad, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'image/png' }, body: png });
  const j = await r.json().catch(() => ({})) as { id?: string; fehler?: string };
  if (!r.ok) throw new Error(j.fehler ?? `Fehler ${r.status}`);
  return j;
};

/** Das Zeichenfeld: dunkle Linie auf hellem Grund, „Neu“ leert es. bild() liefert das PNG, solange etwas gezeichnet ist. */
export function Zeichenfeld(p: { bereit: (f: { bild: () => Promise<Blob | null>; leer: () => boolean; neu: () => void }) => void }) {
  let flaeche!: HTMLCanvasElement;
  let gemalt = false, zug: { x: number; y: number } | null = null;
  const stift = () => { const c = flaeche.getContext('2d')!; c.lineWidth = 2.6 * (flaeche.width / flaeche.clientWidth); c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = '#1b2a4a'; return c; };
  const punkt = (e: PointerEvent) => { const r = flaeche.getBoundingClientRect(); return { x: (e.clientX - r.left) * (flaeche.width / r.width), y: (e.clientY - r.top) * (flaeche.height / r.height) }; };
  const neu = () => { flaeche.getContext('2d')!.clearRect(0, 0, flaeche.width, flaeche.height); gemalt = false; };
  onMount(() => {
    flaeche.width = 900; flaeche.height = 300;
    p.bereit({ leer: () => !gemalt, neu, bild: () => (gemalt ? new Promise((ok) => flaeche.toBlob((b) => ok(b), 'image/png')) : Promise.resolve(null)) });
  });
  return (
    <div class="unterschrift-feld">
      <canvas ref={flaeche} aria-label="Hier unterschreiben"
        onPointerDown={(e) => { e.preventDefault(); flaeche.setPointerCapture(e.pointerId); zug = punkt(e); const c = stift(); c.beginPath(); c.arc(zug.x, zug.y, c.lineWidth / 2, 0, 7); c.fill(); gemalt = true; }}
        onPointerMove={(e) => { if (!zug) return; const q = punkt(e), c = stift(); c.beginPath(); c.moveTo(zug.x, zug.y); c.lineTo(q.x, q.y); c.stroke(); zug = q; }}
        onPointerUp={() => { zug = null; }} onPointerCancel={() => { zug = null; }} />
      <span class="unterschrift-linie" aria-hidden="true" />
      <button class="knopf klein still" onClick={neu}>Neu</button>
    </div>
  );
}

export interface Gesetzt { bild: string; text: string }

/** Unterschreiben: zeichnen oder „Meine Unterschrift“; darunter Name und Datum. onFertig bekommt das Bild – setzen tut der Aufrufer. */
/** anderer: vorgegeben, wer unterschreibt – '' ich, sonst der Name einer anderen Person (z. B. „Bieter:in“ aus der Reihe beim Digital-Unterschreiben). */
export function UnterschriftFenster(p: { onFertig: (g: Gesetzt) => void; onZu: () => void; anderer?: string }) {
  const [meine] = createResource(async () => (await fetch('/api/konto/unterschrift', { credentials: 'same-origin' })).ok);
  const [wie, setWie] = createSignal<'zeichnen' | 'meine'>('zeichnen');
  createEffect(() => { if (meine() && !p.anderer && wer() === 'ich') setWie('meine'); });   // wer eine gespeicherte hat, nimmt sie gleich
  // wer unterschreibt: ich (zeichnen oder meine gespeicherte) – oder jemand anderes am Gerät, mit Namen (immer selbst zeichnen)
  const [wer, setWer] = createSignal<'ich' | 'andere'>(p.anderer ? 'andere' : 'ich');
  const [name, setName] = createSignal(p.anderer ?? '');
  const [merken, setMerken] = createSignal(false);
  const [laeuft, setLaeuft] = createSignal(false);
  let feld: { bild: () => Promise<Blob | null>; leer: () => boolean; neu: () => void } | undefined;
  const fremd = () => wer() === 'andere';
  const ok = async () => {
    setLaeuft(true);
    try {
      let id: string;
      if (wie() === 'meine') id = (await ruf<{ id: string }>('/api/konto/unterschrift/verwenden', {})).id;
      else {
        const png = await feld?.bild();
        if (!png) { hinweis('Bitte erst im Feld unterschreiben.', { art: 'fehler' }); return; }
        id = (await pngSenden('/api/bild', png)).id!;
        if (merken() && !fremd()) await pngSenden('/api/konto/unterschrift', png);
      }
      const tag = new Date().toLocaleDateString('de-DE');
      p.onFertig({ bild: id, text: [fremd() ? name().trim() : ich().name, tag].filter(Boolean).join(' · ') });
    } catch (err) { hinweis((err as Error).message, { art: 'fehler' }); }
    finally { setLaeuft(false); }
  };
  return (
    <Dialog titel="Unterschreiben" breit ueberAnsehen onAbbrechen={p.onZu} knoepfe={<>
      <button class="knopf" onClick={p.onZu}>Abbrechen</button>
      <button class="knopf haupt" disabled={laeuft()} onClick={() => void ok()}>{laeuft() ? 'Einen Moment …' : 'Weiter: Stelle antippen'}</button></>}>
      <div class="unterschrift">
        <FeldEingabe feld={{ name: 'wer', titel: 'Wer unterschreibt?', art: 'auswahl', optionen: [{ wert: 'ich', titel: `Ich (${ich().name})` }, { wert: 'andere', titel: 'Jemand anderes hier am Gerät' }] }}
          wert={wer()} onWert={(w) => { setWer(w === 'andere' ? 'andere' : 'ich'); if (w === 'andere') setWie('zeichnen'); }} />
        <Show when={fremd()}><FeldEingabe feld={{ name: 'name', titel: 'Name (steht mit dem Datum darunter)', art: 'text' }} wert={name()} onWert={(w) => setName(String(w ?? ''))} /></Show>
        <Show when={meine() && !fremd()}>
          <FeldEingabe feld={{ name: 'wie', titel: 'Unterschrift', art: 'auswahl', optionen: [{ wert: 'zeichnen', titel: 'Hier zeichnen' }, { wert: 'meine', titel: 'Meine gespeicherte' }] }}
            wert={wie()} onWert={(w) => setWie(w === 'meine' ? 'meine' : 'zeichnen')} />
        </Show>
        <Show when={wie() === 'zeichnen'} fallback={<img class="unterschrift-meine" src={`/api/konto/unterschrift?v=${Date.now()}`} alt="Meine gespeicherte Unterschrift" />}>
          <Zeichenfeld bereit={(f) => { feld = f; }} />
          <Show when={!fremd()}><FeldEingabe feld={{ name: 'merken', titel: 'Als meine Unterschrift speichern (Mein Konto)', art: 'ja_nein' }} wert={merken()} onWert={(w) => setMerken(!!w)} /></Show>
        </Show>
        <p class="still-text klein-text">Danach auf die Stelle im Ausdruck tippen, an die die Unterschrift kommt. Sie liegt als eigene Ebene darauf – „Meinen letzten Strich löschen“ nimmt sie wieder weg.</p>
      </div>
    </Dialog>
  );
}

/** Mein Konto: die eigene Unterschrift zeichnen, ansehen, löschen. */
export function MeineUnterschrift() {
  const [stand, setStand] = createSignal(0);
  const [da] = createResource(stand, async () => (await fetch('/api/konto/unterschrift', { credentials: 'same-origin' })).ok);
  const [neu, setNeu] = createSignal(false);
  let feld: { bild: () => Promise<Blob | null>; leer: () => boolean; neu: () => void } | undefined;
  const speichern = async () => {
    const png = await feld?.bild();
    if (!png) { hinweis('Bitte erst im Feld unterschreiben.', { art: 'fehler' }); return; }
    try { await pngSenden('/api/konto/unterschrift', png); setNeu(false); setStand(stand() + 1); hinweis('Unterschrift gespeichert.'); }
    catch (err) { hinweis((err as Error).message, { art: 'fehler' }); }
  };
  const weg = async () => { try { await ruf('/api/konto/unterschrift/weg', {}); setStand(stand() + 1); } catch (err) { hinweis((err as Error).message, { art: 'fehler' }); } };
  return (
    <section class="meine-unterschrift">
      <h3>Meine Unterschrift</h3>
      <p class="still-text klein-text">Zum Unterschreiben in der Druckvorschau und auf PDFs (Skizzieren → Unterschreiben). Sie liegt nur für dich gespeichert.</p>
      <Show when={!neu()} fallback={<><Zeichenfeld bereit={(f) => { feld = f; }} />
        <div class="reihe"><button class="knopf" onClick={() => setNeu(false)}>Abbrechen</button><button class="knopf haupt" onClick={() => void speichern()}>Speichern</button></div></>}>
        <Show when={da()} fallback={<p class="still-text">Noch keine gespeichert.</p>}><img class="unterschrift-meine" src={`/api/konto/unterschrift?v=${stand()}`} alt="Meine Unterschrift" /></Show>
        <div class="reihe"><button class="knopf" onClick={() => setNeu(true)}>{da() ? 'Neu unterschreiben' : 'Unterschrift hinterlegen'}</button>
          <Show when={da()}><button class="knopf still" onClick={() => void weg()}>Löschen</button></Show></div>
      </Show>
    </section>
  );
}
