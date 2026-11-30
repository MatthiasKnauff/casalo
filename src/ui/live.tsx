// Live-Hilfe (wie bisher am „?“): Bildschirm teilen – wer im Büro hilft, sieht die Ansicht, zeigt mit einem roten Zeiger und schreibt.
// Teilende: oben eine Leiste („Du teilst deinen Bildschirm · Name sieht zu“, Chat, Beenden), der Zeiger der Helfenden und ein
// kleiner Chat. Etwa ein Bild je Sekunde, nur wenn sich etwas geändert hat (spätestens alle 5 s). Helfende (Bereich „System“):
// „?“ → Live-Hilfe – wer wartet, großes Fenster mit dem Bild, Klick ins Bild setzt den Zeiger, Text am Zeiger, Chat, Erledigt.
// Bild und Zeiger liegen nur im Speicher des Servers (server/live.ts) und sind mit dem Ende weg.
import { For, Show, createEffect, createSignal, onCleanup, onMount, type JSX } from 'solid-js';
import { Dialog } from './baukasten/dialog';
import { rufOhneUhr } from './unterbau/api';
import { hinweis } from './unterbau/meldungen';

interface Nachricht { n: number; helfer: boolean; name: string; text: string; zeit: string }
interface Zeiger { x: number; y: number; text: string }
export interface LiveOffen { id: string; name: string; app: string; projekt: string; text: string; seit: string; helfer: string }

// ---------- Teilende ----------
const [teilen, setTeilen] = createSignal<{ id: string; strom: MediaStream } | null>(null);
export const teiltGerade = () => !!teilen();

/** Bildschirm teilen und die Helfenden rufen – true, wenn es läuft. */
export async function liveStarten(text: string, kontext: string, app: string, projekt: string): Promise<boolean> {
  if (!window.isSecureContext || !navigator.mediaDevices?.getDisplayMedia) {
    hinweis('Bildschirm teilen geht hier nicht (nur über https und in einem aktuellen Browser) – bitte „Frage stellen“ mit einem Bildschirmfoto nutzen.', { art: 'fehler' }); return false;
  }
  const strom = await navigator.mediaDevices.getDisplayMedia({ video: { displaySurface: 'browser', frameRate: 5 }, audio: false, preferCurrentTab: true, selfBrowserSurface: 'include' } as DisplayMediaStreamOptions).catch((e: Error) => {
    if (e.name !== 'NotAllowedError') hinweis(`Teilen hat nicht geklappt: ${e.message}`, { art: 'fehler' }); return null; });
  if (!strom) return false;
  try { const { id } = await rufOhneUhr<{ id: string }>('/api/live', { text, kontext, app, projekt }); setTeilen({ id, strom }); hinweis('Die Helfer im Büro sehen jetzt, dass du wartest.'); return true; }
  catch (e) { strom.getTracks().forEach((t) => t.stop()); hinweis((e as Error).message, { art: 'fehler' }); return false; }
}

export function LiveTeilen(): JSX.Element {
  return <Show when={teilen()} keyed>{(t) => <Teilen id={t.id} strom={t.strom} />}</Show>;
}

