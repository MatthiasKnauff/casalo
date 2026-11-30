// Tests gegen eine echte Datenbank: Kern, Protokoll, Rechte, Versionen, Übernahme (IFC, Assistent, Kataloge),
// Druckwerk, KI, Wetter, Fotos und der Server als Ganzes. Ohne grüne Tests baut die Pipeline kein Image.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { register } from '../src/module';
import { kontakt } from '../src/module/adressen/beipackzettel';
import { Eingabefehler, pruefeWerte } from '../src/kern/modell';
import { rolleId } from '../src/kern/rechte';
import { rollenregelnAnmelden } from '../src/server/bereich';
import { anwenden, gegenbefehl, type Befehl, type Zeile } from '../src/kern/befehl';
import { SYSTEM, alsBenutzer, schemaAnlegen, verbinden, type Absender, type Db } from '../src/server/db';
import { Ablehnung, befehlAusfuehren, befehleSeit, schnappschuss } from '../src/server/protokoll';
import { festeKennung, grundausstattung } from '../src/server/grundausstattung';
import { anmelden, ersteinrichtung, kennwortSetzen, notfallzugang, pruefwertUebernehmen } from '../src/server/anmeldung';
import { baueServer } from '../src/server/server';
import { versionsregelnAnmelden } from '../src/server/versionen';
import { erinnerungsregelnAnmelden } from '../src/server/erinnerung';
import { postfachregelnAnmelden } from '../src/server/postfach';
import { geheimnisLesen, geheimnisSetzen } from '../src/server/ablage';
import { kiText } from '../src/server/ki';
import { aufbauText } from '../src/server/aufbau';
// @ts-expect-error – Werkzeug in reinem JavaScript
import { aufbauLesen } from '../tools/aufbau.mjs';
import { anonymisieren, klartext } from '../src/kern/anonym';
import { createServer } from 'node:http';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

process.env.DATEN_PFAD = mkdtempSync(path.join(tmpdir(), 'bp-daten-'));

versionsregelnAnmelden(register);
erinnerungsregelnAnmelden();
rollenregelnAnmelden();
postfachregelnAnmelden();

const BASIS = process.env.TEST_DATABASE_URL ?? 'postgres://postgres@127.0.0.1:5433/postgres';

async function frischeDb(vorher?: (db: Db) => Promise<void>): Promise<{ db: Db; weg: () => Promise<void> }> {
  const name = 'bp_test_' + randomUUID().replace(/-/g, '');
  const admin = new pg.Client({ connectionString: BASIS });
  await admin.connect();
  await admin.query(`create database ${name}`);
  await admin.end();
  const url = new URL(BASIS); url.pathname = '/' + name;
  const db = verbinden(url.toString());
  if (vorher) await vorher(db);
  for (let i = 0; i < 2; i++) {   // zweiter Lauf darf nichts ändern
    await schemaAnlegen(db, register);
    await grundausstattung(db, register);
  }
  return { db, weg: async () => {
    await db.end();
    const a = new pg.Client({ connectionString: BASIS });
    await a.connect(); await a.query(`drop database ${name} with (force)`); await a.end();
  } };
}

const bef = (teil: Partial<Befehl>): Befehl => ({ id: randomUUID(), objekt: 'kontakt', art: 'aendern', objektId: randomUUID(), gesehen: 0, ...teil });
const tun = (db: Db, wer: Absender, teil: Partial<Befehl>) => befehlAusfuehren(db, register, wer, bef(teil));

async function leute(db: Db): Promise<Record<'admin' | 'leitung' | 'bau' | 'mit' | 'gast', Absender>> {
  const aus: Record<string, Absender> = {};
  for (const [kurz, rolle] of [['admin', 'admin'], ['leitung', 'leitung'], ['bau', 'sachbearbeitung'], ['mit', 'hausmeister'], ['gast', 'gast']] as const) {
    const id = randomUUID();
    await tun(db, SYSTEM, { objekt: 'benutzer', art: 'anlegen', objektId: id, werte: { name: kurz, anmeldename: kurz, rolle: rolleId(rolle) } });
    aus[kurz] = { id, name: kurz };
  }
  return aus as never;
}

test('Modell: Prüfung der Eingaben', () => {
  const w = pruefeWerte(kontakt, { name: '  Dach   GmbH ', email: 'info@dach.de' }, true);
  assert.equal(w.name, 'Dach GmbH');
  assert.equal(w.art, 'eigentuemer');
  assert.equal(w.ort, '');
  assert.throws(() => pruefeWerte(kontakt, { name: '' }, true), Eingabefehler);
  assert.throws(() => pruefeWerte(kontakt, { email: 'keine-adresse' }, false), Eingabefehler);
  assert.throws(() => pruefeWerte(kontakt, { anrede: 'gibtsnicht' }, false), Eingabefehler);
  assert.deepEqual(pruefeWerte(kontakt, { art: '  Planer:in ' }, false), { art: 'Planer:in' }, 'eigene Kontaktart');
  assert.throws(() => pruefeWerte(kontakt, { unbekannt: 'x' }, false), Eingabefehler);
  assert.deepEqual(pruefeWerte(kontakt, { ort: 'Essen' }, false), { ort: 'Essen' });
});

test('Befehle: anwenden und Gegenbefehl heben sich auf', () => {
  const id = randomUUID();
  let z: Zeile | undefined = anwenden(undefined, { art: 'anlegen', objektId: id, werte: { name: 'A', ort: 'Essen' } });
  const aend = { objekt: 'kontakt', art: 'aendern' as const, objektId: id, werte: { ort: 'Bochum' } };
  const gegen = gegenbefehl(z, aend);
  z = anwenden(z, aend);
  assert.equal(z!.werte.ort, 'Bochum');
  z = anwenden(z, gegen);
  assert.equal(z!.werte.ort, 'Essen');
  z = anwenden(z, { art: 'loeschen', objektId: id });
  assert.equal(z!.geloescht, true);
});

test('Protokoll: anlegen, ändern, löschen, doppelte Befehle, Ablehnung', async () => {
  const { db, weg } = await frischeDb();
  try {
    const { admin } = await leute(db);
    const id = randomUUID();
    const a = bef({ art: 'anlegen', objektId: id, werte: { name: 'Dach GmbH', ort: 'Essen' } });
    const p1 = await befehlAusfuehren(db, register, admin, a);
    assert.equal((await befehlAusfuehren(db, register, admin, a)).seq, p1.seq, 'gleicher Befehl wirkt nur einmal');
    await tun(db, admin, { objektId: id, werte: { telefon: '0201 1' }, gesehen: p1.seq });
    await assert.rejects(tun(db, admin, { objektId: id, werte: { name: '' } }), Eingabefehler);
    await assert.rejects(tun(db, admin, { objektId: randomUUID(), werte: { ort: 'x' } }), Ablehnung);
    await assert.rejects(tun(db, admin, { art: 'anlegen', objektId: id, werte: { name: 'x' } }), Ablehnung);
    await assert.rejects(befehlAusfuehren(db, register, admin, { ...a, id: randomUUID(), objekt: 'gibtsnicht' }), Ablehnung);
    const p3 = await tun(db, admin, { art: 'loeschen', objektId: id });
    const s = await schnappschuss(db, register, admin);
    assert.equal(s.stand, p3.seq);
    assert.equal(p3.seq, p1.seq + 2, 'abgelehnte Befehle stehen nicht im Protokoll');
    assert.deepEqual(s.objekte.kontakt!.map((k) => [k.werte.name, k.werte.telefon, k.geloescht]), [['Dach GmbH', '0201 1', true]]);

    // Wer das Protokoll von vorn abspielt, kommt beim selben Stand an wie die Datenbank – für jedes Objekt.
    const zeilen = new Map<string, Zeile>();
    for (const b of await befehleSeit(db, admin, 0)) { const z = anwenden(zeilen.get(b.objektId), b); if (z) zeilen.set(z.id, z); }
    const alle = Object.values(s.objekte).flat().sort((x, y) => x.id.localeCompare(y.id));
    assert.deepEqual([...zeilen.values()].sort((x, y) => x.id.localeCompare(y.id)), alle);
  } finally { await weg(); }
});

test('Gleichzeitige Änderungen: verschiedene Felder fließen zusammen, gleiches Feld – der Letzte gewinnt mit Hinweis', async () => {
  const { db, weg } = await frischeDb();
  try {
    const { leitung: anna, bau: ben } = await leute(db);
    const id = randomUUID();
    const p1 = await tun(db, anna, { art: 'anlegen', objektId: id, werte: { name: 'Dach GmbH', telefon: '1' } });
    const g = p1.seq;   // Anna und Ben kennen beide diesen Stand und ändern gleichzeitig.
    const p2 = await tun(db, anna, { objektId: id, werte: { telefon: '2' }, gesehen: g });
    const p3 = await tun(db, ben, { objektId: id, werte: { ort: 'Essen' }, gesehen: g });
    assert.equal(p2.ueberschrieben, undefined);
    assert.equal(p3.ueberschrieben, undefined, 'anderes Feld: kein Konflikt');
    const p4 = await tun(db, ben, { objektId: id, werte: { telefon: '3' }, gesehen: g });
    assert.deepEqual(p4.ueberschrieben, { telefon: { wert: '2', von: anna.name, vonId: anna.id } });
    const p5 = await tun(db, anna, { objektId: id, werte: { telefon: '4' }, gesehen: p4.seq });
    assert.equal(p5.ueberschrieben, undefined, 'wer den neuen Stand kannte, überschreibt nichts unbemerkt');
    const k = (await schnappschuss(db, register, anna)).objekte.kontakt![0]!;
    assert.deepEqual([k.werte.telefon, k.werte.ort], ['4', 'Essen']);
  } finally { await weg(); }
});

