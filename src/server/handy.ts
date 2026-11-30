// Handy-Anmeldung (entschieden 26./27.11.2026): im Büronetz reicht das Kennwort, sonst wird die Anmeldung am PC mit dem Handy
// bestätigt – QR-Code am PC mit der normalen Kamera scannen, am Handy Face ID oder Fingerabdruck (Passkey), der PC ist angemeldet.
// Ohne App und ohne Bluetooth. Der PC wird 30 Tage gemerkt, das Handy bleibt 30 Tage angemeldet.
// Einrichten einmal am angemeldeten PC: Mein Konto → „Handy einrichten“ zeigt einen einmaligen QR-Code, das Handy legt den Passkey an.
// Wer es braucht: je Rolle an/aus, je Person „immer“/„nie“; das Büronetz steht in den Bürodaten. Die Verwaltung sperrt Geräte.
// Offene Vorgänge (Anmeldung, Einrichtung) liegen nur im Speicher und verfallen nach 5 Minuten.
import { createHash, randomBytes } from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import QRCode from 'qrcode';
import { generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse,
  type AuthenticatorTransportFuture } from '@simplewebauthn/server';
import { imNetz } from '../kern/netz';
import { BUERO_ID } from '../module/verwaltung/beipackzettel';
import type { Benutzer } from './anmeldung';
import { alsBenutzer, type Db } from './db';
import { Ablehnung } from './protokoll';

export const GERAET_COOKIE = 'bp_geraet';
const GERAET_TAGE = 30, VORGANG_MS = 5 * 60_000;
const hash = (t: string) => createHash('sha256').update(t).digest('hex');
const zufall = () => randomBytes(32).toString('base64url');

interface Vorgang { art: 'anmelden' | 'einrichten'; benutzer: Benutzer; bis: number; challenge?: string; fertig: boolean; ip: string; geraet: string }
const VORGAENGE = new Map<string, Vorgang>();
const vorgang = (token: string, art: Vorgang['art']) => {
  for (const [k, v] of VORGAENGE) if (v.bis < Date.now()) VORGAENGE.delete(k);
  const v = VORGAENGE.get(hash(token));
  if (!v || v.art !== art) throw new Ablehnung(art === 'anmelden' ? 'Dieser Anmelde-Code ist abgelaufen – bitte am PC neu anmelden.' : 'Dieser Code ist abgelaufen – bitte am PC „Handy einrichten“ neu öffnen.');
  return v;
};

export async function geraetMerken(db: Db, benutzerId: string): Promise<string> {
  const t = zufall();
  await db.query("insert into kern_geraet (token_hash, benutzer_id, bis) values ($1, $2, now() + make_interval(days => $3))", [hash(t), benutzerId, GERAET_TAGE]);
  return t;
}

/** Muss diese Anmeldung am Handy bestätigt werden? Büronetz, gemerktes Gerät, Rolle bzw. Person entscheiden. */
export async function brauchtHandy(db: Db, b: Benutzer, ip: string, geraet: string | undefined): Promise<boolean> {
  const r = (await db.query(`select coalesce(u.handy_anmeldung, '') as person, coalesce(r.handy_anmeldung, false) as rolle,
      (select coalesce(buero_netze, '') from o_buero where id = $2) as netze
    from o_benutzer u left join o_rolle r on r.id = u.rolle where u.id = $1`, [b.id, BUERO_ID])).rows[0] as { person: string; rolle: boolean; netze: string } | undefined;
  if (!r || r.person === 'aus' || (r.person !== 'an' && !r.rolle)) return false;
  if (imNetz(ip, r.netze)) return false;
  if (geraet && (await db.query('select 1 from kern_geraet where token_hash = $1 and benutzer_id = $2 and bis > now()', [hash(geraet), b.id])).rowCount) return false;
  return true;
}

