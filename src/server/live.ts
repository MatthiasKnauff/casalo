// Live-Hilfe (wie bisher am „?“): Wer Hilfe braucht, teilt seinen Bildschirm – ohne Zusatzdienst. Der Browser schickt etwa ein
// Bild je Sekunde (nur wenn sich etwas geändert hat), wer im Büro hilft (Bereich „System“), holt das jeweils letzte Bild ab, zeigt
// mit einem roten Zeiger und schreibt im Chat. Bild, Zeiger und Chat liegen nur im Speicher des Servers und verschwinden mit dem
// Ende der Sitzung; bleibend ist nur die Meldung (Art „Live-Hilfe“) mit dem Chat als Verlauf – über die Befehle wie jede andere.
import { randomUUID } from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Modulregister } from '../kern/modul';
import { SYSTEM, type Db } from './db';
import { pruefeBereich } from './bereich';
import { Ablehnung, befehlAusfuehren, ALLES_GESEHEN } from './protokoll';

const JPEG = 'data:image/jpeg;base64,';
const BILD_HOECHSTENS = 1024 * 1024;
const OHNE_TAKT_ENDE = 60_000;   // ohne Lebenszeichen der Teilenden: Sitzung zu Ende

export interface LiveNachricht { n: number; helfer: boolean; name: string; text: string; zeit: string }
export interface LiveZeiger { x: number; y: number; text: string }
interface Sitzung {
  id: string; von: string; name: string; app: string; projekt: string; text: string; seit: number;
  bild: Buffer | null; bildSeq: number; bildZeit: number; takt: number;
  zeiger: LiveZeiger | null; zseq: number; nachrichten: LiveNachricht[]; helfer: { id: string; name: string } | null;
}
const SITZUNGEN = new Map<string, Sitzung>();
export interface LiveOffen { id: string; name: string; app: string; projekt: string; text: string; seit: string; helfer: string }

