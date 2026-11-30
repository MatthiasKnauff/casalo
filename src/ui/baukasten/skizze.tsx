// Baustein „Skizze“: Skizzieren über einem Ausdruck oder einer PDF-Seite (E3/E4/E5, 27.11.2026): jeder Strich ist ein Eintrag „skizzenstrich“ –
// Rückgängig wie überall, und wer gleichzeitig dieselbe Seite offen hat, sieht die Striche über den Abgleich.
// Gezeichnet wird mit denselben Bausteinen wie im PDF (kern/skizze.ts).
import { Show, createEffect, createSignal, on, onCleanup, onMount } from 'solid-js';
import { EIN_TIPP, FARBEN, FORM_TITEL, WERKZEUGE, ZWEI_PUNKTE, angeheftet, aufSeite, strichGruppe, strichLinien, strichPfad, type Angeheftet, type BildAdresse, type Form, type Strich } from '../../kern/skizze';
import { ausfuehren, ausfuehrenMehrere, lebende } from '../unterbau/abgleich';
import { ich, neueKennung, rufOhneUhr } from '../unterbau/api';
import { hinweis } from '../unterbau/meldungen';
import { FeldEingabe } from './feld';
import { UnterschriftFenster } from './unterschrift';
import { massstab } from '../unterbau/design';

const ZEICHEN: Record<Form, string> = { stift: '✏️', marker: '🖍', pfeil: '↗', rechteck: '▭', kreis: '⭕', haken: '✔️', kreuz: '✖', text: 'T', bild: '✍' };

/** form „auswahl“: nichts zeichnen, sondern Striche der Skizze auswählen (antippen oder Rahmen aufziehen) – nie Inhalte des PDFs. */
export interface Werkzeug { form: Form | 'auswahl'; farbe: string; text: string; bild?: string }
/** Die ausgewählten Striche (Kennungen) – eine Auswahl für die eine Fläche, auf der gerade skizziert wird. */
export const [auswahl, setAuswahl] = createSignal<ReadonlySet<string>>(new Set());
/** Nach dem Setzen einer Unterschrift geht es mit dem Stift weiter. */
export const nachStrich = (w: Werkzeug): Werkzeug => (w.form === 'bild' ? { ...w, form: 'stift', bild: undefined, text: '' } : w);
export const WERKZEUG_AB_WERK: Werkzeug = { form: 'stift', farbe: FARBEN[0]!, text: '' };

/** Die Striche auf einem Ziel, älteste zuerst. */
export const striche = (ziel: string) => lebende('skizzenstrich').filter((z) => z.werte.ziel === ziel).sort((a, b) => String(a.werte.zeit).localeCompare(String(b.werte.zeit)) || a.id.localeCompare(b.id));

export function strichSpeichern(projekt: string, ziel: string, anker: string, s: Strich): void {
  ausfuehren({ objekt: 'skizzenstrich', art: 'anlegen', objektId: neueKennung(), werte: {
    projekt, ziel, anker, form: s.form, farbe: s.farbe, punkte: JSON.stringify(s.punkte.map(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10])),
    text: s.text ?? null, bild: s.bild ?? null, von: ich().id, zeit: new Date().toISOString() } }, 'Skizzieren');
}

