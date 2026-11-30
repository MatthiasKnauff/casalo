// Hausgeld: Wirtschaftsplan (§ 28 Abs. 1 WEG) mit Vorschüssen je Einheit, Sollstellung der Monatsvorschüsse,
// Salden und offene Posten je Einheit, Mahnstufen. Rein gerechnet in Cent – Browser, Druck und Tests rechnen gleich.
import { gewichte, verteile, vorschussMonat, summeVon, type EinheitR, type Schluessel } from '../buchhaltung/rechnen';

export interface KostenartR { id: string; name: string; schluessel: Schluessel; gruppe?: string }

export interface PlanErgebnis {
  zeilen: { kostenart: KostenartR; betrag: number }[];
  einheiten: Record<string, { anteile: Record<string, number>; jahr: number; monat: number }>;
  summe: number; ruecklage: number; hinweise: string[];
}

/**
 * Wirtschaftsplan: Ansätze je Kostenart (Cent) nach Schlüssel verteilen, dazu die Zuführung zur Erhaltungsrücklage nach MEA.
 * Verbrauch/Heizung/direkt nehmen die Werte des Vorjahres als Gewicht; fehlen sie, gilt vorläufig Fläche bzw. MEA.
 * Einnahmen (Gruppe „einnahme“) mindern den Vorschuss.
 */
export function wirtschaftsplan(einheiten: EinheitR[], kostenarten: KostenartR[], ansaetze: Record<string, number>, ruecklage: number,
  vorjahr: Record<string, Record<string, number>> = {}): PlanErgebnis {
  const hinweise: string[] = [];
  const je: PlanErgebnis['einheiten'] = Object.fromEntries(einheiten.map((e) => [e.id, { anteile: {}, jahr: 0, monat: 0 }]));
  const zeilen: PlanErgebnis['zeilen'] = [];
  for (const ka of kostenarten) {
    const betrag = Math.round(ansaetze[ka.id] ?? 0);
    if (!betrag) continue;
    let g: Record<string, number>;
    if (ka.schluessel === 'mea' || ka.schluessel === 'flaeche' || ka.schluessel === 'einheiten' || ka.schluessel === 'personen') g = gewichte(ka.schluessel, einheiten);
    else {
      g = gewichte('verbrauch', einheiten, vorjahr[ka.id] ?? {});
      if (summeVon(g) <= 0) {
        const ersatz = ka.schluessel === 'direkt' ? 'mea' : 'flaeche';
        g = gewichte(ersatz, einheiten);
        hinweise.push(`${ka.name}: keine Vorjahreswerte – vorläufig nach ${ersatz === 'mea' ? 'Miteigentumsanteilen' : 'Wohnfläche'} verteilt.`);
      }
    }
    if (summeVon(g) <= 0) hinweise.push(`${ka.name}: Schlüssel ohne Werte (z. B. fehlende Flächen) – nicht verteilt.`);
    const vz = ka.gruppe === 'einnahme' ? -1 : 1;
    for (const [id, c] of Object.entries(verteile(betrag * vz, g))) { je[id]!.anteile[ka.id] = c; je[id]!.jahr += c; }
    zeilen.push({ kostenart: ka, betrag: betrag * vz });
  }
  if (ruecklage) for (const [id, c] of Object.entries(verteile(ruecklage, gewichte('mea', einheiten)))) { je[id]!.anteile.ruecklage = c; je[id]!.jahr += c; }
  for (const d of Object.values(je)) d.monat = vorschussMonat(d.jahr);
  return { zeilen, einheiten: je, summe: zeilen.reduce((s, z) => s + z.betrag, 0) + ruecklage, ruecklage, hinweise };
}

export interface ForderungNeu { einheit: string; eigentum: string; art: string; zeitraum: string; faellig: string; betrag: number; jahr: string; kennung: string }

/**
 * Sollstellung: je Einheit und Monat ab „abMonat“ der Vorschuss laut Plan, fällig am Hausgeldtag, Schuldner:in ist,
 * wer am Fälligkeitstag Eigentümer:in ist. Was es schon gibt (Kennung), kommt nicht doppelt.
 */
