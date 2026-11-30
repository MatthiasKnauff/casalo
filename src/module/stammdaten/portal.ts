// Eigentümerportal als reine Rechnung: Was sieht eine Eigentümer:in bzw. Mieter:in (ein Kontakt) von Casalo?
// Der Server lädt die Zeilen der Gemeinschaften, in denen der Kontakt Eigentum oder einen Mietvertrag hat, und gibt nur das
// weiter, was hier herauskommt. Dokumente (PDF) liefert er nur, wenn sie in dieser Liste stehen – die eine Stelle, die entscheidet.
import { kontoEinheit } from '../hausgeld/rechnen';

type Z = { id: string; werte: Record<string, unknown> };
export type Hole = (objekt: string) => Z[];

export interface PortalDokument { ausdruck: string; id: string; titel: string; datum: string; art: string }
export interface PortalEinheit {
  eigentum?: string; mietvertrag?: string; einheit: string; nr: string; art: string; lage: string; mea: number; flaeche: number;
  rolle: 'eigentum' | 'miete'; von: string; bis: string; aktuell: boolean;
  konto?: { soll: number; gezahlt: number; saldo: number; offen: { faellig: string; zeitraum: string; offen: number }[] };
}
export interface PortalUmlauf { id: string; gegenstand: string; antrag: string; frist: string; einheiten: string[]; meine: string }
export interface PortalGemeinschaft {
  id: string; name: string; anschrift: string; einheiten: PortalEinheit[]; dokumente: PortalDokument[];
  versammlungen: { id: string; titel: string; datum: string; uhrzeit: string; ort: string; online: boolean; link: string; stand: string }[];
  umlaeufe: PortalUmlauf[];
  vorgaenge: { id: string; titel: string; stand: string; eingang: string; einheit: string }[];
}
export interface PortalSicht { kontakt: string; name: string; gemeinschaften: PortalGemeinschaft[] }

const s = (x: unknown) => String(x ?? '');
const lauft = (von: string, bis: string, tag: string) => (!von || von <= tag) && (!bis || bis >= tag);

