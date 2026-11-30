// Layouteditor (entschieden 29.11.2026, L1: in der Druckvorschau als vierte Art „Layout“ und aus Verwaltung → Vorlagen):
// Ein Layout des Büros liegt auf einer Vorlage des Ausdrucks. Seine Felder (Text mit Platzhaltern, Logo, Linie) stehen frei auf
// einem mm-Raster – im Blatt ziehen und an der Ecke rechts unten größer/kleiner ziehen (Raster 1 mm, mit Umschalt frei).
// Darunter fließt der Inhalt ab „Inhalt beginnt bei“, seine Blöcke in eigener Reihenfolge. Jede Änderung ist ein Befehl mit Rückgängig.
import { For, Show, createMemo, createSignal, onCleanup, onMount } from 'solid-js';
import { LAYOUT, layoutAus, platzhalter, vorlageVon, type Ausdruck, type Einstellungen, type Layout, type Layoutfeld } from '../kern/druck';
import type { Feld, ObjektModell, Wert } from '../kern/modell';
import { ausfuehren, lebende, sicht } from './unterbau/abgleich';
import { neueKennung } from './unterbau/api';
import { FeldEingabe } from './baukasten/feld';

/** Das gewählte Feld des Layouts – das Druckfenster hebt es im Blatt hervor. */
export const [layoutWahl, setLayoutWahl] = createSignal<string | null>(null);

/** Darstellung im Blatt, solange die Art „Layout“ an ist: Felder umrandet, das gewählte mit Griff zum Ziehen der Größe. */
export const LAYOUT_CSS = '.lf { outline: 1px dashed #8aa4d6; cursor: move; min-height: 3mm; } .lf:hover { background: rgba(42, 91, 215, .05); }'
  + ' .lf.gewaehlt { outline: 2px solid #2a5bd7; overflow: visible; } .lf.gewaehlt::after { content: ""; position: absolute; right: -4px; bottom: -4px; width: 8px; height: 8px; background: #2a5bd7; cursor: nwse-resize; }'
  + ' .lf-linie { min-height: 0; padding-bottom: 2mm; }';

const runden = (n: number, frei: boolean) => (frei ? Math.round(n * 10) / 10 : Math.round(n));