function Teilen(p: { id: string; strom: MediaStream }): JSX.Element {
  const [helfer, setHelfer] = createSignal('');
  const [zeiger, setZeiger] = createSignal<Zeiger | null>(null);
  const [zseq, setZseq] = createSignal(-1);
  const [chat, setChat] = createSignal<Nachricht[]>([]);
  const [chatOffen, setChatOffen] = createSignal(true);
  const [eingabe, setEingabe] = createSignal('');
  const video = document.createElement('video'), bild = document.createElement('canvas'), klein = document.createElement('canvas');
  klein.width = 32; klein.height = 18;
  let alt = '', zuletzt = 0, laeuft = false, aus = false;
  const ende = async (vomServer = false) => {
    if (aus) return; aus = true; clearInterval(uhr); p.strom.getTracks().forEach((t) => t.stop()); setTeilen(null);
    if (!vomServer) await rufOhneUhr(`/api/live/${p.id}/beenden`, {}).catch(() => undefined);
    hinweis(vomServer ? 'Die Live-Hilfe wurde beendet.' : 'Bildschirm wird nicht mehr geteilt.');
  };
  const takt = async () => {
    if (aus || laeuft || !video.videoWidth) return; laeuft = true;
    try {
      klein.getContext('2d')!.drawImage(video, 0, 0, 32, 18);
      const fp = klein.toDataURL('image/jpeg', 0.5);
      let b = '';
      if (fp !== alt || Date.now() - zuletzt > 5000) {   // nur wenn sich etwas geändert hat, spätestens alle 5 s
        const f = Math.min(1, 1440 / video.videoWidth); bild.width = Math.round(video.videoWidth * f); bild.height = Math.round(video.videoHeight * f);
        bild.getContext('2d')!.drawImage(video, 0, 0, bild.width, bild.height); b = bild.toDataURL('image/jpeg', 0.62); alt = fp; zuletzt = Date.now();
      }
      const r = await rufOhneUhr<{ ende: boolean; helfer?: string; zeiger?: Zeiger | null; zseq?: number; nachrichten?: Nachricht[] }>(`/api/live/${p.id}/takt`, { bild: b || undefined, seit: chat().at(-1)?.n ?? 0 });
      if (r.ende) { void ende(true); return; }
      setHelfer(r.helfer ?? '');
      if (r.zseq !== zseq()) { setZseq(r.zseq ?? 0); setZeiger(r.zeiger ?? null); }
      if (r.nachrichten?.length) { setChat((c) => [...c, ...r.nachrichten!]); setChatOffen(true); }
    } catch { /* Netz – nächster Takt */ }
    laeuft = false;
  };
  const uhr = setInterval(() => void takt(), 800);
  onMount(() => { video.srcObject = p.strom; video.muted = true; void video.play().catch(() => undefined); p.strom.getVideoTracks()[0]?.addEventListener('ended', () => void ende()); });
  onCleanup(() => { if (!aus) { aus = true; clearInterval(uhr); p.strom.getTracks().forEach((t) => t.stop()); } });
  const senden = async () => { const t = eingabe().trim(); if (!t) return; setEingabe(''); await rufOhneUhr(`/api/live/${p.id}/nachricht`, { text: t }).catch((e: Error) => hinweis(e.message, { art: 'fehler' })); };
  return (
    <>
      <div class="live-leiste" role="status"><span>🔴 <b>Du teilst deinen Bildschirm</b> · {helfer() ? `${helfer()} sieht zu` : 'wartet auf Hilfe aus dem Büro …'}</span>
        <button type="button" class="knopf klein" onClick={() => setChatOffen(!chatOffen())}>💬 Chat</button>
        <button type="button" class="knopf klein gefahr" onClick={() => void ende()}>Beenden</button></div>
      <Show when={zeiger()}>{(z) => <div class="live-zeiger fest" style={{ left: `${z().x}%`, top: `${z().y}%` }}><i /><Show when={z().text}><span>{z().text}</span></Show></div>}</Show>
      <Show when={chatOffen()}><LiveChat nachrichten={chat()} eingabe={eingabe()} setEingabe={setEingabe} senden={senden} leer="Hier schreibt, wer dir hilft." klasse="live-chat schwebend" /></Show>
    </>
  );
}

function LiveChat(p: { nachrichten: Nachricht[]; eingabe: string; setEingabe: (t: string) => void; senden: () => void; leer: string; klasse: string }): JSX.Element {
  let liste!: HTMLDivElement;
  createEffect(() => { void p.nachrichten.length; queueMicrotask(() => { liste.scrollTop = liste.scrollHeight; }); });   // Neues unten sichtbar
  return (
    <div class={p.klasse}>
      <div class="live-verlauf" ref={liste}>
        <Show when={p.nachrichten.length} fallback={<p class="still-text klein-text">{p.leer}</p>}>
          <For each={p.nachrichten}>{(m) => <p classList={{ helfer: m.helfer }}><small>{m.zeit} {m.name}</small><br />{m.text}</p>}</For>
        </Show>
      </div>
      <div class="reihe"><input value={p.eingabe} maxLength={2000} placeholder="Nachricht …" aria-label="Nachricht"
        onInput={(e) => p.setEingabe(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); p.senden(); } }} />
        <button type="button" class="knopf haupt" onClick={() => p.senden()}>Senden</button></div>
    </div>
  );
}

// ---------- Helfende ----------
export async function liveOffen(): Promise<LiveOffen[]> { return rufOhneUhr<LiveOffen[]>('/api/live/offen'); }

/** „?“ → Live-Hilfe: wer gerade wartet – anklicken öffnet das Bild. */
export function LiveHelfen(p: { onZu: () => void }): JSX.Element {
  const [liste, setListe] = createSignal<LiveOffen[]>([]);
  const [offen, setOffen] = createSignal<LiveOffen | null>(null);
  const laden = () => void liveOffen().then(setListe).catch(() => undefined);
  onMount(laden); const uhr = setInterval(laden, 3000); onCleanup(() => clearInterval(uhr));
  return (
    <Show when={offen()} keyed fallback={
      <Dialog titel="Live-Hilfe" breite={560} onAbbrechen={p.onZu} knoepfe={<button type="button" class="knopf" onClick={p.onZu}>Schließen</button>}>
        <Show when={liste().length} fallback={<p class="still-text">Gerade wartet niemand. Wer am „?“ „Live-Hilfe“ wählt, erscheint hier.</p>}>
          <ul class="live-liste"><For each={liste()}>{(l) => <li><button type="button" class="knopf" onClick={() => setOffen(l)}>
            <b>{l.name}</b> <span class="still-text">{[l.app, l.projekt].filter(Boolean).join(' · ')}{l.helfer ? ` · ${l.helfer} hilft` : ''}</span><br /><small>{l.text}</small></button></li>}</For></ul>
        </Show>
      </Dialog>}>{(l) => <Zuschauen sitzung={l} onZu={p.onZu} />}</Show>
  );
}

