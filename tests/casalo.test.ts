// Tests der Hausverwaltung: Rechenkern (Verteilen, Wirtschaftsplan, Sollstellung, Hausgeldkonto, Heizkosten, Jahresabrechnung,
// Vermögensbericht, § 35a), Bank (CAMT, MT940, CSV, Vorschläge), SEPA, die Muster-WEG von Anfang bis zur Abrechnung und
// GoBD auf dem Server (fortlaufende Nummer, Festschreiben, Storno).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { register } from '../src/module';
import { verteile, betragAusText, gewichte, eigentuemerAm, cent } from '../src/module/buchhaltung/rechnen';
import { wirtschaftsplan, sollstellung, kontoEinheit, naechsteStufe, verzugszins, type KostenartR } from '../src/module/hausgeld/rechnen';
import { heizkosten, jahresabrechnung, vermoegensbericht, steuer35a, planAus, ansaetzeAusJahr } from '../src/module/abrechnung/rechnen';
import { camtLesen, mt940Lesen, csvUmsaetze, umsaetzeLesen, vorschlagEingang, vorschlagAusgang } from '../src/module/bank/einlesen';
import { lastschriftDatei, pruefen } from '../src/module/hausgeld/sepa';
import { KONTENRAHMEN } from '../src/module/buchhaltung/kontenrahmen';
import { musterWeg } from '../src/server/muster';
import { SYSTEM, schemaAnlegen, verbinden, type Db } from '../src/server/db';
import { befehlAusfuehren } from '../src/server/protokoll';
import { grundausstattung } from '../src/server/grundausstattung';
import { casaloRegelnAnmelden } from '../src/server/casalo';
import { pruefeWerte } from '../src/kern/modell';
import { dokumentErlaubt, portalSicht } from '../src/module/stammdaten/portal';

const BASIS = process.env.TEST_DATABASE_URL ?? 'postgres://postgres@127.0.0.1:5433/postgres';
casaloRegelnAnmelden();

test('Verteilen: nach den größten Resten – kein Cent geht verloren, negativ und leer gehen auch', () => {
  const v = verteile(10000, { a: 1, b: 1, c: 1 });
  assert.deepEqual(Object.values(v).reduce((s, x) => s + x, 0), 10000);
  assert.deepEqual(v, { a: 3334, b: 3333, c: 3333 });
  assert.deepEqual(verteile(-101, { a: 1, b: 1 }), { a: -51, b: -50 });
  assert.deepEqual(verteile(500, { a: 0, b: 0 }), { a: 0, b: 0 });
  for (let n = 0; n < 200; n++) {
    const g = Object.fromEntries(Array.from({ length: 7 }, (_, i) => [String(i), Math.random() * 300]));
    const t = Math.round(Math.random() * 1e7);
    assert.equal(Object.values(verteile(t, g)).reduce((s, x) => s + x, 0), t);
  }
  assert.equal(betragAusText('1.234,56 €'), 1234.56);
  assert.equal(betragAusText('-12,5'), -12.5);
  assert.equal(betragAusText('1234.5'), 1234.5);
  assert.equal(betragAusText('x'), null);
});

const E = [{ id: 'a', mea: 300, flaeche: 60 }, { id: 'b', mea: 700, flaeche: 140 }];
const KA: KostenartR[] = [{ id: 'k1', name: 'Versicherung', schluessel: 'mea' }, { id: 'k2', name: 'Wasser', schluessel: 'verbrauch' }, { id: 'k3', name: 'Zinsen', schluessel: 'mea', gruppe: 'einnahme' }];

test('Wirtschaftsplan: Schlüssel, Ersatzschlüssel ohne Vorjahr, Einnahmen mindern, Monat aufgerundet, Sollstellung je Eigentümer:in', () => {
  const p = wirtschaftsplan(E, KA, { k1: 100000, k2: 50000, k3: 1000 }, 120000);
  assert.equal(p.einheiten.a!.anteile.k1, 30000);
  assert.equal(p.einheiten.a!.anteile.k2, 15000, 'ohne Vorjahreswerte nach Fläche');
  assert.equal(p.einheiten.a!.anteile.k3, -300, 'Einnahmen mindern');
  assert.equal(p.einheiten.a!.anteile.ruecklage, 36000);
  assert.equal(p.einheiten.a!.jahr, 30000 + 15000 - 300 + 36000);
  assert.equal(p.einheiten.a!.monat, Math.ceil(p.einheiten.a!.jahr / 12));
  assert.match(p.hinweise.join(), /Wasser: keine Vorjahreswerte/);
  const mitVj = wirtschaftsplan(E, KA, { k2: 50000 }, 0, { k2: { a: 1, b: 1 } });
  assert.equal(mitVj.einheiten.a!.anteile.k2, 25000);
  // Sollstellung: Eigentümerwechsel zum 1.7. – Juni an die Alte, Juli an den Neuen; nichts doppelt
  const eig = [{ id: 'e1', werte: { einheit: 'a', von: '2000-01-01', bis: '2026-06-30' } }, { id: 'e2', werte: { einheit: 'a', von: '2026-07-01' } }, { id: 'e3', werte: { einheit: 'b', von: '2000-01-01' } }];
  const s = sollstellung(2026, p, eig, new Set(), 3, 1);
  assert.equal(s.neu.length, 24);
  assert.equal(s.neu.find((f) => f.einheit === 'a' && f.zeitraum === '06/2026')!.eigentum, 'e1');
  assert.equal(s.neu.find((f) => f.einheit === 'a' && f.zeitraum === '07/2026')!.eigentum, 'e2');
  assert.equal(sollstellung(2026, p, eig, new Set(s.neu.map((f) => f.kennung))).neu.length, 0);
  assert.equal(sollstellung(2026, p, eig.slice(2), new Set()).ohneEigentuemer[0], 'a');
});

test('Hausgeldkonto: älteste Posten zuerst getilgt, Gutschrift zählt wie Zahlung, Mahnstufen, Verzugszins', () => {
  const f = (id: string, faellig: string, betrag: number) => ({ id, werte: { faellig, betrag, zeitraum: id } });
  const k = kontoEinheit([f('jan', '2026-01-03', 200), f('feb', '2026-02-03', 200), f('mar', '2026-03-03', 200), f('gut', '2026-03-10', -50)],
    [{ werte: { datum: '2026-01-05', betrag: 300 } }]);
  assert.equal(k.saldo, 60000 - 5000 - 30000, 'Soll 600 − Gutschrift 50 − gezahlt 300');
  assert.deepEqual(k.offenePosten.map((p) => [p.id, p.offen]), [['feb', 5000], ['mar', 20000]]);
  assert.equal(kontoEinheit([f('jan', '2026-01-03', 200)], [], '2025-12-31').saldo, 0, 'vor der Fälligkeit nichts offen');
  assert.equal(naechsteStufe(undefined, '2026-05-01'), 1);
  assert.equal(naechsteStufe({ stufe: 1, frist: '2026-04-30' }, '2026-05-01'), 2);
  assert.equal(naechsteStufe({ stufe: 1, frist: '2026-05-10' }, '2026-05-01'), null, 'Frist läuft noch');
  assert.equal(naechsteStufe({ stufe: 3, frist: '2026-01-01' }, '2026-05-01'), null);
  assert.equal(verzugszins(100000, '2026-01-01', '2027-01-01', 1.27), 6270);
});

