// Eigentümerportal – die Seite des Servers. Eigentümer:innen und Mieter:innen melden sich ohne Kennwort an: Sie geben ihre
// E-Mail-Adresse ein und bekommen über die zentrale Versandstelle einen Link (30 Minuten gültig, einmal einlösbar). Die Verwaltung
// kann einen Link auch selbst erzeugen (7 Tage gültig) und weitergeben – so lässt sich das Portal auch ohne Mailversand ansehen.
//
// Was jemand sieht, rechnet module/stammdaten/portal.ts aus den Zeilen der eigenen Gemeinschaften. Der Server gibt nur das weiter;
// PDFs entstehen nur für Dokumente aus dieser Sicht. Eingaben (Schaden melden, Umlaufbeschluss) werden Befehle im Protokoll
// mit Herkunft „portal“.
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { Modulregister } from '../kern/modul';
import type { Werte } from '../kern/modell';
import { dokumentErlaubt, meldeEinheiten, portalSicht, type PortalSicht } from '../module/stammdaten/portal';
import { BUERO_ID } from '../module/verwaltung/beipackzettel';
import { anredeVon, ortszeit } from '../module/verwaltung/versand';
import { alsBenutzer, SYSTEM, tabelle, type Db } from './db';
import { pdfAus, seiteBauen, verzeichnisBauen, werteAus } from './druck';
import { empfaenger } from './erinnerung';
import { Ablehnung, ALLES_GESEHEN, vorgangAusfuehren } from './protokoll';

export const PORTAL_COOKIE = 'casalo_portal';
const SITZUNG_TAGE = 30;
const LINK_MINUTEN = 30, LINK_VERWALTUNG_TAGE = 7, LINKS_JE_STUNDE = 3;
const KENNUNG = /^[0-9a-f-]{36}$/;
const hash = (t: string) => createHash('sha256').update(t).digest('hex');
type Z = { id: string; werte: Record<string, unknown> };
/** Fehler mit eigenem Status (401: neu anmelden, 404: gibt es nicht) – Ablehnung hieße 409. */
const abweisen = (status: number, text: string) => Object.assign(new Error(text), { statusCode: status });

/** Die Objekte, aus denen die Sicht entsteht – je Gemeinschaft geladen. */
const OBJEKTE = ['projekt', 'einheit', 'eigentum', 'mietvertrag', 'forderung', 'buchung', 'wirtschaftsplan', 'abrechnung', 'einzelabrechnung', 'mahnung', 'nkabrechnung',
  'versammlung', 'beschluss', 'umlauf', 'stimme', 'vorgang'] as const;

async function zeilen(db: Db, register: Modulregister, objekt: string, wo: string, werte: unknown[]): Promise<Z[]> {
  const m = register.modell(objekt)!;
  return (await db.query(`select * from ${tabelle(objekt)} where not geloescht and (${wo})`, werte)).rows.map((z) => ({ id: String(z.id), werte: werteAus(m, z) }));
}

/** Die Sicht eines Kontakts – aus seinen Gemeinschaften frisch gelesen. */
export async function sichtLaden(db: Db, register: Modulregister, kontaktId: string, heute = ortszeit(new Date()).tag): Promise<PortalSicht | null> {
  const k = (await zeilen(db, register, 'kontakt', 'id = $1', [kontaktId]))[0];
  if (!k) return null;
  const projekte = (await db.query('select projekt from o_eigentum where kontakt = $1 and not geloescht union select projekt from o_mietvertrag where mieter = $1 and not geloescht', [kontaktId])).rows.map((z) => String(z.projekt));
  const daten = new Map<string, Z[]>();
  for (const o of OBJEKTE) daten.set(o, await zeilen(db, register, o, o === 'projekt' ? 'id = any($1)' : 'projekt = any($1)', [projekte]));
  return portalSicht(k, (o) => daten.get(o) ?? [], heute);
}

/** Kontakte mit dieser E-Mail-Adresse, die Eigentum oder einen Mietvertrag haben (oder hatten). */
async function kontakteMitAdresse(db: Db, register: Modulregister, email: string): Promise<Z[]> {
  return zeilen(db, register, 'kontakt', `lower(trim(email)) = $1 and (exists (select 1 from o_eigentum e where e.kontakt = o_kontakt.id and not e.geloescht)
    or exists (select 1 from o_mietvertrag m where m.mieter = o_kontakt.id and not m.geloescht))`, [email]);
}