function Zuschauen(p: { sitzung: LiveOffen; onZu: () => void }): JSX.Element {
  const [bild, setBild] = createSignal('');
  const [stand, setStand] = createSignal('verbindet …');
  const [zeiger, setZeiger] = createSignal<Zeiger | null>(null);
  const [zeigerText, setZeigerText] = createSignal('');
  const [chat, setChat] = createSignal<Nachricht[]>([]);
  const [eingabe, setEingabe] = createSignal('');
  const id = p.sitzung.id;
  let seq = -1, aus = false;
  const zu = (text?: string) => { if (aus) return; aus = true; clearInterval(uhr); if (text) hinweis(text); p.onZu(); };
  const takt = async () => {
    if (aus) return;
    try {
      const r = await rufOhneUhr<{ ende: boolean; seq?: number; bild?: string; alter?: number | null; nachrichten?: Nachricht[] }>(`/api/live/${id}/stand?seq=${seq}&seit=${chat().at(-1)?.n ?? 0}`);
      if (r.ende) { zu(`${p.sitzung.name} hat das Teilen beendet.`); return; }
      if (r.bild) { seq = r.seq ?? seq; setBild(r.bild); }
      setStand(r.alter != null && r.alter > 15 ? `kein Bild seit ${r.alter} s` : bild() ? 'LIVE' : 'wartet auf das erste Bild …');
      if (r.nachrichten?.length) setChat((c) => [...c, ...r.nachrichten!]);
    } catch { setStand('Verbindung …'); }
  };
  const uhr = setInterval(() => void takt(), 700);
  onMount(() => void rufOhneUhr<{ nachrichten: Nachricht[]; zeiger: Zeiger | null }>(`/api/live/${id}/zuschauen`, {}).then((r) => { setChat(r.nachrichten); setZeiger(r.zeiger); void takt(); }, (e: Error) => zu(e.message)));
  onCleanup(() => { aus = true; clearInterval(uhr); });
  const zeigen = async (z: Zeiger | null) => { setZeiger(z); await rufOhneUhr(`/api/live/${id}/zeiger`, { zeiger: z }).catch((e: Error) => hinweis(e.message, { art: 'fehler' })); };
  const klick = (e: MouseEvent & { currentTarget: HTMLImageElement }) => { const r = e.currentTarget.getBoundingClientRect();
    void zeigen({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100, text: zeigerText().trim() }); };
  const senden = async () => { const t = eingabe().trim(); if (!t) return; setEingabe(''); await rufOhneUhr(`/api/live/${id}/nachricht`, { text: t }).catch((e: Error) => hinweis(e.message, { art: 'fehler' })); };
  const beenden = async (erledigt: boolean) => { await rufOhneUhr(`/api/live/${id}/beenden`, { erledigt }).catch(() => undefined); zu(erledigt ? 'Live-Hilfe als erledigt abgeschlossen.' : 'Live-Hilfe beendet.'); };
  return (
    <Dialog titel={`Live-Hilfe – ${p.sitzung.name}${p.sitzung.app ? ` · ${p.sitzung.app}` : ''}`} gross onAbbrechen={() => void beenden(false)}
      knoepfe={<><button type="button" class="knopf" onClick={() => void beenden(false)}>Beenden</button>
        <button type="button" class="knopf haupt" onClick={() => void beenden(true)}>Erledigt</button></>}>
      <div class="live-zuschauen">
        <div class="live-bild">
          <span class="live-stand" classList={{ aus: stand() !== 'LIVE' }}>● {stand()}</span>
          <Show when={bild()} fallback={<p class="still-text">Warte auf das erste Bild …</p>}>
            <div class="live-bildrahmen"><img src={bild()} alt={`Bildschirm von ${p.sitzung.name}`} title="Klicken: dorthin zeigen" onClick={klick} />
              <Show when={zeiger()}>{(z) => <div class="live-zeiger" style={{ left: `${z().x}%`, top: `${z().y}%` }}><i /><Show when={z().text}><span>{z().text}</span></Show></div>}</Show></div>
          </Show>
          <div class="reihe"><span class="still-text klein-text">👆 Ins Bild klicken: der rote Zeiger erscheint bei {p.sitzung.name}</span>
            <input value={zeigerText()} maxLength={120} placeholder="Text am Zeiger, z. B. „Hier rechts klicken“" aria-label="Text am Zeiger"
              onInput={(e) => setZeigerText(e.currentTarget.value)} onChange={() => { const z = zeiger(); if (z) void zeigen({ ...z, text: zeigerText().trim() }); }} />
            <button type="button" class="knopf klein" disabled={!zeiger()} onClick={() => void zeigen(null)}>Zeiger weg</button></div>
        </div>
        <LiveChat nachrichten={chat()} eingabe={eingabe()} setEingabe={setEingabe} senden={() => void senden()} leer={p.sitzung.text} klasse="live-chat" />
      </div>
    </Dialog>
  );
}