test('Rollen selbst anlegen, Ausnahme je Person, Bereiche der Verwaltung, alle Projekte je Rolle (28.11.2026)', async () => {
  const { db, weg } = await frischeDb();
  try {
    const { admin, leitung, mit } = await leute(db);
    const darf = (wer: Absender, obj: string, art: string) => alsBenutzer(db, wer, async (c) => (await c.query('select bp_darf($1, $2, null) as ok', [obj, art])).rows[0].ok as boolean);
    // Rollen ab Werk sind da, Bereiche ab Werk: Büroleitung ändert das Büro, sonst nur Administrator:innen
    assert.equal((await db.query('select count(*)::int as n from o_rolle')).rows[0].n, 6);
    assert.ok(await darf(leitung, 'bereich:buero', 'schreiben') && !(await darf(leitung, 'bereich:ablage', 'lesen')) && !(await darf(mit, 'bereich:buero', 'lesen')));
    assert.ok(await darf(mit, 'app:adressen', 'lesen'), 'Kachel ab Werk an');
    // eigene Rolle als Kopie der Mitarbeiter:in – nur die Administrator:in
    const pr = randomUUID();
    await assert.rejects(tun(db, leitung, { objekt: 'rolle', art: 'anlegen', objektId: pr, werte: { titel: 'Praktikum' } }), /Recht/);
    await tun(db, admin, { objekt: 'rolle', art: 'anlegen', objektId: pr, werte: { titel: 'Praktikum' } });
    for (const r of (await db.query('select objekt, lesen, schreiben, loeschen from o_recht where rolle = $1 and not geloescht', [rolleId('hausmeister')])).rows)
      await tun(db, admin, { objekt: 'recht', art: 'anlegen', werte: { rolle: pr, objekt: r.objekt, lesen: r.lesen, schreiben: r.schreiben, loeschen: r.loeschen } });
    const p = randomUUID();
    await tun(db, admin, { objekt: 'benutzer', art: 'anlegen', objektId: p, werte: { name: 'Pia', anmeldename: 'pia', rolle: pr } });
    const pia = { id: p, name: 'Pia' };
    assert.ok(await darf(pia, 'kontakt', 'schreiben'), 'Rechte der Kopie gelten');
    await assert.rejects(tun(db, admin, { objekt: 'rolle', art: 'loeschen', objektId: pr }), /Benutzer/, 'Rolle mit Personen bleibt');
    await assert.rejects(tun(db, admin, { objekt: 'rolle', art: 'loeschen', objektId: rolleId('gast') }), /ab Werk/);
    // Ausnahme nur für Pia: Kontakte nicht ändern – die Rolle bleibt, wie sie ist
    const aus = randomUUID();
    await tun(db, admin, { objekt: 'recht', art: 'anlegen', objektId: aus, werte: { benutzer: p, objekt: 'kontakt', lesen: true, schreiben: false, loeschen: false } });
    assert.ok(!(await darf(pia, 'kontakt', 'schreiben')) && await darf(pia, 'kontakt', 'lesen'));
    await assert.rejects(tun(db, pia, { art: 'anlegen', werte: { name: 'x' } }), /Recht/);
    await tun(db, admin, { objekt: 'recht', art: 'loeschen', objektId: aus });
    assert.ok(await darf(pia, 'kontakt', 'schreiben'), 'ohne Ausnahme wieder wie die Rolle');
    // Alle Projekte je Rolle (wie bisher „Alle Projekte sehen“)
    const alle = (wer: Absender) => alsBenutzer(db, wer, async (c) => (await c.query('select bp_alle_projekte() as ok')).rows[0].ok as boolean);
    assert.ok(!(await alle(pia)) && await alle(leitung) && await alle(admin));
    await tun(db, admin, { objekt: 'rolle', objektId: pr, werte: { alle_projekte: true } });
    assert.ok(await alle(pia));
  } finally { await weg(); }
});

test('Rechte sitzen in der Datenbank: Rollen, Löschen, Benutzer und Rechte nur für Admins', async () => {
  const { db, weg } = await frischeDb();
  try {
    const { admin, leitung, mit, gast } = await leute(db);
    const id = randomUUID();
    await tun(db, mit, { art: 'anlegen', objektId: id, werte: { name: 'Dach GmbH' } });
    await tun(db, mit, { objektId: id, werte: { ort: 'Essen' } });
    await assert.rejects(tun(db, mit, { art: 'loeschen', objektId: id }), /Recht/, 'Helfer:in darf Kontakte nicht löschen');
    await assert.rejects(tun(db, gast, { art: 'anlegen', werte: { name: 'x' } }), /Recht/);
    await assert.rejects(tun(db, gast, { objektId: id, werte: { ort: 'x' } }), Ablehnung, 'für den Gast gibt es den Kontakt nicht');
    assert.deepEqual((await schnappschuss(db, register, gast)).objekte.kontakt, []);
    assert.deepEqual((await befehleSeit(db, gast, 0)).filter((b) => b.objekt === 'kontakt'), [], 'auch im Protokoll sieht der Gast nichts davon');
    await tun(db, leitung, { art: 'loeschen', objektId: id });

    // Benutzer und Rechte: nur Admin
    await assert.rejects(tun(db, leitung, { objekt: 'benutzer', objektId: mit.id, werte: { rolle: rolleId('admin') } }), /Recht/);
    await assert.rejects(tun(db, mit, { objekt: 'benutzer', objektId: mit.id, werte: { rolle: rolleId('admin') } }), /Recht/);
    const rechtId = festeKennung('recht:hausmeister:kontakt');
    await assert.rejects(tun(db, leitung, { objekt: 'recht', objektId: rechtId, werte: { loeschen: true } }), /Recht/);
    // Admin ändert das Recht – es gilt sofort, ohne Programmänderung
    await tun(db, leitung, { art: 'wiederherstellen', objektId: id });
    await tun(db, admin, { objekt: 'recht', objektId: rechtId, werte: { loeschen: true } });
    await tun(db, mit, { art: 'loeschen', objektId: id });

    // Eindeutiger Anmeldename, letzter Admin bleibt, Gesperrte dürfen nichts
    await assert.rejects(tun(db, admin, { objekt: 'benutzer', art: 'anlegen', werte: { name: 'Doppelt', anmeldename: 'MIT', rolle: rolleId('gast') } }), Eingabefehler);
    await assert.rejects(tun(db, admin, { objekt: 'benutzer', objektId: admin.id, werte: { rolle: rolleId('hausmeister') } }), /Administrator/);
    await assert.rejects(tun(db, admin, { objekt: 'benutzer', objektId: admin.id, werte: { gesperrt: true } }), /Administrator/);
    await tun(db, admin, { objekt: 'benutzer', objektId: mit.id, werte: { gesperrt: true } });
    await assert.rejects(tun(db, mit, { art: 'anlegen', werte: { name: 'x' } }), /Recht/);
  } finally { await weg(); }
});

test('Projekte: sichtbar nur für Mitglieder und für Rollen, die alle Projekte sehen', async () => {
  const { db, weg } = await frischeDb();
  try {
    const { leitung, bau, mit } = await leute(db);
    const p = randomUUID();
    await assert.rejects(tun(db, bau, { objekt: 'projekt', art: 'anlegen', objektId: p, werte: { name: 'Haus A' } }), /Recht/, 'anlegen nur mit Blick auf alle Projekte');
    await tun(db, leitung, { objekt: 'projekt', art: 'anlegen', objektId: p, werte: { name: 'Haus A' } });
    const sieht = async (wer: Absender) => (await schnappschuss(db, register, wer)).objekte.projekt!.map((x) => x.werte.name);
    assert.deepEqual(await sieht(bau), []);
    await assert.rejects(tun(db, bau, { objekt: 'projekt', objektId: p, werte: { ort: 'Essen' } }), Ablehnung);
    const m = randomUUID();
    await assert.rejects(tun(db, bau, { objekt: 'projekt_mitglied', art: 'anlegen', objektId: m, werte: { projekt: p, benutzer: bau.id } }), /Recht/, 'niemand macht sich selbst zum Mitglied');
    await tun(db, leitung, { objekt: 'projekt_mitglied', art: 'anlegen', objektId: m, werte: { projekt: p, benutzer: bau.id } });
    assert.deepEqual(await sieht(bau), ['Haus A']);
    assert.deepEqual(await sieht(mit), []);
    await tun(db, bau, { objekt: 'projekt', objektId: p, werte: { ort: 'Essen' } });   // Bauleitung darf ihr Projekt ändern
    assert.equal((await befehleSeit(db, mit, 0)).filter((b) => b.objekt.startsWith('projekt')).length, 0);
    assert.equal((await befehleSeit(db, bau, 0)).filter((b) => b.objekt.startsWith('projekt')).length, 3);
    await tun(db, leitung, { objekt: 'projekt_mitglied', art: 'loeschen', objektId: m });
    assert.deepEqual(await sieht(bau), []);
  } finally { await weg(); }
});