export function liveRouten(app: FastifyInstance, e: { db: Db; register: Modulregister; nurAngemeldet: (req: FastifyRequest, reply: FastifyReply) => Promise<unknown>; nachBefehlen: () => void }): void {
  const meldungAendern = async (id: string, werte: Record<string, unknown>) => {
    await befehlAusfuehren(e.db, e.register, SYSTEM, { id: randomUUID(), gesehen: ALLES_GESEHEN, objekt: 'meldung', art: 'aendern', objektId: id, werte: werte as never });
    e.nachBefehlen();
  };
  /** Ende der Sitzung: Bild und Zeiger sind weg, der Chat bleibt als Verlauf an der Meldung. */
  const beenden = async (s: Sitzung, stand: 'erledigt' | 'beendet') => {
    if (!SITZUNGEN.delete(s.id)) return;
    const verlauf = s.nachrichten.map((m) => `${m.zeit} ${m.name}: ${m.text}`).join('\n');
    await meldungAendern(s.id, { stand, verlauf, ...(s.helfer ? { helfer: s.helfer.id } : {}) });
  };
  const sitzung = (req: FastifyRequest) => {
    const s = SITZUNGEN.get((req.params as { id: string }).id);
    if (!s) throw new Ablehnung('Diese Live-Hilfe ist beendet');
    return s;
  };
  const eigene = (req: FastifyRequest) => { const s = sitzung(req); if (s.von !== req.benutzer!.id) throw new Ablehnung('Diese Live-Hilfe ist nicht deine'); return s; };
  const helfend = async (req: FastifyRequest) => { await pruefeBereich(e.db, req, 'system', 'lesen'); return sitzung(req); };
  const zeit = () => new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  const seit = (s: Sitzung, n: unknown) => s.nachrichten.filter((m) => m.n > Number(n ?? 0));

  // wer seit einer Minute kein Bild mehr schickt (Fenster zu, Netz weg), dessen Sitzung endet
  const wache = setInterval(() => { for (const s of SITZUNGEN.values()) if (Date.now() - s.takt > OHNE_TAKT_ENDE) void beenden(s, 'beendet').catch(() => undefined); }, 15_000);
  app.addHook('onClose', async () => clearInterval(wache));

  // Hilfe suchen: die Meldung anlegen, die Sitzung öffnen
  app.post('/api/live', { preHandler: e.nurAngemeldet }, async (req) => {
    const b = (req.body ?? {}) as { text?: string; kontext?: string; app?: string; projekt?: string };
    const text = String(b.text ?? '').trim().slice(0, 2000) || 'Bitte einmal auf meinen Bildschirm schauen.';
    for (const s of SITZUNGEN.values()) if (s.von === req.benutzer!.id) await beenden(s, 'beendet');   // höchstens eine je Person
    const id = randomUUID();
    await befehlAusfuehren(e.db, e.register, SYSTEM, { id: randomUUID(), gesehen: ALLES_GESEHEN, objekt: 'meldung', art: 'anlegen', objektId: id, werte: {
      art: 'live', kurz: text.split('\n')[0]!.slice(0, 120), text, stand: 'neu', antwort: '', von: req.benutzer!.id, zeit: new Date().toISOString().slice(0, 16).replace('T', ' '),
      app: String(b.app ?? '').slice(0, 80), projekt: String(b.projekt ?? '').slice(0, 160), kontext: String(b.kontext ?? '').slice(0, 8000), bild: false, gelesen: true,
    } });
    e.nachBefehlen();
    SITZUNGEN.set(id, { id, von: req.benutzer!.id, name: req.benutzer!.name, app: String(b.app ?? ''), projekt: String(b.projekt ?? ''), text, seit: Date.now(),
      bild: null, bildSeq: 0, bildZeit: 0, takt: Date.now(), zeiger: null, zseq: 0, nachrichten: [], helfer: null });
    return { id };
  });

  // Teilende: Bild abgeben (leer: unverändert), Zeiger und neue Nachrichten abholen
  app.post('/api/live/:id/takt', { preHandler: e.nurAngemeldet, bodyLimit: 2 * BILD_HOECHSTENS }, async (req) => {
    let s: Sitzung; try { s = eigene(req); } catch { return { ende: true }; }
    const b = (req.body ?? {}) as { bild?: string; seit?: number };
    if (b.bild) {
      if (!b.bild.startsWith(JPEG)) throw new Ablehnung('Das Bild ließ sich nicht lesen.');
      const roh = Buffer.from(b.bild.slice(JPEG.length), 'base64');
      if (roh.length > BILD_HOECHSTENS || roh[0] !== 0xff || roh[1] !== 0xd8) throw new Ablehnung('Das Bild ließ sich nicht lesen.');
      s.bild = roh; s.bildSeq++; s.bildZeit = Date.now();
    }
    s.takt = Date.now();
    return { ende: false, helfer: s.helfer?.name ?? '', zeiger: s.zeiger, zseq: s.zseq, nachrichten: seit(s, b.seit) };
  });

  // beide: schreiben und beenden
  app.post('/api/live/:id/nachricht', { preHandler: e.nurAngemeldet }, async (req) => {
    const s = sitzung(req), helfer = s.von !== req.benutzer!.id;
    if (helfer) await pruefeBereich(e.db, req, 'system', 'lesen');
    const text = String((req.body as { text?: string } | null)?.text ?? '').trim().slice(0, 2000);
    if (text) s.nachrichten.push({ n: (s.nachrichten.at(-1)?.n ?? 0) + 1, helfer, name: req.benutzer!.name, text, zeit: zeit() });
    return { ok: true };
  });
  app.post('/api/live/:id/beenden', { preHandler: e.nurAngemeldet }, async (req) => {
    const s = SITZUNGEN.get((req.params as { id: string }).id); if (!s) return { ok: true };
    if (s.von !== req.benutzer!.id) await pruefeBereich(e.db, req, 'system', 'lesen');
    await beenden(s, (req.body as { erledigt?: boolean } | null)?.erledigt ? 'erledigt' : 'beendet');
    return { ok: true };
  });

  // Helfende: wer gerade wartet, zuschauen, Bild abholen, zeigen
  app.get('/api/live/offen', { preHandler: e.nurAngemeldet }, async (req) => {
    await pruefeBereich(e.db, req, 'system', 'lesen');
    return [...SITZUNGEN.values()].map((s): LiveOffen => ({ id: s.id, name: s.name, app: s.app, projekt: s.projekt, text: s.text, seit: new Date(s.seit).toISOString(), helfer: s.helfer?.name ?? '' }));
  });
  app.post('/api/live/:id/zuschauen', { preHandler: e.nurAngemeldet }, async (req) => {
    const s = await helfend(req);
    if (s.helfer?.id !== req.benutzer!.id) { s.helfer = { id: req.benutzer!.id, name: req.benutzer!.name }; await meldungAendern(s.id, { stand: 'in_arbeit', helfer: s.helfer.id }); }
    return { name: s.name, app: s.app, projekt: s.projekt, text: s.text, nachrichten: s.nachrichten, zeiger: s.zeiger };
  });
  app.get('/api/live/:id/stand', { preHandler: e.nurAngemeldet }, async (req) => {
    let s: Sitzung; try { s = await helfend(req); } catch (x) { if (x instanceof Ablehnung && /beendet/.test(x.message)) return { ende: true }; throw x; }
    const q = req.query as { seq?: string; seit?: string };
    const neu = !!s.bild && s.bildSeq !== Number(q.seq ?? -1);
    return { ende: false, seq: s.bildSeq, bild: neu ? JPEG + s.bild!.toString('base64') : '', alter: s.bildZeit ? Math.round((Date.now() - s.takt) / 1000) : null, nachrichten: seit(s, q.seit) };
  });
  app.post('/api/live/:id/zeiger', { preHandler: e.nurAngemeldet }, async (req) => {
    const s = await helfend(req);
    const z = (req.body as { zeiger?: LiveZeiger | null } | null)?.zeiger ?? null;
    s.zeiger = z ? { x: Math.max(0, Math.min(100, Number(z.x) || 0)), y: Math.max(0, Math.min(100, Number(z.y) || 0)), text: String(z.text ?? '').slice(0, 120) } : null;
    s.zseq++;
    return { ok: true };
  });
}