test('Heizkosten: HeizkostenV 30–50 % Grundkosten, ohne Verbrauch nach Fläche, Messdienst mit Abweichung', () => {
  const h = heizkosten(100000, 'selbst', E, 30, {}, { a: 10, b: 30 });
  assert.equal(h.anteile.a! + h.anteile.b!, 100000);
  assert.equal(h.anteile.a, 9000 + 17500);
  assert.match(heizkosten(1000, 'selbst', E, 70, {}, { a: 1 }).hinweise.join(), /30–50 %/);
  assert.match(heizkosten(1000, 'selbst', E, 30, {}, {}).hinweise.join(), /nach Wohnfläche/);
  const m = heizkosten(100000, 'messdienst', E, 30, { a: 40000, b: 59000 }, {});
  assert.deepEqual(m.anteile, { a: 40000, b: 59000 });
  assert.match(m.hinweise.join(), /Messdienst verteilt/);
  assert.deepEqual(gewichte('einheiten', E), { a: 1, b: 1 });
});

const CAMT = `<?xml version="1.0" encoding="UTF-8"?><Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.053.001.02"><BkToCstmrStmt><Stmt><Acct><Id><IBAN>DE83360501050001234567</IBAN></Id></Acct>
<Ntry><Amt Ccy="EUR">312.50</Amt><CdtDbtInd>CRDT</CdtDbtInd><Sts>BOOK</Sts><BookgDt><Dt>2027-01-04</Dt></BookgDt><NtryDtls><TxDtls><RltdPties><Dbtr><Nm>Clara Probe</Nm></Dbtr><DbtrAcct><Id><IBAN>DE89 3704 0044 0532 0130 00</IBAN></Id></DbtrAcct></RltdPties><RmtInf><Ustrd>Hausgeld W03 Januar</Ustrd></RmtInf></TxDtls></NtryDtls></Ntry>
<Ntry><Amt Ccy="EUR">215.40</Amt><CdtDbtInd>DBIT</CdtDbtInd><Sts>BOOK</Sts><BookgDt><Dt>2027-01-15</Dt></BookgDt><NtryDtls><TxDtls><RltdPties><Cdtr><Nm>Stadtwerke Essen</Nm></Cdtr></RltdPties><RmtInf><Ustrd>Abschlag Wasser</Ustrd></RmtInf></TxDtls></NtryDtls></Ntry>
<Ntry><Amt Ccy="EUR">99.00</Amt><CdtDbtInd>DBIT</CdtDbtInd><Sts>PDNG</Sts><BookgDt><Dt>2027-01-16</Dt></BookgDt></Ntry></Stmt></BkToCstmrStmt></Document>`;

test('Bank: CAMT.053, MT940 und CSV einlesen – vorgemerkte bleiben draußen, gleicher Umsatz gleiche Kennung', () => {
  const c = camtLesen(CAMT);
  assert.equal(c.length, 2);
  assert.deepEqual([c[0]!.betrag, c[0]!.name, c[0]!.iban, c[0]!.eigeneIban], [312.5, 'Clara Probe', 'DE89370400440532013000', 'DE83360501050001234567']);
  assert.equal(c[1]!.betrag, -215.4);
  assert.equal(camtLesen(CAMT)[0]!.ref, c[0]!.ref);
  assert.equal(umsaetzeLesen(CAMT).length, 2);
  const mt = mt940Lesen(':20:STARTUMS\n:25:DE83360501050001234567\n:28C:1/1\n:60F:C270101EUR1000,00\n:61:2701040104CR312,50NTRFNONREF\n:86:166?00GUTSCHRIFT?20Hausgeld W03?21Januar?32Clara Probe?31DE89370400440532013000\n:61:2701150115DR215,40NTRFNONREF\n:86:105?00LASTSCHRIFT?20Abschlag Wasser?32Stadtwerke Essen\n:62F:C270131EUR1097,10\n-');
  assert.deepEqual(mt.map((u) => [u.datum, u.betrag, u.name]), [['2027-01-04', 312.5, 'Clara Probe'], ['2027-01-15', -215.4, 'Stadtwerke Essen']]);
  assert.equal(mt[0]!.zweck, 'Hausgeld W03Januar'.replace('W03Januar', 'W03Januar'));
  const csv = csvUmsaetze('Umsätze Girokonto;;\nKontonummer;123;\n\nBuchungstag;Valutadatum;Beguenstigter/Zahlungspflichtiger;Kontonummer/IBAN;Verwendungszweck;Betrag\n04.01.27;04.01.27;Clara Probe;DE89370400440532013000;Hausgeld W03;312,50\n15.01.2027;15.01.2027;Stadtwerke Essen;;Abschlag Wasser;-215,40\n');
  assert.deepEqual(csv.map((u) => [u.datum, u.betrag]), [['2027-01-04', 312.5], ['2027-01-15', -215.4]]);
  assert.throws(() => csvUmsaetze('a;b\n1;2'), /Datum und Betrag/);
});

test('Bank: Vorschläge – IBAN + Betrag sicher, Wohnungsnummer im Zweck, Ausgang nach Stichwort oder wie früher', () => {
  const [ein, aus] = camtLesen(CAMT);
  const kand = [{ einheit: 'w3', nr: 'W03', namen: ['Clara Probe'], ibans: ['DE89370400440532013000'], monat: 312.5 }, { einheit: 'w5', nr: 'W05', namen: ['Frank Gross'], ibans: [], monat: 500 }];
  const v = vorschlagEingang(ein!, kand)!;
  assert.deepEqual([v.einheit, v.sicherheit], ['w3', 'sicher']);
  assert.ok(v.gruende.includes('IBAN der Eigentümer:in') && v.gruende.includes('Betrag = Hausgeld'));
  const nurNr = vorschlagEingang({ ...ein!, iban: '', name: 'Unbekannt', zweck: 'Wohngeld Whg 5', betrag: 10 }, kand)!;
  assert.equal(nurNr.einheit, 'w5');
  const ka = [{ id: 'wasser', name: 'Wasserversorgung', stichworte: 'stadtwerke wasser, wasser' }, { id: 'strom', name: 'Allgemeinstrom', stichworte: 'strom' }];
  assert.equal(vorschlagAusgang(aus!, ka, {})!.kostenart, 'wasser');
  assert.deepEqual([vorschlagAusgang(aus!, ka, { 'stadtwerke essen': 'strom' })!.kostenart, vorschlagAusgang(aus!, ka, { 'stadtwerke essen': 'strom' })!.sicherheit], ['strom', 'sicher']);
});