test('KI: nach außen nur ohne Namen, im Büro unverändert, Protokoll ohne Inhalt, Gäste nutzen keine KI', async () => {
  // Die Ersetzung selbst
  const e = anonymisieren('Herr Müller (Müller Bau GmbH, 0201 123456, info@mueller-bau.de) und müller sen. – IBAN DE12 3456 7890 1234 5678 90. Müllerstraße bleibt.', ['Müller Bau GmbH', 'Müller', 'ab']);
  assert.equal(e.karte.size, 5, 'Firma, Name, Telefon, E-Mail, IBAN – der zweite „müller“ bekommt dieselbe Nummer');
  assert.ok(!/Müller(?!straße)|müller |0201 123456|mueller-bau|DE12/.test(e.text), e.text);
  assert.ok(e.text.includes('Müllerstraße bleibt'), 'nur ganze Wörter');
  assert.match(e.text, /^Herr \[\[\d{12}\]\] \(\[\[\d{12}\]\], \[\[\d{12}\]\], \[\[\d{12}\]\]\) und \[\[(\d{12})\]\] sen\./);
  const [n] = [...e.karte.keys()];
  assert.equal(klartext(`Vor ${n} und [[${n}]] und [[999999999999]]`, e.karte), `Vor ${e.karte.get(n!)} und ${e.karte.get(n!)} und [[999999999999]]`, 'auch ohne Klammern zurück; Unbekanntes bleibt stehen');

  // Der Weg über den Server, mit einem nachgestellten KI-Ausgang
  const gesehen: { anweisung: string; text: string; art: string; schluessel: string }[] = [];
  const ausgang = createServer((req, res) => {
    let roh = ''; req.on('data', (t) => (roh += t)); req.on('end', () => {
      const b = JSON.parse(roh); gesehen.push(b);
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ text: `Heute hat ${/\[\[\d{12}\]\]/.exec(b.text)?.[0] ?? 'Müller'} betoniert.`, ein: 30, aus: 9 }));
    });
  });
  await new Promise<void>((r) => ausgang.listen(0, '127.0.0.1', r));
  process.env.KIDIENST_URL = `http://127.0.0.1:${(ausgang.address() as { port: number }).port}`;
  const { db, weg } = await frischeDb();
  try {
    const { admin, mit, gast } = await leute(db);
    const als = (w: Absender, rolle: string) => ({ ...w, anmeldename: w.name, rolle: rolleId(rolle), admin: rolle === 'admin' });
    await tun(db, admin, { objekt: 'kontakt', art: 'anlegen', werte: { name: 'Rohbau Schmitz GmbH', ansprechpartner: 'Jörg Schmitz' } });
    const [buero, aussen, aus] = [randomUUID(), randomUUID(), randomUUID()];
    await tun(db, admin, { objekt: 'ki_anbindung', art: 'anlegen', objektId: buero, werte: { name: 'Büro-KI', art: 'ollama', adresse: 'http://ollama:11434', modell: 'llama', aktiv: true } });
    await tun(db, admin, { objekt: 'ki_anbindung', art: 'anlegen', objektId: aussen, werte: { name: 'Claude', art: 'claude', modell: 'claude-haiku-5-5', aktiv: true } });
    await tun(db, admin, { objekt: 'ki_anbindung', art: 'anlegen', objektId: aus, werte: { name: 'Aus', art: 'openai', modell: 'm', aktiv: false } });
    await assert.rejects(tun(db, mit, { objekt: 'ki_anbindung', art: 'anlegen', werte: { name: 'x', art: 'ollama' } }), Ablehnung, 'einrichten dürfen nur Administrator:innen');
    await geheimnisSetzen(db, `ki.${aussen}`, 'sk-geheim');
    const text = 'Schmitz hat betoniert, Rückfragen an Jörg Schmitz.';
    let r = await kiText(db, als(mit, 'hausmeister'), buero, 'ausformulieren', text);
    assert.deepEqual([r.extern, r.ersetzt, gesehen[0]!.text, gesehen[0]!.schluessel], [false, 0, text, ''], 'im Büro bleibt der Text, wie er ist');
    r = await kiText(db, als(mit, 'hausmeister'), aussen, 'glaetten', text);
    assert.ok(!/Schmitz|Jörg/.test(gesehen[1]!.text) && gesehen[1]!.anweisung.includes('doppelten eckigen Klammern') && gesehen[1]!.schluessel === 'sk-geheim', gesehen[1]!.text);
    assert.deepEqual([r.extern, r.ersetzt, r.vorschlag], [true, 2, 'Heute hat Schmitz betoniert.'], 'die Antwort kommt in Klartext zurück');
    await assert.rejects(kiText(db, als(mit, 'hausmeister'), aus, 'glaetten', text), /ausgeschaltet/);
    await assert.rejects(kiText(db, als(gast, 'gast'), buero, 'glaetten', text), /gibt es nicht/, 'Gäste sehen keine Anbindung');
    await assert.rejects(kiText(db, als(mit, 'hausmeister'), buero, 'dichten', text), Ablehnung);
    const p = (await db.query('select anbindung, aufgabe, extern, ersetzt, tokens_ein, fehler from kern_ki_ausgang order by id')).rows;
    assert.deepEqual(p, [{ anbindung: 'Büro-KI', aufgabe: 'ausformulieren', extern: false, ersetzt: 0, tokens_ein: 30, fehler: null }, { anbindung: 'Claude', aufgabe: 'glaetten', extern: true, ersetzt: 2, tokens_ein: 30, fehler: null }]);
    assert.ok(!JSON.stringify((await db.query('select * from kern_ki_ausgang')).rows).includes('betoniert'), 'im Protokoll steht, dass etwas hinausging – nicht was');
  } finally { await weg(); ausgang.close(); }
});

test('Aufbau: jede Datei ist ein Baustein mit Beschreibung, die Prüfregeln finden keinen Fehler', async () => {
  const { pruefen, umfeld, codeNetz, datenNetz } = await import('../src/kern/aufbaunetz');
  const q = aufbauLesen() as import('../src/kern/aufbaunetz').Quelltext;
  const d = q.bausteine.find((b) => b.pfad === 'src/server/druck.ts')!;
  assert.ok(d.bereich === 'server' && d.bindetEin.includes('src/kern/druck.ts') && d.stelltBereit.includes('seiteBauen'));
  // Die Prüfregeln (Schichten, Verweise, Beschreibung …) sind eine feste Grenze: kein Befund der Stufe „fehler“
  assert.deepEqual(pruefen(q, register.module).filter((b) => b.stufe === 'fehler').map((b) => `${b.baustein}: ${b.text}`), []);
  // Fremde Schicht wird erkannt
  const kaputt = { ...q, bausteine: q.bausteine.map((b) => (b.pfad === 'src/kern/modell.ts' ? { ...b, bindetEin: [...b.bindetEin, 'src/server/db.ts'] } : b)) };
  assert.ok(pruefen(kaputt, register.module).some((b) => b.regel === 'schicht' && b.baustein === 'src/kern/modell.ts'));
  // Umfeld: links, wer auf die Einheit verweist, rechts, worauf sie verweist; Stufe 2 schließt an
  const u = umfeld(datenNetz(register.module), 'einheit', 2);
  assert.deepEqual(u.map((s) => s.seite), ['herkunft', 'herkunft', 'mitte', 'ziel', 'ziel']);
  assert.ok(u[1]!.ids.includes('eigentum') && u[1]!.ids.includes('forderung') && u[3]!.ids.includes('projekt') && !u[3]!.ids.includes('einheit'));
  const c = umfeld(codeNetz(q), 'src/kern/modell.ts', 1);
  assert.ok(c[0]!.ids.length > 10 && c[2]!.ids.length === 0, 'modell.ts wird viel gebraucht und bindet nichts ein');
  const text = aufbauText(register, q, ['POST /api/befehle']);
  for (const t of ['### Stammdaten (`stammdaten`', '- `einheit` verweis → einheit', '### `src/kern/modell.ts`', 'POST /api/befehle', 'KI-Ausgang']) assert.ok(text.includes(t), t);
});

test('Geheimnisse: verschlüsselt in der Datenbank, lesbar nur mit dem Schlüssel aus dem Daten-Volume', async () => {
  const { db, weg } = await frischeDb();
  try {
    await geheimnisSetzen(db, 'ablage.kennwort', 'Sehr Geheim! äöü');
    const roh = (await db.query("select wert from kern_geheimnis where name = 'ablage.kennwort'")).rows[0].wert as string;
    assert.ok(!roh.includes('Geheim') && !Buffer.from(roh, 'base64').toString('latin1').includes('Geheim'));
    assert.equal(await geheimnisLesen(db, 'ablage.kennwort'), 'Sehr Geheim! äöü');
    await geheimnisSetzen(db, 'ablage.kennwort', 'neu');
    assert.equal(await geheimnisLesen(db, 'ablage.kennwort'), 'neu');
    assert.equal(await geheimnisLesen(db, 'gibtsnicht'), null);
  } finally { await weg(); }
});

