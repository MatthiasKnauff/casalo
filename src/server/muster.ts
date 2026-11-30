// Muster-WEG für den Einrichtungsassistenten: eine kleine Gemeinschaft mit allem, was bis zur Jahresabrechnung dazugehört –
// Einheiten, Eigentümer:innen (mit einem Verkauf im Jahr), Konten, Kontenrahmen, Wirtschaftspläne, Sollstellung, Buchungen
// des Vorjahres, Heizkosten laut Messdienst und ein paar offene Bankumsätze. Alles jederzeit löschbar.
import { randomUUID } from 'node:crypto';
import { KONTENRAHMEN } from '../module/buchhaltung/kontenrahmen';
import { einheitenR } from '../module/buchhaltung/rechnen';
import { sollstellung, wirtschaftsplan, type KostenartR } from '../module/hausgeld/rechnen';
import { umsatzRef } from '../module/bank/einlesen';
import type { Schluessel } from '../module/buchhaltung/rechnen';

type Anlegen = (objekt: string, werte: Record<string, unknown>, id?: string) => Promise<unknown>;

/** Die erste echte Gemeinschaft aus dem Assistenten: Gemeinschaft, Kontenrahmen und – mit IBAN – das Hausgeldkonto. */
export async function ersteGemeinschaft(anlegen: Anlegen, g: { name: string; strasse: string; plz: string; ort: string; iban: string }, verantwortlich: string): Promise<string> {
  const projekt = randomUUID();
  await anlegen('projekt', { name: g.name, art: 'weg', status: 'aktiv', strasse: g.strasse, plz: g.plz, ort: g.ort, verantwortlich, hausgeld_tag: 3, heizkosten: 'messdienst', stimmprinzip: 'kopf' }, projekt);
  for (const k of KONTENRAHMEN) await anlegen('kostenart', { projekt, ...k });
  if (g.iban) await anlegen('bankkonto', { projekt, name: 'Hausgeldkonto', art: 'hausgeld', iban: g.iban.replace(/\s/g, '').toUpperCase(), zugang: 'datei' });
  return projekt;
}