test('SEPA-Lastschrift: Prüfung und pain.008 mit Summe', () => {
  const g = { name: 'WEG Lindenallee 7', iban: 'DE83360501050001234567', glaeubigerId: 'DE98ZZZ09999999999' };
  const e = [{ endToEnd: 'W01-2027-01-03', betrag: 312.5, mandat: 'M-W01', mandatDatum: '2020-01-01', name: 'Anna Müller', iban: 'DE02120300000000202051', zweck: 'Hausgeld 01/2027' }];
  assert.deepEqual(pruefen(g, e), []);
  assert.ok(pruefen({ ...g, glaeubigerId: 'x' }, e).some((f) => /Gläubiger/.test(f)));
  const x = lastschriftDatei(g, e, '2027-01-05', 'Hausgeld Januar');
  assert.match(x, /<CtrlSum>312.50<\/CtrlSum>/);
  assert.match(x, /Anna Mueller/);
});

/** Muster-WEG im Speicher anlegen – so, wie der Einrichtungsassistent es tut (Werte geprüft wie auf dem Server). */
async function musterImSpeicher(jetzt: Date) {
  const daten = new Map<string, { id: string; werte: Record<string, unknown> }[]>();
  const anlegen = async (objekt: string, roh: Record<string, unknown>, id: string = randomUUID()) => {
    const werte = pruefeWerte(register.modell(objekt)!, roh, true) as Record<string, unknown>;
    daten.set(objekt, [...(daten.get(objekt) ?? []), { id, werte }]);
  };
  const projekt = await musterWeg(anlegen, randomUUID(), jetzt);
  return { projekt, hole: (o: string) => (daten.get(o) ?? []).filter((z) => o === 'kontakt' || (o === 'projekt' ? z.id === projekt : z.werte.projekt === projekt)) };
}

test('Muster-WEG: Wirtschaftsplan → Sollstellung → Zahlungen → Jahresabrechnung, Vermögensbericht und § 35a gehen auf', async () => {
  const { hole } = await musterImSpeicher(new Date('2027-03-01'));
  assert.equal(hole('kostenart').length, KONTENRAHMEN.length);
  const plan = planAus(2026, hole);
  assert.equal(plan.plan?.werte.stand, 'beschlossen');
  const vorschuss = Object.values(plan.ergebnis.einheiten).reduce((s, d) => s + d.monat * 12, 0);
  assert.equal(hole('forderung').reduce((s, f) => s + cent(f.werte.betrag), 0), vorschuss, 'Sollstellung = Einzelpläne');
  // Eigentümerwechsel W04 zum 1.7.: Juni an Dieter Alt, Juli an Emine Neu
  const w04 = hole('einheit').find((e) => e.werte.nr === 'W04')!.id;
  const juni = hole('forderung').find((f) => f.werte.einheit === w04 && f.werte.zeitraum === '06/2026')!;
  const juli = hole('forderung').find((f) => f.werte.einheit === w04 && f.werte.zeitraum === '07/2026')!;
  assert.notEqual(juni.werte.eigentum, juli.werte.eigentum);
  assert.equal(eigentuemerAm(hole('eigentum'), w04, '2026-12-31').length, 1);

  const a = jahresabrechnung(2026, hole, hole('projekt')[0]!.werte);
  for (const p of a.pruefungen.slice(0, 4)) assert.ok(p.ok, p.text);
  assert.deepEqual(a.hinweise, [], 'Heizkosten laut Messdienst = gebucht, Wasser nach Zählern');
  const summeEinzel = Object.values(a.einheiten).reduce((s, d) => s + d.summeKosten, 0);
  assert.equal(summeEinzel, a.summeKosten);
  assert.equal(a.ruecklageSoll, 600000);
  assert.equal(a.entnahmen.length, 2, 'Dachrinnen und Zinsen vom Rücklagenkonto sind Entnahmen, nicht verteilt');
  // Spitze = Kosten + Rücklage − Vorschuss-Soll, je Einheit; W02 hat zwei Monate nicht gezahlt
  const w02 = hole('einheit').find((e) => e.werte.nr === 'W02')!.id;
  assert.equal(a.einheiten[w02]!.rueckstand, 2 * plan.ergebnis.einheiten[w02]!.monat);
  for (const d of Object.values(a.einheiten)) assert.equal(d.spitze, d.summeKosten + d.ruecklage - d.vorschuss);
  // Heizkosten: W05 trägt laut Messdienst 3.600 €
  const heiz = a.zeilen.find((z) => z.kostenart.schluessel === 'heizung')!;
  assert.equal(heiz.anteile[hole('einheit').find((e) => e.werte.nr === 'W05')!.id], 360000);

  const v = vermoegensbericht(2026, hole);
  const hk = v.konten.find((k) => k.art === 'hausgeld')!, rk = v.konten.find((k) => k.art === 'ruecklage')!;
  assert.equal(rk.ende, 4200000 + 600000 + 3150 - 420000, 'Rücklage: Anfang + Zuführung + Zinsen − Dachrinnen');
  const buchHk = hole('buchung').filter((b) => b.werte.bankkonto === hk.id).reduce((s, b) => s + cent(b.werte.betrag), 0);
  assert.equal(hk.ende, 820000 + buchHk);
  assert.equal(v.forderungen, 2 * plan.ergebnis.einheiten[w02]!.monat);

  const s = steuer35a(2026, hole);
  assert.ok(s.posten.some((p) => p.art === 'handwerker' && p.arbeit === 82000 + 240000), 'Haustür und Dachrinnen (aus der Rücklage): Arbeitskosten laut Rechnung');
  const summe = Object.values(s.je).reduce((x, d) => x + d.dienstleistung + d.handwerker, 0);
  assert.equal(summe, s.posten.reduce((x, p) => x + p.arbeit, 0), 'alles verteilt');
  assert.ok(s.posten.some((p) => p.art === 'dienstleistung' && p.name === 'Hausmeister' && p.arbeit === 300000));
  assert.ok(ansaetzeAusJahr(2026, hole)[hole('kostenart').find((k) => k.werte.nr === '4110')!.id] === 3000);
});