test('Übernahme: Benutzer aus dem ersten Stand werden zu Objekten und können sich weiter anmelden', async () => {
  const id = randomUUID();
  const { db, weg } = await frischeDb(async (d) => {
    await d.query(`create table kern_benutzer (id uuid primary key, name text not null, anmeldename text not null unique, kennwort text not null, rolle text not null default 'mitarbeiter', erstellt timestamptz not null default now())`);
    await d.query(`create table kern_kennwort (benutzer_id uuid primary key, kennwort text not null, geaendert timestamptz not null default now())`);
    await kennwortSetzen(d, id, 'ein-langes-kennwort');
    const h = (await d.query('select kennwort from kern_kennwort')).rows[0].kennwort;
    await d.query('drop table kern_kennwort');
    await d.query('insert into kern_benutzer (id, name, anmeldename, kennwort, rolle) values ($1,$2,$3,$4,$5)', [id, 'Matthias', 'mk', h, 'admin']);
  });
  const app = await baueServer({ db, register, version: 'v-test', umgebung: 'test' });
  try {
    const r = await app.inject({ method: 'POST', url: '/api/anmelden', payload: { anmeldename: 'mk', kennwort: 'ein-langes-kennwort' } });
    assert.equal(r.statusCode, 200);
    assert.equal(r.json().benutzer.admin, true);
    assert.equal((await db.query("select to_regclass('kern_benutzer') as t")).rows[0].t, null);
  } finally { await app.close(); await weg(); }
});

test('Server: Einrichtungsassistent, Anmeldung, Kennwort, Befehle, gefilterter Live-Strom', async () => {
  const { db, weg } = await frischeDb();
  const app = await baueServer({ db, register, version: 'v-test', umgebung: 'test' });
  try {
    const adresse = await app.listen({ host: '127.0.0.1', port: 0 });
    const ruf = async (pfad: string, o: { body?: unknown; cookie?: string } = {}) => {
      const r = await fetch(adresse + pfad, {
        method: o.body ? 'POST' : 'GET',
        headers: { ...(o.body ? { 'content-type': 'application/json' } : {}), ...(o.cookie ? { cookie: o.cookie } : {}) },
        body: o.body ? JSON.stringify(o.body) : undefined,
      });
      return { status: r.status, daten: await r.json() as any, cookie: r.headers.get('set-cookie')?.split(';')[0] };
    };
    assert.equal((await ruf('/api/zustand')).daten.eingerichtet, false);
    assert.equal((await ruf('/api/schnappschuss')).status, 401);
    assert.equal((await ruf('/api/einrichtung', { body: { name: 'M', anmeldename: 'mk', kennwort: 'kurz' } })).status, 400);
    assert.equal((await ruf('/api/zustand')).daten.eingerichtet, false, 'fehlgeschlagene Einrichtung hinterlässt nichts');
    const ein = await ruf('/api/einrichtung', { body: { name: 'Matthias', anmeldename: 'MK', kennwort: 'ein-langes-kennwort', bueroname: 'GK3', bundesland: 'Nordrhein-Westfalen', musterprojekt: true } });
    assert.equal(ein.status, 200);
    assert.equal((await ruf('/api/einrichtung', { body: { name: 'Böse', anmeldename: 'x1', kennwort: 'ein-langes-kennwort' } })).status, 400, 'Einrichtung nur einmal');
    assert.equal((await ruf('/api/anmelden', { body: { anmeldename: 'mk', kennwort: 'falsch' } })).status, 401);
    const cookie = (await ruf('/api/anmelden', { body: { anmeldename: 'mk', kennwort: 'ein-langes-kennwort' } })).cookie!;
    const z = (await ruf('/api/zustand', { cookie })).daten;
    assert.equal(z.benutzer.admin, true);
    assert.deepEqual(z.module.map((m: any) => m.id), ['stammdaten', 'buchhaltung', 'bank', 'hausgeld', 'abrechnung', 'versammlung', 'betreuung', 'telefon', 'miete', 'adressen', 'projekte', 'dateien', 'verwaltung']);
    assert.equal(z.rechte.kontakt.loeschen, true);
    const s0 = (await ruf('/api/schnappschuss', { cookie })).daten;
    assert.equal(s0.objekte.buero[0].werte.name, 'GK3');
    // Muster-WEG: sechs Einheiten, sieben Eigentumsverhältnisse (W04 verkauft, Stellplatz), zwei Konten, Kontenrahmen, Sollstellung des Vorjahres
    assert.deepEqual([s0.objekte.projekt.length, s0.objekte.einheit.length, s0.objekte.eigentum.length, s0.objekte.bankkonto.length, s0.objekte.forderung.length], [1, 6, 7, 2, 72]);
    const nrn = s0.objekte.buchung.map((b: any) => b.werte.nr).filter(Boolean);
    assert.equal(new Set(nrn).size, nrn.length, 'Buchungsnummern fortlaufend und eindeutig');

    // Kollegin anlegen (Befehl) und Kennwort setzen
    const kid = randomUUID();
    const neu = await ruf('/api/befehle', { cookie, body: { befehle: [bef({ objekt: 'benutzer', art: 'anlegen', objektId: kid, werte: { name: 'Kollegin', anmeldename: 'kollegin', rolle: rolleId('hausmeister') } })] } });
    assert.ok(neu.daten.ergebnis[0].seq);
    assert.equal((await ruf('/api/anmelden', { body: { anmeldename: 'kollegin', kennwort: 'noch-ein-kennwort' } })).status, 401, 'ohne Kennwort keine Anmeldung');
    assert.equal((await ruf('/api/kennwort', { cookie, body: { benutzerId: kid, kennwort: 'noch-ein-kennwort' } })).status, 200);
    const k = (await ruf('/api/anmelden', { body: { anmeldename: 'kollegin', kennwort: 'noch-ein-kennwort' } })).cookie!;
    assert.equal((await ruf('/api/kennwort', { cookie: k, body: { benutzerId: z.benutzer.id, kennwort: 'gekapert-gekapert' } })).status, 403);
    assert.equal((await ruf('/api/kennwort', { cookie: k, body: { kennwort: 'mein-neues-kennwort', altesKennwort: 'falsch' } })).status, 400);
    assert.equal((await ruf('/api/kennwort', { cookie: k, body: { kennwort: 'mein-neues-kennwort', altesKennwort: 'noch-ein-kennwort' } })).status, 200);
    const zk = (await ruf('/api/zustand', { cookie: k })).daten;
    assert.deepEqual([zk.rechte.kontakt.schreiben, zk.rechte.kontakt.loeschen, zk.rechte.benutzer.schreiben], [true, false, false]);
    assert.deepEqual(zk.projekte, []);

    // Live-Strom der Kollegin: Kontakte kommen an, das Projekt (kein Mitglied) nicht.
    const strom = await fetch(adresse + `/api/strom?seit=${s0.stand + 1}`, { headers: { cookie: k } });
    const leser = strom.body!.getReader();
    const id = randomUUID();
    const antwort = await ruf('/api/befehle', { cookie, body: { befehle: [
      bef({ art: 'anlegen', objektId: id, werte: { name: 'Dach GmbH' } }),
      bef({ objektId: id, werte: { email: 'kaputt' } }),
      bef({ objekt: 'projekt', objektId: s0.objekte.projekt[0].id, werte: { ort: 'Geheim' } }),
      bef({ objektId: id, werte: { ort: 'Essen' } }),
    ] } });
    assert.deepEqual(antwort.daten.ergebnis.map((e: any) => !!e.fehler), [false, true, false, false]);
    let text = '';
    while (!/"ort":"Essen"/.test(text)) text += new TextDecoder().decode((await leser.read()).value);
    assert.ok(text.indexOf('Dach GmbH') < text.indexOf('"ort":"Essen"'));
    assert.match(text, /event: aktuell/);
    assert.doesNotMatch(text, /Geheim/);

    // Sperren: der Strom der Kollegin endet, ihre Sitzung gilt nicht mehr.
    await ruf('/api/befehle', { cookie, body: { befehle: [bef({ objekt: 'benutzer', objektId: kid, werte: { gesperrt: true } })] } });
    for (;;) { const t = await leser.read(); if (t.done) break; }
    assert.equal((await ruf('/api/schnappschuss', { cookie: k })).status, 401);

    await ruf('/api/abmelden', { cookie, body: {} });
    assert.equal((await ruf('/api/schnappschuss', { cookie })).status, 401);
  } finally { await app.close(); await weg(); }
});