/** Die Werkzeugleiste: Form, Farbe, Text – und den eigenen letzten Strich wieder weg. */
/** reihe: gleich der Reihe nach unterschreiben lassen ('' = ich, sonst der Name einer anderen Person am Gerät) – z. B. Bauleitung, dann Bieter:in. */
export function Skizzenwerkzeug(p: { ziel: string; wert: Werkzeug; onWert: (w: Werkzeug) => void; reihe?: string[] }) {
  const eigene = () => striche(p.ziel).filter((z) => z.werte.von === ich().id);
  const [unterschreiben, setUnterschreiben] = createSignal(false);
  const [rest, setRest] = createSignal([...(p.reihe ?? [])]);
  const [wer, setWer] = createSignal<string | undefined>(undefined);   // vorgegeben: wer jetzt unterschreibt
  const naechste = () => { const [x, ...r] = rest(); if (x === undefined) return; setRest(r); setWer(x); setUnterschreiben(true); };
  onMount(naechste);
  // ist eine Unterschrift gesetzt (Werkzeug wieder Stift), kommt die nächste der Reihe
  createEffect(on(() => p.wert.form, (f, vorher) => { if (vorher === 'bild' && f !== 'bild' && rest().length) naechste(); }, { defer: true }));
  const weg = () => { const l = eigene().at(-1); if (l) ausfuehren({ objekt: 'skizzenstrich', art: 'loeschen', objektId: l.id }, 'Strich löschen'); };
  // wie bisher: „alle eigenen“ – die Striche der anderen bleiben; Rückgängig holt sie in einem Schritt zurück
  const alleWeg = () => { const l = eigene(); if (l.length) ausfuehrenMehrere(l.map((z) => ({ objekt: 'skizzenstrich', art: 'loeschen' as const, objektId: z.id })), `${l.length} eigene Striche löschen`); };
  // Auswählen: nur Striche dieser Skizze (nie Inhalte des PDFs); löschen lassen sich nur die eigenen
  const gewaehlt = () => striche(p.ziel).filter((z) => auswahl().has(z.id));
  const gewaehltEigene = () => gewaehlt().filter((z) => z.werte.von === ich().id);
  const auswahlWeg = () => {
    const l = gewaehltEigene(), fremd = gewaehlt().length - l.length;
    if (l.length) ausfuehrenMehrere(l.map((z) => ({ objekt: 'skizzenstrich', art: 'loeschen' as const, objektId: z.id })), l.length === 1 ? 'Strich löschen' : `${l.length} Striche löschen`);
    if (fremd) hinweis(`${fremd} ${fremd === 1 ? 'Strich ist' : 'Striche sind'} von jemand anderem – die bleiben.`);
    setAuswahl(new Set<string>());
  };
  const taste = (e: KeyboardEvent) => {
    if ((e.key !== 'Delete' && e.key !== 'Backspace') || p.wert.form !== 'auswahl' || !auswahl().size) return;
    if ((e.target as Element | null)?.closest?.('input, textarea, [contenteditable]')) return;
    e.preventDefault(); auswahlWeg();
  };
  onMount(() => { addEventListener('keydown', taste); onCleanup(() => { removeEventListener('keydown', taste); setAuswahl(new Set<string>()); }); });
  return (
    <div class="skizze-werkzeug">
      <FeldEingabe feld={{ name: 'form', titel: 'Werkzeug', art: 'auswahl', kacheln: true, optionen: [{ wert: 'auswahl', titel: 'Auswählen', zeichen: '⬚' }, ...WERKZEUGE.map((f) => ({ wert: f, titel: FORM_TITEL[f], zeichen: ZEICHEN[f] }))] }}
        wert={p.wert.form} onWert={(w) => { if (w !== 'auswahl') setAuswahl(new Set<string>()); p.onWert({ ...p.wert, form: (w as Form | 'auswahl') || 'stift', bild: undefined }); }} />
      <Show when={p.wert.form === 'auswahl'}>
        <p class="still-text klein-text">Einen Strich antippen oder einen Rahmen aufziehen – mit Umschalt dazu nehmen. Entf löscht die ausgewählten eigenen.</p>
        <button class="knopf" disabled={!gewaehltEigene().length} onClick={auswahlWeg}>Ausgewählte löschen{gewaehlt().length ? ` (${gewaehltEigene().length}${gewaehltEigene().length < gewaehlt().length ? ` von ${gewaehlt().length}` : ''})` : ''}</button>
      </Show>
      <FeldEingabe feld={{ name: 'farbe', titel: 'Farbe', art: 'auswahl', optionen: [{ wert: FARBEN[0]!, titel: 'Rot' }, { wert: FARBEN[1]!, titel: 'Blau' }, { wert: FARBEN[2]!, titel: 'Schwarz' }] }}
        wert={p.wert.farbe} onWert={(w) => p.onWert({ ...p.wert, farbe: String(w || FARBEN[0]) })} />
      <Show when={p.wert.form === 'text'}>
        <FeldEingabe feld={{ name: 'text', titel: 'Text (dann auf die Stelle tippen)', art: 'text' }} wert={p.wert.text} onWert={(w) => p.onWert({ ...p.wert, text: String(w ?? '') })} />
      </Show>
      <Show when={p.wert.form === 'bild'} fallback={<button class="knopf" onClick={() => setUnterschreiben(true)}>✍ Unterschreiben …</button>}>
        <p class="still-text">Jetzt auf die Stelle tippen, an die die Unterschrift kommt.</p>
        <button class="knopf still" onClick={() => p.onWert(nachStrich(p.wert))}>Doch nicht</button>
      </Show>
      <Show when={unterschreiben()}><UnterschriftFenster anderer={wer()} onZu={() => { setUnterschreiben(false); setWer(undefined); setRest([]); }}
        onFertig={(g) => { setUnterschreiben(false); setWer(undefined); p.onWert({ ...p.wert, form: 'bild', bild: g.bild, text: g.text }); }} /></Show>
      <button class="knopf still" disabled={!eigene().length} onClick={weg}>Meinen letzten Strich löschen</button>
      <button class="knopf still" disabled={eigene().length < 2} onClick={alleWeg}>Alle meine Striche löschen</button>
      <p class="still-text klein-text">Die Skizze liegt als eigene Ebene auf dem Ausdruck und bleibt, wenn er sich ändert. Wer die Seite gerade offen hat, sieht sie sofort.</p>
    </div>
  );
}

