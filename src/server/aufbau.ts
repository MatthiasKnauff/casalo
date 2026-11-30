// Aufbau des Programms für die Verwaltung (Punkt 31): was beim Bauen aus dem Quelltext gelesen wurde (tools/aufbau.mjs),
// dazu was nur das laufende Programm weiß – seine Server-Stellen, die Hilfsdienste und die Tabellen der Datenbank.
// Als Daten für die grafische Ansicht und als Text für Entwickler:innen und KI.
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Modulregister } from '../kern/modul';
import type { Quelltext } from '../kern/aufbaunetz';
import type { Db } from './db';
import { pruefeBereich } from './bereich';
import { Ablehnung } from './protokoll';

const DIENSTE = [
  { name: 'Dateidienst', env: 'DATEIDIENST_URL', vorgabe: 'http://dateidienst:8000', zweck: 'spricht mit dem Dateiserver (SMB): lesen, ablegen' },
  { name: 'Druckdienst', env: 'DRUCKDIENST_URL', vorgabe: 'http://druckdienst:8000', zweck: 'macht aus der fertigen Seite das PDF (Chromium)' },
  { name: 'KI-Ausgang', env: 'KIDIENST_URL', vorgabe: 'http://kidienst:8000', zweck: 'die eine Stelle, die mit einer KI spricht' },
];

// Beides schreibt tools/aufbau.mjs beim Bauen neben das Programm
const neben = (name: string) => [process.env.AUFBAU_DATEI && path.join(path.dirname(process.env.AUFBAU_DATEI), name), path.join(path.dirname(fileURLToPath(import.meta.url)), name)].find((p) => p && existsSync(p));
let quelltext: Quelltext | null | undefined;
export function lies(): Quelltext | null {
  if (quelltext !== undefined) return quelltext;
  const datei = neben('aufbau.json');
  return (quelltext = datei ? (JSON.parse(readFileSync(datei, 'utf8')) as Quelltext) : null);
}
let texte: Record<string, string> | null | undefined;
/** Text einer Datei des Programms (nur der Dateien, die der Aufbau kennt). */
export function dateiText(pfad: string): string | null {
  if (texte === undefined) { const d = neben('quelltext.json'); texte = d ? (JSON.parse(readFileSync(d, 'utf8')) as Record<string, string>) : null; }
  return texte?.[pfad] ?? null;
}
/** Zustand der Hilfsdienste – ohne Inhalte. */
export const diensteZustand = () => Promise.all(DIENSTE.map(async (d) => {
  try {
    const r = await fetch(`${process.env[d.env] ?? d.vorgabe}/health`, { signal: AbortSignal.timeout(3000) });
    return { name: d.name, zweck: d.zweck, erreichbar: r.ok, version: r.ok ? String(((await r.json()) as { version?: string }).version ?? '') : '' };
  } catch { return { name: d.name, zweck: d.zweck, erreichbar: false, version: '' }; }
}));