/** Die Sicht eines Kontakts am Tag „heute“. Vergangenes Eigentum bleibt sichtbar – mit den Unterlagen aus dieser Zeit. */
export function portalSicht(kontakt: Z, hole: Hole, heute: string): PortalSicht {
  const k = kontakt.id;
  const eigentum = hole('eigentum').filter((e) => e.werte.kontakt === k);
  const miete = hole('mietvertrag').filter((m) => m.werte.mieter === k);
  const projekte = [...new Set([...eigentum, ...miete].map((x) => s(x.werte.projekt)))];
  const einheit = new Map(hole('einheit').map((e) => [e.id, e]));
  const gemeinschaften = projekte.map((pid): PortalGemeinschaft => {
    const p = hole('projekt').find((x) => x.id === pid);
    const imP = <T extends Z>(l: T[]) => l.filter((x) => x.werte.projekt === pid);
    const dokumente: PortalDokument[] = [];
    const einheiten: PortalEinheit[] = [];
    const meineEig = imP(eigentum), meineMiete = imP(miete);
    const erstesEigentum = meineEig.map((e) => s(e.werte.von)).sort()[0] ?? '9999';
    const eigentuemerHeute = meineEig.some((e) => lauft(s(e.werte.von), s(e.werte.bis), heute));

    for (const e of meineEig) {
      const ein = einheit.get(s(e.werte.einheit)), von = s(e.werte.von), bis = s(e.werte.bis);
      // Hausgeldkonto: was diesem Eigentum zugeordnet ist (Forderungen) und die Zahlungen auf die Einheit in der eigenen Zeit
      const ford = hole('forderung').filter((f) => f.werte.eigentum === e.id);
      const zahl = hole('buchung').filter((b) => b.werte.art === 'hausgeld' && b.werte.einheit === e.werte.einheit && lauft(von, bis, s(b.werte.datum)));
      const kto = kontoEinheit(ford, zahl, heute);
      einheiten.push({ eigentum: e.id, einheit: s(e.werte.einheit), nr: s(ein?.werte.nr), art: s(ein?.werte.art), lage: s(ein?.werte.lage), mea: Number(ein?.werte.mea ?? 0), flaeche: Number(ein?.werte.flaeche ?? 0),
        rolle: 'eigentum', von, bis, aktuell: lauft(von, bis, heute),
        konto: { soll: kto.soll, gezahlt: kto.gezahlt, saldo: kto.saldo, offen: kto.offenePosten.map((o) => ({ faellig: o.faellig, zeitraum: o.zeitraum, offen: o.offen })) } });
      if (lauft(von, bis, heute) && imP(hole('wirtschaftsplan')).some((w) => w.werte.stand === 'beschlossen'))
        dokumente.push({ ausdruck: 'hausgeld.einzelplan', id: e.id, titel: `Einzelwirtschaftsplan Einheit ${s(ein?.werte.nr)}`, datum: heute, art: 'Wirtschaftsplan' });
      // Einzelabrechnungen erst, wenn die Abrechnung verschickt oder beschlossen ist (nicht der Entwurf)
      const fertig = new Set(imP(hole('abrechnung')).filter((a) => a.werte.stand === 'versandt' || a.werte.stand === 'beschlossen').map((a) => a.id));
      for (const x of imP(hole('einzelabrechnung')).filter((x) => x.werte.eigentum === e.id && fertig.has(s(x.werte.abrechnung))))
        dokumente.push({ ausdruck: 'abrechnung.einzeln', id: x.id, titel: `Einzelabrechnung ${s(x.werte.jahr)} Einheit ${s(ein?.werte.nr)}`, datum: `${s(x.werte.jahr)}-12-31`, art: 'Abrechnung' });
      for (const m of imP(hole('mahnung')).filter((m) => m.werte.eigentum === e.id && m.werte.stand !== 'storniert'))
        dokumente.push({ ausdruck: 'hausgeld.mahnung', id: m.id, titel: `${['', 'Zahlungserinnerung', 'Mahnung', 'Letzte Mahnung'][Number(m.werte.stufe)] ?? 'Mahnung'} Einheit ${s(ein?.werte.nr)}`, datum: s(m.werte.datum), art: 'Hausgeld' });
    }
    for (const m of meineMiete) {
      const ein = einheit.get(s(m.werte.einheit)), von = s(m.werte.beginn), bis = s(m.werte.ende);
      einheiten.push({ mietvertrag: m.id, einheit: s(m.werte.einheit), nr: s(ein?.werte.nr), art: s(ein?.werte.art), lage: s(ein?.werte.lage), mea: 0, flaeche: Number(ein?.werte.flaeche ?? 0),
        rolle: 'miete', von, bis, aktuell: lauft(von, bis, heute) });
      for (const n of imP(hole('nkabrechnung')).filter((n) => n.werte.mietvertrag === m.id && n.werte.versandt))
        dokumente.push({ ausdruck: 'miete.nk', id: n.id, titel: `Betriebskostenabrechnung ${s(n.werte.jahr)}`, datum: s(n.werte.versandt), art: 'Abrechnung' });
    }

    // Versammlungen: Einladung ab dem Versand, Protokoll ab der Niederschrift – für alle, die bei der Versammlung Eigentümer:in waren (oder heute sind)
    const versammlungen = meineEig.length ? imP(hole('versammlung')).filter((v) => v.werte.stand !== 'geplant' && s(v.werte.datum) >= erstesEigentum) : [];
    for (const v of versammlungen) {
      if (v.werte.einladung_am) dokumente.push({ ausdruck: 'versammlung.einladung', id: v.id, titel: `Einladung ${s(v.werte.titel)}`, datum: s(v.werte.einladung_am), art: 'Versammlung' });
      if (v.werte.stand === 'protokolliert') dokumente.push({ ausdruck: 'versammlung.protokoll', id: v.id, titel: `Protokoll ${s(v.werte.titel)}`, datum: s(v.werte.datum), art: 'Versammlung' });
    }
    // Beschluss-Sammlung (§ 24 Abs. 7 WEG: jede:r Eigentümer:in darf sie einsehen) – ein Verzeichnis, Kennung ist die Gemeinschaft
    const beschluesse = imP(hole('beschluss')).sort((a, b) => Number(a.werte.nr) - Number(b.werte.nr));
    if (eigentuemerHeute && beschluesse.length) dokumente.push({ ausdruck: 'beschluss.sammlung', id: pid, titel: 'Beschluss-Sammlung', datum: s(beschluesse.at(-1)!.werte.eingetragen || beschluesse.at(-1)!.werte.datum), art: 'Versammlung' });

    // Umlaufbeschlüsse, die gerade laufen: abstimmen mit den Einheiten, die heute gehören
    const heuteEinheiten = meineEig.filter((e) => lauft(s(e.werte.von), s(e.werte.bis), heute)).map((e) => s(e.werte.einheit));
    const umlaeufe = eigentuemerHeute ? imP(hole('umlauf')).filter((u) => u.werte.stand === 'laeuft' && (!u.werte.frist || s(u.werte.frist) >= heute)).map((u) => {
      const st = imP(hole('stimme')).filter((x) => x.werte.umlauf === u.id && (x.werte.kontakt === k || heuteEinheiten.includes(s(x.werte.einheit))));
      return { id: u.id, gegenstand: s(u.werte.gegenstand), antrag: s(u.werte.antrag), frist: s(u.werte.frist), einheiten: heuteEinheiten, meine: s(st.at(-1)?.werte.stimme) };
    }) : [];

    const vorgaenge = imP(hole('vorgang')).filter((v) => v.werte.melder === k).sort((a, b) => s(b.werte.eingang).localeCompare(s(a.werte.eingang)))
      .map((v) => ({ id: v.id, titel: s(v.werte.titel), stand: s(v.werte.stand), eingang: s(v.werte.eingang), einheit: s(einheit.get(s(v.werte.einheit))?.werte.nr) }));

    return {
      id: pid, name: s(p?.werte.name), anschrift: [s(p?.werte.strasse), [s(p?.werte.plz), s(p?.werte.ort)].filter(Boolean).join(' ')].filter(Boolean).join(', '),
      einheiten: einheiten.sort((a, b) => Number(b.aktuell) - Number(a.aktuell) || a.nr.localeCompare(b.nr, 'de', { numeric: true })),
      dokumente: dokumente.sort((a, b) => b.datum.localeCompare(a.datum)),
      versammlungen: versammlungen.sort((a, b) => s(b.werte.datum).localeCompare(s(a.werte.datum))).map((v) => ({ id: v.id, titel: s(v.werte.titel), datum: s(v.werte.datum), uhrzeit: s(v.werte.uhrzeit), ort: s(v.werte.ort), online: !!v.werte.online, link: s(v.werte.link), stand: s(v.werte.stand) })),
      umlaeufe, vorgaenge,
    };
  });
  return { kontakt: k, name: s(kontakt.werte.name), gemeinschaften: gemeinschaften.sort((a, b) => a.name.localeCompare(b.name, 'de')) };
}

/** Darf der Kontakt dieses Dokument abrufen? Nur, was in seiner Sicht steht. */
export const dokumentErlaubt = (sicht: PortalSicht, ausdruck: string, id: string): boolean =>
  sicht.gemeinschaften.some((g) => g.dokumente.some((d) => d.ausdruck === ausdruck && d.id === id));

/** Einheiten, für die der Kontakt einen Schaden melden kann (heute Eigentum oder Mietvertrag). */
export const meldeEinheiten = (sicht: PortalSicht, gemeinschaft: string): string[] =>
  sicht.gemeinschaften.find((g) => g.id === gemeinschaft)?.einheiten.filter((e) => e.aktuell).map((e) => e.einheit) ?? [];
