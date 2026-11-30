// Skizze (entschieden 27.11.2026, E3/E4): eine eigene Ebene am Dokument – Striche mit Absender und Zeit, je Strich ein Eintrag
// „skizze“ (Rückgängig, gemeinsam skizzieren über den Abgleich). Bei Ausdrucken hängt ein Strich an einem Anker im Inhalt
// (data-stelle oder data-ziel, z. B. eine LV-Position) und wandert mit, wenn der Ausdruck neu entsteht; Maße in mm ab der linken
// oberen Ecke des Ankers. Bei PDF-Dateien (Pläne, fremde PDFs) hängt er an der Seite, Maße in Tausendsteln der Seite.
// Reine Rechnung: dasselbe SVG zeigt die Vorschau und kommt ins PDF.

// Werkzeuge wie im bisherigen Bauportal: Stift, Marker, Text, Pfeil, Rechteck, Kreis, Haken, Kreuz
// dazu „bild“: Unterschrift oder Stempel (Bild in server/bild.ts, Kasten aus zwei Punkten, darunter Name und Datum)
export type Form = 'stift' | 'marker' | 'pfeil' | 'rechteck' | 'kreis' | 'haken' | 'kreuz' | 'text' | 'bild';
export const WERKZEUGE: Form[] = ['stift', 'marker', 'pfeil', 'rechteck', 'kreis', 'haken', 'kreuz', 'text'];
export const FORMEN: Form[] = [...WERKZEUGE, 'bild'];
export const FORM_TITEL: Record<Form, string> = { stift: 'Stift', marker: 'Marker', pfeil: 'Pfeil', rechteck: 'Rechteck', kreis: 'Kreis', haken: 'Haken', kreuz: 'Kreuz', text: 'Text', bild: 'Unterschrift' };
/** Formen aus zwei Punkten (Anfang und Ende des Zugs) und Formen aus einem Tipp */
export const ZWEI_PUNKTE: Form[] = ['pfeil', 'rechteck', 'kreis'];
export const EIN_TIPP: Form[] = ['haken', 'kreuz', 'text', 'bild'];
export interface Strich { form: Form; farbe: string; punkte: [number, number][]; text?: string; bild?: string }
/** Ein Strich mit seinem Anker im Ausdruck. */
/** Ein Strich mit seinem Anker im Ausdruck – id: der Eintrag (zum Auswählen), gewaehlt: mit gestricheltem Rahmen zeigen. */
export interface Angeheftet { anker: string; strich: Strich; id?: string; gewaehlt?: boolean }
export const FARBEN = ['#e0322b', '#1d6fd6', '#111111'];

