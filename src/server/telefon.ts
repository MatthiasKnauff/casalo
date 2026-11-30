// KI-Telefon – die Seite von Casalo. Der Telefon-Container (telefon/, Asterisk an der Fritzbox + Sprachbot) fragt über
// /api/telefon/… nach: Einstellungen, wer ruft an, stimmt die Rückfrage, was darf gesagt werden, Vorgang anlegen, Notfall.
// Er meldet sich mit einem Schlüssel (Kopfzeile X-Casalo-Token), den Casalo verschlüsselt hält und zusätzlich als Datei ins
// gemeinsame Daten-Volume legt – so braucht niemand ihn abzuschreiben.
//
// Stufen der Erkennung: nein (unbekannte Nummer: nur Allgemeines) · nummer (Nummer gehört zu einer Eigentümer:in: auch der Stand
// ihrer Vorgänge) · eindeutig (Nummer + richtige Rückfrage – Einheit und Postleitzahl: auch Persönliches wie Hausgeld und Rückstand).
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Modulregister } from '../kern/modul';
import type { Werte } from '../kern/modell';
import { TELEFON_ID } from '../module/telefon/beipackzettel';
import { istBuerozeit, naechsterRueckruf, nummerNormal, regelWaehlen, rueckfrageStimmt } from '../module/telefon/logik';
import { planAus, jahresabrechnung } from '../module/abrechnung/rechnen';
import { kontoEinheit } from '../module/hausgeld/rechnen';
import { geldC } from '../module/buchhaltung/rechnen';
import { BUERO_ID } from '../module/verwaltung/beipackzettel';
import { geheimnisLesen, geheimnisSetzen } from './ablage';
import { alsBenutzer, SYSTEM, tabelle, type Db } from './db';
import { Ablehnung, befehlAusfuehren } from './protokoll';

const FEHLVERSUCHE = 2;
type Z = { id: string; werte: Record<string, unknown> };
/** Was der Container zuletzt gemeldet hat (nur im Speicher – er meldet sich jede Minute). */
let containerStand: { angemeldet: boolean; text: string; version: string; zeit: number } | null = null;

const GEHEIM = { sip: 'telefon.sip', deepgram: 'telefon.deepgram', claude: 'telefon.claude', token: 'telefon.token' } as const;

async function zeilen(db: Db, register: Modulregister, objekt: string, wo = 'true', werte: unknown[] = []): Promise<Z[]> {
  const m = register.modell(objekt)!;
  const r = await db.query(`select * from ${tabelle(objekt)} where not geloescht and (${wo})`, werte);
  return r.rows.map((z) => ({ id: String(z.id), werte: Object.fromEntries(m.felder.map((f) => [f.name, z[f.name]])) }));
}

/** Schlüssel für den Container: aus der Datenbank, sonst neu; liegt immer auch als Datei im Daten-Volume. */
export async function telefonSchluessel(db: Db, neu = false): Promise<string> {
  let t = neu ? null : await geheimnisLesen(db, GEHEIM.token);
  if (!t) { t = randomBytes(32).toString('base64url'); await geheimnisSetzen(db, GEHEIM.token, t); }
  const ordner = process.env.DATEN_PFAD ?? '/data';
  try { mkdirSync(ordner, { recursive: true }); writeFileSync(path.join(ordner, 'telefon.token'), t, { mode: 0o644 }); } catch (e) { console.warn(`Telefon-Schlüssel nicht als Datei abgelegt: ${(e as Error).message}`); }
  return t;
}