async function frischeDb(): Promise<{ db: Db; weg: () => Promise<void> }> {
  const name = 'cs_test_' + randomUUID().replace(/-/g, '');
  const a = new pg.Client({ connectionString: BASIS }); await a.connect(); await a.query(`create database ${name}`); await a.end();
  const url = new URL(BASIS); url.pathname = '/' + name;
  const db = verbinden(url.toString());
  await schemaAnlegen(db, register); await grundausstattung(db, register);
  return { db, weg: async () => { await db.end(); const b = new pg.Client({ connectionString: BASIS }); await b.connect(); await b.query(`drop database ${name} with (force)`); await b.end(); } };
}

test('GoBD auf dem Server: fortlaufende Nummer je Jahr, festgeschrieben weder ändern noch löschen, Storno geht', async () => {
  const { db, weg } = await frischeDb();
  try {
    const tun = (objekt: string, art: 'anlegen' | 'aendern' | 'loeschen', objektId: string, werte?: Record<string, unknown>) =>
      befehlAusfuehren(db, register, SYSTEM, { id: randomUUID(), objekt, art, objektId, werte: werte as never, gesehen: Number.MAX_SAFE_INTEGER });
    const projekt = randomUUID(), konto = randomUUID();
    await tun('projekt', 'anlegen', projekt, { name: 'WEG Test' });
    await tun('bankkonto', 'anlegen', konto, { projekt, name: 'Hausgeld', art: 'hausgeld' });
    const b1 = randomUUID(), b2 = randomUUID(), b3 = randomUUID();
    const p1 = await tun('buchung', 'anlegen', b1, { projekt, bankkonto: konto, datum: '2026-03-01', art: 'kosten', betrag: -100, text: 'Strom' });
    const p2 = await tun('buchung', 'anlegen', b2, { projekt, bankkonto: konto, datum: '2026-03-02', art: 'kosten', betrag: -50, text: 'Wasser' });
    const p3 = await tun('buchung', 'anlegen', b3, { projekt, bankkonto: konto, datum: '2027-01-02', art: 'kosten', betrag: -10, text: 'Neu' });
    assert.deepEqual([p1.werte!.nr, p2.werte!.nr, p3.werte!.nr], ['2026-00001', '2026-00002', '2027-00001']);
    await assert.rejects(tun('buchung', 'aendern', b2, { nr: '2026-00099' }), /Buchungsnummer/);
    await tun('buchung', 'aendern', b1, { text: 'Allgemeinstrom' });
    await tun('buchung', 'aendern', b1, { festgeschrieben: true });
    await assert.rejects(tun('buchung', 'aendern', b1, { betrag: -99 }), /stornieren/);
    await assert.rejects(tun('buchung', 'aendern', b1, { festgeschrieben: false }), /stornieren/);
    await assert.rejects(tun('buchung', 'loeschen', b1), /nicht löschen/);
    const s = await tun('buchung', 'anlegen', randomUUID(), { projekt, bankkonto: konto, datum: '2026-03-05', art: 'kosten', betrag: 100, text: 'Storno', storno_zu: b1, festgeschrieben: true });
    assert.equal(s.werte!.nr, '2026-00003');
    await tun('buchung', 'loeschen', b2);
    const p4 = await tun('buchung', 'anlegen', randomUUID(), { projekt, bankkonto: konto, datum: '2026-04-01', art: 'kosten', betrag: -1, text: 'nach Löschen' });
    assert.equal(p4.werte!.nr, '2026-00004', 'gelöschte Nummern werden nicht wieder vergeben');
  } finally { await weg(); }
});

// ---------------- Versammlung, Telefon ----------------
import { stimmrechte, angenommen, fristGewahrt, umlaufAuszaehlen } from '../src/module/versammlung/rechnen';
import { nummerNormal, istBuerozeit, naechsterRueckruf, rueckfrageStimmt, regelWaehlen } from '../src/module/telefon/logik';
import { baueServer } from '../src/server/server';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

test('Versammlung: Stimmrecht nach Kopf, MEA oder Einheit, Mehrheiten, Einberufungsfrist, Umlauf', () => {
  const einheiten = [{ id: 'w1', werte: { mea: 300 } }, { id: 'w2', werte: { mea: 200 } }, { id: 'sp', werte: { mea: 50 } }, { id: 'w3', werte: { mea: 450 } }];
  const eig = [{ id: 'a', werte: { einheit: 'w1', kontakt: 'anna', von: '2000-01-01' } }, { id: 'b', werte: { einheit: 'sp', kontakt: 'anna', von: '2000-01-01' } },
    { id: 'c', werte: { einheit: 'w2', kontakt: 'ben', von: '2000-01-01', bis: '2026-06-30' } }, { id: 'd', werte: { einheit: 'w2', kontakt: 'cem', von: '2026-07-01' } },
    { id: 'e', werte: { einheit: 'w3', kontakt: 'dora', von: '2000-01-01' } }];
  const kopf = stimmrechte('kopf', einheiten, eig, '2026-09-01');
  assert.deepEqual(kopf.map((r) => [r.schluessel, r.gewicht, r.mea]).sort(), [['anna', 1, 350], ['cem', 1, 200], ['dora', 1, 450]], 'Anna mit zwei Einheiten eine Stimme; Ben schon ausgeschieden');
  assert.equal(stimmrechte('mea', einheiten, eig, '2026-09-01').reduce((s, r) => s + r.gewicht, 0), 1000);
  assert.equal(stimmrechte('objekt', einheiten, eig, '2026-09-01').length, 4);
  assert.equal(angenommen('einfach', { ja: 2, nein: 1, enthaltung: 5 }), true, 'Enthaltungen zählen nicht');
  assert.equal(angenommen('einfach', { ja: 1, nein: 1, enthaltung: 0 }), false, 'Stimmengleichheit = abgelehnt');
  assert.equal(angenommen('qualifiziert', { ja: 3, nein: 1, enthaltung: 0, jaMea: 600, gesamtMea: 1000 }), true);
  assert.equal(angenommen('qualifiziert', { ja: 3, nein: 1, enthaltung: 0, jaMea: 500, gesamtMea: 1000 }), false, 'genau die Hälfte der MEA reicht nicht');
  assert.equal(angenommen('qualifiziert', { ja: 2, nein: 1, enthaltung: 0, jaMea: 900, gesamtMea: 1000 }), false, 'genau ⅔ reicht nicht');
  assert.equal(angenommen('keine', { ja: 0, nein: 0, enthaltung: 0 }), null);
  assert.equal(fristGewahrt('2026-04-26', '2026-05-20'), true);
  assert.equal(fristGewahrt('2026-05-01', '2026-05-20'), false);
  const u = umlaufAuszaehlen(kopf, [{ schluessel: 'anna', stimme: 'ja' }, { schluessel: 'cem', stimme: 'ja' }, { schluessel: 'dora', stimme: 'nein' }, { schluessel: 'dora', stimme: 'ja' }]);
  assert.deepEqual([u.ja, u.nein, u.alle], [3, 0, 3], 'je Stimmrecht zählt die letzte Stimme');
  assert.equal(angenommen('allstimmig', u), true);
  assert.equal(angenommen('allstimmig', umlaufAuszaehlen(kopf, [{ schluessel: 'anna', stimme: 'ja' }, { schluessel: 'cem', stimme: 'ja' }])), false, 'eine fehlende Stimme verhindert den Umlaufbeschluss');
});