test('Eigene Einträge: Projekt-Merker sieht und ändert nur, wem sie gehören', async () => {
  const { db, weg } = await frischeDb();
  try {
    const { leitung, bau } = await leute(db);
    const p = randomUUID();
    await tun(db, leitung, { objekt: 'projekt', art: 'anlegen', objektId: p, werte: { name: 'Haus A' } });
    await tun(db, leitung, { objekt: 'projekt_mitglied', art: 'anlegen', objektId: randomUUID(), werte: { projekt: p, benutzer: bau.id } });
    await tun(db, leitung, { objekt: 'projekt_merker', art: 'anlegen', objektId: randomUUID(), werte: { projekt: p, benutzer: leitung.id, favorit: true } });
    const sieht = async (wer: Absender) => (await schnappschuss(db, register, wer)).objekte.projekt_merker?.length ?? 0;
    assert.equal(await sieht(leitung), 1, 'sieht den eigenen Favoriten');
    assert.equal(await sieht(bau), 0, 'die anderen sehen ihn nicht');
    assert.equal((await befehleSeit(db, bau, 0)).filter((b) => b.objekt === 'projekt_merker').length, 0, 'auch nicht im Protokoll');
    await assert.rejects(tun(db, bau, { objekt: 'projekt_merker', art: 'anlegen', objektId: randomUUID(), werte: { projekt: p, benutzer: leitung.id, favorit: true } }), /Recht/, 'keine Merker für andere');
    await tun(db, bau, { objekt: 'projekt_merker', art: 'anlegen', objektId: randomUUID(), werte: { projekt: p, benutzer: bau.id, zuletzt: '2026-11-25T12:00:00Z' } });
    assert.equal(await sieht(bau), 1);
  } finally { await weg(); }
});

test('Design: Theme im shadcn-Format wird übersetzt, Gefährliches bleibt draußen', async () => {
  const { themeLesen, schriften, satzFuer } = await import('../src/kern/design');
  const d = themeLesen(`:root { --background: oklch(0.98 0 0); --primary: #e11d48; --radius: 1rem; --font-sans: "Space Grotesk", sans-serif; --card: 0 0% 100%; --muted: url(javascript:alert(1)); }
    .dark { --background: #111; --primary: #fb7185; }`);
  assert.equal(d.hell.grund, 'oklch(0.98 0 0)');
  assert.equal(d.hell.akzent, '#e11d48');
  assert.equal(d.hell.rund, '2', '1rem = doppelt so rund wie Standard');
  assert.equal(d.hell.flaeche, 'hsl(0 0% 100%)', 'ältere shadcn-Werte bekommen hsl()');
  assert.equal(d.hell.still, undefined, 'url(…) wird nicht übernommen');
  assert.equal(d.dunkel.akzent, '#fb7185');
  assert.deepEqual(schriften(d), ['Space Grotesk']);
  assert.equal(satzFuer(d, true, 0).rund, '0', 'eigene Rundung gewinnt');
  assert.throws(() => themeLesen('nur Text'));
});

test('Visitenkarte: Firma mit Ansprechpartner:in, weitere Wege, Sonderzeichen', async () => {
  const { vcard } = await import('../src/kern/vcard');
  const v = vcard({ name: 'Abba GmbH', art: 'firma', ansprechpartner: 'Aylin Cengiz', telefon: '0209-36155533', mobil: '0177-2779686', email: 'info@abba-gmbh.de', strasse: 'Luitpoldstr. 11', plz: '45879', ort: 'Gelsenkirchen', notiz: 'Tor 2; bitte klingeln' },
    [{ art: 'telefon', wert: '0209 1', bezeichnung: 'Zentrale' }, { art: 'person', wert: 'Max Muster', telefon: '0171 2', bezeichnung: 'Bauleiter' }]);
  assert.match(v, /^BEGIN:VCARD\r\nVERSION:3\.0\r\n/);
  assert.match(v, /\r\nN:Cengiz;Aylin;;;\r\n/);
  assert.match(v, /\r\nORG:Abba GmbH\r\n/);
  assert.match(v, /TEL;TYPE=CELL:0177-2779686/);
  assert.match(v, /ADR;TYPE=WORK:;;Luitpoldstr\. 11;Gelsenkirchen;;45879;/);
  assert.match(v, /TEL;TYPE=VOICE:0171 2/);
  assert.ok(v.includes('NOTE:Tor 2\\; bitte klingeln'), 'Semikolon maskiert');
  assert.ok(v.endsWith('END:VCARD\r\n'));
  const p = vcard({ name: 'Familie Kestner', art: 'bauherr', ist_firma: false });
  assert.ok(!/ORG:/.test(p) && /FN:Familie Kestner/.test(p), 'Bauherr:in als Person: keine Firma');
});

test('Filterbedingung: UND, ODER, NICHT wie im bisherigen Bauportal', async () => {
  const f = await import('../src/kern/filterbedingung');
  const k = (art: string, gewerk: string[], ort: string) => (a: string) => (a === 'art' ? [art] : a === 'gewerk' ? gewerk : a === 'ort' ? [ort] : []);
  const dach = k('firma', ['Dachdecker', 'Zimmerer'], 'Essen'), maler = k('firma', ['Maler'], 'Bochum'), amt = k('behoerde', [], 'Essen');
  let b = f.umschalten(f.LEER, 'gewerk', 'Dachdecker');
  b = f.umschalten(b, 'gewerk', 'maler');   // Groß/klein egal
  assert.deepEqual([dach, maler, amt].map((x) => f.erfuellt(b, x)), [true, true, false], 'innerhalb ODER');
  b = f.umschalten(b, 'ort', 'Essen');
  assert.deepEqual([dach, maler, amt].map((x) => f.erfuellt(b, x)), [true, false, false], 'zwischen UND');
  b = f.zwischenWechseln(b, 0);
  assert.deepEqual([dach, maler, amt].map((x) => f.erfuellt(b, x)), [true, true, true], 'zwischen ODER');
  b = f.nichtWechseln(f.zwischenWechseln(b, 0), 1, 0);   // NICHT Essen
  assert.deepEqual([dach, maler, amt].map((x) => f.erfuellt(b, x)), [false, true, false], 'NICHT');
  assert.equal(f.satz(b, (a) => ({ gewerk: 'Gewerk', ort: 'Ort' })[a]!), 'Gewerk: (Dachdecker ODER maler) UND Ort: NICHT Essen');
  b = f.opWechseln(b, 0);
  assert.ok(!f.erfuellt(b, dach) && !f.erfuellt(b, maler), 'innerhalb UND');
  b = f.umschalten(b, 'gewerk', 'Dachdecker');   // zweiter Klick nimmt heraus
  assert.deepEqual(f.werteIn(b, 'gewerk'), ['maler']);
  b = f.wertWeg(b, 0, 0);
  assert.equal(b.gruppen.length, 1); assert.equal(b.gruppen[0]!.art, 'ort'); assert.deepEqual(b.zwischen, []);
  assert.ok(f.erfuellt(f.LEER, amt), 'ohne Filter passt alles');
  // Spaltenfilter sammeln: „enthält“ kommt dazu (ODER), doppelte nicht, leere nicht
  let s = f.enthaeltDazu(f.LEER, 'gewerk', 'dach');
  s = f.enthaeltDazu(f.enthaeltDazu(f.enthaeltDazu(s, 'gewerk', 'Male'), 'gewerk', 'DACH'), 'gewerk', '  ');
  assert.equal(s.gruppen[0]!.werte.length, 2, 'zwei Werte gesammelt');
  assert.deepEqual([dach, maler, amt].map((x) => f.erfuellt(s, x)), [true, true, false], 'enthält „dach“ ODER „Male“');
});

test('Verlauf: auf einen früheren Stand – nachgespielt aus dem Protokoll', async () => {
  const { rueckschritte } = await import('../src/server/verlauf');
  const b = (seq: number, art: string, id: string, werte: Record<string, unknown> | null = null, objekt = 'bericht_eintrag') => ({ seq, objekt, art, objekt_id: id, werte });
  const log = [b(1, 'anlegen', 'a', { text: 'Riss', erledigt: false }), b(2, 'anlegen', 'f', { name: 'x.jpg' }, 'foto'), b(3, 'aendern', 'a', { text: 'Riss in der Sohle' }),
    b(4, 'anlegen', 'c', { text: 'später' }), b(5, 'loeschen', 'a'), b(6, 'anlegen', 'g', { name: 'y.jpg' }, 'foto')];
  const felder = () => ['text', 'erledigt', 'name'];
  const r = rueckschritte(log, 3, felder, new Set(['foto']));
  assert.deepEqual(r.map((x) => `${x.art}:${x.objektId}`).sort(), ['loeschen:c', 'wiederherstellen:a'], 'später Angelegtes weg, Gelöschtes wieder, Fotos bleiben');
  const r1 = rueckschritte(log, 1, felder, new Set(['foto']));
  assert.deepEqual(r1.find((x) => x.art === 'aendern')?.werte, { text: 'Riss' }, 'geänderte Felder bekommen den Wert von damals');
  assert.deepEqual(rueckschritte(log, 6, felder, new Set()), [], 'Stand jetzt: nichts zu tun');
});

