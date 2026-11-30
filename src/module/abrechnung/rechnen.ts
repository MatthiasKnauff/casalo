// Jahresabrechnung nach § 28 Abs. 2 WEG, Heizkosten (HeizkostenV oder Messdienst), Vermögensbericht (§ 28 Abs. 4 WEG)
// und die Bescheinigung nach § 35a EStG. Rein gerechnet in Cent aus den Einträgen der Gemeinschaft.
import { cent, gewichte, summeVon, verteile, einheitenR, type EinheitR, type Schluessel } from '../buchhaltung/rechnen';
import { kontoEinheit, wirtschaftsplan, type KostenartR } from '../hausgeld/rechnen';

type Z = { id: string; werte: Record<string, unknown> };
/** Einträge einer Objektart in der gewählten Gemeinschaft (Oberfläche: lebende(), Tests: Liste). */
export type Hole = (objekt: string) => Z[];

/** Heizkosten verteilen: Messdienst übernimmt die Beträge je Einheit; selbst: Grundkosten (30–50 %) nach Fläche, Rest nach Verbrauch. */
export function heizkosten(gesamt: number, modus: string, einheiten: EinheitR[], grundanteil: number, messdienst: Record<string, number>, verbrauch: Record<string, number>) {
  const hinweise: string[] = [];
  if (modus === 'messdienst') {
    const anteile = Object.fromEntries(einheiten.map((e) => [e.id, Math.round(messdienst[e.id] ?? 0)]));
    const s = summeVon(anteile);
    if (!Object.keys(messdienst).length) hinweise.push('Die Abrechnung des Messdienstes ist noch nicht eingetragen.');
    else if (s !== gesamt) hinweise.push(`Der Messdienst verteilt ${(s / 100).toFixed(2)} €, gebucht sind ${(gesamt / 100).toFixed(2)} € – bitte dem Messdienst die gebuchten Kosten melden.`);
    return { anteile, hinweise };
  }
  const g = Math.min(50, Math.max(30, Math.round(grundanteil || 30)));
  if (g !== Math.round(grundanteil || 30)) hinweise.push('Grundkostenanteil auf 30–50 % begrenzt (§ 7 HeizkostenV).');
  const grund = Math.round((gesamt * g) / 100);
  let gv = gewichte('verbrauch', einheiten, verbrauch);
  if (summeVon(gv) <= 0) { hinweise.push('Keine Verbrauchswerte erfasst – Verbrauchskosten vorläufig nach Wohnfläche verteilt.'); gv = gewichte('flaeche', einheiten); }
  const flaeche = Object.fromEntries(einheiten.map((e) => [e.id, e.heizflaeche || e.flaeche]));
  const a = verteile(grund, flaeche), b = verteile(gesamt - grund, gv);
  return { anteile: Object.fromEntries(einheiten.map((e) => [e.id, (a[e.id] ?? 0) + (b[e.id] ?? 0)])), hinweise };
}

export interface Zeile { kostenart: KostenartR; gesamt: number; verteilt: boolean; anteile: Record<string, number> }
export interface Einzel { kosten: Record<string, number>; summeKosten: number; ruecklage: number; summe: number; vorschuss: number; spitze: number; gezahlt: number; rueckstand: number }
export interface Abrechnung {
  jahr: number; zeilen: Zeile[]; entnahmen: { text: string; betrag: number }[]; einheiten: Record<string, Einzel>;
  summeKosten: number; ruecklageSoll: number; hinweise: string[]; pruefungen: { text: string; ok: boolean }[];
}

/**
 * Jahresabrechnung eines Jahres aus den Buchungen (Geldfluss). Kosten auf dem Hausgeldkonto werden nach dem Schlüssel der Kostenart
 * verteilt; Kosten, die vom Rücklagenkonto bezahlt sind, sind Entnahmen aus der Rücklage (ausgewiesen, nicht verteilt).
 * Vorschuss-Soll = Hausgeld-Sollposten des Jahres; die Abrechnungsspitze ist Kostenanteil + Rücklage − Vorschuss-Soll (beschlossen wird nur sie).
 */