test('Telefon: Rufnummern, Bürozeit, Rückruf-Frist, Rückfrage, Notfallregel', () => {
  assert.equal(nummerNormal('+49 201 111-222'), '0201111222');
  assert.equal(nummerNormal('0049 (0)201 111222'), '0201111222');
  assert.equal(nummerNormal('+43 1 234567'), '00431234567');
  const buero = 'Mo-Do 08:00-17:00; Fr 08:00-13:00';
  assert.equal(istBuerozeit(buero, new Date(2026, 10, 30, 9, 0)), true, 'Montag 9 Uhr');
  assert.equal(istBuerozeit(buero, new Date(2026, 11, 4, 14, 0)), false, 'Freitag 14 Uhr');
  assert.equal(istBuerozeit(buero, new Date(2026, 11, 5, 10, 0)), false, 'Samstag');
  const r = naechsterRueckruf(buero, new Date(2026, 11, 4, 20, 0));   // Freitagabend → Montag 12 Uhr
  assert.deepEqual([r.getDay(), r.getHours()], [1, 12]);
  assert.equal(rueckfrageStimmt('Wohnung 3', '45127', [{ nr: 'W01', plz: '45127' }, { nr: 'W03', plz: '45127' }]), 1);
  assert.equal(rueckfrageStimmt('3', '45128', [{ nr: 'W03', plz: '45127' }]), -1);
  const regeln = [{ werte: { notfallart: 'wasser', gemeinschaft: null, aktion: 'ansagen' } }, { werte: { notfallart: 'wasser', gemeinschaft: 'g1', aktion: 'weiterleiten' } }, { werte: { notfallart: 'sonstiges', gemeinschaft: null, aktion: 'aufnehmen' } }];
  assert.equal(regelWaehlen(regeln, 'g1', 'wasser')!.werte.aktion, 'weiterleiten');
  assert.equal(regelWaehlen(regeln, 'g2', 'wasser')!.werte.aktion, 'ansagen');
  assert.equal(regelWaehlen(regeln, 'g2', 'sturm')!.werte.aktion, 'aufnehmen');
});

test('Server: Beschluss-Sammlung nummeriert und bleibt; KI-Telefon erkennt, prüft, gibt Auskunft und legt Vorgänge an', async () => {
  const { db, weg } = await frischeDb();
  process.env.DATEN_PFAD = mkdtempSync(path.join(tmpdir(), 'casalo-'));
  const app = await baueServer({ db, register, version: 'v-test', umgebung: 'test' });
  try {
    const ein = await app.inject({ method: 'POST', url: '/api/einrichtung', payload: { name: 'Matthias', anmeldename: 'mk', kennwort: 'ein-langes-kennwort', bueroname: 'Knauff Hausverwaltung', bundesland: 'Nordrhein-Westfalen', musterprojekt: true } });
    assert.equal(ein.statusCode, 200, ein.body);
    const cookie = String(ein.headers['set-cookie']).split(';')[0]!;
    const s = (await app.inject({ method: 'GET', url: '/api/schnappschuss', headers: { cookie } })).json();
    const projekt = s.objekte.projekt[0].id;
    assert.deepEqual(s.objekte.beschluss.map((b: any) => b.werte.nr).sort(), [1, 2]);
    assert.equal(s.objekte.wartung.length, 3);
    // Ergebnis eines Befehls: '' = ausgeführt, sonst der Grund der Ablehnung
    const befehl = async (art: string, objektId: string, werte?: Record<string, unknown>, objekt = 'beschluss') => {
      const r = await app.inject({ method: 'POST', url: '/api/befehle', headers: { cookie }, payload: { befehle: [{ id: randomUUID(), objekt, art, objektId, werte, gesehen: Number.MAX_SAFE_INTEGER }] } });
      return String(r.json().ergebnis[0].fehler ?? '');
    };
    // Wartung: mit E-Mail-Adresse der Objektbetreuung erinnert Casalo zwei Wochen vor der Fälligkeit (zentrale Versandstelle)
    const ich = s.objekte.benutzer.find((x: any) => x.werte.anmeldename === 'mk');
    assert.equal(await befehl('aendern', ich.id, { email: 'mk@example.org' }, 'benutzer'), '');
    const rwm = s.objekte.wartung.find((w: any) => w.werte.titel === 'Rauchwarnmelder prüfen');
    assert.equal(await befehl('aendern', rwm.id, { naechste: '2030-03-10' }, 'wartung'), '');
    const n = (await app.inject({ method: 'GET', url: '/api/schnappschuss', headers: { cookie } })).json().objekte.nachricht
      .filter((x: any) => String(x.werte.betreff).startsWith('Pflichtprüfung fällig: Rauchwarnmelder') && x.werte.stand === 'wartet');
    assert.deepEqual(n.map((x: any) => [x.werte.an, x.werte.faellig]), [['mk@example.org', '2030-02-24']]);
    const b1 = s.objekte.beschluss[0].id;
    assert.match(await befehl('aendern', b1, { wortlaut: 'anders' }), /Vermerk/);
    assert.equal(await befehl('aendern', b1, { vermerk: 'angefochten am 01.12.' }), '');
    assert.match(await befehl('loeschen', b1), /gelöscht|Recht/);

    // Telefon: ohne Schlüssel nichts; Schlüssel liegt als Datei im Daten-Volume
    assert.equal((await app.inject({ method: 'GET', url: '/api/telefon/konfig' })).statusCode, 401);
    const token = readFileSync(path.join(process.env.DATEN_PFAD!, 'telefon.token'), 'utf8');
    const t = { 'x-casalo-token': token };
    const k = (await app.inject({ method: 'GET', url: '/api/telefon/konfig', headers: t })).json();
    assert.equal(k.vollstaendig, false);
    assert.equal(k.tel_fritzbox_host, 'fritz.box');
    const start = (await app.inject({ method: 'POST', url: '/api/telefon/anruf', headers: t, payload: { nummer: '+49 201 111222' } })).json();
    assert.equal(start.identifiziert, 'nummer', 'Clara Probe an der Nummer erkannt');
    const aid = start.anruf_id;
    let kx = (await app.inject({ method: 'GET', url: `/api/telefon/anruf/${aid}/kontext`, headers: t })).json();
    assert.equal(kx.anrufer.nachname, 'Probe');
    assert.equal(kx.persoenlich, undefined, 'ohne Rückfrage nichts Persönliches');
    assert.equal((await app.inject({ method: 'POST', url: `/api/telefon/anruf/${aid}/pruefen`, headers: t, payload: { einheit: 'Wohnung 4', plz: '45127' } })).json().ergebnis, 'falsch');
    assert.equal((await app.inject({ method: 'POST', url: `/api/telefon/anruf/${aid}/pruefen`, headers: t, payload: { einheit: 'Wohnung 3', plz: '45127' } })).json().ergebnis, 'eindeutig');
    kx = (await app.inject({ method: 'GET', url: `/api/telefon/anruf/${aid}/kontext`, headers: t })).json();
    assert.match(kx.persoenlich.hausgeld_monat, /€$/);
    assert.ok(kx.gemeinschaften[0].naechste_versammlung, 'nächste Versammlung bekannt');
    const v = (await app.inject({ method: 'POST', url: `/api/telefon/anruf/${aid}/vorgang`, headers: t, payload: { titel: 'Wasser im Keller', text: 'Rohrbruch im Keller', notfallart: 'wasser' } })).json();
    assert.ok(v.vorgang_id);
    assert.ok(['aufnehmen', 'weiterleiten'].includes(v.notfall.aktion));
    if (v.notfall.aktion === 'weiterleiten') assert.equal(v.notfall.nummer, '0171 2345678', 'Notdienst des Dienstleisters');
    await app.inject({ method: 'POST', url: `/api/telefon/anruf/${aid}/ende`, headers: t, payload: { dauer_s: 95, verlauf: [{ wer: 'ki', text: 'Guten Tag' }, { wer: 'anrufer', text: 'Wasser im Keller' }] } });
    const s2 = (await app.inject({ method: 'GET', url: '/api/schnappschuss', headers: { cookie } })).json();
    const a = s2.objekte.anruf.find((x: any) => x.id === aid).werte;
    assert.deepEqual([a.erkannt, a.stand, a.dauer, a.fehlversuche], ['eindeutig', 'vorgang', 95, 1]);
    assert.match(a.verlauf, /^KI: Guten Tag\nAnrufer:in: Wasser im Keller$/);
    const vg = s2.objekte.vorgang.find((x: any) => x.id === v.vorgang_id).werte;
    assert.deepEqual([vg.projekt, vg.art, vg.quelle, vg.dringend], [projekt, 'notfall', 'ki_telefon', true]);
    // Einrichten: Schlüssel setzen geht nur mit Recht, Wert landet verschlüsselt – nie im Schnappschuss
    assert.equal((await app.inject({ method: 'POST', url: '/api/telefon/geheimnis', headers: { cookie }, payload: { welches: 'deepgram', wert: 'dg-geheim' } })).statusCode, 200);
    assert.equal((await app.inject({ method: 'GET', url: '/api/telefon/konfig', headers: t })).json().tel_deepgram_key, 'dg-geheim');
    assert.ok(!JSON.stringify(s2).includes('dg-geheim'));
  } finally { await app.close(); await weg(); }
});

