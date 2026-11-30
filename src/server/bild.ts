// Unterschrift und Stempel als Bild auf einem Ausdruck oder PDF (wie bisher „✍ Unterschreiben“): Der Browser verkleinert das
// Bild (PNG, höchstens Vorschaubild-Größe); es liegt einmal hier und ein Skizzenstrich der Form „bild“ verweist darauf – so bleibt
// eine gesetzte Unterschrift, auch wenn jemand später seine gespeicherte ändert. „Meine Unterschrift“ (Mein Konto) liegt je Person.
import { randomUUID } from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Db } from './db';
import { Ablehnung } from './protokoll';

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const GROESSE = 400 * 1024;
const KENNUNG = /^[0-9a-f-]{36}$/i;
const pruefen = (b: unknown): Buffer => {
  if (!Buffer.isBuffer(b) || b.length < 100 || b.length > GROESSE || !b.subarray(0, 8).equals(PNG)) throw new Ablehnung('Die Unterschrift fehlt oder ist zu groß');
  return b;
};

/** Bilder als data:-Adressen für das PDF (der Druckdienst holt nichts nach). */
export async function bilderDaten(db: Db, ids: string[]): Promise<Map<string, string>> {
  const gut = [...new Set(ids.filter((x) => KENNUNG.test(x)))];
  const m = new Map<string, string>();
  if (gut.length) for (const r of (await db.query('select id, bild from kern_bild where id = any($1)', [gut])).rows) m.set(r.id as string, `data:image/png;base64,${(r.bild as Buffer).toString('base64')}`);
  return m;
}

export function bildRouten(app: FastifyInstance, e: { db: Db; nurAngemeldet: (req: FastifyRequest, reply: FastifyReply) => Promise<unknown> }): void {
  // ein Bild ablegen (gezeichnet oder Foto der Unterschrift) – Antwort: seine Kennung für den Skizzenstrich
  app.post('/api/bild', { preHandler: e.nurAngemeldet, bodyLimit: GROESSE }, async (req) => {
    const id = randomUUID();
    await e.db.query('insert into kern_bild (id, von, bild) values ($1, $2, $3)', [id, req.benutzer!.id, pruefen(req.body)]);
    return { id };
  });
  app.get('/api/bild/:id', { preHandler: e.nurAngemeldet }, async (req, reply) => {
    const id = (req.params as { id: string }).id;
    const r = KENNUNG.test(id) ? (await e.db.query('select bild from kern_bild where id = $1', [id])).rows[0] as { bild: Buffer } | undefined : undefined;
    if (!r) return reply.code(404).send({ fehler: 'Das Bild gibt es nicht' });
    return reply.header('content-type', 'image/png').header('x-content-type-options', 'nosniff').header('cache-control', 'private, max-age=31536000, immutable').send(r.bild);
  });
  // Meine Unterschrift (Mein Konto): ansehen, speichern, löschen – und für einen Ausdruck verwenden (als festes Bild)
  app.get('/api/konto/unterschrift', { preHandler: e.nurAngemeldet }, async (req, reply) => {
    const r = (await e.db.query('select bild from kern_unterschrift where benutzer_id = $1', [req.benutzer!.id])).rows[0] as { bild: Buffer } | undefined;
    if (!r) return reply.code(404).send({ fehler: 'Noch keine Unterschrift gespeichert' });
    return reply.header('content-type', 'image/png').header('x-content-type-options', 'nosniff').header('cache-control', 'no-store').send(r.bild);
  });
  app.post('/api/konto/unterschrift', { preHandler: e.nurAngemeldet, bodyLimit: GROESSE }, async (req) => {
    await e.db.query('insert into kern_unterschrift (benutzer_id, bild) values ($1, $2) on conflict (benutzer_id) do update set bild = excluded.bild, geaendert = now()', [req.benutzer!.id, pruefen(req.body)]);
    return { ok: true };
  });
  app.post('/api/konto/unterschrift/weg', { preHandler: e.nurAngemeldet }, async (req) => {
    await e.db.query('delete from kern_unterschrift where benutzer_id = $1', [req.benutzer!.id]);
    return { ok: true };
  });
  app.post('/api/konto/unterschrift/verwenden', { preHandler: e.nurAngemeldet }, async (req) => {
    const id = randomUUID();
    const n = (await e.db.query('insert into kern_bild (id, von, bild) select $1, benutzer_id, bild from kern_unterschrift where benutzer_id = $2', [id, req.benutzer!.id])).rowCount;
    if (!n) throw new Ablehnung('Noch keine Unterschrift gespeichert – unter Mein Konto hinterlegen oder hier zeichnen');
    return { id };
  });
}