export function jahresabrechnung(jahr: number, hole: Hole, gemeinschaft: Record<string, unknown>): Abrechnung {
  const von = `${jahr}-01-01`, bis = `${jahr}-12-31`;
  const einheiten = einheitenR(hole('einheit'));
  const konten = new Map(hole('bankkonto').map((k) => [k.id, String(k.werte.art ?? 'hausgeld')]));
  const kostenarten: KostenartR[] = hole('kostenart').sort((a, b) => String(a.werte.nr ?? '').localeCompare(String(b.werte.nr ?? ''), 'de', { numeric: true }))
    .map((k) => ({ id: k.id, name: String(k.werte.name ?? ''), schluessel: String(k.werte.schluessel || 'mea') as Schluessel, gruppe: String(k.werte.gruppe ?? '') }));
  const buchungen = hole('buchung').filter((b) => String(b.werte.datum ?? '') >= von && String(b.werte.datum ?? '') <= bis);
  const verbrauch = hole('verbrauch').filter((v) => String(v.werte.jahr) === String(jahr));
  const hinweise: string[] = [];
  const a: Abrechnung = { jahr, zeilen: [], entnahmen: [], einheiten: {}, summeKosten: 0, ruecklageSoll: 0, hinweise, pruefungen: [] };

  for (const ka of kostenarten) {
    const gebucht = buchungen.filter((b) => b.werte.art === 'kosten' && b.werte.kostenart === ka.id);
    const ausHausgeld = gebucht.filter((b) => konten.get(String(b.werte.bankkonto)) !== 'ruecklage');
    for (const b of gebucht.filter((x) => konten.get(String(x.werte.bankkonto)) === 'ruecklage')) a.entnahmen.push({ text: `${ka.name}: ${String(b.werte.text ?? '')}`, betrag: -cent(b.werte.betrag) });
    const gesamt = -ausHausgeld.reduce((s, b) => s + cent(b.werte.betrag), 0);   // Ausgang (−) = Kosten (+); Einnahmen mindern
    if (!gesamt && ka.schluessel !== 'direkt') continue;
    const vb = Object.fromEntries(verbrauch.filter((v) => v.werte.kostenart === ka.id).map((v) => [String(v.werte.einheit), Number(v.werte.wert ?? 0)]));
    let anteile: Record<string, number>;
    if (ka.schluessel === 'mea' || ka.schluessel === 'flaeche' || ka.schluessel === 'einheiten' || ka.schluessel === 'personen') anteile = verteile(gesamt, gewichte(ka.schluessel, einheiten));
    else if (ka.schluessel === 'verbrauch') {
      let g = gewichte('verbrauch', einheiten, vb);
      if (summeVon(g) <= 0 && gesamt) { hinweise.push(`${ka.name}: keine Verbrauchswerte – vorläufig nach Wohnfläche verteilt.`); g = gewichte('flaeche', einheiten); }
      anteile = verteile(gesamt, g);
    } else if (ka.schluessel === 'heizung') {
      const md = Object.fromEntries(verbrauch.filter((v) => v.werte.kostenart === ka.id && v.werte.betrag !== null && v.werte.betrag !== undefined && v.werte.betrag !== '').map((v) => [String(v.werte.einheit), cent(v.werte.betrag)]));
      const h = heizkosten(gesamt, String(gemeinschaft.heizkosten || 'messdienst'), einheiten, Number(gemeinschaft.heiz_grundanteil || 30), md, vb);
      hinweise.push(...h.hinweise.map((x) => `${ka.name}: ${x}`));
      anteile = h.anteile;
    } else {   // direkt: je Einheit, was mit Einheit gebucht ist
      anteile = Object.fromEntries(einheiten.map((e) => [e.id, -ausHausgeld.filter((b) => b.werte.einheit === e.id).reduce((s, b) => s + cent(b.werte.betrag), 0)]));
      if (summeVon(anteile) !== gesamt) hinweise.push(`${ka.name}: nicht alle Buchungen sind einer Einheit zugeordnet.`);
    }
    if (!gesamt && !Object.values(anteile).some(Boolean)) continue;
    a.zeilen.push({ kostenart: ka, gesamt, verteilt: true, anteile });
    a.summeKosten += gesamt;
  }

  const plan = hole('wirtschaftsplan').find((w) => String(w.werte.jahr) === String(jahr));
  a.ruecklageSoll = plan ? cent(plan.werte.ruecklage) : 0;
  if (!plan) hinweise.push(`Für ${jahr} gibt es keinen Wirtschaftsplan – Rücklagenzuführung 0 €.`);
  const rl = a.ruecklageSoll ? verteile(a.ruecklageSoll, gewichte('mea', einheiten)) : {};
  const forderungen = hole('forderung').filter((f) => String(f.werte.faellig ?? '') >= von && String(f.werte.faellig ?? '') <= bis);
  const zahlungen = buchungen.filter((b) => b.werte.art === 'hausgeld');
  for (const e of einheiten) {
    const kosten = Object.fromEntries(a.zeilen.map((z) => [z.kostenart.id, z.anteile[e.id] ?? 0]));
    const summeKosten = summeVon(kosten), ruecklage = rl[e.id] ?? 0;
    const vorschuss = forderungen.filter((f) => f.werte.einheit === e.id && f.werte.art === 'hausgeld').reduce((s, f) => s + cent(f.werte.betrag), 0);
    const gezahlt = zahlungen.filter((z) => z.werte.einheit === e.id).reduce((s, z) => s + cent(z.werte.betrag), 0);
    a.einheiten[e.id] = { kosten, summeKosten, ruecklage, summe: summeKosten + ruecklage, vorschuss, spitze: summeKosten + ruecklage - vorschuss, gezahlt, rueckstand: vorschuss - gezahlt };
  }
  const verteilt = Object.values(a.einheiten).reduce((s, d) => s + d.summeKosten, 0);
  a.pruefungen.push({ text: 'Summe der Einzelabrechnungen = Gesamtkosten', ok: verteilt === a.summeKosten });
  a.pruefungen.push({ text: 'Rücklagenzuführung vollständig verteilt', ok: Object.values(a.einheiten).reduce((s, d) => s + d.ruecklage, 0) === a.ruecklageSoll });
  a.pruefungen.push({ text: 'Alle Kostenbuchungen haben eine Kostenart', ok: !buchungen.some((b) => b.werte.art === 'kosten' && !b.werte.kostenart) });
  a.pruefungen.push({ text: 'Alle Hausgeldzahlungen sind einer Einheit zugeordnet', ok: !zahlungen.some((z) => !z.werte.einheit) });
  a.pruefungen.push({ text: 'Keine offenen Bankumsätze im Jahr', ok: !hole('umsatz').some((u) => u.werte.stand === 'neu' && String(u.werte.datum ?? '') >= von && String(u.werte.datum ?? '') <= bis) });
  a.pruefungen.push({ text: 'Keine offenen Hinweise', ok: !hinweise.length });
  return a;
}