// ---------------- Mietverwaltung, DATEV ----------------
import { mietzeit, mietmonate, mietkonto, betriebskosten } from '../src/module/miete/rechnen';
import { datevBuchungsstapel, datevBytes, datevPruefen } from '../src/module/buchhaltung/datev';

test('Miete: Mietzeit, Mietkonto, Betriebskostenabrechnung der Muster-WEG nach Mietzeit', async () => {
  assert.deepEqual(mietzeit({ beginn: '2026-03-01' }, 2026), { von: '2026-03-01', bis: '2026-12-31', tage: 306, anteil: 306 / 365 });
  assert.equal(mietzeit({ beginn: '2020-01-01', ende: '2025-06-30' }, 2026).tage, 0);
  assert.deepEqual(mietmonate({ beginn: '2026-11-15' }, '2026-01-01', '2027-01-31'), ['2026-11', '2026-12', '2027-01']);
  const v = { id: 'v', werte: { beginn: '2026-01-01', kaltmiete: 500, nk_vz: 100, hk_vz: 50 } };
  const k = mietkonto(v, [{ id: 'b', werte: { art: 'miete', mietvertrag: 'v', datum: '2026-01-03', betrag: 650 } }, { id: 'c', werte: { art: 'miete', mietvertrag: 'x', datum: '2026-02-03', betrag: 650 } }], '2026-02-10');
  assert.deepEqual([k.monate, k.soll, k.gezahlt, k.saldo], [2, 130000, 65000, 65000]);
  const { hole } = await musterImSpeicher(new Date('2027-03-01'));
  const vertrag = hole('mietvertrag')[0]!;
  const nk = betriebskosten(2026, hole, vertrag, hole('projekt')[0]!.werte);
  assert.ok(nk.zeilen.length > 5, 'umlegbare Kostenarten der W05');
  assert.ok(!nk.zeilen.some((z) => z.name === 'Verwaltervergütung' || z.name.startsWith('Instandhaltung')), 'Verwaltung und Instandhaltung sind nicht umlegbar');
  for (const z of nk.zeilen) assert.equal(z.anteil, Math.round(z.einheit * 306 / 365));
  assert.equal(nk.vorauszahlung, 10 * 34000);
  assert.equal(nk.ergebnis, nk.kosten - nk.vorauszahlung);
  assert.equal(nk.frist, '2027-12-31');
});

test('DATEV: Buchungsstapel EXTF 700 mit Bank als Konto und Sachkonto als Gegenkonto, Windows-1252', async () => {
  const { hole } = await musterImSpeicher(new Date('2027-03-01'));
  const g = { ...hole('projekt')[0]!.werte, datev_berater: '1234567', datev_mandant: '10001' };
  assert.deepEqual(datevPruefen(g, hole), []);
  const d = datevBuchungsstapel(2026, g, hole, new Date(2027, 0, 5, 10, 0, 0));
  const z = d.text.split('\r\n');
  assert.match(z[0]!, /^"EXTF";700;21;"Buchungsstapel";13;20270105100000000;;"CA";"";"";1234567;10001;20260101;4;20260101;20261231;/);
  assert.equal(z[1], DATEV_KOPF);
  const strom = z.find((x) => x.includes('"Allgemeinstrom"'))!;
  assert.match(strom, /^588,30;"H";"EUR";;;;1200;4080;;\d{4};/);
  const hausgeld = z.find((x) => x.includes('"Hausgeld 01/2026 W01"'))!;
  assert.match(hausgeld, /;"S";"EUR";;;;1200;8100;/);
  assert.ok(z.some((x) => /;"H";"EUR";;;;1200;1210;/.test(x)), 'Umbuchung in die Rücklage: Gegenkonto Rücklagenkonto');
  assert.equal(datevBytes('Gebühr €')[3], 0xfc);
  assert.equal(datevBytes('Gebühr €').at(-1), 0x80);
});
const DATEV_KOPF = 'Umsatz (ohne Soll/Haben-Kz);Soll/Haben-Kennzeichen;WKZ Umsatz;Kurs;Basis-Umsatz;WKZ Basis-Umsatz;Konto;Gegenkonto (ohne BU-Schlüssel);BU-Schlüssel;Belegdatum;Belegfeld 1;Belegfeld 2;Skonto;Buchungstext';

