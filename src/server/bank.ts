// Bank: Kontoumsätze per FinTS über den Bankdienst (dienste/bankdienst, Python) abrufen. PIN, die gemerkten Zugangsdaten der Bank
// und – während einer TAN-Freigabe – der Dialogzustand liegen verschlüsselt in Casalo (geheimnisSetzen), nie in Feldern.
// Neue Umsätze kommen wie aus der Datei als Bankumsätze an (gleiche Kennung → nicht doppelt); die Vorschläge rechnet die Oberfläche.
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { randomUUID } from 'node:crypto';
import type { Modulregister } from '../kern/modul';
import { umsatzRef } from '../module/bank/einlesen';
import { BUERO_ID } from '../module/verwaltung/beipackzettel';
import { geheimnisLesen, geheimnisSetzen } from './ablage';
import { alsBenutzer, type Db } from './db';
import { Ablehnung, befehlAusfuehren } from './protokoll';

const geheim = (konto: string, was: 'pin' | 'client' | 'zustand') => `bank.${konto}.${was}`;
type Umsatz = { datum: string; betrag: number; name: string; iban: string; zweck: string; eigeneIban: string; extra: string };

export function bankRouten(app: FastifyInstance, e: { db: Db; register: Modulregister; nurAngemeldet: (req: FastifyRequest, reply: FastifyReply) => Promise<unknown>; nachBefehlen: () => void }): void {
  const { db, register } = e;
  /** Das Konto, wie der angemeldete Mensch es sieht – und ob er buchen darf. */
  const konto = async (req: FastifyRequest, id: string) => alsBenutzer(db, req.benutzer!, async (c) => {
    if (!(await c.query("select bp_darf('umsatz', 'schreiben', null) as ok")).rows[0].ok) throw new Ablehnung('Bankumsätze abrufen dürfen Buchhaltung und Geschäftsführung');
    const k = (await c.query('select * from o_bankkonto where id = $1 and not geloescht', [id])).rows[0];
    if (!k) throw new Ablehnung('Das Bankkonto gibt es nicht (mehr)');
    return k as Record<string, string>;
  });

  app.post('/api/bank/pin', { preHandler: e.nurAngemeldet }, async (req) => {
    const b = (req.body ?? {}) as { bankkonto?: string; pin?: string };
    const k = await konto(req, String(b.bankkonto ?? ''));
    if (typeof b.pin !== 'string' || !b.pin.trim() || b.pin.length > 100) throw new Ablehnung('Bitte die PIN eintragen');
    await geheimnisSetzen(db, geheim(String(k.id), 'pin'), b.pin.trim());
    return { ok: true };
  });

  app.post('/api/bank/zustand', { preHandler: e.nurAngemeldet }, async (req) => {
    const k = await konto(req, String(((req.body ?? {}) as { bankkonto?: string }).bankkonto ?? ''));
    return { pin: !!(await geheimnisLesen(db, geheim(String(k.id), 'pin'))), tanOffen: !!(await geheimnisLesen(db, geheim(String(k.id), 'zustand'))) };
  });

  app.post('/api/bank/abrufen', { preHandler: e.nurAngemeldet }, async (req) => {
    const b = (req.body ?? {}) as { bankkonto?: string; tan?: string; neu?: boolean };
    const k = await konto(req, String(b.bankkonto ?? ''));
    if (k.zugang !== 'fints') throw new Ablehnung('Dieses Konto ist nicht für den Abruf per FinTS eingerichtet (Bankkonto → Abruf)');
    const pin = await geheimnisLesen(db, geheim(String(k.id), 'pin'));
    if (!pin) throw new Ablehnung('Die PIN für dieses Konto fehlt – in der Karte des Bankkontos eintragen');
    const produkt = String((await db.query('select fints_produkt from o_buero where id = $1', [BUERO_ID])).rows[0]?.fints_produkt ?? '');
    if (b.neu) await geheimnisSetzen(db, geheim(String(k.id), 'zustand'), '');
    const zustand = (await geheimnisLesen(db, geheim(String(k.id), 'zustand'))) ?? '';
    const letzter = (await db.query('select max(datum) as d from o_umsatz where bankkonto = $1 and not geloescht', [k.id])).rows[0]?.d as string | null;
    const von = letzter ? new Date(Date.parse(letzter) - 14 * 86400000).toISOString().slice(0, 10) : new Date(Date.now() - 90 * 86400000).toISOString().slice(0, 10);
    let r: Response;
    try {
      r = await fetch(`${process.env.BANKDIENST_URL ?? 'http://bankdienst:8000'}/umsaetze`, {
        method: 'POST', headers: { 'content-type': 'application/json', 'x-schluessel': process.env.DIENST_SCHLUESSEL ?? '' }, signal: AbortSignal.timeout(120000),
        body: JSON.stringify({ blz: k.fints_blz, login: k.fints_login, pin, url: k.fints_url, iban: k.iban, von, produkt, client: (await geheimnisLesen(db, geheim(String(k.id), 'client'))) ?? '', zustand, tan: String(b.tan ?? '') }),
      });
    } catch { throw new Ablehnung('Der Bankdienst von Casalo antwortet nicht'); }
    const a = await r.json() as { fehler?: string; tan?: { hinweis: string; app: boolean; bild: string | null }; zustand?: string; umsaetze?: Umsatz[]; client?: string };
    if (!r.ok) { if (zustand) await geheimnisSetzen(db, geheim(String(k.id), 'zustand'), ''); throw new Ablehnung(a.fehler ?? 'Der Abruf ging nicht'); }
    if (a.tan) { await geheimnisSetzen(db, geheim(String(k.id), 'zustand'), a.zustand ?? ''); return { tan: a.tan }; }
    await geheimnisSetzen(db, geheim(String(k.id), 'zustand'), '');
    if (a.client) await geheimnisSetzen(db, geheim(String(k.id), 'client'), a.client);
    const da = new Set((await db.query('select ref from o_umsatz where bankkonto = $1', [k.id])).rows.map((z) => String(z.ref)));
    let neu = 0;
    for (const u of a.umsaetze ?? []) {
      const ref = umsatzRef(u, u.extra);
      if (da.has(ref)) continue;
      da.add(ref); neu++;
      await befehlAusfuehren(db, register, req.benutzer!, { id: randomUUID(), objekt: 'umsatz', art: 'anlegen', objektId: randomUUID(), gesehen: Number.MAX_SAFE_INTEGER,
        werte: { projekt: k.projekt, bankkonto: k.id, datum: u.datum, betrag: u.betrag, name: u.name, iban: u.iban, zweck: u.zweck, stand: 'neu', ref } });
    }
    await befehlAusfuehren(db, register, req.benutzer!, { id: randomUUID(), objekt: 'bankkonto', art: 'aendern', objektId: String(k.id), gesehen: Number.MAX_SAFE_INTEGER, werte: { letzter_abruf: new Date().toISOString().slice(0, 16).replace('T', ' ') } });
    e.nachBefehlen();
    return { neu, gesamt: (a.umsaetze ?? []).length };
  });
}