const zahl = (n: number) => Math.round(n * 100) / 100;
const sicher = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const farbe = (f: string) => (/^#[0-9a-f]{6}$/i.test(f) ? f : FARBEN[0]!);

/** Die Striche lesen, wie sie im Eintrag stehen (JSON) – Unlesbares fällt weg. */
export function strichLesen(werte: { form?: unknown; farbe?: unknown; punkte?: unknown; text?: unknown; bild?: unknown }): Strich | null {
  let p: unknown; try { p = JSON.parse(String(werte.punkte ?? '[]')); } catch { return null; }
  if (!Array.isArray(p)) return null;
  const punkte = p.filter((x): x is [number, number] => Array.isArray(x) && x.length === 2 && x.every((y) => typeof y === 'number' && Number.isFinite(y)));
  const form = FORMEN.find((f) => f === werte.form) ?? 'stift';
  if (!punkte.length) return null;
  if (form === 'bild') {   // Unterschrift: Bild und Kasten (zwei Punkte) müssen da sein
    const bild = String(werte.bild ?? '');
    if (!/^[0-9a-f-]{36}$/i.test(bild) || punkte.length < 2) return null;
    return { form, farbe: farbe(String(werte.farbe ?? '')), punkte: punkte.slice(0, 2), bild, text: String(werte.text ?? '').slice(0, 120) };
  }
  return { form, farbe: farbe(String(werte.farbe ?? '')), punkte, ...(form === 'text' ? { text: String(werte.text ?? '').slice(0, 200) } : {}) };
}

/** Wo das Bild einer Unterschrift liegt – im Browser eine Adresse, im PDF das Bild selbst. */
export type BildAdresse = (id: string) => string;
export const bildImBrowser: BildAdresse = (id) => `/api/bild/${id}`;

/** Ein Strich als SVG-Inhalt in den Einheiten der Punkte; dicke: Linienbreite in denselben Einheiten. */
export function strichPfad(s: Strich, dicke: number, bild: BildAdresse = bildImBrowser): string {
  const f = farbe(s.farbe), [a, b] = [s.punkte[0]!, s.punkte[s.punkte.length - 1]!];
  const linie = `fill="none" stroke="${f}" stroke-width="${zahl(dicke)}" stroke-linecap="round" stroke-linejoin="round"`;
  if (s.form === 'kreis') {
    const cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2;
    return `<ellipse cx="${zahl(cx)}" cy="${zahl(cy)}" rx="${zahl(Math.abs(b[0] - a[0]) / 2)}" ry="${zahl(Math.abs(b[1] - a[1]) / 2)}" ${linie}/>`;
  }
  if (s.form === 'bild') {
    const x = Math.min(a[0], b[0]), y = Math.min(a[1], b[1]), w = Math.abs(b[0] - a[0]), h = Math.abs(b[1] - a[1]);
    return `<image href="${sicher(bild(s.bild ?? ''))}" x="${zahl(x)}" y="${zahl(y)}" width="${zahl(w)}" height="${zahl(h)}" preserveAspectRatio="xMidYMid meet"/>`
      + (s.text ? `<text x="${zahl(x)}" y="${zahl(y + h + dicke * 4.5)}" fill="#333" font-size="${zahl(dicke * 4)}" font-family="sans-serif">${sicher(s.text)}</text>` : '');
  }
  if (s.form === 'rechteck') return `<rect x="${zahl(Math.min(a[0], b[0]))}" y="${zahl(Math.min(a[1], b[1]))}" width="${zahl(Math.abs(b[0] - a[0]))}" height="${zahl(Math.abs(b[1] - a[1]))}" ${linie}/>`;
  if (s.form === 'marker') return `<path d="${s.punkte.map((p, i) => `${i ? 'L' : 'M'}${zahl(p[0])},${zahl(p[1])}`).join(' ')}" fill="none" stroke="${f}" stroke-opacity=".35" stroke-width="${zahl(dicke * 6)}" stroke-linecap="round" stroke-linejoin="round"/>`;
  if (s.form === 'pfeil' || s.form === 'kreuz') return `<path d="${strichLinien(s, dicke).map((z) => z.map((p, i) => `${i ? 'L' : 'M'}${zahl(p[0])},${zahl(p[1])}`).join(' ')).join(' ')}" ${linie}/>`;
  if (s.form === 'haken') { const g = dicke * 6; return `<path d="M${zahl(a[0] - g)},${zahl(a[1])} l${zahl(g * 0.7)},${zahl(g * 0.8)} l${zahl(g * 1.6)},${zahl(-g * 1.8)}" ${linie}/>`; }
  if (s.form === 'text') return `<text x="${zahl(a[0])}" y="${zahl(a[1])}" fill="${f}" font-size="${zahl(dicke * 7)}" font-family="sans-serif">${sicher(s.text ?? '')}</text>`;
  return `<path d="${s.punkte.map((p, i) => `${i ? 'L' : 'M'}${zahl(p[0])},${zahl(p[1])}`).join(' ')}" ${linie}/>`;
}

/** Striche an einem Anker eines Ausdrucks: ein SVG in mm, das über den Anker hinausragen darf. */
/** Ein Strich als Gruppe: mit seiner Kennung (zum Antippen beim Auswählen) und, wenn ausgewählt, mit gestricheltem Rahmen. */
export function strichGruppe(x: Angeheftet, dicke: number, bild?: BildAdresse): string {
  const r = x.gewaehlt ? strichKasten(x.strich, dicke) : null;
  const rahmen = r ? `<rect class="skizze-wahl" x="${zahl(r[0])}" y="${zahl(r[1])}" width="${zahl(r[2] - r[0])}" height="${zahl(r[3] - r[1])}" fill="none" stroke="#2a5bd7" stroke-width="${zahl(dicke * 0.6)}" stroke-dasharray="${zahl(dicke * 3)} ${zahl(dicke * 2)}"/>` : '';
  return `<g${x.id ? ` data-strich="${sicher(x.id)}"` : ''}>${strichPfad(x.strich, dicke, bild)}${rahmen}</g>`;
}

/** Der Kasten um einen Strich (x0, y0, x1, y1) – für den Rahmen der Auswahl; Text grob nach seiner Länge. */
export function strichKasten(s: Strich, dicke: number): [number, number, number, number] {
  const p = s.form === 'text' ? [s.punkte[0]!, [s.punkte[0]![0] + (s.text?.length ?? 1) * dicke * 3.8, s.punkte[0]![1] - dicke * 7] as [number, number]]
    : s.form === 'bild' ? [...s.punkte, [s.punkte[0]![0], s.punkte[1]![1] + dicke * 6] as [number, number]]
    : [...strichLinien(s, dicke).flat(), ...s.punkte];
  const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]), rand = dicke * (s.form === 'marker' ? 4 : 2);
  return [Math.min(...xs) - rand, Math.min(...ys) - rand, Math.max(...xs) + rand, Math.max(...ys) + rand];
}