export async function musterWeg(anlegen: Anlegen, verantwortlich: string, jetzt = new Date()): Promise<string> {
  const jahr = jetzt.getFullYear() - 1, j = String(jahr);
  const projekt = randomUUID();
  await anlegen('projekt', { name: 'Muster-WEG Lindenallee 7', nummer: 'M-001', art: 'weg', status: 'aktiv', strasse: 'Lindenallee 7', plz: '45127', ort: 'Essen', verantwortlich, baujahr: 1972,
    verwalter_seit: `${jahr - 3}-01-01`, bestellt_bis: `${jahr + 2}-12-31`, hausgeld_tag: 3, glaeubiger_id: 'DE98ZZZ09999999999', heizkosten: 'messdienst', mahngebuehr: 5, stimmprinzip: 'kopf',
    notiz: 'Eine Gemeinschaft zum Ausprobieren. Sie lässt sich jederzeit löschen.' }, projekt);

  // Einheiten (MEA zusammen 1000)
  const E = [
    { nr: 'W01', lage: 'EG links', mea: 180, flaeche: 72 }, { nr: 'W02', lage: 'EG rechts', mea: 160, flaeche: 64 },
    { nr: 'W03', lage: '1. OG links', mea: 180, flaeche: 72 }, { nr: 'W04', lage: '1. OG rechts', mea: 160, flaeche: 64 },
    { nr: 'W05', lage: 'DG', mea: 280, flaeche: 110 }, { nr: 'SP1', lage: 'Stellplatz Hof', mea: 40, flaeche: 0, art: 'stellplatz' },
  ];
  const einheiten: { id: string; werte: Record<string, unknown> }[] = [];
  for (const e of E) { const id = randomUUID(); const werte = { projekt, art: 'wohnung', ...e, personen: e.flaeche > 100 ? 3 : e.flaeche ? 2 : 0 }; await anlegen('einheit', werte, id); einheiten.push({ id, werte }); }
  const nr = (n: string) => einheiten.find((e) => e.werte.nr === n)!.id;

  // Eigentümer:innen – W04 wechselt zum 1.7. des Vorjahres die Hand
  const P = [
    { name: 'Anna Muster', strasse: 'Lindenallee 7', iban: 'DE02120300000000202051', e: ['W01'], last: true },
    { name: 'Ben Beispiel', strasse: 'Lindenallee 7', iban: 'DE02500105170137075030', e: ['W02'] },
    { name: 'Clara Probe', strasse: 'Am Hang 3', iban: 'DE89370400440532013000', e: ['W03', 'SP1'], last: true, telefon: '0201 111222' },
    { name: 'Dieter Alt', strasse: 'Lindenallee 7', iban: 'DE02700100800030876808', e: ['W04'], bis: `${j}-06-30` },
    { name: 'Emine Neu', strasse: 'Lindenallee 7', iban: 'DE02100100100006820101', e: ['W04'], von: `${j}-07-01`, last: true },
    { name: 'Frank Gross', strasse: 'Parkweg 12', iban: 'DE02300209000106531065', e: ['W05'] },
  ];
  const eigentum: { id: string; werte: Record<string, unknown> }[] = [];
  for (const p of P) {
    const kid = randomUUID();
    await anlegen('kontakt', { name: p.name, art: 'eigentuemer', strasse: p.strasse, plz: '45127', ort: 'Essen', email: `${p.name.split(' ')[0]!.toLowerCase()}@example.org`, ...(p.telefon ? { telefon: p.telefon } : {}) }, kid);
    for (const n of p.e) {
      const id = randomUUID();
      const werte = { projekt, einheit: nr(n), kontakt: kid, von: p.von ?? `${jahr - 5}-01-01`, ...(p.bis ? { bis: p.bis } : {}), zahlart: p.last ? 'lastschrift' : 'ueberweisung', iban: p.iban,
        ...(p.last ? { mandat_ref: `M-${n}`, mandat_datum: p.von ?? `${jahr - 5}-01-01` } : {}) };
      await anlegen('eigentum', werte, id); eigentum.push({ id, werte });
    }
  }
  await anlegen('kontakt', { name: 'Hausmeisterdienst Rhein-Ruhr GmbH', art: 'firma', gewerk: 'Hausmeister', telefon: '0201 123456', ort: 'Essen' });
  await anlegen('kontakt', { name: 'Stadtwerke Essen', art: 'versorger', gewerk: 'Wasser, Strom', ort: 'Essen' });

  // Konten und Kontenrahmen
  const hk = randomUUID(), rk = randomUUID();
  await anlegen('bankkonto', { projekt, name: 'Hausgeldkonto', art: 'hausgeld', iban: 'DE83360501050001234567', bank: 'Sparkasse Essen', anfangssaldo: 8200, anfangsdatum: `${jahr - 1}-12-31`, zugang: 'datei' }, hk);
  await anlegen('bankkonto', { projekt, name: 'Rücklagenkonto', art: 'ruecklage', iban: 'DE02360501050007654321', bank: 'Sparkasse Essen', anfangssaldo: 42000, anfangsdatum: `${jahr - 1}-12-31`, zugang: 'datei' }, rk);
  const ka: Record<string, string> = {};
  const kostenarten: KostenartR[] = [];
  for (const k of KONTENRAHMEN) { const id = randomUUID(); ka[String(k.nr)] = id; await anlegen('kostenart', { projekt, ...k }, id); kostenarten.push({ id, name: k.name, schluessel: String(k.schluessel) as Schluessel, gruppe: String(k.gruppe) }); }

  // Wirtschaftspläne Vorjahr und laufendes Jahr
  const ansaetze: Record<string, number> = { '4010': 2600, '4020': 1900, '4030': 9800, '4050': 1400, '4060': 2200, '4070': 900, '4080': 600, '4090': 180, '4100': 2100, '4110': 3000, '4140': 300, '4200': 2500, '4300': 2160, '4310': 180 };
  let plan = wirtschaftsplan(einheitenR(einheiten), kostenarten, {}, 0);
  for (const [jj, faktor, stand] of [[jahr, 1, 'beschlossen'], [jahr + 1, 1.04, 'beschlossen']] as const) {
    const wp = randomUUID();
    await anlegen('wirtschaftsplan', { projekt, jahr: String(jj), stand, beschlossen_am: `${jj - 1}-11-20`, ab_monat: 1, ruecklage: 6000 }, wp);
    const cent: Record<string, number> = {};
    for (const [k, b] of Object.entries(ansaetze)) { const betrag = Math.round(b * faktor); cent[ka[k]!] = betrag * 100; await anlegen('wp_ansatz', { projekt, wirtschaftsplan: wp, kostenart: ka[k], betrag }); }
    if (jj === jahr) plan = wirtschaftsplan(einheitenR(einheiten), kostenarten, cent, 600000);
  }
  // Sollstellung Vorjahr (Monatsvorschüsse je Einheit, Schuldner:in je Fälligkeit)
  const soll = sollstellung(jahr, plan, eigentum, new Set(), 3, 1).neu;
  for (const f of soll) await anlegen('forderung', { projekt, ...f });

  // Buchungen des Vorjahres: Hausgeld (W02 zahlt zwei Monate nicht), Kosten, Zuführung zur Rücklage
  const buchen = (w: Record<string, unknown>) => anlegen('buchung', { projekt, bankkonto: hk, festgeschrieben: false, ...w });
  for (const f of soll) {
    if (f.einheit === nr('W02') && (f.zeitraum.startsWith('11') || f.zeitraum.startsWith('12'))) continue;
    await buchen({ datum: f.faellig, art: 'hausgeld', betrag: f.betrag, einheit: f.einheit, text: `Hausgeld ${f.zeitraum} ${String(einheiten.find((e) => e.id === f.einheit)!.werte.nr)}` });
  }
  const kosten: [string, number, string][] = [
    ['4010', 2480.4, 'Stadtwerke Wasser'], ['4020', 1822.1, 'Stadtwerke Abwasser'], ['4030', 9640.0, 'Fernwärme Abschläge'], ['4050', 1388.0, 'Entsorgungsbetriebe'],
    ['4060', 2236.0, 'Reinigung Treppenhaus'], ['4070', 860.0, 'Gartenpflege'], ['4080', 588.3, 'Allgemeinstrom'], ['4090', 176.4, 'Schornsteinfeger'],
    ['4100', 2087.5, 'Gebäudeversicherung'], ['4110', 3000.0, 'Hausmeisterdienst Rhein-Ruhr'], ['4140', 294.0, 'Wartung Rauchwarnmelder'],
    ['4200', 1340.0, 'Reparatur Haustür'], ['4300', 2160.0, 'Verwaltervergütung'], ['4310', 168.0, 'Kontoführung'],
  ];
  let m = 1;
  for (const [k, b, text] of kosten) { await buchen({ datum: `${j}-${String(m).padStart(2, '0')}-15`, art: 'kosten', betrag: -b, kostenart: ka[k], text, ...(k === '4200' ? { arbeitskosten: 820 } : {}) }); m = (m % 12) + 1; }
  await buchen({ datum: `${j}-12-20`, art: 'umbuchung', betrag: -6000, gegenkonto: rk, text: 'Zuführung Erhaltungsrücklage' });
  await anlegen('buchung', { projekt, bankkonto: rk, datum: `${j}-12-30`, art: 'kosten', betrag: 31.5, kostenart: ka['8000'], text: 'Zinsgutschrift' });
  await anlegen('buchung', { projekt, bankkonto: rk, datum: `${j}-09-10`, art: 'kosten', betrag: -4200, kostenart: ka['4200'], text: 'Dachrinnen erneuert (Entnahme aus der Rücklage)', arbeitskosten: 2400 });

  // Heizkosten laut Messdienst (Vorjahr): verteilt dieselbe Summe wie gebucht
  const heiz: Record<string, number> = { W01: 1640, W02: 1310, W03: 1702, W04: 1388, W05: 3600, SP1: 0 };
  for (const [n, b] of Object.entries(heiz)) if (b) await anlegen('verbrauch', { projekt, jahr: j, kostenart: ka['4030'], einheit: nr(n), betrag: b });
  // Wasserzähler (m³) für die Verteilung nach Verbrauch
  const wasser: Record<string, number> = { W01: 62, W02: 48, W03: 70, W04: 55, W05: 118 };
  for (const [n, w] of Object.entries(wasser)) { await anlegen('verbrauch', { projekt, jahr: j, kostenart: ka['4010'], einheit: nr(n), wert: w }); await anlegen('verbrauch', { projekt, jahr: j, kostenart: ka['4020'], einheit: nr(n), wert: w }); }

  // Ein paar offene Bankumsätze im laufenden Jahr – zum Ausprobieren von „Sichere Vorschläge buchen“
  const jetztJ = String(jahr + 1);
  const umsaetze = [
    { datum: `${jetztJ}-01-03`, betrag: Math.round(plan.einheiten[nr('W03')]!.monat * 1.04) / 100, name: 'Clara Probe', iban: 'DE89370400440532013000', zweck: 'Hausgeld W03 Januar' },
    { datum: `${jetztJ}-01-04`, betrag: Math.round(plan.einheiten[nr('W05')]!.monat * 1.04) / 100, name: 'Frank Gross', iban: 'DE02300209000106531065', zweck: 'Wohngeld Whg 5' },
    { datum: `${jetztJ}-01-15`, betrag: -215.4, name: 'Stadtwerke Essen', iban: '', zweck: 'Abschlag Wasser Januar' },
    { datum: `${jetztJ}-01-20`, betrag: -250, name: 'Hausmeisterdienst Rhein-Ruhr GmbH', iban: '', zweck: 'Rechnung 2026-117 Hausmeister' },
  ];
  for (const u of umsaetze) await anlegen('umsatz', { projekt, bankkonto: hk, stand: 'neu', ...u, ref: umsatzRef({ ...u, eigeneIban: '' }, 'muster') });
  // Versammlung des laufenden Jahres (geplant) mit Tagesordnung; Beschlüsse der letzten Versammlung in der Sammlung
  const vers = randomUUID(), versDatum = new Date(jetzt.getTime() + 60 * 86400000).toISOString().slice(0, 10);
  await anlegen('versammlung', { projekt, titel: `Ordentliche Eigentümerversammlung ${versDatum.slice(0, 4)}`, art: 'ordentlich', datum: versDatum, uhrzeit: '18:00', ort: 'Gemeindesaal, Lindenallee 2', online: true, stand: 'geplant' }, vers);
  const tops: [string, string, string][] = [
    ['Begrüßung, Feststellung der ordnungsgemäßen Einberufung', 'keine', ''],
    [`Beschluss über die Abrechnungsspitzen ${jahr} (§ 28 Abs. 2 WEG)`, 'einfach', `Die Abrechnungsspitzen aus den Einzelabrechnungen ${jahr} werden beschlossen; Nachzahlungen sind einen Monat nach Beschluss fällig, Guthaben werden erstattet.`],
    ['Erneuerung der Haustür-Schließanlage', 'einfach', 'Die Verwaltung wird beauftragt, die Schließanlage nach dem günstigsten von drei Angeboten bis 3.000 € brutto zu erneuern; die Kosten trägt die Erhaltungsrücklage.'],
    ['Balkonkraftwerke an den Balkonen (bauliche Veränderung, § 20 WEG)', 'einfach', 'Jede:r Eigentümer:in darf auf eigene Kosten ein steckerfertiges Balkonkraftwerk bis 800 W am Balkongeländer anbringen.'],
    ['Verschiedenes (ohne Beschluss)', 'keine', ''],
  ];
  for (const [i, [titel, mehrheit, antrag]] of tops.entries()) await anlegen('top', { projekt, versammlung: vers, nr: i + 1, titel, mehrheit, antrag });
  await anlegen('beschluss', { projekt, datum: `${jahr - 1}-11-20`, art: 'versammlung', ort: 'Ordentliche Eigentümerversammlung, TOP 3', gegenstand: `Wirtschaftsplan ${jahr}`, wortlaut: `Der Wirtschaftsplan ${jahr} mit den Einzelwirtschaftsplänen wird beschlossen; die Vorschüsse sind monatlich zum 3. fällig.`, ergebnis: 'angenommen', stimmen: '5 / 0 / 0' });
  await anlegen('beschluss', { projekt, datum: `${jahr - 1}-11-20`, art: 'versammlung', ort: 'Ordentliche Eigentümerversammlung, TOP 4', gegenstand: 'Erneuerung der Dachrinnen', wortlaut: 'Die Dachrinnen werden für bis zu 4.500 € erneuert; die Kosten werden der Erhaltungsrücklage entnommen.', ergebnis: 'angenommen', stimmen: '4 / 1 / 0' });
  // Ein laufender Umlaufbeschluss (abstimmen im Eigentümerportal oder per Stimmzettel)
  const tagPlus = (n: number) => new Date(jetzt.getTime() + n * 86400000).toISOString().slice(0, 10);
  await anlegen('umlauf', { projekt, gegenstand: 'Fahrradbügel im Hof', mehrheit: 'allstimmig', versandt: tagPlus(-3), frist: tagPlus(21), stand: 'laeuft',
    antrag: 'Im Hof neben dem Müllplatz werden vier Fahrradbügel aufgestellt. Die Kosten von bis zu 900 € brutto werden der Erhaltungsrücklage entnommen.' });

  // Objektbetreuung: Wartungsplan, ein offener Vorgang mit Auftrag, Versicherung, Notfallregel
  const hm = randomUUID(), rwm = randomUUID();
  await anlegen('kontakt', { name: 'Rauchmelder-Service West', art: 'firma', gewerk: 'Rauchwarnmelder', telefon: '0201 765432', ort: 'Essen' }, rwm);
  await anlegen('kontakt', { name: 'Sanitär Schmitz', art: 'firma', gewerk: 'Sanitär', telefon: '0201 445566', notdienst: '0171 2345678', ort: 'Essen' }, hm);
  await anlegen('wartung', { projekt, titel: 'Rauchwarnmelder prüfen', pflicht: true, intervall: 12, letzte: `${jahr}-03-10`, naechste: `${jahr + 1}-03-10`, firma: rwm, grundlage: 'Landesbauordnung, DIN 14676', kostenart: ka['4140'] });
  await anlegen('wartung', { projekt, titel: 'Heizungsanlage warten', pflicht: false, intervall: 12, letzte: `${jahr}-09-01`, naechste: `${jahr + 1}-09-01`, grundlage: 'Herstellervorgaben, GEG', kostenart: ka['4150'] });
  await anlegen('wartung', { projekt, titel: 'Spielplatz-Sichtkontrolle und Hauptinspektion', pflicht: true, intervall: 12, letzte: `${jahr - 1}-06-01`, naechste: `${jahr}-06-01`, grundlage: 'DIN EN 1176-7 (Verkehrssicherung)' });
  const vg = randomUUID();
  await anlegen('vorgang', { projekt, titel: 'Tropfender Wasserhahn im Waschkeller', art: 'schaden', stand: 'in_arbeit', eingang: `${jahr + 1}-01-12`, quelle: 'telefon', einheit: nr('W02'), beschreibung: 'Der Wasserhahn im Waschkeller tropft stark, Pfütze am Boden.' }, vg);
  await anlegen('auftrag', { projekt, titel: 'Wasserhahn Waschkeller erneuern', firma: hm, stand: 'erteilt', erteilt: `${jahr + 1}-01-13`, termin: `${jahr + 1}-01-20`, betrag: 180, kostenart: ka['4200'], vorgang: vg });
  const vers1 = randomUUID();
  await anlegen('kontakt', { name: 'Rhein-Ruhr Versicherung AG', art: 'firma', gewerk: 'Versicherung', ort: 'Düsseldorf' }, vers1);
  await anlegen('police', { projekt, art: 'gebaeude', versicherer: vers1, nummer: 'WG-4711-0815', beitrag: 2087.5, selbstbehalt: 250, ablauf: `${jahr + 1}-01-01`, summe: 'Wert 1914: 28.000 M' });
  await anlegen('notfallregel', { notfallart: 'wasser', gemeinschaft: projekt, aktion: 'weiterleiten', firma: hm, ansage: 'Ich verbinde Sie mit dem Notdienst von Sanitär Schmitz.' });
  // W05 ist vermietet (Sondereigentumsverwaltung für Frank Gross): Mietvertrag ab März des Vorjahres – für die Betriebskostenabrechnung
  const mieterin = randomUUID();
  await anlegen('kontakt', { name: 'Greta Mieterin', art: 'mieter', strasse: 'Lindenallee 7', plz: '45127', ort: 'Essen', email: 'greta@example.org' }, mieterin);
  await anlegen('mietvertrag', { projekt, einheit: nr('W05'), mieter: mieterin, art: 'wohnraum', beginn: `${j}-03-01`, kaltmiete: 950, nk_vz: 220, hk_vz: 120, personen: 2, kaution: 2850, kaution_konto: 'Mietkautionskonto Sparkasse Essen', zahlart: 'ueberweisung' });
  return projekt;
}