// ---------------- Bank: Miete und FinTS-Abruf ----------------
import { vorschlagMiete } from '../src/module/bank/einlesen';

test('Bank: Mieteingang dem Mietvertrag zuordnen', () => {
  const u = { datum: '2027-01-03', betrag: 1290, name: 'Greta Mieterin', iban: 'DE02100100100006820101', zweck: 'Miete Januar', eigeneIban: '', ref: 'x' };
  const v = vorschlagMiete(u, [{ id: 'mv', einheit: 'w5', nr: 'W05', namen: ['Greta Mieterin'], ibans: ['DE02 1001 0010 0006 8201 01'], monat: 1290 }])!;
  assert.deepEqual([v.art, v.mietvertrag, v.einheit, v.sicherheit], ['miete', 'mv', 'w5', 'sicher']);
  assert.equal(vorschlagMiete({ ...u, betrag: -1290 }, [{ id: 'mv', einheit: 'w5', nr: 'W05', namen: ['Greta Mieterin'], ibans: [], monat: 1290 }]), null);
});

test('Server: FinTS-Abruf – PIN verschlüsselt, ohne FinTS-Zugang oder PIN verständliche Ablehnung, Bankdienst nicht erreichbar', async () => {
  const { db, weg } = await frischeDb();
  process.env.DATEN_PFAD = mkdtempSync(path.join(tmpdir(), 'casalo-'));
  process.env.BANKDIENST_URL = 'http://127.0.0.1:9';   // niemand da
  const app = await baueServer({ db, register, version: 'v-test', umgebung: 'test' });
  try {
    const ein = await app.inject({ method: 'POST', url: '/api/einrichtung', payload: { name: 'Matthias', anmeldename: 'mk', kennwort: 'ein-langes-kennwort', bueroname: 'HV', bundesland: 'Nordrhein-Westfalen', musterprojekt: true } });
    const cookie = String(ein.headers['set-cookie']).split(';')[0]!;
    const s = (await app.inject({ method: 'GET', url: '/api/schnappschuss', headers: { cookie } })).json();
    const hk = s.objekte.bankkonto.find((k: any) => k.werte.art === 'hausgeld');
    const abrufen = async () => (await app.inject({ method: 'POST', url: '/api/bank/abrufen', headers: { cookie }, payload: { bankkonto: hk.id } })).json();
    assert.match((await abrufen()).fehler, /nicht für den Abruf per FinTS/);
    await app.inject({ method: 'POST', url: '/api/befehle', headers: { cookie }, payload: { befehle: [{ id: randomUUID(), objekt: 'bankkonto', art: 'aendern', objektId: hk.id,
      werte: { zugang: 'fints', fints_blz: '36050105', fints_url: 'https://banking.invalid/fints', fints_login: 'weg-lindenallee' }, gesehen: Number.MAX_SAFE_INTEGER }] } });
    assert.match((await abrufen()).fehler, /PIN für dieses Konto fehlt/);
    assert.equal((await app.inject({ method: 'POST', url: '/api/bank/pin', headers: { cookie }, payload: { bankkonto: hk.id, pin: 'Pq7zz-9' } })).statusCode, 200);
    assert.deepEqual((await app.inject({ method: 'POST', url: '/api/bank/zustand', headers: { cookie }, payload: { bankkonto: hk.id } })).json(), { pin: true, tanOffen: false });
    assert.match((await abrufen()).fehler, /Bankdienst von Casalo antwortet nicht/);
    const s2 = (await app.inject({ method: 'GET', url: '/api/schnappschuss', headers: { cookie } })).json();
    assert.ok(!JSON.stringify(s2).includes('Pq7zz-9'), 'die PIN steht nirgends im Klartext');
  } finally { delete process.env.BANKDIENST_URL; await app.close(); await weg(); }
});

test('Eigentümerportal: jede:r sieht nur das Eigene – Verkauf, Miete, Umlauf und Dokumente', async () => {
  const { hole } = await musterImSpeicher(new Date('2026-11-30T10:00:00Z'));
  const k = (name: string) => hole('kontakt').find((x) => x.werte.name === name)!;
  const sicht = (name: string) => portalSicht(k(name), hole, '2026-11-30');
  const dieter = sicht('Dieter Alt'), emine = sicht('Emine Neu'), clara = sicht('Clara Probe'), greta = sicht('Greta Mieterin');
  // verkauft zum 30.6.: W04 bleibt sichtbar (mit Konto aus der eigenen Zeit), aber nicht mehr aktuell – kein Umlauf, kein Einzelplan
  assert.deepEqual(dieter.gemeinschaften[0]!.einheiten.map((e) => [e.nr, e.aktuell]), [['W04', false]]);
  assert.equal(dieter.gemeinschaften[0]!.umlaeufe.length, 0);
  assert.ok(!dieter.gemeinschaften[0]!.dokumente.some((d) => d.ausdruck === 'hausgeld.einzelplan'));
  assert.deepEqual(emine.gemeinschaften[0]!.einheiten.map((e) => [e.nr, e.aktuell]), [['W04', true]]);
  assert.deepEqual(emine.gemeinschaften[0]!.umlaeufe.map((u) => [u.gegenstand, u.einheiten.length, u.meine]), [['Fahrradbügel im Hof', 1, '']]);
  assert.deepEqual(clara.gemeinschaften[0]!.einheiten.map((e) => e.nr).sort(), ['SP1', 'W03']);
  assert.equal(clara.gemeinschaften[0]!.umlaeufe[0]!.einheiten.length, 2);
  // Mieterin: ihre Wohnung, keine Abstimmung, keine Beschluss-Sammlung
  assert.deepEqual(greta.gemeinschaften[0]!.einheiten.map((e) => [e.nr, e.rolle]), [['W05', 'miete']]);
  assert.equal(greta.gemeinschaften[0]!.umlaeufe.length, 0);
  assert.ok(!greta.gemeinschaften[0]!.dokumente.some((d) => d.ausdruck === 'beschluss.sammlung'));
  // fremde Dokumente gibt es nicht
  const planClara = clara.gemeinschaften[0]!.dokumente.find((d) => d.ausdruck === 'hausgeld.einzelplan')!;
  assert.ok(planClara && dokumentErlaubt(clara, planClara.ausdruck, planClara.id));
  assert.ok(!dokumentErlaubt(emine, planClara.ausdruck, planClara.id));
});