test('Tabellendateien: CSV (Trennzeichen, Anführungszeichen) und Excel (.xlsx)', async () => {
  const t = await import('../src/kern/tabellendatei');
  assert.deepEqual(t.csvLesen('﻿Name;Ort\r\n"Kunz; Maler";Essen\r\n"Sag ""Hallo""";\n'), [['Name', 'Ort'], ['Kunz; Maler', 'Essen'], ['Sag "Hallo"', '']]);
  assert.deepEqual(t.csvLesen('a,b\n1,2'), [['a', 'b'], ['1', '2']], 'Komma erkannt');
  const { readFile } = await import('node:fs/promises');
  const x = await t.tabelleLesen('adressen.xlsx', new Uint8Array(await readFile(new URL('./daten/adressen.xlsx', import.meta.url))));
  assert.deepEqual(x.kopf, ['Firma', 'Ansprechpartner', 'Straße', 'PLZ', 'Ort', 'Telefon', 'E-Mail', 'Gewerk']);
  assert.deepEqual(x.zeilen[1], ['Elektro Brand', '', '', '45130', 'Essen', '', 'brand@example.de', 'Elektro'], 'leere Zellen an ihrem Platz, Zahl als Text');
  const c = await t.tabelleLesen('a.csv', new Uint8Array([0x4e, 0x61, 0x6d, 0x65, 0x0a, 0x4d, 0xfc, 0x6c, 0x6c, 0x65, 0x72]));   // „Müller“ in Windows-1252
  assert.equal(c.zeilen[0]![0], 'Müller');
});

test('Adressen einlesen: Spalten zuordnen, Vorhandenes erkennen, nur Leeres ergänzen', async () => {
  const e = await import('../src/module/adressen/einlesen');
  assert.deepEqual(e.zuordnungVorschlagen(['Firma', 'Ansprechpartner', 'Straße', 'PLZ', 'Ort', 'Tel.', 'E-Mail', 'Gewerk', 'Sonstwas']),
    ['name', 'ansprechpartner', 'strasse', 'plz', 'ort', 'telefon', 'email', 'gewerk', '']);
  assert.deepEqual(e.zuordnungVorschlagen(['Firma', 'Ort', 'E-Mail', 'Anrede']), ['name', 'ort', 'email', 'anrede']);
  // je Zeile: Name aus der Ansprechperson, ohne Namen fällt sie weg; Vorhandenes am Namen oder an der E-Mail
  assert.deepEqual(e.kontaktNachbereiten({ ansprechpartner: 'Eva Kunz', ort: 'Essen' }), { ansprechpartner: 'Eva Kunz', name: 'Eva Kunz', ort: 'Essen' });
  assert.equal(e.kontaktNachbereiten({ ort: 'Essen' }), null, 'leere Zeilen fallen weg');
  const finden = e.vorhandenFinden([{ id: 'k1', werte: { name: 'kunz gmbh', ort: '', telefon: '0201' } }, { id: 'k2', werte: { name: 'Maler', email: 'info@maler.de' } }]);
  assert.equal(finden({ name: 'Kunz GmbH' }), 'k1'); assert.equal(finden({ name: 'Anders', email: 'INFO@maler.de' }), 'k2'); assert.equal(finden({ name: 'Neu AG' }), undefined);
  const w = await import('../src/kern/werttext');
  assert.deepEqual(w.nurLeereFuellen({ name: 'kunz gmbh', ort: '', telefon: '0201' }, { name: 'Kunz GmbH', ort: 'Essen', email: 'info@kunz.de', art: 'firma', telefon: '' }, ['art']),
    { ort: 'Essen', email: 'info@kunz.de' }, 'Name und Telefon bleiben, Leeres wird gefüllt, der Zusammenhang nie');
});

test('Excel schreiben: .xlsx, das unser eigener Leser (und Excel) wieder liest', async () => {
  const x = await import('../src/kern/xlsx');
  const t = await import('../src/kern/tabellendatei');
  const datei = x.xlsxSchreiben([['Name', 'Menge', 'Datum', 'Notiz'], ['Müller & Söhne <GmbH>', 12.5, new Date(2026, 10, 26), ''], ['Kunz', 3, null, 'zwei\nZeilen']], 'Adressen');
  const r = await t.tabelleLesen('a.xlsx', datei);
  assert.deepEqual(r.kopf, ['Name', 'Menge', 'Datum', 'Notiz']);
  assert.equal(r.zeilen[0]![0], 'Müller & Söhne <GmbH>');
  assert.equal(r.zeilen[0]![1], '12.5');
  assert.equal(r.zeilen[1]![3], 'zwei\nZeilen');
});

test('Werte aufräumen: ähnliche Gewerke und Stichwörter finden, zusammenführen ohne Doppelte', async () => {
  const w = await import('../src/module/adressen/werte');
  const k = (id: string, gewerk: string, stichworte = '') => ({ id, werte: { gewerk, stichworte } });
  const l = [k('1', 'Elektro'), k('2', 'elektro'), k('3', 'Elektroinstallation'), k('4', 'Maler'), k('5', 'Malerarbeiten'), k('6', 'Dachdecker'), k('7', 'Elektro', 'Fliesen, fliesen ,  Bad'), k('8', 'Sanitär', 'Bad, Fliessen')];
  const z = w.werteZaehlen(l, 'gewerk', false);
  assert.deepEqual(z.find((x) => x.wert === 'Elektro'), { wert: 'Elektro', anzahl: 2 });
  const g = w.aehnlicheGruppen(z);
  assert.deepEqual(g.map((x) => x.map((y) => y.wert)), [['Elektro', 'Elektroinstallation', 'elektro'], ['Maler', 'Malerarbeiten']], 'häufigster vorn, dann groß vor klein; Dachdecker und Sanitär allein');
  const s = w.werteZaehlen(l, 'stichworte', true);
  assert.deepEqual(s.map((x) => x.wert), ['Bad', 'fliesen', 'Fliesen', 'Fliessen']);
  assert.deepEqual(w.aehnlicheGruppen(s).map((x) => x.length), [3], 'Fliesen, fliesen, Fliessen – Bad bleibt allein');
  assert.deepEqual(w.umbenennen(l, 'stichworte', true, ['fliesen', 'Fliessen'], 'Fliesen'), [{ id: '7', werte: { stichworte: 'Fliesen, Bad' } }, { id: '8', werte: { stichworte: 'Bad, Fliesen' } }]);
  assert.deepEqual(w.umbenennen(l, 'gewerk', false, ['elektro', 'Elektroinstallation'], 'Elektro'), [{ id: '2', werte: { gewerk: 'Elektro' } }, { id: '3', werte: { gewerk: 'Elektro' } }]);
});

test('KI-Kosten: Preise je 1 Mio. Tokens, Kostendeckel, Guthaben', async () => {
  const k = await import('../src/kern/kikosten');
  assert.equal(k.kosten(2_000_000, 500_000, { preis_ein: 3, preis_aus: '15' }), 13.5);
  assert.equal(k.deckelErreicht(13.5, 10), true);
  assert.equal(k.deckelErreicht(9.99, '10'), false);
  assert.equal(k.deckelErreicht(1000, null), false, 'ohne Deckel nie');
  assert.equal(k.guthaben(50, 13.5), 36.5);
  assert.equal(k.guthaben(null, 13.5), null);
});

test('Handbuch aus dem Programm: drei Stufen, Admin-Ansichten und Rechte nur für Admins', async () => {
  const { handbuchHtml } = await import('../src/kern/handbuch');
  const MODULE = (await import('../src/module/index')).register.module;
  const a = handbuchHtml(MODULE, 'anwender', { buero: 'GK3', version: 'v1', erzeugt: 'heute' });
  const ad = handbuchHtml(MODULE, 'admin', { buero: 'GK3', version: 'v1', erzeugt: 'heute' });
  const en = handbuchHtml(MODULE, 'entwickler', { buero: 'GK3', version: 'v1', erzeugt: 'heute', aufbau: '# Aufbau <test>' });
  assert.match(a, /Handbuch für Anwender:innen/); assert.match(a, /<h2 id="stammdaten">Stammdaten<\/h2>/); assert.match(a, /Strg\+K/);
  assert.ok(!a.includes('id="rollen"') && !a.includes('(Verwaltung – nur mit Freigabe für den Bereich)</small>'), 'Anwender:innen: keine Rechte, keine Admin-Ansichten');
  assert.ok(ad.includes('(Verwaltung – nur mit Freigabe für den Bereich)</small>'));
  assert.ok(ad.includes('id="rollen"') && !ad.includes('Aufbau des Programms'));
  assert.ok(en.includes('Aufbau des Programms') && en.includes('# Aufbau &lt;test&gt;') && en.includes('<code>kontakt.name</code>'), 'Entwickler:innen: Aufbau und technische Namen');
});

test('Darstellung aus dem bisherigen Bauportal übernehmen', async () => {
  const { darstellungAusAlt } = await import('../src/kern/design');
  const d = darstellungAusAlt({ theme: 'hell', accent: '#3F6496', farbschema: 'nebel', schrift: 'arial', schrift_g: 'gross', stil: { sb: 'mac', rahmen: 'mac', verlauf: 'app', fenster: 'mac', schalter: 'an', klapp: 'plus', ecken: 'dezent' } });
  assert.equal(d.design, 'nebel');
  assert.deepEqual([d.werte.modus, d.werte.akzent, d.werte.schrift, d.werte.schriftmass, d.werte.rund], ['hell', '#3f6496', 'arial', 110, 0.5]);
  assert.deepEqual([d.werte.scrollbalken, d.werte.rahmen, d.werte.verlauf, d.werte.fenster, d.werte.schalter, d.werte.schatten], ['mac', 'mac', 'app', 'mac', 'an', '']);
  const e = darstellungAusAlt({ theme: 'dunkel', farbschema: 'gibtsnicht', schrift: 'ubuntu', stil: { rahmen: 'quatsch' } });
  assert.deepEqual([e.design, e.werte.modus, e.werte.schrift, e.werte.rahmen, e.werte.akzent], ['bauportal_dunkel', 'dunkel', '', '', '']);
});