export const ankerSvg = (striche: Angeheftet[], bild?: BildAdresse): string =>
  `<svg class="skizze" viewBox="0 0 1 1" style="position:absolute;left:0;top:0;width:1mm;height:1mm;overflow:visible;pointer-events:none" aria-hidden="true">${striche.map((x) => strichGruppe(x, 0.6, bild)).join('')}</svg>`;

/** Die Striche eines Ausdrucks in seinen Inhalt setzen – je Anker hinter dessen öffnendes Element. Anker: „stelle:…“ oder „ziel:…“. */
export function skizzenEinsetzen(html: string, striche: Angeheftet[], bild?: BildAdresse): string {
  const je = new Map<string, Angeheftet[]>();
  for (const x of striche) je.set(x.anker, [...(je.get(x.anker) ?? []), x]);
  for (const [anker, l] of je) {
    const [art, ...rest] = anker.split(':'), wert = rest.join(':');
    if ((art !== 'stelle' && art !== 'ziel') || !wert) continue;
    const muster = new RegExp(`(<[a-z0-9]+\\b[^>]*\\sdata-${art}="${wert.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*)>`);
    html = html.replace(muster, (_, kopf: string) => `${kopf} data-skizze>${ankerSvg(l, bild)}`);
  }
  return html;
}

/** Worauf skizziert wird: ein Ausdruck eines Eintrags – oder eine Datei (Schlüssel des Dokuments). */
export const druckZiel = (ausdruck: string, objekt: string) => `druck:${ausdruck}:${objekt}`;
export const dateiZiel = (dokument: string) => `datei:${dokument}`;

/** Gespeicherte Skizzenstriche (Werte des Eintrags) als Striche mit Anker – Unlesbares fällt weg. */
export const angeheftet = (zeilen: { id?: string; werte: Record<string, unknown> }[]): Angeheftet[] =>
  zeilen.flatMap((z) => { const s = strichLesen(z.werte); return s ? [{ anker: String(z.werte.anker ?? ''), strich: s, ...(z.id ? { id: z.id } : {}) }] : []; });

/** Ein Strich als Linienzüge (für Ziele ohne SVG, z. B. das PDF einer Datei): Kreis als Vieleck, Haken als zwei Linien.
 *  dicke wie bei strichPfad (bestimmt die Größe des Hakens). Text bleibt Text. */
export function strichLinien(s: Strich, dicke: number): [number, number][][] {
  const [a, b] = [s.punkte[0]!, s.punkte[s.punkte.length - 1]!];
  if (s.form === 'kreis') {
    const cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2, rx = Math.abs(b[0] - a[0]) / 2, ry = Math.abs(b[1] - a[1]) / 2;
    return [Array.from({ length: 49 }, (_, i): [number, number] => [cx + rx * Math.cos((i / 48) * 2 * Math.PI), cy + ry * Math.sin((i / 48) * 2 * Math.PI)])];
  }
  if (s.form === 'rechteck') return [[[a[0], a[1]], [b[0], a[1]], [b[0], b[1]], [a[0], b[1]], [a[0], a[1]]]];
  if (s.form === 'kreuz') { const g = dicke * 5; return [[[a[0] - g, a[1] - g], [a[0] + g, a[1] + g]], [[a[0] + g, a[1] - g], [a[0] - g, a[1] + g]]]; }
  if (s.form === 'pfeil') {   // Spitze am Ende des Zugs
    const w = Math.atan2(b[1] - a[1], b[0] - a[0]), g = dicke * 7;
    const spitze = (d: number): [number, number] => [b[0] - g * Math.cos(w + d), b[1] - g * Math.sin(w + d)];
    return [[a, b], [spitze(0.45), b, spitze(-0.45)]];
  }
  if (s.form === 'haken') { const g = dicke * 6, p: [number, number] = [a[0] - g + g * 0.7, a[1] + g * 0.8]; return [[[a[0] - g, a[1]], p, [p[0] + g * 1.6, p[1] - g * 1.8]]]; }
  if (s.form === 'text' || s.form === 'bild') return [];
  return [s.punkte];
}

/** Ein Punkt der Anzeige (0…1000 der Breite, wie gezeigt) in Punkten der PDF-Seite (pt, Ursprung unten links) –
 *  auch bei gedrehten Seiten (/Rotate 90/180/270). box: der sichtbare Bereich der Seite (CropBox), ungedreht. */
export function aufSeite(p: [number, number], box: { x: number; y: number; breite: number; hoehe: number }, drehung: number): [number, number] {
  const r = ((drehung % 360) + 360) % 360, W = box.breite, H = box.hoehe;
  const s = (r === 90 || r === 270 ? H : W) / 1000, u = p[0] * s, v = p[1] * s;
  const [X, Y] = r === 90 ? [v, u] : r === 180 ? [W - u, v] : r === 270 ? [W - v, H - u] : [u, H - v];
  return [box.x + X, box.y + Y];
}