test('Server: Eigentümerportal – Link (Verwaltung und per E-Mail), einmal einlösen, abstimmen, Schaden melden, nur eigene Dokumente', async () => {
  const { db, weg } = await frischeDb();
  process.env.DATEN_PFAD = mkdtempSync(path.join(tmpdir(), 'casalo-'));
  process.env.DRUCKDIENST_URL = 'http://127.0.0.1:9';   // niemand da – zeigt nur, dass die Prüfung durch ist
  const app = await baueServer({ db, register, version: 'v-test', umgebung: 'test' });
  try {
    const ein = await app.inject({ method: 'POST', url: '/api/einrichtung', payload: { name: 'Matthias', anmeldename: 'mk', kennwort: 'ein-langes-kennwort', bueroname: 'Knauff Hausverwaltung', bundesland: 'Nordrhein-Westfalen', musterprojekt: true } });
    const cookie = String(ein.headers['set-cookie']).split(';')[0]!;
    const s = (await app.inject({ method: 'GET', url: '/api/schnappschuss', headers: { cookie } })).json();
    const clara = s.objekte.kontakt.find((x: any) => x.werte.name === 'Clara Probe');
    const firma = s.objekte.kontakt.find((x: any) => x.werte.name === 'Sanitär Schmitz');
    // Verwaltung erzeugt den Link; für eine Firma ohne Eigentum gibt es keinen
    assert.match((await app.inject({ method: 'POST', url: '/api/portal/link', headers: { cookie }, payload: { kontakt: firma.id } })).json().fehler, /keinen Portal-Link/);
    const link = (await app.inject({ method: 'POST', url: '/api/portal/link', headers: { cookie }, payload: { kontakt: clara.id } })).json();
    const t = new URL(link.url).searchParams.get('t')!;
    assert.equal((await app.inject({ method: 'GET', url: '/api/portal/sicht' })).statusCode, 401);
    const e1 = await app.inject({ method: 'POST', url: '/api/portal/einloesen', payload: { t } });
    assert.equal(e1.statusCode, 200);
    assert.equal((await app.inject({ method: 'POST', url: '/api/portal/einloesen', payload: { t } })).statusCode, 401, 'nur einmal');
    const pc = String(e1.headers['set-cookie']).split(';')[0]!;
    assert.ok(pc.startsWith('casalo_portal='));
    const sicht = (await app.inject({ method: 'GET', url: '/api/portal/sicht', headers: { cookie: pc } })).json();
    assert.equal(sicht.name, 'Clara Probe');
    assert.equal(sicht.verwaltung.name, 'Knauff Hausverwaltung');
    const g = sicht.gemeinschaften[0];
    // die Portal-Sitzung ist keine Anmeldung in Casalo
    assert.equal((await app.inject({ method: 'GET', url: '/api/schnappschuss', headers: { cookie: pc } })).statusCode, 401);
    // abstimmen: je eigene Einheit eine Stimme, Weg „portal“
    assert.equal((await app.inject({ method: 'POST', url: '/api/portal/stimme', headers: { cookie: pc }, payload: { umlauf: g.umlaeufe[0].id, stimme: 'ja' } })).statusCode, 200);
    // Schaden melden: Vorgang aus dem Portal
    assert.equal((await app.inject({ method: 'POST', url: '/api/portal/meldung', headers: { cookie: pc }, payload: { gemeinschaft: g.id, einheit: g.einheiten.find((e: any) => e.nr === 'W03').einheit, titel: 'Fenster undicht', beschreibung: 'Schlafzimmer, seit dem Sturm', dringend: true } })).statusCode, 200);
    const s2 = (await app.inject({ method: 'GET', url: '/api/schnappschuss', headers: { cookie } })).json();
    assert.deepEqual(s2.objekte.stimme.map((x: any) => [x.werte.stimme, x.werte.weg]), [['ja', 'portal'], ['ja', 'portal']]);
    const v = s2.objekte.vorgang.find((x: any) => x.werte.titel === 'Fenster undicht');
    assert.deepEqual([v.werte.quelle, v.werte.melder, v.werte.dringend], ['portal', clara.id, true]);
    const nach = (await app.inject({ method: 'GET', url: '/api/portal/sicht', headers: { cookie: pc } })).json().gemeinschaften[0];
    assert.equal(nach.umlaeufe[0].meine, 'ja');
    assert.equal(nach.vorgaenge[0].titel, 'Fenster undicht');
    // Dokumente: fremde gibt es nicht; eigene gehen bis zum Druckdienst
    const fremd = s2.objekte.eigentum.find((x: any) => x.werte.kontakt !== clara.id);
    assert.equal((await app.inject({ method: 'GET', url: `/api/portal/dokument?ausdruck=hausgeld.einzelplan&id=${fremd.id}`, headers: { cookie: pc } })).statusCode, 404);
    const eigen = nach.dokumente.find((d: any) => d.ausdruck === 'beschluss.sammlung');
    assert.match((await app.inject({ method: 'GET', url: `/api/portal/dokument?ausdruck=${eigen.ausdruck}&id=${eigen.id}`, headers: { cookie: pc } })).json().fehler, /Druckdienst/);
    // per E-Mail: gleiche Antwort für bekannte und unbekannte Adressen; nur die bekannte bekommt eine Nachricht mit Link
    const a1 = (await app.inject({ method: 'POST', url: '/api/portal/anmelden', payload: { email: ' Clara@Example.org ' } })).json();
    const a2 = (await app.inject({ method: 'POST', url: '/api/portal/anmelden', payload: { email: 'niemand@example.org' } })).json();
    assert.deepEqual(a1, a2);
    const mails = (await app.inject({ method: 'GET', url: '/api/schnappschuss', headers: { cookie } })).json().objekte.nachricht.filter((x: any) => String(x.werte.betreff).includes('Eigentümerportal'));
    assert.deepEqual(mails.map((x: any) => x.werte.an), ['clara@example.org']);
    assert.match(mails[0].werte.text, /Sehr geehrte Damen und Herren,|Clara/);
    assert.match(mails[0].werte.text, /\/portal\?t=/);
    // abgeschaltet: niemand kommt mehr hinein
    const buero = s.objekte.buero[0];
    await app.inject({ method: 'POST', url: '/api/befehle', headers: { cookie }, payload: { befehle: [{ id: randomUUID(), objekt: 'buero', art: 'aendern', objektId: buero.id, werte: { portal_aus: true }, gesehen: Number.MAX_SAFE_INTEGER }] } });
    assert.equal((await app.inject({ method: 'GET', url: '/api/portal/sicht', headers: { cookie: pc } })).statusCode, 401);
  } finally { delete process.env.DRUCKDIENST_URL; await app.close(); await weg(); }
});