const portalAus = async (db: Db) => !!(await db.query('select portal_aus from o_buero where id = $1', [BUERO_ID])).rows[0]?.portal_aus;

/** Ein Anmeldelink für einen Kontakt (nur der Hash bleibt gespeichert). */
async function linkAnlegen(db: Db, kontakt: string, ms: number): Promise<string> {
  const t = randomBytes(32).toString('base64url');
  await db.query("insert into kern_portal_link (token_hash, kontakt, bis) values ($1, $2, now() + ($3 || ' milliseconds')::interval)", [hash(t), kontakt, String(ms)]);
  return t;
}

const adresse = (req: FastifyRequest) => `${process.env.BAUPORTAL_URL?.replace(/\/$/, '') || `${String(req.headers['x-forwarded-proto'] ?? req.protocol)}://${String(req.headers['x-forwarded-host'] ?? req.headers.host)}`}`;

export function portalRouten(app: FastifyInstance, e: { db: Db; register: Modulregister; nurAngemeldet: (req: FastifyRequest, reply: FastifyReply) => Promise<unknown>; nachBefehlen: () => void }): void {
  const { db, register } = e;

  /** Wer ist im Portal angemeldet? (Kontakt) – sonst 401. */
  const kontaktVon = async (req: FastifyRequest): Promise<string> => {
    const t = req.cookies[PORTAL_COOKIE];
    const z = t ? (await db.query(`update kern_portal_sitzung set zuletzt = now() where token_hash = $1 and zuletzt > now() - ($2 || ' days')::interval returning kontakt`, [hash(t), String(SITZUNG_TAGE)])).rows[0] : undefined;
    if (!z || await portalAus(db)) throw abweisen(401, 'Bitte melden Sie sich an');
    return String(z.kontakt);
  };
  const sicht = async (req: FastifyRequest) => {
    const s = await sichtLaden(db, register, await kontaktVon(req));
    if (!s || !s.gemeinschaften.length) throw abweisen(401, 'Zu dieser Anmeldung gibt es keine Einheit (mehr)');
    return s;
  };

  // Anmeldung per E-Mail: Die Antwort ist immer gleich – niemand erfährt so, welche Adressen hinterlegt sind
  app.post('/api/portal/anmelden', async (req) => {
    const email = String((req.body as { email?: unknown } | null)?.email ?? '').trim().toLowerCase();
    const antwort = { ok: true, text: 'Wenn die Adresse bei uns hinterlegt ist, bekommen Sie gleich eine E-Mail mit dem Anmeldelink. Er gilt 30 Minuten.' };
    if (!email.includes('@') || email.length > 200 || await portalAus(db)) return antwort;
    const buero = (await db.query('select name from o_buero where id = $1', [BUERO_ID])).rows[0];
    for (const k of await kontakteMitAdresse(db, register, email)) {
      const n = Number((await db.query("select count(*) from kern_portal_link where kontakt = $1 and angelegt > now() - interval '1 hour'", [k.id])).rows[0].count);
      if (n >= LINKS_JE_STUNDE) continue;
      const t = await linkAnlegen(db, k.id, LINK_MINUTEN * 60000);
      await vorgangAusfuehren(db, register, SYSTEM, [{ id: randomUUID(), gesehen: ALLES_GESEHEN, herkunft: 'portal', objekt: 'nachricht', art: 'anlegen', objektId: randomUUID(), werte: {
        an: email, kontakt: k.id, art: 'mitteilung', stand: 'wartet', quelle: `portal:${k.id}`,
        betreff: `Ihr Anmeldelink für das Eigentümerportal`,
        text: `${anredeVon(k.werte as Werte)}\n\nmit diesem Link melden Sie sich im Portal Ihrer Hausverwaltung an (30 Minuten gültig, nur einmal):\n\n${adresse(req)}/portal?t=${t}\n\nWenn Sie das nicht angefordert haben, können Sie diese E-Mail einfach löschen.\n\nMit freundlichen Grüßen\n${String(buero?.name ?? 'Ihre Hausverwaltung')}`,
      } }]);
    }
    e.nachBefehlen();
    return antwort;
  });

  // Link einlösen: einmal – danach gilt die Sitzung (30 Tage seit der letzten Nutzung)
  app.post('/api/portal/einloesen', async (req, reply) => {
    const t = String((req.body as { t?: unknown } | null)?.t ?? '');
    const z = t ? (await db.query('delete from kern_portal_link where token_hash = $1 returning kontakt, bis > now() as gilt', [hash(t)])).rows[0] : undefined;
    if (!z?.gilt || await portalAus(db)) throw abweisen(401, 'Der Link ist abgelaufen oder schon benutzt – bitte fordern Sie einen neuen an');
    const s = randomBytes(32).toString('base64url');
    await db.query('insert into kern_portal_sitzung (token_hash, kontakt) values ($1, $2)', [hash(s), z.kontakt]);
    reply.setCookie(PORTAL_COOKIE, s, { path: '/', httpOnly: true, sameSite: 'lax', secure: req.protocol === 'https', maxAge: SITZUNG_TAGE * 86400 });
    return { ok: true };
  });

  app.post('/api/portal/abmelden', async (req, reply) => {
    const t = req.cookies[PORTAL_COOKIE];
    if (t) await db.query('delete from kern_portal_sitzung where token_hash = $1', [hash(t)]);
    reply.clearCookie(PORTAL_COOKIE, { path: '/' });
    return { ok: true };
  });

  app.get('/api/portal/sicht', async (req) => {
    const s = await sicht(req);
    const b = (await db.query('select name, strasse, plz, ort, telefon, email, web from o_buero where id = $1', [BUERO_ID])).rows[0] ?? {};
    return { ...s, verwaltung: { name: b.name ?? '', anschrift: [b.strasse, [b.plz, b.ort].filter(Boolean).join(' ')].filter(Boolean).join(', '), telefon: b.telefon ?? '', email: b.email ?? '', web: b.web ?? '' } };
  });

  // Ein Dokument als PDF – nur, was in der eigenen Sicht steht
  app.get('/api/portal/dokument', async (req, reply) => {
    const q = req.query as { ausdruck?: string; id?: string };
    const s = await sicht(req);
    if (!KENNUNG.test(q.id ?? '') || !dokumentErlaubt(s, String(q.ausdruck), String(q.id))) throw abweisen(404, 'Dieses Dokument gibt es für Sie nicht');
    let v: { html: string; name: string };
    if (q.ausdruck === 'beschluss.sammlung') {
      const ids = (await db.query('select id from o_beschluss where projekt = $1 and not geloescht order by nr', [q.id])).rows.map((z) => String(z.id));
      v = await verzeichnisBauen(db, register, SYSTEM, 'beschluss.sammlung', ids, '');
    } else v = await seiteBauen(db, register, SYSTEM, String(q.ausdruck), String(q.id));
    return reply.header('content-type', 'application/pdf').header('content-disposition', `inline; filename*=UTF-8''${encodeURIComponent(v.name)}`).send(await pdfAus(v.html));
  });

  // Schaden oder Anliegen melden: ein Vorgang der Gemeinschaft (Quelle Portal); die Objektbetreuung bekommt eine Erinnerung
  app.post('/api/portal/meldung', async (req) => {
    const s = await sicht(req);
    const b = (req.body ?? {}) as { gemeinschaft?: string; einheit?: string; titel?: string; beschreibung?: string; dringend?: boolean };
    const g = s.gemeinschaften.find((x) => x.id === b.gemeinschaft);
    const titel = String(b.titel ?? '').trim().slice(0, 200), text = String(b.beschreibung ?? '').trim().slice(0, 5000);
    if (!g || !titel) throw new Ablehnung('Bitte geben Sie an, worum es geht');
    const einheit = b.einheit && meldeEinheiten(s, g.id).includes(b.einheit) ? b.einheit : null;
    const id = randomUUID(), heute = ortszeit(new Date()).tag;
    const p = (await db.query('select name, verantwortlich from o_projekt where id = $1', [g.id])).rows[0];
    const an = await empfaenger(db, p?.verantwortlich, g.id);
    await vorgangAusfuehren(db, register, SYSTEM, [
      { id: randomUUID(), gesehen: ALLES_GESEHEN, herkunft: 'portal', objekt: 'vorgang', art: 'anlegen', objektId: id, werte: {
        projekt: g.id, titel, beschreibung: text, art: 'schaden', stand: 'neu', dringend: !!b.dringend, eingang: heute, quelle: 'portal', melder: s.kontakt, einheit } },
      ...an.map((adr) => ({ id: randomUUID(), gesehen: ALLES_GESEHEN, herkunft: 'portal', objekt: 'nachricht', art: 'anlegen' as const, objektId: randomUUID(), werte: {
        an: adr, art: 'erinnerung', stand: 'wartet', projekt: g.id, quelle: `vorgang:${id}`,
        betreff: `Neue Meldung aus dem Portal: ${titel} – ${String(p?.name ?? '')}`, text: `${s.name} hat über das Eigentümerportal gemeldet${b.dringend ? ' (dringend)' : ''}:\n\n${titel}\n${text}` } })),
    ]);
    e.nachBefehlen();
    return { ok: true, vorgang: id };
  });

  // Umlaufbeschluss: abstimmen (Textform, § 23 Abs. 3 WEG) – je Einheit, die heute gehört, eine Stimme; ändern geht bis zur Frist
  app.post('/api/portal/stimme', async (req) => {
    const s = await sicht(req);
    const b = (req.body ?? {}) as { umlauf?: string; stimme?: string };
    if (!['ja', 'nein', 'enthaltung'].includes(String(b.stimme))) throw new Ablehnung('Bitte wählen Sie Ja, Nein oder Enthaltung');
    const g = s.gemeinschaften.find((x) => x.umlaeufe.some((u) => u.id === b.umlauf));
    const u = g?.umlaeufe.find((x) => x.id === b.umlauf);
    if (!g || !u) throw new Ablehnung('Über diesen Umlaufbeschluss können Sie nicht (mehr) abstimmen');
    const heute = ortszeit(new Date()).tag;
    await vorgangAusfuehren(db, register, SYSTEM, u.einheiten.map((einheit) => ({ id: randomUUID(), gesehen: ALLES_GESEHEN, herkunft: 'portal', objekt: 'stimme', art: 'anlegen' as const, objektId: randomUUID(),
      werte: { projekt: g.id, umlauf: u.id, kontakt: s.kontakt, einheit, stimme: String(b.stimme), datum: heute, weg: 'portal' } })));
    e.nachBefehlen();
    return { ok: true };
  });

  // Für die Verwaltung: einen Anmeldelink für einen Kontakt erzeugen (7 Tage gültig) – wer ihn sehen und anschreiben darf
  app.post('/api/portal/link', { preHandler: e.nurAngemeldet }, async (req) => {
    const kontakt = String((req.body as { kontakt?: unknown } | null)?.kontakt ?? '');
    if (!KENNUNG.test(kontakt)) throw new Ablehnung('Welcher Kontakt?');
    const darf = await alsBenutzer(db, req.benutzer!, async (c) => !!(await c.query(`select bp_darf('nachricht', 'schreiben', null) as d,
      exists (select 1 from o_eigentum where kontakt = $1 and not geloescht) or exists (select 1 from o_mietvertrag where mieter = $1 and not geloescht) as sichtbar`, [kontakt])).rows.map((z) => z.d && z.sichtbar)[0]);
    if (!darf) throw new Ablehnung('Für diesen Kontakt können Sie keinen Portal-Link erzeugen (kein Eigentum oder Mietvertrag, den Sie sehen dürfen)');
    if (await portalAus(db)) throw new Ablehnung('Das Eigentümerportal ist abgeschaltet (Verwaltung → Hausverwaltung)');
    return { url: `${adresse(req)}/portal?t=${await linkAnlegen(db, kontakt, LINK_VERWALTUNG_TAGE * 86400000)}`, tage: LINK_VERWALTUNG_TAGE };
  });

  // Aufräumen: abgelaufene Links und Sitzungen (einmal je Stunde)
  const takt = setInterval(() => {
    void db.query("delete from kern_portal_link where bis < now() - interval '1 day'").catch(() => undefined);
    void db.query(`delete from kern_portal_sitzung where zuletzt < now() - interval '${SITZUNG_TAGE} days'`).catch(() => undefined);
  }, 3600000);
  app.addHook('onClose', async () => { clearInterval(takt); });
}