export function Layouteditor(p: { a: Ausdruck; m: ObjektModell; e: () => Einstellungen; gilt: string; setzen: (stelle: string, wert: string) => void; blatt: HTMLElement; jePx: () => number; blockTitel: (id: string) => string }) {
  const gewaehlt = () => p.e()['seite.vorlage'] ?? '';
  const eintrag = () => (gewaehlt().startsWith(LAYOUT) ? sicht.drucklayout?.[gewaehlt().slice(LAYOUT.length)] : undefined);
  const layout = createMemo((): Layout | undefined => { const z = eintrag(); return z && !z.geloescht ? layoutAus(z.id, z.werte) : undefined; });
  const feld = () => layout()?.felder.find((f) => f.id === layoutWahl());
  const aendern = (werte: Record<string, Wert>, titel: string) => { const z = eintrag(); if (z) ausfuehren({ objekt: 'drucklayout', art: 'aendern', objektId: z.id, werte }, titel); };
  const felderSetzen = (felder: Layoutfeld[], titel = 'Layout ändern') => aendern({ felder: JSON.stringify(felder) }, titel);
  const feldAendern = (id: string, teil: Partial<Layoutfeld>) => { const l = layout(); if (l) felderSetzen(l.felder.map((f) => (f.id === id ? { ...f, ...teil } : f))); };

  // Neues Layout: auf der Vorlage, die gerade gilt – und gleich gewählt
  const anlegen = () => {
    const id = neueKennung(), anzahl = lebende('drucklayout').filter((l) => l.werte.ausdruck === p.a.id).length;
    ausfuehren({ objekt: 'drucklayout', art: 'anlegen', objektId: id, werte: { name: `Eigenes Layout${anzahl ? ` ${anzahl + 1}` : ''}`, ausdruck: p.a.id, grundlage: gewaehlt(), felder: '[]', inhalt_oben: null, reihenfolge: '' } }, 'Layout anlegen');
    p.setzen('seite.vorlage', LAYOUT + id);
  };
  const loeschen = () => { const z = eintrag(); if (!z) return; if (p.gilt === LAYOUT + z.id) p.setzen('seite.vorlage', layout()?.grundlage ?? ''); ausfuehren({ objekt: 'drucklayout', art: 'loeschen', objektId: z.id }, 'Layout löschen'); setLayoutWahl(null); };
  const neuesFeld = (art: Layoutfeld['art']) => {
    const l = layout(); if (!l) return;
    const r = vorlageVon(p.a, p.e(), l).rand, id = neueKennung();
    const f: Layoutfeld = art === 'logo' ? { id, art, x: r.links, y: r.oben, w: 40, h: 15 } : art === 'linie' ? { id, art, x: r.links, y: r.oben + 20, w: 100, h: 0 }
      : { id, art, inhalt: 'Text', x: r.links, y: r.oben, w: 80, h: 8, groesse: 10 };
    felderSetzen([...l.felder, f], 'Feld im Layout anlegen');
    setLayoutWahl(id);
  };

  // Im Blatt: anklicken wählt, ziehen verschiebt, an der Ecke ziehen ändert die Größe – erst beim Loslassen ein Befehl
  onMount(() => {
    const unten = (ev: PointerEvent) => {
      const el = (ev.composedPath()[0] as Element | undefined)?.closest?.('[data-layoutfeld]') as HTMLElement | null | undefined;
      const l = layout();
      if (!el || !l) return;
      const id = el.getAttribute('data-layoutfeld')!, f = l.felder.find((x) => x.id === id);
      if (!f) return;
      ev.preventDefault(); ev.stopPropagation();
      setLayoutWahl(id);
      const kasten = el.getBoundingClientRect(), groesse = layoutWahl() === id && ev.clientX > kasten.right - 10 && ev.clientY > kasten.bottom - 10;
      const x0 = ev.clientX, y0 = ev.clientY, mm = p.jePx();
      const links0 = parseFloat(el.style.left), oben0 = parseFloat(el.style.top);
      let neu: Partial<Layoutfeld> = {};
      const bewegen = (b: PointerEvent) => {
        const dx = (b.clientX - x0) * mm, dy = (b.clientY - y0) * mm, frei = b.shiftKey;
        neu = groesse ? { w: Math.max(2, runden(f.w + dx, frei)), h: f.art === 'linie' ? 0 : Math.max(2, runden(f.h + dy, frei)) } : { x: runden(f.x + dx, frei), y: runden(f.y + dy, frei) };
        // nur dieses Feld im Blatt nachführen – das ganze Blatt neu zu zeichnen wäre zu träge
        if (neu.x !== undefined) el.style.left = `${links0 + neu.x - f.x}mm`;
        if (neu.y !== undefined) el.style.top = `${oben0 + neu.y! - f.y}mm`;
        if (neu.w !== undefined) el.style.width = `${neu.w}mm`;
        if (neu.h !== undefined && f.art !== 'linie') el.style.height = `${neu.h}mm`;
      };
      const los = () => {
        removeEventListener('pointermove', bewegen); removeEventListener('pointerup', los);
        if (Object.entries(neu).some(([k, w]) => f[k as keyof Layoutfeld] !== w)) feldAendern(id, neu);
      };
      addEventListener('pointermove', bewegen); addEventListener('pointerup', los);
    };
    p.blatt.addEventListener('pointerdown', unten);
    onCleanup(() => p.blatt.removeEventListener('pointerdown', unten));
  });
  onCleanup(() => setLayoutWahl(null));

  // Blöcke des Inhalts in der Reihenfolge des Layouts
  const bloecke = () => { const l = layout(); return l ? vorlageVon(p.a, p.e(), l).bloecke : []; };
  const schieben = (id: string, d: -1 | 1) => {
    const l = bloecke().map((b) => b.id), i = l.indexOf(id), k = i + d;
    if (k < 0 || k >= l.length) return;
    [l[i], l[k]] = [l[k]!, l[i]!];
    aendern({ reihenfolge: l.join(',') }, 'Reihenfolge im Layout ändern');
  };
  const variablen = () => lebende('druckvariable').map((v) => String(v.werte.name ?? '').trim()).filter(Boolean);
  const einfuegen = (k: string) => { const f = feld(); if (f && f.art === 'text') feldAendern(f.id, { inhalt: `${f.inhalt ?? ''}{${k}}` }); };
  const zahl = (name: string, titel: string): Feld => ({ name, titel, art: 'zahl' });

  return (
    <div class="layouteditor">
      <Show when={layout()} fallback={<>
        <p class="still-text klein-text">Ein eigenes Layout legt Felder frei aufs Blatt – Logo, Absender, Empfänger, Datum, Betreff … – und bestimmt, wo der Inhalt beginnt und in welcher Reihenfolge er kommt. Es baut auf der Vorlage auf, die gerade gilt, und gilt für alle Ausdrucke „{p.a.titel}“, die es wählen.</p>
        <button class="knopf haupt" onClick={anlegen}>Eigenes Layout anlegen</button>
      </>}>{(l) => <>
        <Show when={p.gilt !== LAYOUT + l().id}>
          <p class="still-text klein-text">Die Vorschau zeigt dieses Layout; gedruckt wird bisher „{p.gilt.startsWith(LAYOUT) ? String(sicht.drucklayout?.[p.gilt.slice(LAYOUT.length)]?.werte.name ?? '') : 'ab Werk'}“.</p>
          <button class="knopf" onClick={() => p.setzen('seite.vorlage', LAYOUT + l().id)}>Für alle Ausdrucke „{p.a.titel}“ wählen</button>
        </Show>
        <FeldEingabe feld={{ name: 'name', titel: 'Name des Layouts', art: 'text' }} wert={l().name} onWert={(w) => aendern({ name: String(w ?? '').trim() || l().name }, 'Layout umbenennen')} />
        <div class="layout-neu">
          <button class="knopf" onClick={() => neuesFeld('text')}>+ Text</button>
          <button class="knopf" onClick={() => neuesFeld('logo')}>+ Logo</button>
          <button class="knopf" onClick={() => neuesFeld('linie')}>+ Linie</button>
        </div>
        <Show when={feld()} keyed fallback={<p class="still-text klein-text">Ein Feld im Blatt anklicken, um es zu bearbeiten; ziehen verschiebt es, die Ecke rechts unten ändert die Größe (Raster 1 mm, mit Umschalt frei).</p>}>{(f) => <div class="layout-feld">
          <h3>{f.art === 'logo' ? 'Logo' : f.art === 'linie' ? 'Linie' : 'Text'}</h3>
          <Show when={f.art === 'text'}>
            <FeldEingabe feld={{ name: 'inhalt', titel: 'Inhalt', art: 'langtext' }} wert={f.inhalt ?? ''} onWert={(w) => feldAendern(f.id, { inhalt: String(w ?? '') })} />
            <div class="layout-chips" aria-label="Platzhalter einfügen">
              <For each={[...platzhalter(p.m), 'heute', ...variablen().map((v) => `eigen.${v}`)]}>{(k) => <button type="button" class="chip" onClick={() => einfuegen(k)}>{`{${k}}`}</button>}</For>
            </div>
          </Show>
          <div class="layout-masse">
            <FeldEingabe feld={zahl('x', 'Links (mm)')} wert={f.x} onWert={(w) => feldAendern(f.id, { x: Number(w) || 0 })} />
            <FeldEingabe feld={zahl('y', 'Oben (mm)')} wert={f.y} onWert={(w) => feldAendern(f.id, { y: Number(w) || 0 })} />
            <FeldEingabe feld={zahl('w', 'Breite (mm)')} wert={f.w} onWert={(w) => feldAendern(f.id, { w: Math.max(2, Number(w) || 0) })} />
            <Show when={f.art !== 'linie'}><FeldEingabe feld={zahl('h', 'Höhe (mm)')} wert={f.h} onWert={(w) => feldAendern(f.id, { h: Math.max(2, Number(w) || 0) })} /></Show>
          </div>
          <Show when={f.art === 'text'}>
            <FeldEingabe feld={zahl('groesse', 'Schriftgröße (pt)')} wert={f.groesse ?? 10} onWert={(w) => feldAendern(f.id, { groesse: Math.min(40, Math.max(5, Number(w) || 10)) })} />
            <FeldEingabe feld={{ name: 'fett', titel: 'fett', art: 'ja_nein' }} wert={!!f.fett} onWert={(w) => feldAendern(f.id, { fett: !!w })} />
            <FeldEingabe feld={{ name: 'ausrichtung', titel: 'Ausrichtung', art: 'auswahl', optionen: [{ wert: 'links', titel: 'links' }, { wert: 'mitte', titel: 'mittig' }, { wert: 'rechts', titel: 'rechts' }] }}
              wert={f.ausrichtung ?? 'links'} onWert={(w) => feldAendern(f.id, { ausrichtung: (w as Layoutfeld['ausrichtung']) || 'links' })} />
          </Show>
          <FeldEingabe feld={{ name: 'seiten', titel: 'Auf welchen Seiten', art: 'auswahl', optionen: [{ wert: 'erste', titel: 'nur auf der ersten' }, { wert: 'alle', titel: 'auf allen' }] }}
            wert={f.seiten ?? 'erste'} onWert={(w) => feldAendern(f.id, { seiten: w === 'alle' ? 'alle' : 'erste' })} />
          <button class="knopf rot" onClick={() => { const rest = l().felder.filter((x) => x.id !== f.id); setLayoutWahl(null); felderSetzen(rest, 'Feld im Layout löschen'); }}>Feld löschen</button>
        </div>}</Show>
        <h3>Inhalt</h3>
        <FeldEingabe feld={zahl('inhalt_oben', 'Inhalt beginnt bei (mm ab oben)')} wert={l().inhaltOben ?? vorlageVon(p.a, p.e(), l()).rand.oben}
          onWert={(w) => aendern({ inhalt_oben: Number(w) > 0 ? Number(w) : null }, 'Layout ändern')} />
        <For each={bloecke()}>{(b, i) => (
          <div class="spalte-zeile"><span>{p.blockTitel(b.id)}</span>
            <button class="knopf klein still" disabled={i() === 0} aria-label={`${p.blockTitel(b.id)} nach oben`} onClick={() => schieben(b.id, -1)}>↑</button>
            <button class="knopf klein still" disabled={i() === bloecke().length - 1} aria-label={`${p.blockTitel(b.id)} nach unten`} onClick={() => schieben(b.id, 1)}>↓</button></div>)}</For>
        <button class="knopf still rot" onClick={loeschen}>Layout löschen</button>
      </>}</Show>
    </div>
  );
}

/** An der Karte eines Layouts (Verwaltung → Vorlagen): „Layout bearbeiten“ öffnet die Druckvorschau des jüngsten Eintrags, den der Ausdruck druckt. */
export function LayoutBearbeiten(p: { layout: { id: string; werte: Record<string, Wert> }; oeffnen: (ausdruck: string, objekt: string, layout: string) => void; objektVon: (ausdruck: string) => string | undefined }) {
  const ausdruck = () => String(p.layout.werte.ausdruck ?? '');
  const eintrag = () => { const o = p.objektVon(ausdruck()); return o ? lebende(o).sort((x, y) => y.id.localeCompare(x.id))[0] : undefined; };
  return (
    <Show when={eintrag()} fallback={<p class="still-text klein-text">Zum Bearbeiten braucht es mindestens einen Eintrag, der so gedruckt wird.</p>}>{(z) => (
      <button class="knopf" onClick={() => p.oeffnen(ausdruck(), z().id, p.layout.id)}>Layout bearbeiten …</button>)}
    </Show>
  );
}