/** Nach dem Kennwort: Vorgang mit QR-Code – oder die Meldung, dass noch kein Handy eingerichtet ist. */
export async function anmeldungAmHandy(db: Db, b: Benutzer, req: FastifyRequest): Promise<{ vorgang: string; qr: string; adresse: string }> {
  const n = (await db.query('select count(*)::int as n from kern_passkey where benutzer_id = $1 and not gesperrt', [b.id])).rows[0].n as number;
  if (!n) throw new Ablehnung('Außerhalb des Büronetzes bestätigst du die Anmeldung mit dem Handy – dafür ist noch keins eingerichtet. Bitte einmal im Büro anmelden und unter „Mein Konto“ das Handy einrichten.');
  const t = zufall();
  VORGAENGE.set(hash(t), { art: 'anmelden', benutzer: b, bis: Date.now() + VORGANG_MS, fertig: false, ip: req.ip, geraet: geraetName(req) });
  const url = `${req.protocol}://${req.host}/?handy=${t}`;
  return { vorgang: t, qr: await QRCode.toString(url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' }), adresse: url };
}

export function handyRouten(app: FastifyInstance, e: { db: Db; nurAngemeldet: (req: FastifyRequest, reply: FastifyReply) => Promise<unknown>;
  sitzungSetzen: (req: FastifyRequest, reply: FastifyReply, benutzerId: string) => Promise<void> }): void {
  const adresse = (req: FastifyRequest) => `${req.protocol}://${req.host}`;
  const rp = (req: FastifyRequest) => req.hostname;
  const geraetCookie = (req: FastifyRequest, reply: FastifyReply, t: string) =>
    reply.setCookie(GERAET_COOKIE, t, { path: '/', httpOnly: true, sameSite: 'lax', secure: req.protocol === 'https', maxAge: GERAET_TAGE * 86400 });
  const passkeys = async (benutzerId: string) => (await e.db.query('select id, transports from kern_passkey where benutzer_id = $1 and not gesperrt', [benutzerId])).rows
    .map((z) => ({ id: String(z.id), transports: (z.transports ? String(z.transports).split(',') : undefined) as AuthenticatorTransportFuture[] | undefined }));

  // ---------- Einrichten (am angemeldeten PC den QR-Code zeigen, das Handy legt den Passkey an) ----------
  app.post('/api/handy/einrichten', { preHandler: e.nurAngemeldet }, async (req) => {
    const t = zufall();
    VORGAENGE.set(hash(t), { art: 'einrichten', benutzer: req.benutzer!, bis: Date.now() + VORGANG_MS, fertig: false, ip: req.ip, geraet: geraetName(req) });
    const url = `${adresse(req)}/?handy-einrichten=${t}`;
    return { vorgang: t, qr: await QRCode.toString(url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' }), adresse: url };
  });
  app.get('/api/handy/einrichten/:t', async (req) => ({ fertig: vorgang((req.params as { t: string }).t, 'einrichten').fertig }));
  app.get('/api/handy/einrichten/:t/optionen', async (req) => {
    const v = vorgang((req.params as { t: string }).t, 'einrichten');
    const o = await generateRegistrationOptions({ rpName: 'Casalo', rpID: rp(req), userName: v.benutzer.anmeldename, userDisplayName: v.benutzer.name,
      userID: new TextEncoder().encode(v.benutzer.id), attestationType: 'none', excludeCredentials: await passkeys(v.benutzer.id),
      authenticatorSelection: { residentKey: 'preferred', userVerification: 'required' } });
    v.challenge = o.challenge;
    return { name: v.benutzer.name, optionen: o };
  });
  app.post('/api/handy/einrichten/:t', async (req, reply) => {
    const v = vorgang((req.params as { t: string }).t, 'einrichten');
    const b = (req.body ?? {}) as { antwort?: unknown; name?: string };
    const r = await verifyRegistrationResponse({ response: b.antwort as never, expectedChallenge: v.challenge ?? '', expectedOrigin: adresse(req), expectedRPID: rp(req), requireUserVerification: true })
      .catch((x: Error) => { throw new Ablehnung(`Das Handy ließ sich nicht einrichten: ${x.message}`); });
    if (!r.verified || !r.registrationInfo) throw new Ablehnung('Das Handy ließ sich nicht einrichten.');
    const c = r.registrationInfo.credential;
    await e.db.query(`insert into kern_passkey (id, benutzer_id, schluessel, zaehler, transports, name) values ($1, $2, $3, $4, $5, $6)`,
      [c.id, v.benutzer.id, Buffer.from(c.publicKey), c.counter, (c.transports ?? []).join(','), String(b.name ?? '').slice(0, 80) || geraetName(req)]);
    v.fertig = true; v.bis = Date.now() + 60_000;
    await e.sitzungSetzen(req, reply, v.benutzer.id);   // das Handy ist gleich angemeldet (30 Tage)
    return { ok: true };
  });

  // ---------- Anmelden: der PC fragt, ob das Handy bestätigt hat; das Handy bestätigt mit dem Passkey ----------
  app.get('/api/handy/anmeldung/:t', async (req, reply) => {
    const v = vorgang((req.params as { t: string }).t, 'anmelden');
    if (v.ip !== req.ip) throw new Ablehnung('Die Anmeldung gehört zu einem anderen Gerät.');   // abholen darf nur der PC, der angefragt hat
    if (!v.fertig) return { fertig: false };
    VORGAENGE.delete(hash((req.params as { t: string }).t));
    await e.sitzungSetzen(req, reply, v.benutzer.id);
    geraetCookie(req, reply, await geraetMerken(e.db, v.benutzer.id));   // diesen PC 30 Tage merken
    return { fertig: true };
  });
  app.get('/api/handy/anmeldung/:t/optionen', async (req) => {
    const v = vorgang((req.params as { t: string }).t, 'anmelden');
    const o = await generateAuthenticationOptions({ rpID: rp(req), allowCredentials: await passkeys(v.benutzer.id), userVerification: 'required' });
    v.challenge = o.challenge;
    // am Handy steht, wo angemeldet wird – wer nicht selbst am PC sitzt, bestätigt nicht
    return { name: v.benutzer.name, geraet: v.geraet, ip: v.ip, optionen: o };
  });
  app.post('/api/handy/anmeldung/:t', async (req, reply) => {
    const v = vorgang((req.params as { t: string }).t, 'anmelden');
    const antwort = (req.body as { antwort?: { id?: string } } | null)?.antwort;
    const k = (await e.db.query('select id, schluessel, zaehler, transports from kern_passkey where id = $1 and benutzer_id = $2 and not gesperrt', [String(antwort?.id ?? ''), v.benutzer.id])).rows[0];
    if (!k) throw new Ablehnung('Dieses Handy ist für dich nicht (mehr) eingerichtet.');
    const r = await verifyAuthenticationResponse({ response: antwort as never, expectedChallenge: v.challenge ?? '', expectedOrigin: adresse(req), expectedRPID: rp(req), requireUserVerification: true,
      credential: { id: String(k.id), publicKey: new Uint8Array(k.schluessel as Buffer), counter: Number(k.zaehler), transports: k.transports ? String(k.transports).split(',') as AuthenticatorTransportFuture[] : undefined } })
      .catch((x: Error) => { throw new Ablehnung(`Die Bestätigung hat nicht geklappt: ${x.message}`); });
    if (!r.verified) throw new Ablehnung('Die Bestätigung hat nicht geklappt.');
    await e.db.query('update kern_passkey set zaehler = $2, zuletzt = now() where id = $1', [k.id, r.authenticationInfo.newCounter]);
    v.fertig = true;
    await e.sitzungSetzen(req, reply, v.benutzer.id);   // das Handy ist dabei auch angemeldet
    return { ok: true };
  });

  // ---------- Geräte: eigene sehen und abmelden; die Verwaltung (wer Benutzer ändern darf) sperrt sie bei allen ----------
  const darfFuer = async (req: FastifyRequest, wer: string) => {
    if (wer === req.benutzer!.id || req.benutzer!.admin) return;
    const ok = await alsBenutzer(e.db, req.benutzer!, async (c) => (await c.query("select bp_darf('benutzer', 'schreiben', null) as ok")).rows[0].ok === true);
    if (!ok) throw new Ablehnung('Keine Berechtigung');
  };
  app.get('/api/handy/geraete', { preHandler: e.nurAngemeldet }, async (req) => {
    const wer = String((req.query as { benutzer?: string }).benutzer ?? req.benutzer!.id); await darfFuer(req, wer);
    return (await e.db.query('select id, name, angelegt, zuletzt, gesperrt from kern_passkey where benutzer_id = $1 order by angelegt', [wer])).rows
      .map((z) => ({ id: String(z.id), name: String(z.name ?? ''), angelegt: (z.angelegt as Date).toISOString(), zuletzt: z.zuletzt ? (z.zuletzt as Date).toISOString() : null, gesperrt: z.gesperrt === true }));
  });
  app.post('/api/handy/geraet/sperren', { preHandler: e.nurAngemeldet }, async (req) => {
    const b = (req.body ?? {}) as { id?: string; gesperrt?: boolean };
    const k = (await e.db.query('select benutzer_id from kern_passkey where id = $1', [String(b.id ?? '')])).rows[0];
    if (!k) throw new Ablehnung('Dieses Gerät gibt es nicht');
    await darfFuer(req, String(k.benutzer_id));
    await e.db.query('update kern_passkey set gesperrt = $2 where id = $1', [b.id, b.gesperrt !== false]);
    if (b.gesperrt !== false) await e.db.query('delete from kern_geraet where benutzer_id = $1', [k.benutzer_id]);   // gemerkte PCs fragen wieder
    return { ok: true };
  });
}

function geraetName(req: FastifyRequest): string {
  const ua = String(req.headers['user-agent'] ?? '');
  return /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android-Handy' : /Mac OS/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows-Gerät' : 'Gerät';
}