/** Die Zeichenebene (29.11.2026, ganz neu): eine eigene Ebene ÜBER dem Blatt – das Blatt selbst (Ausdruck, PDF-Seiten) wird beim Skizzieren
 *  nie angefasst oder neu gezeichnet. Gespeicherte Striche, die Zeiger der anderen und der Strich, der gerade entsteht, liegen hier; jeder
 *  Strich hängt wie bisher an einem Anker im Blatt (data-ziel/data-stelle) und wandert mit, wenn sich das Blatt ändert. Gezeichnet wird mit
 *  allen Zwischenpunkten der Maus (getCoalescedEvents), einmal je Bild. Maße ab der linken oberen Ecke des Ankers in seinen Einheiten
 *  (Ausdruck mm, PDF-Seite Tausendstel der Breite); jePx: Einheiten je Bildschirmpunkt; dicke: Linie in Einheiten.
 *  Die Ebene liegt im selben (positionierten) Kasten wie das Blatt; stand: ändert sich, wenn das Blatt neu gezeichnet ist. */
export function Skizzenebene(p: { an: () => boolean; werkzeug: () => Werkzeug; striche: () => Angeheftet[]; zeiger?: () => Angeheftet[]; stand?: () => unknown;
  jePx: (anker: Element) => number; dicke: number; bild?: BildAdresse; onStrich: (anker: string, s: Strich) => void; onZeigen?: (anker: string, x: number, y: number) => void }) {
  let ebene!: HTMLDivElement, fest!: SVGGElement, live!: SVGGElement;
  const [mass, setMass] = createSignal(0);   // Größe der Ebene: danach die Lage der Anker neu messen
  onMount(() => { const ro = new ResizeObserver(() => setMass((n) => n + 1)); ro.observe(ebene); onCleanup(() => ro.disconnect()); });
  // Anker im Blatt finden – auch durch abgeschirmte Kästen hindurch (die Druckvorschau steht in einer Schatten-Wurzel)
  const blatt = (): ParentNode => { const k = ebene.parentElement!; const h = [...k.children].find((c) => c !== ebene && (c as HTMLElement).shadowRoot) as HTMLElement | undefined; return h?.shadowRoot ?? k; };
  const ankerEl = (anker: string): Element | null => { const [art, ...r] = anker.split(':'), wert = r.join(':').replace(/"/g, '\\"'); return blatt().querySelector(art === 'ziel' ? `[data-ziel="${wert}"]` : `[data-stelle="${wert}"]`); };
  // in Maßen der Ebene: Bildschirm-Abstände durch ihren Maßstab (Schriftgröße · Dichte als zoom), sonst sitzen Striche daneben
  const lage = (el: Element) => { const o = ebene.getBoundingClientRect(), r = el.getBoundingClientRect(), z = massstab(ebene); return { x: (r.left - o.left) / z, y: (r.top - o.top) / z, s: 1 / p.jePx(el) / z }; };
  // gespeicherte Striche und Zeiger: neu nur, wenn sich Striche, Blatt oder Größe ändern – nie beim Zeichnen
  createEffect(() => {
    void mass(); void p.stand?.();
    const alle = [...p.striche(), ...(p.zeiger?.() ?? [])], je = new Map<string, Angeheftet[]>();
    for (const x of alle) je.set(x.anker, [...(je.get(x.anker) ?? []), x]);
    let html = '';
    for (const [anker, l] of je) { const el = ankerEl(anker); if (!el) continue; const g = lage(el);
      html += `<g transform="translate(${g.x.toFixed(1)} ${g.y.toFixed(1)}) scale(${g.s})">${l.map((x) => strichGruppe(x, p.dicke, p.bild)).join('')}</g>`; }
    fest.innerHTML = html;
  });
  // Antippen: welcher Anker liegt unter dem Finger? (die Ebene kurz durchlässig, dann im Blatt nachsehen)
  const ankerUnter = (x: number, y: number): { el: Element; anker: string } | null => {
    ebene.style.pointerEvents = 'none';
    let el = document.elementFromPoint(x, y);
    while (el && (el as HTMLElement).shadowRoot) { const innen = (el as HTMLElement).shadowRoot!.elementFromPoint(x, y); if (!innen || innen === el) break; el = innen; }
    ebene.style.pointerEvents = '';
    const ziel = el?.closest?.('[data-ziel]:not([data-ziel="blatt"])'), stelle = el?.closest?.('[data-stelle]:not([data-stelle="seite"])');
    const a = ziel && (!stelle || stelle.contains(ziel)) ? ziel : stelle ?? el?.closest?.('[data-ziel="blatt"]');   // das nähere von beiden
    return a ? { el: a, anker: a.hasAttribute('data-ziel') ? `ziel:${a.getAttribute('data-ziel')}` : `stelle:${a.getAttribute('data-stelle')}` } : null;
  };
  const punkt = (x: number, y: number, el: Element): [number, number] => { const r = el.getBoundingClientRect(), k = p.jePx(el); return [(x - r.left) * k, (y - r.top) * k]; };
  let lauf: { el: Element; anker: string; punkte: [number, number][]; id: number } | null = null, bild = 0, zuletztGezeigt = 0;
  const zeigen = () => {   // einmal je Bild: nur der eine Strich, der gerade entsteht
    if (bild) return;
    bild = requestAnimationFrame(() => { bild = 0; if (!lauf) { live.innerHTML = ''; return; } const w = p.werkzeug(), g = lage(lauf.el);
      if (w.form === 'auswahl') return;
      live.setAttribute('transform', `translate(${g.x} ${g.y}) scale(${g.s})`);
      live.innerHTML = strichPfad({ form: w.form, farbe: w.farbe, punkte: lauf.punkte, text: w.text, bild: w.bild }, p.dicke, p.bild); });
  };
  // Auswählen: Antippen nimmt den obersten Strich (Umschalt: dazu/weg), Aufziehen alle im Rahmen – nur Striche der Skizze
  let zug: { x: number; y: number; id: number; rahmen: HTMLDivElement; dazu: boolean } | null = null;
  const runter = (ev: PointerEvent) => {
    if (!p.an() || ev.button > 0) return;
    ev.preventDefault();
    const w = p.werkzeug();
    if (w.form === 'auswahl') {
      const rahmen = document.createElement('div'); rahmen.className = 'skizze-auswahlrahmen'; document.body.appendChild(rahmen);
      zug = { x: ev.clientX, y: ev.clientY, id: ev.pointerId, rahmen, dazu: ev.shiftKey || ev.ctrlKey || ev.metaKey };
      ebene.setPointerCapture(ev.pointerId); return;
    }
    if ((w.form === 'text' && !w.text.trim()) || (w.form === 'bild' && !w.bild)) return;
    const a = ankerUnter(ev.clientX, ev.clientY); if (!a) return;
    lauf = { ...a, punkte: [punkt(ev.clientX, ev.clientY, a.el)], id: ev.pointerId };
    ebene.setPointerCapture(ev.pointerId); zeigen();
  };
  const bewegt = (ev: PointerEvent) => {
    if (zug && ev.pointerId === zug.id) {
      const l = Math.min(zug.x, ev.clientX), o = Math.min(zug.y, ev.clientY);
      const z = massstab(zug.rahmen); Object.assign(zug.rahmen.style, { left: `${l / z}px`, top: `${o / z}px`, width: `${Math.abs(ev.clientX - zug.x) / z}px`, height: `${Math.abs(ev.clientY - zug.y) / z}px` }); return;
    }
    // der eigene Zeiger für die anderen (gesendet wird ohnehin nur alle 300 ms) – auch ohne zu zeichnen, dann höchstens alle 100 ms nachgesehen
    if (p.onZeigen && p.an() && (lauf || Date.now() - zuletztGezeigt > 100)) { zuletztGezeigt = Date.now(); const a = lauf ?? ankerUnter(ev.clientX, ev.clientY); if (a) { const q = punkt(ev.clientX, ev.clientY, a.el); p.onZeigen(a.anker, q[0], q[1]); } }
    if (!lauf || ev.pointerId !== lauf.id) return;
    const f = p.werkzeug().form; if (f === 'auswahl' || EIN_TIPP.includes(f)) return;
    if (ZWEI_PUNKTE.includes(f)) lauf.punkte = [lauf.punkte[0]!, punkt(ev.clientX, ev.clientY, lauf.el)];
    else for (const e of ev.getCoalescedEvents?.() ?? [ev]) { const q = punkt(e.clientX, e.clientY, lauf.el), l = lauf.punkte.at(-1)!; if (Math.hypot(q[0] - l[0], q[1] - l[1]) > 0.25 * p.dicke) lauf.punkte.push(q); }
    zeigen();
  };
  const hoch = (ev: PointerEvent) => {
    if (zug && ev.pointerId === zug.id) {
      const z = zug; zug = null; z.rahmen.remove();
      const r = { l: Math.min(z.x, ev.clientX), o: Math.min(z.y, ev.clientY), r: Math.max(z.x, ev.clientX), u: Math.max(z.y, ev.clientY) };
      const getippt = r.r - r.l < 5 && r.u - r.o < 5, t = 6, alle = [...fest.querySelectorAll('[data-strich]')];
      const treffer = getippt ? alle.filter((el) => { const b = el.getBoundingClientRect(); return ev.clientX >= b.left - t && ev.clientX <= b.right + t && ev.clientY >= b.top - t && ev.clientY <= b.bottom + t; }).slice(-1)
        : alle.filter((el) => { const b = el.getBoundingClientRect(); return b.left < r.r && b.right > r.l && b.top < r.u && b.bottom > r.o; });
      const ids = treffer.map((el) => el.getAttribute('data-strich')!).filter(Boolean);
      if (z.dazu) { const n = new Set(auswahl()); for (const id of ids) { if (n.has(id) && getippt) n.delete(id); else n.add(id); } setAuswahl(n); } else setAuswahl(new Set(ids));
      return;
    }
    if (!lauf || ev.pointerId !== lauf.id) return;
    const l = lauf, w = p.werkzeug(); lauf = null; zeigen();
    if (w.form === 'auswahl') return;
    // Unterschrift: der Kasten beginnt an der angetippten Stelle (Maß wie die Linien: beim Ausdruck rund 50 × 18 mm)
    if (w.form === 'bild') { const [x, y] = l.punkte[0]!; p.onStrich(l.anker, { form: 'bild', farbe: w.farbe, punkte: [[x, y - p.dicke * 15], [x + p.dicke * 83, y + p.dicke * 15]], text: w.text, bild: w.bild }); return; }
    if (!(ZWEI_PUNKTE.includes(w.form) && l.punkte.length < 2)) p.onStrich(l.anker, { form: w.form, farbe: w.farbe, punkte: l.punkte, ...(w.form === 'text' ? { text: w.text.trim() } : {}) });
  };
  return (
    <div class="skizzenebene" classList={{ an: p.an(), auswahl: p.werkzeug().form === 'auswahl' }} ref={ebene} style={{ 'touch-action': p.an() ? 'none' : 'auto' }}
      onPointerDown={runter} onPointerMove={bewegt} onPointerUp={hoch} onPointerCancel={hoch} aria-hidden="true">
      <svg class="skizzenebene-svg"><g ref={fest} /><g ref={live} /></svg>
    </div>
  );
}

/** Ein PDF mit den Strichen darauf (E4: „PDF herunterladen“ mit Skizze) – auf dem Gerät, als Linien im PDF (nicht als Bild),
 *  auf jeder Seite unten der Vermerk „kommentiert am …“. Die Datei im Projektordner bleibt, wie sie ist. */
export async function pdfMitSkizze(daten: Uint8Array, zeilen: { werte: Record<string, unknown> }[]): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb, degrees } = await import('pdf-lib');
  const dok = await PDFDocument.load(daten, { ignoreEncryption: true });
  const schrift = await dok.embedFont(StandardFonts.Helvetica);
  const farbe = (hex: string) => rgb(parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255);
  // Helvetica kennt nur WinAnsi: Umlaute ja, anderes wird zum Fragezeichen
  const lesbar = (t: string) => t.replace(/[^\x20-\x7e\u00a0-\u00ff€]/g, '?');
  const seiten = dok.getPages(), striche = angeheftet(zeilen);
  const zeit = new Date().toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  for (const [i, seite] of seiten.entries()) {
    const hier = striche.filter((x) => x.anker === `ziel:seite:${i + 1}`);
    if (!hier.length) continue;
    const c = seite.getCropBox(), box = { x: c.x, y: c.y, breite: c.width, hoehe: c.height }, r = seite.getRotation().angle;
    const s = ((r % 180 === 0 ? c.width : c.height) / 1000);   // pt je Tausendstel der gezeigten Breite
    for (const { strich } of hier) {
      const f = farbe(strich.farbe);
      for (const zug of strichLinien(strich, 2.5)) for (let k = 1; k < zug.length; k++) {
        const [a, b] = [aufSeite(zug[k - 1]!, box, r), aufSeite(zug[k]!, box, r)];
        const marker = strich.form === 'marker';
        seite.drawLine({ start: { x: a[0], y: a[1] }, end: { x: b[0], y: b[1] }, thickness: (marker ? 15 : 2.5) * s, color: f, lineCap: 1, opacity: marker ? 0.35 : 1 });
      }
      if (strich.form === 'bild' && strich.bild) {   // Unterschrift: das Bild, eingepasst in den Kasten, darunter Name und Datum
        const png = await dok.embedPng(new Uint8Array(await (await fetch(`/api/bild/${strich.bild}`, { credentials: 'same-origin' })).arrayBuffer()));
        const [a, b] = strich.punkte as [[number, number], [number, number]];
        const w = Math.abs(b[0] - a[0]), h = Math.abs(b[1] - a[1]), k = Math.min(w / png.width, h / png.height);
        const bw = png.width * k, bh = png.height * k, x0 = Math.min(a[0], b[0]) + (w - bw) / 2, y0 = Math.min(a[1], b[1]) + (h - bh) / 2;
        const [x, y] = aufSeite([x0, y0 + bh], box, r);
        seite.drawImage(png, { x, y, width: bw * s, height: bh * s, rotate: degrees(r) });
        if (strich.text) { const [tx, ty] = aufSeite([Math.min(a[0], b[0]), Math.max(a[1], b[1]) + 11], box, r); seite.drawText(lesbar(strich.text), { x: tx, y: ty, size: 10 * s, font: schrift, color: rgb(0.2, 0.2, 0.2), rotate: degrees(r) }); }
        continue;
      }
      if (strich.form === 'text' && strich.text) { const [x, y] = aufSeite(strich.punkte[0]!, box, r); seite.drawText(lesbar(strich.text), { x, y, size: 17.5 * s, font: schrift, color: f, rotate: degrees(r) }); }
    }
    // unten links (wie gezeigt): die Höhe der Seite in Tausendsteln ihrer gezeigten Breite
    const [x, y] = aufSeite([12, ((r % 180 === 0 ? c.height : c.width) / s) - 10], box, r);
    seite.drawText(lesbar(`kommentiert am ${zeit} (Skizze aus von Casalo)`), { x, y, size: Math.max(6, 12 * s), font: schrift, color: rgb(0.88, 0.2, 0.17), rotate: degrees(r) });
  }
  return dok.save();
}