/** Saldo eines Bankkontos an einem Tag (Cent): Saldo bei Übernahme + alle Buchungen danach bis zum Tag (Umbuchungen auf beiden Seiten). */
export function kontosaldo(konto: Z, buchungen: Z[], bis: string): number {
  const ab = String(konto.werte.anfangsdatum ?? '');
  let s = cent(konto.werte.anfangssaldo);
  for (const b of buchungen) {
    const d = String(b.werte.datum ?? '');
    if (d > bis || (ab && d < ab)) continue;
    if (b.werte.bankkonto === konto.id) s += cent(b.werte.betrag);
    if (b.werte.art === 'umbuchung' && b.werte.gegenkonto === konto.id) s -= cent(b.werte.betrag);
  }
  return s;
}

/** Vermögensbericht (§ 28 Abs. 4 WEG): Kontostände, Erhaltungsrücklage, Forderungen gegen Eigentümer:innen am Jahresende. */
export function vermoegensbericht(jahr: number, hole: Hole) {
  const bis = `${jahr}-12-31`, vonJ = `${jahr}-01-01`;
  const buchungen = hole('buchung');
  const konten = hole('bankkonto').map((k) => ({ id: k.id, name: String(k.werte.name ?? ''), art: String(k.werte.art ?? ''), anfang: kontosaldo(k, buchungen, `${jahr - 1}-12-31`), ende: kontosaldo(k, buchungen, bis) }));
  const ruecklageKonten = konten.filter((k) => k.art === 'ruecklage');
  const einheiten = hole('einheit');
  const forderungen = hole('forderung'), zahlungen = buchungen.filter((b) => b.werte.art === 'hausgeld');
  const rueckstaende = einheiten.map((e) => ({ einheit: e, ...kontoEinheit(forderungen.filter((f) => f.werte.einheit === e.id), zahlungen.filter((z) => z.werte.einheit === e.id), bis) }))
    .filter((x) => x.saldo !== 0);
  const entnahmen = buchungen.filter((b) => String(b.werte.datum ?? '') >= vonJ && String(b.werte.datum ?? '') <= bis && b.werte.art === 'kosten' && ruecklageKonten.some((k) => k.id === b.werte.bankkonto))
    .reduce((s, b) => s - cent(b.werte.betrag), 0);
  const plan = hole('wirtschaftsplan').find((w) => String(w.werte.jahr) === String(jahr));
  return {
    konten, rueckstaende,
    ruecklage: { anfang: ruecklageKonten.reduce((s, k) => s + k.anfang, 0), soll: plan ? cent(plan.werte.ruecklage) : 0, entnahmen, ende: ruecklageKonten.reduce((s, k) => s + k.ende, 0) },
    forderungen: rueckstaende.filter((x) => x.saldo > 0).reduce((s, x) => s + x.saldo, 0),
    guthaben: rueckstaende.filter((x) => x.saldo < 0).reduce((s, x) => s - x.saldo, 0),
  };
}

/** § 35a EStG: je Einheit Anteil an den begünstigten Arbeitskosten (haushaltsnahe Dienstleistung / Handwerker) – im Jahr der Zahlung,
 *  auch was aus der Erhaltungsrücklage bezahlt ist. Verteilt wie die Kostenart in der Abrechnung (sonst nach Miteigentumsanteilen). */