test('Anmeldung: Kennwort-Prüfwert aus dem bisherigen Bauportal (werkzeug scrypt/pbkdf2), ab der ersten Anmeldung im eigenen Format', async () => {
  const { db, weg } = await frischeDb();
  const app = await baueServer({ db, register, version: 'v-test', umgebung: 'test' });
  try {
    const anm = (k: string) => app.inject({ method: 'POST', url: '/api/anmelden', payload: { anmeldename: 'mk', kennwort: k } });
    await app.inject({ method: 'POST', url: '/api/einrichtung', payload: { name: 'Matthias', anmeldename: 'mk', kennwort: 'ein-langes-kennwort', bueroname: 'GK3', bundesland: 'Nordrhein-Westfalen' } });
    const id = (await db.query("select id from o_benutzer where anmeldename = 'mk'")).rows[0].id as string;
    assert.equal(await pruefwertUebernehmen(db, id, 'scrypt:32768:8:1$Qw3rTy12abcdEFGH$051894aadd383033bbeee8fa5ac38f0e8208e1a2fa8f0c0a5e235894c82f4747f39f1b24062b8912abfc35c61b5f7d6047d38ff7cc5cd1c902a27335c0c9b999'), false, 'wer schon ein Kennwort hat, behält es');
    await db.query('delete from kern_kennwort');
    assert.equal(await pruefwertUebernehmen(db, id, 'scrypt:1$x$zz'), false, 'nur gültige Prüfwerte');
    assert.equal(await pruefwertUebernehmen(db, id, 'scrypt:32768:8:1$Qw3rTy12abcdEFGH$051894aadd383033bbeee8fa5ac38f0e8208e1a2fa8f0c0a5e235894c82f4747f39f1b24062b8912abfc35c61b5f7d6047d38ff7cc5cd1c902a27335c0c9b999'), true);
    assert.equal((await anm('falsch-falsch')).statusCode, 401);
    assert.equal((await anm('altes-kennwort')).statusCode, 200);
    assert.match((await db.query('select kennwort from kern_kennwort')).rows[0].kennwort, /^scrypt\$/, 'danach im eigenen Format');
    assert.equal((await anm('altes-kennwort')).statusCode, 200);
    await db.query('delete from kern_kennwort');
    await pruefwertUebernehmen(db, id, 'pbkdf2:sha256:600000$Zz9yXx8wVv7u$0efff73c14fb0b0bd49972c259e64d95e9c42950d773be5e244b19e871d45e2d');
    assert.equal((await anm('kurz')).statusCode, 200, 'pbkdf2, auch ein kurzes altes Kennwort');
  } finally { await app.close(); await weg(); }
});

test('Adressen aufräumen: „Nicht ähnlich“ gemerkte Werte bilden keine Gruppe mehr', async () => {
  const w = await import('../src/module/adressen/werte');
  const W = [{ wert: 'Elektro', anzahl: 3 }, { wert: 'Elektroinstallation', anzahl: 1 }, { wert: 'Maler', anzahl: 2 }, { wert: 'maler', anzahl: 1 }];
  assert.equal(w.aehnlicheGruppen(W).length, 2);
  const g = w.aehnlicheGruppen(W, new Set(w.paareDer(['Elektro', 'Elektroinstallation'])));
  assert.deepEqual(g.map((x) => x.map((y) => y.wert)), [['Maler', 'maler']]);
});

test('Versandstelle: Mitteilungen gleich, Erinnerungen einmal am Tag je Adresse gebündelt; Anrede', async () => {
  const v = await import('../src/module/verwaltung/versand');
  const N: { id: string; werte: Record<string, string> }[] = [
    { id: '1', werte: { stand: 'wartet', art: 'mitteilung', an: 'a@x.de', betreff: 'Angebot', text: 'T1' } },
    { id: '2', werte: { stand: 'wartet', art: 'erinnerung', an: 'b@x.de', betreff: 'Frist Mangel 1', text: 'M1' } },
    { id: '3', werte: { stand: 'wartet', art: 'erinnerung', an: 'B@x.de', betreff: 'Frist Mangel 2', text: 'M2' } },
    { id: '4', werte: { stand: 'wartet', art: 'erinnerung', an: 'c@x.de', betreff: 'später', faellig: '2026-12-31' } },
    { id: '5', werte: { stand: 'verschickt', art: 'mitteilung', an: 'd@x.de', betreff: 'alt' } },
  ];
  const frueh = new Date('2026-11-27T05:00:00Z'), spaeter = new Date('2026-11-27T07:30:00Z');   // 06:00 bzw. 08:30 in Berlin
  assert.deepEqual(v.pakete(N, frueh, {}).pakete.map((p) => p.ids), [['1']]);          // vor 07:00: nur die Mitteilung
  const r = v.pakete(N, spaeter, {});
  assert.equal(r.lauf, '2026-11-27');
  assert.deepEqual(r.pakete.map((p) => p.ids), [['1'], ['2', '3']]);
  assert.equal(r.pakete[1]!.betreff, '2 Erinnerungen aus Casalo');
  assert.deepEqual(v.pakete(N, spaeter, { letzter: '2026-11-27' }).pakete.map((p) => p.ids), [['1']]);   // heute schon gebündelt
  assert.equal(v.anredeVon({ anrede: 'Frau', ansprechpartner: 'Erika Muster' }), 'Sehr geehrte Frau Muster,');
  assert.equal(v.anredeVon({ name: 'Muster GmbH' }), 'Sehr geehrte Damen und Herren,');
});

test('Filter „enthält“ sucht im angezeigten Text (Name zur Kennung), Werte bleiben Kennungen', async () => {
  const f = await import('../src/kern/filterbedingung');
  const b = f.enthaeltDazu(f.LEER, 'gewerk', 'dachd');
  const titel = (_a: string, w: string) => ({ g1: 'Dachdecker', g2: 'Maler' } as Record<string, string>)[w] ?? w;
  assert.ok(f.erfuellt(b, () => ['g1'], titel));
  assert.ok(!f.erfuellt(b, () => ['g2'], titel));
  assert.ok(!f.erfuellt(b, () => ['g1']), 'ohne Titel nur die Kennung');
});

test('LV: was zur Summe zählt – Bedarf nur „mit Gesamtpreis“, entfallene nie; derselbe Merktext im Ausdruck', async () => {
  const { zaehltZurSumme, merktext } = await import('../src/kern/lvarten');
  assert.ok(zaehltZurSumme({ art: 'normal' }) && zaehltZurSumme({ art: 'pauschal' }) && zaehltZurSumme({}));
  assert.ok(!zaehltZurSumme({ art: 'bedarf' }) && zaehltZurSumme({ art: 'bedarf', mit_gp: true }));
  assert.ok(!zaehltZurSumme({ art: 'alternativ', mit_gp: true }) && !zaehltZurSumme({ art: 'normal', entfaellt: true }) && !zaehltZurSumme({ art: 'titel' }));
  assert.equal(merktext({ art: 'bedarf', mit_gp: true }), 'Bedarfsposition – mit Gesamtpreis');
  assert.equal(merktext({ art: 'normal', entfaellt: true }), 'Position entfällt');
});