/** Der Aufbau als Text – zum Weitergeben an Entwickler:innen oder an eine KI. */
export function aufbauText(register: Modulregister, q: Quelltext | null, routen: string[]): string {
  const z: string[] = ['# Casalo – Aufbau', '', `Erzeugt aus dem laufenden Programm${q ? ` (Quelltext gelesen am ${q.erzeugt.slice(0, 10)})` : ''}.`, '',
    '## Grundsätze', '- Das Datenmodell wird einmal beschrieben (Beipackzettel der Module); Tabellen, Prüfung, Masken und Ausdrucke entstehen daraus.',
    '- Jede Änderung ist ein Befehl im Protokoll (Rückgängig, Abgleich, Herkunft je Wert). Rechte sitzen in der Datenbank.',
    '- Die Oberfläche besteht aus fertigen Bausteinen; Module stellen nur an vorgesehenen Stellschrauben.', '', '## Module und Objekte'];
  for (const m of register.module) {
    z.push('', `### ${m.name} (\`${m.id}\`, braucht: ${m.braucht.join(', ') || '–'})`, m.beschreibung);
    for (const o of m.objekte) {
      z.push('', `**${o.titel}** (\`${o.name}\`)${o.projektFeld ? ' – gehört zu einer Gemeinschaft' : ''}${o.versionsBereich ? `, in Versionen (${o.versionsBereich})` : ''} · lesen: ${o.rechte.lesen.join(', ') || 'nur Admin'} · schreiben: ${o.rechte.schreiben.join(', ') || 'nur Admin'}`);
      for (const f of o.felder) z.push(`- \`${f.name}\` ${f.art}${f.ziel ? ` → ${f.ziel}` : ''}${f.pflicht ? ', Pflicht' : ''} – ${f.titel}`);
    }
    if (m.ausdrucke?.length) z.push('', `Ausdrucke: ${m.ausdrucke.map((a) => `${a.titel} (${a.objekt})`).join(', ')}`);
    if (m.kataloge?.length) z.push(`Kataloge: ${m.kataloge.map((k) => `${k.titel} → ${k.objekt}`).join(', ')}`);
  }
  if (q) for (const b of q.bereiche) {
    z.push('', `## ${b.titel}`, b.text);
    for (const d of q.bausteine.filter((x) => x.bereich === b.id)) z.push('', `### \`${d.pfad}\` (${d.zeilen} Zeilen)`, d.beschreibung || '(ohne Beschreibung)', ...(d.stelltBereit.length ? [`Stellt bereit: ${d.stelltBereit.join(', ')}`] : []), ...(d.bindetEin.length ? [`Bindet ein: ${d.bindetEin.join(', ')}`] : []));
  }
  z.push('', '## Server-Stellen', ...routen.map((r) => `- ${r}`), '', '## Hilfsdienste', ...DIENSTE.map((d) => `- ${d.name}: ${d.zweck}`));
  return z.join('\n') + '\n';
}

/** Eine Anfrage, die länger als 1 s gebraucht hat. */
export interface Langsam { zeit: string; stelle: string; status: number; ms: number; wer: string; dbWartend: number }
const GESTARTET = new Date().toISOString();

export function aufbauRouten(app: FastifyInstance, e: { db: Db; register: Modulregister; routen: string[]; langsam: Langsam[]; nurAngemeldet: (req: FastifyRequest, reply: FastifyReply) => Promise<unknown> }): void {

  app.get('/api/aufbau', { preHandler: e.nurAngemeldet }, async (req) => {
    await pruefeBereich(e.db, req, 'system', 'lesen');
    const dienste = await diensteZustand();
    const tabellen = (await e.db.query("select c.relname as name, greatest(c.reltuples, 0)::bigint as zeilen from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and (c.relname like 'kern\\_%' or c.relname like 'o\\_%') order by 1")).rows;
    return { quelltext: lies(), routen: e.routen, dienste, tabellen, gestartet: GESTARTET, langsam: e.langsam, db: { offen: e.db.totalCount, frei: e.db.idleCount, wartend: e.db.waitingCount } };
  });

  // Quelltext einer Datei des Programms – nur lesen, nur für Rollen mit eingeschaltetem Debugging-Modus (Verwaltung → Büro)
  app.get('/api/aufbau/quelltext', { preHandler: e.nurAngemeldet }, async (req, reply) => {
    await pruefeBereich(e.db, req, 'system', 'lesen');
    const an = String((await e.db.query('select debugging from o_buero limit 1')).rows[0]?.debugging ?? '').split(',').includes(req.benutzer!.rolle);
    if (!an) throw new Ablehnung('Der Debugging-Modus ist für deine Rolle nicht eingeschaltet (Verwaltung → Büro & Standort)');
    const t = dateiText(String((req.query as { pfad?: string }).pfad ?? ''));
    if (t === null) throw new Ablehnung('Diese Datei kennt der Aufbau nicht');
    return reply.header('content-type', 'text/plain; charset=utf-8').header('x-content-type-options', 'nosniff').send(t);
  });

  app.get('/api/aufbau/text', { preHandler: e.nurAngemeldet }, async (req, reply) => {
    await pruefeBereich(e.db, req, 'system', 'lesen');
    return reply.header('content-type', 'text/markdown; charset=utf-8').header('content-disposition', "attachment; filename*=UTF-8''Casalo-Aufbau.md").send(aufbauText(e.register, lies(), e.routen));
  });
}