export function steuer35a(jahr: number, hole: Hole) {
  const a = jahresabrechnung(jahr, hole, {});
  const einheiten = einheitenR(hole('einheit'));
  const buchungen = hole('buchung').filter((b) => String(b.werte.datum ?? '').startsWith(String(jahr)) && b.werte.art === 'kosten');
  const je: Record<string, { dienstleistung: number; handwerker: number }> = {};
  const posten: { art: 'dienstleistung' | 'handwerker'; name: string; gesamt: number; arbeit: number }[] = [];
  for (const k of hole('kostenart')) {
    const art = String(k.werte.p35a ?? '');
    if (art !== 'dienstleistung' && art !== 'handwerker') continue;
    const bs = buchungen.filter((b) => b.werte.kostenart === k.id);
    const gesamt = -bs.reduce((s, b) => s + cent(b.werte.betrag), 0);
    const arbeit = bs.reduce((s, b) => s + (b.werte.arbeitskosten !== null && b.werte.arbeitskosten !== undefined && b.werte.arbeitskosten !== '' ? cent(b.werte.arbeitskosten)
      : Math.round((-cent(b.werte.betrag) * Number(k.werte.p35a_anteil ?? 100)) / 100)), 0);
    if (!arbeit) continue;
    posten.push({ art, name: String(k.werte.name ?? ''), gesamt, arbeit });
    const z = a.zeilen.find((x) => x.kostenart.id === k.id);
    const g = z && summeVon(z.anteile) ? z.anteile : gewichte('mea', einheiten);
    for (const [e, c] of Object.entries(verteile(arbeit, g))) { je[e] ??= { dienstleistung: 0, handwerker: 0 }; je[e]![art] += c; }
  }
  return { posten, je };
}

/** Wirtschaftsplan der Gemeinschaft für ein Jahr aus den Einträgen (Ansätze, Vorjahresverbrauch als Gewicht). */
export function planAus(jahr: number, hole: Hole) {
  const plan = hole('wirtschaftsplan').find((w) => String(w.werte.jahr) === String(jahr));
  const kostenarten: KostenartR[] = hole('kostenart').sort((a, b) => String(a.werte.nr ?? '').localeCompare(String(b.werte.nr ?? ''), 'de', { numeric: true }))
    .map((k) => ({ id: k.id, name: String(k.werte.name ?? ''), schluessel: String(k.werte.schluessel || 'mea') as Schluessel, gruppe: String(k.werte.gruppe ?? '') }));
  const ansaetze = Object.fromEntries(hole('wp_ansatz').filter((x) => plan && x.werte.wirtschaftsplan === plan.id).map((x) => [String(x.werte.kostenart), cent(x.werte.betrag)]));
  // Gewichte aus dem Vorjahr: Verbrauch bzw. Heizkosten je Einheit, bei „direkt“ die direkt gebuchten Beträge
  const vj = jahr - 1, vorjahr: Record<string, Record<string, number>> = {};
  for (const v of hole('verbrauch').filter((x) => String(x.werte.jahr) === String(vj))) {
    const k = String(v.werte.kostenart); (vorjahr[k] ??= {})[String(v.werte.einheit)] = Number(v.werte.betrag || v.werte.wert || 0);
  }
  for (const b of hole('buchung').filter((x) => String(x.werte.datum ?? '').startsWith(String(vj)) && x.werte.art === 'kosten' && x.werte.einheit)) {
    const k = String(b.werte.kostenart); (vorjahr[k] ??= {})[String(b.werte.einheit)] = (vorjahr[k]![String(b.werte.einheit)] ?? 0) - Number(b.werte.betrag ?? 0);
  }
  return { plan, ergebnis: wirtschaftsplan(einheitenR(hole('einheit')), kostenarten, ansaetze, plan ? cent(plan.werte.ruecklage) : 0, vorjahr) };
}

/** Vorschlag für die Ansätze aus den tatsächlichen Kosten eines Jahres (Euro je Kostenart, aufgerundet auf volle 10 €). */
export function ansaetzeAusJahr(jahr: number, hole: Hole): Record<string, number> {
  const aus: Record<string, number> = {};
  for (const b of hole('buchung').filter((x) => String(x.werte.datum ?? '').startsWith(String(jahr)) && x.werte.art === 'kosten' && x.werte.kostenart)) {
    aus[String(b.werte.kostenart)] = (aus[String(b.werte.kostenart)] ?? 0) - cent(b.werte.betrag);
  }
  return Object.fromEntries(Object.entries(aus).filter(([, c]) => c).map(([k, c]) => [k, Math.sign(c) * Math.ceil(Math.abs(c) / 1000) * 10]));
}