test('Postfächer: Microsoft 365 (Anmeldung, Graph), eigenes Postfach nur für die Inhaber:in, Bündeln je Postfach', async () => {
  const { anmeldeAdresse, tokenHolen, sender, BUERO } = await import('../src/server/postfach');
  const u = new URL(anmeldeAdresse({ mandant: 'gk3.de', id: 'app-1' }, 'https://bp.test/api/postfach/m365/zurueck', 'zustand1'));
  assert.equal(u.host, 'login.microsoftonline.com'); assert.equal(u.searchParams.get('client_id'), 'app-1'); assert.equal(u.searchParams.get('state'), 'zustand1');
  assert.match(String(u.searchParams.get('scope')), /offline_access .*Mail\.Send/);
  const aufrufe: { url: string; body: string }[] = [];
  const falsch: typeof fetch = async (url, o) => {
    aufrufe.push({ url: String(url), body: String(o?.body ?? '') });
    if (String(url).includes('/token')) return new Response(JSON.stringify({ access_token: 'AT', refresh_token: 'RT2' }), { status: 200 });
    return new Response('', { status: 202 });
  };
  assert.equal((await tokenHolen({ mandant: 'm', id: 'a', geheimnis: 'g' }, { grant_type: 'refresh_token', refresh_token: 'RT' }, falsch)).access_token, 'AT');
  await assert.rejects(tokenHolen({ mandant: 'm', id: 'a', geheimnis: 'g' }, {}, async () => new Response(JSON.stringify({ error_description: 'AADSTS70000: abgelaufen' }), { status: 400 })), /abgelaufen/);
  const { db, weg } = await frischeDb();
  try {
    const l = await leute(db);
    await tun(db, SYSTEM, { objekt: 'mailserver', art: 'aendern', objektId: '00000000-0000-4000-8000-0000000e0a11', werte: { art: 'm365', absender: 'buero@gk3.de', absender_name: 'GK3', m365_mandant: 'gk3.de', m365_app: 'app-1' } });
    await geheimnisSetzen(db, 'm365.geheimnis', 'g'); await geheimnisSetzen(db, 'mail.m365', 'RT');
    const s = await sender(db, register, BUERO, falsch);
    await s.senden({ to: 'kunz@firma.de', subject: 'Plan Ä', text: 'Hallo' });
    const graph = aufrufe.find((x) => x.url.endsWith('/v1.0/me/sendMail'))!;
    { const roh = Buffer.from(graph.body, 'base64').toString(); assert.ok(/^To: kunz@firma\.de/m.test(roh) && /^Subject: /m.test(roh) && roh.includes('Hallo') && /From: GK3 <buero@gk3\.de>/.test(roh), roh.slice(0, 300)); }
    assert.equal(await geheimnisLesen(db, 'mail.m365'), 'RT2', 'erneuerte Anmeldung wird gespeichert');
    // eigenes Postfach: nur die Inhaberin schreibt darüber
    const pf = randomUUID();
    await tun(db, SYSTEM, { objekt: 'postfach', art: 'anlegen', objektId: pf, werte: { inhaber: l.mit.id, absender: 'mit@gk3.de' } });
    const n = (wer: Absender) => tun(db, wer, { objekt: 'nachricht', art: 'anlegen', objektId: randomUUID(), werte: { an: 'x@y.de', betreff: 'B', postfach: pf, stand: 'wartet', art: 'mitteilung' } });
    await n(l.mit);
    await assert.rejects(n(l.bau), /Inhaber/);
  } finally { await weg(); }
  const { pakete } = await import('../src/module/verwaltung/versand');
  const w = (an: string, postfach: string) => ({ id: randomUUID(), werte: { an, postfach, art: 'erinnerung', stand: 'wartet', betreff: 'E', text: 't' } });
  const p = pakete([w('a@b.de', ''), w('a@b.de', ''), w('a@b.de', 'pf1')], new Date('2026-11-28T10:00:00Z'), { buendeln: 'sofort' }).pakete;
  assert.deepEqual(p.map((x) => [x.an, x.postfach, x.ids.length]).sort(), [['a@b.de', '', 2], ['a@b.de', 'pf1', 1]]);
});

test('Was ist neu: Einträge gültig (App und Ansicht gibt es), Neues je Person, erstes Mal nur 14 Tage', async () => {
  const { NEUIGKEITEN, neuFuer, neuesteZeit } = await import('../src/kern/neuigkeiten');
  assert.equal(new Set(NEUIGKEITEN.map((n) => n.id)).size, NEUIGKEITEN.length, 'Kennungen eindeutig');
  for (const n of NEUIGKEITEN) {
    assert.match(n.zeit, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, n.id);
    if (n.app) { const m = register.module.find((x) => x.id === n.app); assert.ok(m, `${n.id}: App ${n.app}`); if (n.ansicht) assert.ok(m!.ansichten.some((a) => a.id === n.ansicht), `${n.id}: Ansicht ${n.ansicht}`); }
    else assert.ok(!n.ansicht, n.id);
  }
  const L = [{ id: 'a', zeit: '2026-11-01T10:00', titel: 'a', text: '' }, { id: 'b', zeit: '2026-11-27T10:00', titel: 'b', text: '' }, { id: 'c', zeit: '2026-11-28T09:00', titel: 'c', text: '' }];
  const jetzt = new Date('2026-11-28T12:00:00Z');
  assert.deepEqual(neuFuer(L, '', jetzt).map((n) => n.id), ['b', 'c'], 'erstes Mal: nur die letzten 14 Tage');
  assert.deepEqual(neuFuer(L, '2026-11-27T10:00', jetzt).map((n) => n.id), ['c'], 'danach: was nach dem Gesehenen kam');
  assert.equal(neuesteZeit(L), '2026-11-28T09:00');
});

test('Büronetz: Adressen und CIDR-Bereiche (Handy-Anmeldung)', async () => {
  const { imNetz, netzeLesen } = await import('../src/kern/netz');
  const a = '192.168.131.0/24, 10.0.0.5\n172.16.0.0/12';
  assert.equal(imNetz('192.168.131.77', a), true);
  assert.equal(imNetz('::ffff:192.168.131.1', a), true);
  assert.equal(imNetz('192.168.132.1', a), false);
  assert.equal(imNetz('10.0.0.5', a), true);
  assert.equal(imNetz('10.0.0.6', a), false);
  assert.equal(imNetz('172.31.255.1', a), true);
  assert.equal(imNetz('2001:db8::1', a), false, 'IPv6 gehört nie dazu');
  assert.equal(imNetz('192.168.131.7', ''), false, 'leer: kein Büronetz');
  assert.deepEqual(netzeLesen('192.168.1.0/33 abc 1.2.3.4').fehler, ['192.168.1.0/33', 'abc']);
});


test('Skizze: Striche lesen, als SVG zeichnen und an ihren Anker im Ausdruck setzen', async () => {
  const { strichLesen, skizzenEinsetzen } = await import('../src/kern/skizze');
  assert.equal(strichLesen({ punkte: 'kaputt' }), null);
  assert.equal(strichLesen({ punkte: '[]' }), null);
  const s = strichLesen({ form: 'stift', farbe: 'red;x', punkte: '[[0,0],[5,2],["a",1]]' })!;
  assert.deepEqual(s.punkte, [[0, 0], [5, 2]]);
  assert.equal(s.farbe, '#e0322b', 'unbekannte Farbe wird zur ersten');
  const t = strichLesen({ form: 'text', farbe: '#111111', punkte: '[[1,1]]', text: '<b>' })!;
  const html = '<div data-stelle="kopf">K</div><table><tr data-ziel="lv_position:7"><td>P</td></tr></table>';
  const neu = skizzenEinsetzen(html, [{ anker: 'ziel:lv_position:7', strich: s }, { anker: 'ziel:lv_position:7', strich: t }, { anker: 'ziel:fehlt:1', strich: s }]);
  assert.match(neu, /<tr data-ziel="lv_position:7" data-skizze><svg class="skizze"/);
  assert.equal((neu.match(/<svg/g) ?? []).length, 1, 'je Anker ein SVG, fehlende Anker fallen weg');
  assert.match(neu, /&lt;b&gt;/);
  assert.match(neu, /<div data-stelle="kopf">K<\/div>/);
});

test('Skizze auf PDF-Seiten: Punkte der Anzeige auf die (auch gedrehte) Seite, Formen als Linien', async () => {
  const { aufSeite, strichLinien } = await import('../src/kern/skizze');
  const box = { x: 0, y: 0, breite: 600, hoehe: 400 };
  assert.deepEqual(aufSeite([0, 0], box, 0), [0, 400], 'oben links');
  assert.deepEqual(aufSeite([1000, 0], box, 0), [600, 400]);
  // gedreht um 90°: angezeigt ist die Seite 400 breit; oben links der Anzeige ist unten links der Seite
  assert.deepEqual(aufSeite([0, 0], box, 90), [0, 0]);
  assert.deepEqual(aufSeite([1000, 0], box, 90), [0, 400]);
  assert.deepEqual(aufSeite([0, 0], box, 270), [600, 400]);
  assert.deepEqual(aufSeite([0, 0], box, 180), [600, 0]);
  assert.deepEqual(aufSeite([0, 0], { ...box, x: 10, y: 20 }, 0), [10, 420], 'CropBox mit Versatz');
  const k = strichLinien({ form: 'kreis', farbe: '#111111', punkte: [[0, 0], [10, 20]] }, 1)[0]!;
  assert.equal(k.length, 49); assert.deepEqual(k[0], [10, 10]);
  assert.equal(strichLinien({ form: 'haken', farbe: '#111111', punkte: [[5, 5]] }, 1)[0]!.length, 3);
});

test('Notfallzugang über Umgebungsvariablen: Kennwort neu, Konto entsperrt oder neu angelegt', async () => {
  const { db, weg } = await frischeDb();
  try {
    await ersteinrichtung(db, register, { name: 'Erika', anmeldename: 'erika', kennwort: 'altes-kennwort-123' });
    assert.equal(await notfallzugang(db, register, undefined, undefined), null, 'ohne Variablen passiert nichts');
    assert.match(String(await notfallzugang(db, register, undefined, 'neues-kennwort-123')), /gesetzt/);
    assert.ok(await anmelden(db, 'erika', 'neues-kennwort-123'), 'die einzige Administrator:in mit neuem Kennwort');
    assert.equal(await anmelden(db, 'erika', 'altes-kennwort-123'), null);
    await notfallzugang(db, register, 'Notfall', 'noch-ein-kennwort-1');
    const n = await anmelden(db, 'notfall', 'noch-ein-kennwort-1');
    assert.ok(n?.admin, 'neues Konto als Administrator:in');
    await assert.rejects(notfallzugang(db, register, 'notfall', 'kurz'), 'zu kurzes Kennwort wird abgelehnt');
  } finally { await weg(); }
});