export function telefonRouten(app: FastifyInstance, e: { db: Db; register: Modulregister; nurAngemeldet: (req: FastifyRequest, reply: FastifyReply) => Promise<unknown>; nachBefehlen: () => void }): void {
  const { db, register } = e;
  const tun = async (objekt: string, art: 'anlegen' | 'aendern', objektId: string, werte: Werte) => {
    await befehlAusfuehren(db, register, SYSTEM, { id: randomUUID(), objekt, art, objektId, werte, gesehen: Number.MAX_SAFE_INTEGER });
    e.nachBefehlen();
  };
  const einstellung = async () => (await zeilen(db, register, 'telefon', 'id = $1', [TELEFON_ID]))[0]?.werte ?? {};
  const container = async (req: FastifyRequest) => {
    const t = String(req.headers['x-casalo-token'] ?? ''), soll = await telefonSchluessel(db);
    if (!t || t.length !== soll.length || !timingSafeEqual(Buffer.from(t), Buffer.from(soll))) throw Object.assign(new Error('Schlüssel falsch'), { statusCode: 401 });
  };
  const anruf = async (id: string) => {
    const a = (await zeilen(db, register, 'anruf', 'id = $1', [id]))[0];
    if (!a) throw Object.assign(new Error('Anruf unbekannt'), { statusCode: 404 });
    return a;
  };
  const einheitenVon = async (kontakt: string) => {
    const r = await db.query(`select e.id, e.nr, e.projekt, p.name, p.plz, p.strasse, p.ort from o_eigentum t join o_einheit e on e.id = t.einheit join o_projekt p on p.id = e.projekt
      where t.kontakt = $1 and not t.geloescht and not e.geloescht and not p.geloescht and (t.bis = '' or t.bis >= $2) order by p.name, e.nr`, [kontakt, new Date().toISOString().slice(0, 10)]);
    return r.rows.map((z) => ({ id: String(z.id), nr: String(z.nr), projekt: String(z.projekt), name: String(z.name), plz: String(z.plz), strasse: String(z.strasse), ort: String(z.ort) }));
  };
  const holeFuer = async (projekt: string) => {
    const daten = new Map<string, Z[]>();
    for (const o of ['einheit', 'eigentum', 'kostenart', 'wirtschaftsplan', 'wp_ansatz', 'verbrauch', 'buchung', 'forderung', 'bankkonto', 'umsatz', 'einzelabrechnung'])
      daten.set(o, await zeilen(db, register, o, 'projekt = $1', [projekt]));
    return (o: string) => daten.get(o) ?? [];
  };

  // ---------- Schnittstelle für den Container ----------
  app.get('/api/telefon/konfig', async (req) => {
    await container(req);
    const w = await einstellung();
    const v = {
      aktiv: !!w.aktiv, tel_fritzbox_host: String(w.fritzbox || 'fritz.box'), tel_sip_benutzer: String(w.sip_benutzer ?? ''),
      tel_sip_passwort: (await geheimnisLesen(db, GEHEIM.sip)) ?? '', tel_sip_port: String(w.sip_port || 5070), tel_rtp_von: String(w.rtp_von || 10000), tel_rtp_bis: String(w.rtp_bis || 10100),
      tel_deepgram_key: (await geheimnisLesen(db, GEHEIM.deepgram)) ?? '', tel_deepgram_modell: String(w.deepgram_modell || 'nova-2'),
      tel_anthropic_key: (await geheimnisLesen(db, GEHEIM.claude)) ?? '', tel_claude_modell: String(w.claude_modell || 'claude-haiku-5-5'),
    };
    return { ...v, vollstaendig: !!(v.aktiv && v.tel_sip_benutzer && v.tel_sip_passwort && v.tel_deepgram_key && v.tel_anthropic_key) };
  });
  app.post('/api/telefon/status', async (req) => {
    await container(req);
    const b = (req.body ?? {}) as Record<string, unknown>;
    containerStand = { angemeldet: !!b.angemeldet, text: String(b.text ?? '').slice(0, 300), version: String(b.version ?? '').slice(0, 40), zeit: Date.now() };
    return { ok: true };
  });

  app.post('/api/telefon/anruf', async (req) => {
    await container(req);
    const nummer = String(((req.body ?? {}) as Record<string, unknown>).nummer ?? '');
    const n = nummerNormal(nummer);
    const kontakte = n.length >= 5 ? (await zeilen(db, register, 'kontakt', "telefon <> '' or mobil <> ''")).filter((k) => [k.werte.telefon, k.werte.mobil].some((t) => nummerNormal(t) === n)) : [];
    const w = await einstellung(), id = randomUUID();
    const erkannt = kontakte.length === 1 ? 'nummer' : 'nein';
    let gemeinschaft: string | undefined;
    if (kontakte.length === 1) { const es = await einheitenVon(kontakte[0]!.id); if (new Set(es.map((x) => x.projekt)).size === 1) gemeinschaft = es[0]!.projekt; }
    await tun('anruf', 'anlegen', id, { beginn: new Date().toISOString().slice(0, 19).replace('T', ' '), nummer, erkannt, stand: 'laeuft', fehlversuche: 0,
      ...(kontakte.length === 1 ? { kontakt: kontakte[0]!.id } : {}), ...(gemeinschaft ? { gemeinschaft } : {}) });
    return { anruf_id: id, identifiziert: erkannt, begruessung: String(w.begruessung ?? ''), buerozeit: istBuerozeit(w.buerozeiten), anonymisieren: !!w.anonymisieren, hinweis_ki: !!w.hinweis_ki };
  });

  app.post<{ Params: { id: string } }>('/api/telefon/anruf/:id/pruefen', async (req) => {
    await container(req);
    const a = await anruf(req.params.id), b = (req.body ?? {}) as Record<string, unknown>;
    if (a.werte.erkannt === 'eindeutig') return { ergebnis: 'eindeutig' };
    const fehl = Number(a.werte.fehlversuche ?? 0);
    if (fehl >= FEHLVERSUCHE) return { ergebnis: 'gesperrt', hinweis: 'Zu viele Fehlversuche – keine persönlichen Auskünfte in diesem Anruf.' };
    if (!a.werte.kontakt) return { ergebnis: 'nicht_moeglich', hinweis: 'Die Rufnummer ist keiner Eigentümer:in zugeordnet – persönliche Auskünfte nur nach Rückruf.' };
    const es = await einheitenVon(String(a.werte.kontakt));
    const i = rueckfrageStimmt(b.einheit, b.plz, es);
    if (i >= 0) { await tun('anruf', 'aendern', a.id, { erkannt: 'eindeutig', einheit: es[i]!.id, gemeinschaft: es[i]!.projekt }); return { ergebnis: 'eindeutig' }; }
    await tun('anruf', 'aendern', a.id, { fehlversuche: fehl + 1 });
    return { ergebnis: 'falsch', versuche_uebrig: Math.max(0, FEHLVERSUCHE - fehl - 1) };
  });

  app.get<{ Params: { id: string } }>('/api/telefon/anruf/:id/kontext', async (req) => {
    await container(req);
    const a = await anruf(req.params.id), w = await einstellung();
    const buero = (await zeilen(db, register, 'buero', 'id = $1', [BUERO_ID]))[0]?.werte ?? {};
    const heute = new Date().toISOString().slice(0, 10);
    const k: Record<string, unknown> = { verwaltung: String(buero.name ?? ''), buerozeiten: String(w.buerozeiten ?? ''), ist_buerozeit: istBuerozeit(w.buerozeiten), heute, identifiziert: a.werte.erkannt };
    const projekte = await zeilen(db, register, 'projekt', "status <> 'beendet'");
    const versammlungen = await zeilen(db, register, 'versammlung', 'datum >= $1', [heute]);
    k.gemeinschaften = projekte.map((p) => {
      const v = versammlungen.filter((x) => x.werte.projekt === p.id).sort((x, y) => String(x.werte.datum).localeCompare(String(y.werte.datum)))[0];
      return { adresse: [p.werte.strasse, [p.werte.plz, p.werte.ort].filter(Boolean).join(' ')].filter(Boolean).join(', '),
        naechste_versammlung: v ? `${String(v.werte.datum).split('-').reverse().join('.')}${v.werte.uhrzeit ? `, ${String(v.werte.uhrzeit)} Uhr` : ''}, ${String(v.werte.ort ?? '')}${v.werte.online ? ' (auch online)' : ''}` : null };
    });
    if (a.werte.kontakt && (a.werte.erkannt === 'nummer' || a.werte.erkannt === 'eindeutig')) {
      const p = (await zeilen(db, register, 'kontakt', 'id = $1', [a.werte.kontakt]))[0]?.werte ?? {};
      const teile = String(p.name ?? '').trim().split(/\s+/);
      k.anrufer = { anrede: String(p.anrede ?? ''), vorname: p.ist_firma ? '' : teile.slice(0, -1).join(' '), nachname: p.ist_firma ? String(p.name ?? '') : teile.at(-1) ?? '' };
      k.einheiten = (await einheitenVon(String(a.werte.kontakt))).map((x) => ({ nr: x.nr, gemeinschaft: `${x.strasse}, ${x.ort}` }));
      k.vorgaenge = (await zeilen(db, register, 'vorgang', 'melder = $1', [a.werte.kontakt])).sort((x, y) => String(y.werte.eingang).localeCompare(String(x.werte.eingang))).slice(0, 5)
        .map((v) => ({ titel: v.werte.titel, status: v.werte.stand, angelegt: v.werte.eingang, rueckruf_bis: v.werte.faellig }));
    }
    if (a.werte.erkannt === 'eindeutig' && a.werte.einheit && a.werte.gemeinschaft) {
      const hole = await holeFuer(String(a.werte.gemeinschaft)), e = String(a.werte.einheit), jahr = new Date().getFullYear();
      const pers: Record<string, string> = {};
      const plan = planAus(jahr, hole);
      if (plan.plan) pers.hausgeld_monat = geldC(plan.ergebnis.einheiten[e]?.monat ?? 0);
      const konto = kontoEinheit(hole('forderung').filter((f) => f.werte.einheit === e), hole('buchung').filter((b) => b.werte.art === 'hausgeld' && b.werte.einheit === e), heute);
      pers.rueckstand = konto.saldo > 0 ? geldC(konto.saldo) : 'keiner';
      const fest = hole('einzelabrechnung').find((x) => x.werte.einheit === e && String(x.werte.jahr) === String(jahr - 1));
      const spitze = fest ? Math.round(Number(fest.werte.spitze ?? 0) * 100) : jahresabrechnung(jahr - 1, hole, {}).einheiten[e]?.spitze;
      if (spitze !== undefined) pers[`abrechnung_${jahr - 1}`] = spitze > 0 ? `Nachzahlung ${geldC(spitze)}` : spitze < 0 ? `Guthaben ${geldC(-spitze)}` : 'ausgeglichen';
      k.persoenlich = pers;
    }
    return k;
  });

  const notfall = async (gemeinschaft: string | null, art: string) => {
    const w = await einstellung();
    if (istBuerozeit(w.buerozeiten)) return { aktion: 'aufnehmen', text: 'Während der Bürozeit wird die Verwaltung sofort informiert.' };
    const r = regelWaehlen(await zeilen(db, register, 'notfallregel'), gemeinschaft, art);
    if (!r) return { aktion: 'aufnehmen', text: 'Der Notfall wird aufgenommen; die Verwaltung meldet sich zu Bürozeiten.' };
    let nummer = String(r.werte.nummer ?? '');
    if (r.werte.firma) { const f = (await zeilen(db, register, 'kontakt', 'id = $1', [r.werte.firma]))[0]?.werte; if (f && (f.notdienst || f.telefon)) nummer = String(f.notdienst || f.telefon); }
    return { aktion: String(r.werte.aktion), nummer, text: String(r.werte.ansage ?? '') };
  };

  app.post<{ Params: { id: string } }>('/api/telefon/anruf/:id/vorgang', async (req) => {
    await container(req);
    const a = await anruf(req.params.id), b = (req.body ?? {}) as Record<string, unknown>, w = await einstellung();
    const art = String(b.notfallart ?? '');
    const notfallart = art ? (['wasser', 'heizung', 'sturm', 'strom', 'aufzug'].includes(art) ? art : 'sonstiges') : '';
    let gemeinschaft = a.werte.gemeinschaft ? String(a.werte.gemeinschaft) : null;
    if (!gemeinschaft) { const alle = await zeilen(db, register, 'projekt'); if (alle.length === 1) gemeinschaft = alle[0]!.id; }
    const rueckruf = b.rueckruf === false ? '' : naechsterRueckruf(w.buerozeiten).toISOString().slice(0, 10);
    const titel = String(b.titel || 'Anliegen am Telefon').slice(0, 200);
    let vorgangId: string | null = null;
    if (gemeinschaft) {
      vorgangId = randomUUID();
      await tun('vorgang', 'anlegen', vorgangId, { projekt: gemeinschaft, titel, beschreibung: String(b.text ?? ''), art: notfallart ? 'notfall' : 'rueckruf', stand: 'neu', dringend: !!notfallart,
        eingang: new Date().toISOString().slice(0, 10), quelle: 'ki_telefon', ...(rueckruf ? { faellig: rueckruf } : {}), rueckruf: String(a.werte.nummer ?? ''),
        ...(a.werte.kontakt ? { melder: String(a.werte.kontakt) } : {}), ...(a.werte.einheit ? { einheit: String(a.werte.einheit) } : {}), anruf: a.id });
      await tun('anruf', 'aendern', a.id, { vorgang: vorgangId, stand: 'vorgang', anliegen: titel });
    } else await tun('anruf', 'aendern', a.id, { anliegen: `${titel} – ${String(b.text ?? '')}`.slice(0, 500) });
    return { vorgang_id: vorgangId, rueckruf_bis: rueckruf, ...(notfallart ? { notfall: await notfall(gemeinschaft, notfallart) } : {}) };
  });

  app.post<{ Params: { id: string } }>('/api/telefon/anruf/:id/ende', async (req) => {
    await container(req);
    const a = await anruf(req.params.id), b = (req.body ?? {}) as Record<string, unknown>;
    const stand = typeof b.status === 'string' && ['beantwortet', 'vorgang', 'weitergeleitet', 'aufgelegt'].includes(b.status) ? b.status : a.werte.stand === 'laeuft' ? 'beantwortet' : String(a.werte.stand);
    const verlauf = Array.isArray(b.verlauf) ? (b.verlauf as { wer?: string; text?: string }[]).map((x) => `${x.wer === 'ki' ? 'KI' : 'Anrufer:in'}: ${String(x.text ?? '')}`).join('\n') : '';
    await tun('anruf', 'aendern', a.id, { dauer: Math.round(Number(b.dauer_s ?? 0)), verlauf: verlauf.slice(0, 20000), stand, weiterleitung: String(b.weiterleitung ?? ''),
      ...(b.anliegen ? { anliegen: String(b.anliegen).slice(0, 300) } : {}) });
    return { ok: true };
  });

  app.post<{ Params: { id: string } }>('/api/telefon/anruf/:id/ki', async (req) => {
    await container(req);
    const a = await anruf(req.params.id);
    const neu = `${String(a.werte.ki ?? '')}\n---\n${String(((req.body ?? {}) as Record<string, unknown>).inhalt ?? '')}`.trim().slice(-20000);
    await tun('anruf', 'aendern', a.id, { ki: neu });
    return { ok: true };
  });

  // ---------- Einrichten in der Oberfläche ----------
  const darfEinrichten = async (req: FastifyRequest) => {
    const ok = await alsBenutzer(db, req.benutzer!, async (c) => (await c.query("select bp_darf('telefon', 'schreiben', null) as ok")).rows[0].ok);
    if (!ok) throw new Ablehnung('Das KI-Telefon richtet die Geschäftsführung ein');
  };
  app.get('/api/telefon/zustand', { preHandler: e.nurAngemeldet }, async (req) => {
    await darfEinrichten(req);
    await telefonSchluessel(db);
    return {
      geheim: { sip: !!(await geheimnisLesen(db, GEHEIM.sip)), deepgram: !!(await geheimnisLesen(db, GEHEIM.deepgram)), claude: !!(await geheimnisLesen(db, GEHEIM.claude)) },
      container: containerStand ? { ...containerStand, aktuell: Date.now() - containerStand.zeit < 180000 } : null,
    };
  });
  app.post('/api/telefon/geheimnis', { preHandler: e.nurAngemeldet }, async (req) => {
    await darfEinrichten(req);
    const b = (req.body ?? {}) as { welches?: string; wert?: string };
    const name = (GEHEIM as Record<string, string>)[String(b.welches)];
    if (!name || b.welches === 'token') throw new Ablehnung('Unbekannte Einstellung');
    if (typeof b.wert !== 'string' || !b.wert.trim() || b.wert.length > 500) throw new Ablehnung('Bitte den Wert eintragen');
    await geheimnisSetzen(db, name, b.wert.trim());
    return { ok: true };
  });
  app.post('/api/telefon/schluessel-neu', { preHandler: e.nurAngemeldet }, async (req) => {
    await darfEinrichten(req);
    await telefonSchluessel(db, true);
    return { ok: true };
  });
}