// Gemeinsam skizzieren (E5, wie bisher): wo die anderen gerade zeigen. Solange skizziert wird, meldet das Gerät etwa
// dreimal je Sekunde den eigenen Zeiger (nur bei Bewegung) und holt jede Sekunde die der anderen.
export interface Zeiger { von: string; name: string; anker: string; x: number; y: number }
const ZEIGERFARBEN = ['#e5484d', '#2f7fe0', '#1f9d55', '#e08a00', '#8e4ec6', '#0e9aa7'];
const farbeVon = (id: string) => ZEIGERFARBEN[[...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % ZEIGERFARBEN.length]!;

/** Aufrufen, wenn das Skizzieren beginnt; die Rückgabe beendet es. zeiger: die der anderen; zeigen: den eigenen melden. */
export function gemeinsam(ziel: string): { zeiger: () => Zeiger[]; zeigen: (anker: string, x: number, y: number) => void; ende: () => void } {
  const [zeiger, setZeiger] = createSignal<Zeiger[]>([]);
  let offen: { anker: string; x: number; y: number } | null = null, zuletzt = 0, aus = false;
  const senden = async (z?: { anker: string; x: number; y: number } | { anker: '' }) => {
    try { const r = await rufOhneUhr<{ zeiger: Zeiger[] }>('/api/skizze/zeiger', { ziel, ...(z ?? {}) }); if (!aus) setZeiger((alt) => (JSON.stringify(alt) === JSON.stringify(r.zeiger) ? alt : r.zeiger)); }   // nur bei Änderung – sonst zeichnete jede Antwort neu
    catch { /* ohne Netz: keine Zeiger, die Striche kommen über den Abgleich nach */ }
  };
  const takt = setInterval(() => { if (offen && Date.now() - zuletzt > 300) { zuletzt = Date.now(); const z = offen; offen = null; void senden(z); } else if (Date.now() - zuletzt > 1000) { zuletzt = Date.now(); void senden(); } }, 150);
  const ende = () => { if (aus) return; aus = true; clearInterval(takt); setZeiger([]); void senden({ anker: '' }); };
  onCleanup(ende);
  return { zeiger, zeigen: (anker, x, y) => { offen = { anker, x, y }; }, ende };
}

/** Die Zeiger der anderen als Striche (Ring und Name in ihrer Farbe) – gezeichnet wie die Skizze. groesse: Ring in Einheiten des Ziels. */
export const zeigerAlsStriche = (l: Zeiger[], groesse: number): Angeheftet[] => l.flatMap((z) => {
  const farbe = farbeVon(z.von);
  return [{ anker: z.anker, strich: { form: 'kreis' as const, farbe, punkte: [[z.x - groesse, z.y - groesse], [z.x + groesse, z.y + groesse]] as [number, number][] } },
    { anker: z.anker, strich: { form: 'text' as const, farbe, punkte: [[z.x + groesse * 1.4, z.y + groesse * 2.6]] as [number, number][], text: z.name } }];
});