export function sollstellung(jahr: number, plan: PlanErgebnis, eigentum: { id: string; werte: Record<string, unknown> }[], vorhanden: Set<string>,
  tag = 3, abMonat = 1): { neu: ForderungNeu[]; ohneEigentuemer: string[] } {
  const neu: ForderungNeu[] = [], ohne = new Set<string>();
  const t = String(Math.min(28, Math.max(1, Math.round(tag) || 1))).padStart(2, '0');
  for (const [einheit, d] of Object.entries(plan.einheiten)) {
    if (!d.monat) continue;
    for (let m = abMonat; m <= 12; m++) {
      const mm = String(m).padStart(2, '0'), faellig = `${jahr}-${mm}-${t}`, kennung = `wp|${jahr}-${mm}|${einheit}`;
      if (vorhanden.has(kennung)) continue;
      const e = eigentum.find((x) => x.werte.einheit === einheit && String(x.werte.von ?? '') <= faellig && (!x.werte.bis || String(x.werte.bis) >= faellig));
      if (!e) { ohne.add(einheit); continue; }
      neu.push({ einheit, eigentum: e.id, art: 'hausgeld', zeitraum: `${mm}/${jahr}`, faellig, betrag: d.monat / 100, jahr: String(jahr), kennung });
    }
  }
  return { neu, ohneEigentuemer: [...ohne] };
}

export interface Posten { id: string; faellig: string; betrag: number; offen: number; zeitraum: string; art: string }

/**
 * Konto einer Einheit: Forderungen (Soll) gegen Zahlungen (Haben, Hausgeld-Buchungen mit dieser Einheit).
 * Zahlungen tilgen die ältesten Forderungen zuerst (§ 366 Abs. 2 BGB). Ergebnis in Cent; saldo > 0 = Rückstand.
 */
export function kontoEinheit(forderungen: { id: string; werte: Record<string, unknown> }[], zahlungen: { werte: Record<string, unknown> }[], stichtag = '9999-12-31') {
  const soll = forderungen.filter((f) => String(f.werte.faellig ?? '') <= stichtag)
    .map((f) => ({ id: f.id, faellig: String(f.werte.faellig ?? ''), betrag: Math.round(Number(f.werte.betrag ?? 0) * 100), zeitraum: String(f.werte.zeitraum ?? ''), art: String(f.werte.art ?? '') }))
    .sort((a, b) => a.faellig.localeCompare(b.faellig));
  let haben = zahlungen.filter((z) => String(z.werte.datum ?? '') <= stichtag).reduce((s, z) => s + Math.round(Number(z.werte.betrag ?? 0) * 100), 0);
  // Gutschriften (negative Forderungen) zählen wie Zahlungen
  haben += -soll.filter((p) => p.betrag < 0).reduce((s, p) => s + p.betrag, 0);
  const posten: Posten[] = [];
  for (const p of soll.filter((x) => x.betrag > 0)) {
    const getilgt = Math.min(p.betrag, Math.max(0, haben));
    haben -= getilgt;
    posten.push({ ...p, offen: p.betrag - getilgt });
  }
  const sollSumme = soll.reduce((s, p) => s + p.betrag, 0);
  const zahlSumme = zahlungen.filter((z) => String(z.werte.datum ?? '') <= stichtag).reduce((s, z) => s + Math.round(Number(z.werte.betrag ?? 0) * 100), 0);
  return { soll: sollSumme, gezahlt: zahlSumme, saldo: sollSumme - zahlSumme, offenePosten: posten.filter((p) => p.offen > 0), ueberzahlt: Math.max(0, haben) };
}

/** Nächste Mahnstufe nach der letzten (1 Zahlungserinnerung · 2 Mahnung · 3 letzte Mahnung) – nur, wenn die letzte Frist um ist. */
export function naechsteStufe(letzte: { stufe: number; frist: string } | undefined, heute: string): number | null {
  if (!letzte) return 1;
  if (letzte.stufe >= 3) return null;
  return letzte.frist < heute ? letzte.stufe + 1 : null;
}

/** Verzugszinsen (§ 288 Abs. 1 BGB: 5 Prozentpunkte über dem Basiszinssatz) für einen Betrag zwischen zwei Tagen, in Cent. */
export function verzugszins(betragCent: number, von: string, bis: string, basiszins: number): number {
  const tage = Math.max(0, Math.round((Date.parse(bis) - Date.parse(von)) / 86400000));
  return Math.round(betragCent * ((basiszins + 5) / 100) * (tage / 365));
}
