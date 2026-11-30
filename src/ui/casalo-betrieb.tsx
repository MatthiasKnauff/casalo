// Oberfläche für Versammlung, Objektbetreuung und KI-Telefon über die Bausteine hinaus: Tagesordnung und Abstimmung in der Karte
// der Versammlung, Umlaufbeschluss mit Stimmen, Wartung „erledigt“, Auftrag aus Vorgang, Rechnung buchen, Telefon einrichten.
// Gerechnet wird in den Modulen (versammlung/rechnen.ts) – hier nur zeigen und als Befehle ausführen.
import { For, Show, createMemo, createResource, createSignal } from 'solid-js';
import type { Vorlage, Zeile } from '../kern/befehl';
import { MEHRHEITEN, angenommen, fristGewahrt, stimmrechte, umlaufAuszaehlen, type Mehrheit, type Stimmprinzip } from '../module/versammlung/rechnen';
import { WARTUNG_VORLAGEN } from '../module/betreuung/beipackzettel';
import { datumPlus } from '../kern/datum';
import { ausfuehren, ausfuehrenMehrere, lebende, sicht } from './unterbau/abgleich';
import { darf, neueKennung, ruf } from './unterbau/api';
import { hinweis } from './unterbau/meldungen';
import { projektId } from './projekt';
import { Auswahlliste } from './baukasten/auswahlliste';
import { Dialog } from './baukasten/dialog';
import { Formular } from './baukasten/formular';
import { hole, versenden } from './casalo';
import { Rahmen } from './baukasten/rahmen';
import { betriebskosten, mietkonto, monatsmiete } from '../module/miete/rechnen';
import { euro, geldC } from '../module/buchhaltung/rechnen';

const heute = () => new Date().toISOString().slice(0, 10);
const datumText = (d: unknown) => String(d ?? '').split('-').reverse().join('.');
const kontaktName = (id: unknown) => String(sicht.kontakt?.[String(id ?? '')]?.werte.name ?? '');
const gemeinschaft = () => sicht.projekt?.[projektId() ?? '']?.werte ?? {};
const prinzip = (): Stimmprinzip => (String(gemeinschaft().stimmprinzip || 'kopf') as Stimmprinzip);

// ================= Versammlung =================

/** Karte einer Versammlung: Frist, Tagesordnung, Abstimmung je TOP und Eintrag in die Beschluss-Sammlung. */
export function VersammlungZusatz(p: { v: Zeile }) {
  const schreiben = () => darf('top', 'schreiben');
  const tops = () => hole('top').filter((t) => t.werte.versammlung === p.v.id).sort((a, b) => Number(a.werte.nr ?? 0) - Number(b.werte.nr ?? 0));
  const rechte = createMemo(() => stimmrechte(prinzip(), hole('einheit'), hole('eigentum'), String(p.v.werte.datum ?? heute())));
  const gesamtMea = () => hole('einheit').reduce((s, e) => s + Number(e.werte.mea ?? 0), 0);
  const frist = () => (p.v.werte.einladung_am ? fristGewahrt(String(p.v.werte.einladung_am), String(p.v.werte.datum ?? '')) : null);
  const neuerTop = () => ausfuehren({ objekt: 'top', art: 'anlegen', objektId: neueKennung(), werte: { projekt: projektId()!, versammlung: p.v.id, nr: tops().length + 1, titel: 'Neuer Tagesordnungspunkt', mehrheit: 'einfach' } }, 'TOP anlegen');
  const ublich = () => {
    const vorlage = [['Begrüßung, Feststellung der ordnungsgemäßen Einberufung', 'keine'], ['Bericht der Verwaltung und des Verwaltungsbeirats', 'keine'],
      ['Beschluss über die Abrechnungsspitzen und Anpassung der Vorschüsse aus der Jahresabrechnung (§ 28 Abs. 2 WEG)', 'einfach'],
      ['Beschluss über die Vorschüsse aus dem Wirtschaftsplan (§ 28 Abs. 1 WEG)', 'einfach'], ['Entlastung des Verwaltungsbeirats', 'einfach'], ['Verschiedenes (ohne Beschluss)', 'keine']] as const;
    ausfuehrenMehrere(vorlage.map(([titel, mehrheit], i): Vorlage => ({ objekt: 'top', art: 'anlegen', objektId: neueKennung(), werte: { projekt: projektId()!, versammlung: p.v.id, nr: tops().length + i + 1, titel, mehrheit } })), 'Übliche Tagesordnung');
  };
  /** Einladung an alle, die am Tag Eigentümer:in sind – je Person einmal, mit der Einladung als PDF (oder per Post). */
  const einladen = () => {
    const tag = heute(), personen = [...new Set(hole('eigentum').filter((x) => String(x.werte.von ?? '') <= tag && (!x.werte.bis || String(x.werte.bis) >= tag)).map((x) => String(x.werte.kontakt)))];
    const text = `hiermit laden wir Sie zur ${String(p.v.werte.titel ?? 'Eigentümerversammlung')} am ${datumText(p.v.werte.datum)}${p.v.werte.uhrzeit ? ` um ${String(p.v.werte.uhrzeit)} Uhr` : ''} ein (${String(p.v.werte.ort ?? '')}).${p.v.werte.online && p.v.werte.link ? ` Online teilnehmen: ${String(p.v.werte.link)}` : ''}`;
    versenden(personen.map((k) => ({ kontakt: k, ausdruck: 'versammlung.einladung', eintrag: p.v.id, betreff: `Einladung: ${String(p.v.werte.titel ?? '')} am ${datumText(p.v.werte.datum)}`, kern: text, dokument: 'Einladung mit Tagesordnung und Beschlussvorschlägen' })), 'Einladung senden');
    ausfuehren({ objekt: 'versammlung', art: 'aendern', objektId: p.v.id, werte: { einladung_am: tag, stand: 'eingeladen' } }, 'Einladung versandt');
  };
  const setzen = (t: Zeile, werte: Record<string, unknown>) => ausfuehren({ objekt: 'top', art: 'aendern', objektId: t.id, werte: werte as never }, 'TOP ändern');
  const ergebnisVon = (t: Zeile) => angenommen(String(t.werte.mehrheit || 'einfach') as Mehrheit, { ja: Number(t.werte.ja ?? 0), nein: Number(t.werte.nein ?? 0), enthaltung: Number(t.werte.enthaltung ?? 0),
    jaMea: Number(t.werte.ja_mea ?? 0), gesamtMea: gesamtMea(), alle: rechte().reduce((s, r) => s + r.gewicht, 0) });
  const eingetragen = (t: Zeile) => hole('beschluss').find((b) => b.werte.top === t.id);
  const eintragen = (t: Zeile) => {
    const ok = ergebnisVon(t);
    if (ok === null) return;
    ausfuehrenMehrere([
      { objekt: 'top', art: 'aendern', objektId: t.id, werte: { ergebnis: ok ? 'angenommen' : 'abgelehnt' } },
      { objekt: 'beschluss', art: 'anlegen', objektId: neueKennung(), werte: { projekt: projektId()!, datum: String(p.v.werte.datum ?? heute()), art: 'versammlung',
        ort: `${String(p.v.werte.titel ?? '')}, ${String(p.v.werte.ort ?? '')}, TOP ${String(t.werte.nr ?? '')}`, gegenstand: String(t.werte.titel ?? ''),
        wortlaut: String(t.werte.antrag || t.werte.titel || ''), ergebnis: ok ? 'angenommen' : 'abgelehnt', stimmen: `${Number(t.werte.ja ?? 0)} / ${Number(t.werte.nein ?? 0)} / ${Number(t.werte.enthaltung ?? 0)}`, top: t.id } },
    ], `TOP ${String(t.werte.nr ?? '')} in die Beschluss-Sammlung`);
  };
  const zahl = (t: Zeile, feld: string) => (
    <input class="zahl-eingabe kurz" type="text" inputmode="numeric" aria-label={feld} disabled={!schreiben() || !!eingetragen(t)} value={t.werte[feld] === null || t.werte[feld] === undefined ? '' : String(t.werte[feld])}
      onChange={(e) => setzen(t, { [feld]: e.currentTarget.value === '' ? null : Number(e.currentTarget.value.replace(',', '.')) })} />
  );
  return (
    <>
      <fieldset><legend>Frist und Stimmrecht</legend>
        <p class="still-text">{frist() === null ? 'Einladung noch nicht versandt – die Frist beträgt mindestens drei Wochen (§ 24 Abs. 4 WEG).' : frist() ? `Frist gewahrt (Einladung vom ${datumText(p.v.werte.einladung_am)}).` : `Achtung: Zwischen Einladung (${datumText(p.v.werte.einladung_am)}) und Versammlung liegen keine drei Wochen.`}</p>
        <p class="still-text">Stimmprinzip: {prinzip() === 'kopf' ? 'Kopfprinzip' : prinzip() === 'mea' ? 'nach Miteigentumsanteilen' : 'je Einheit'} · {rechte().length} Stimmrechte · {gesamtMea()} MEA insgesamt</p>
        <Show when={darf('nachricht', 'schreiben') && tops().length}><div class="reihe"><button class="knopf" onClick={einladen}>{p.v.werte.einladung_am ? 'Einladung erneut senden' : 'Einladung senden'}</button></div></Show>
      </fieldset>
      <fieldset><legend>Tagesordnung<span class="anzahl">{tops().length}</span></legend>
        <For each={tops()} fallback={<p class="still-text">Noch keine Tagesordnungspunkte.</p>}>{(t) => {
          const e = () => ergebnisVon(t);
          return (
            <div class="top-zeile">
              <div class="reihe"><b>TOP {String(t.werte.nr ?? '')}</b>
                <input class="feld-eingabe" type="text" aria-label="Gegenstand" disabled={!schreiben() || !!eingetragen(t)} value={String(t.werte.titel ?? '')} onChange={(x) => setzen(t, { titel: x.currentTarget.value })} /></div>
              <textarea class="feld-eingabe" rows="2" aria-label="Beschlussvorschlag" placeholder="Beschlussvorschlag (Wortlaut)" disabled={!schreiben() || !!eingetragen(t)} value={String(t.werte.antrag ?? '')} onChange={(x) => setzen(t, { antrag: x.currentTarget.value })} />
              <div class="reihe">
                <Auswahlliste titel="Mehrheit" wert={String(t.werte.mehrheit || 'einfach')} optionen={MEHRHEITEN.map((m) => ({ wert: m.wert, titel: m.titel.split(' (')[0]! }))} onWert={(w) => setzen(t, { mehrheit: w })} />
                <Show when={t.werte.mehrheit !== 'keine'}>
                  <label class="still-text">Ja {zahl(t, 'ja')}</label><label class="still-text">Nein {zahl(t, 'nein')}</label><label class="still-text">Enth. {zahl(t, 'enthaltung')}</label>
                  <Show when={t.werte.mehrheit === 'qualifiziert'}><label class="still-text">Ja in MEA {zahl(t, 'ja_mea')}</label></Show>
                </Show>
              </div>
              <Show when={t.werte.mehrheit !== 'keine'}>
                <div class="reihe">
                  <span classList={{ ok: e() === true, rot: e() === false }}>{e() === null ? '' : e() ? '✓ angenommen' : '✗ abgelehnt'}</span>
                  <Show when={eingetragen(t)} fallback={<Show when={darf('beschluss', 'schreiben') && (t.werte.ja !== null && t.werte.ja !== undefined)}><button class="knopf klein" onClick={() => eintragen(t)}>In die Beschluss-Sammlung</button></Show>}>
                    {(b) => <span class="still-text">Beschluss Nr. {String(b().werte.nr ?? '')}</span>}
                  </Show>
                </div>
              </Show>
            </div>
          );
        }}</For>
        <Show when={schreiben()}><div class="reihe"><button class="knopf" onClick={neuerTop}>TOP anlegen</button><Show when={!tops().length}><button class="knopf" onClick={ublich}>Übliche Tagesordnung</button></Show></div></Show>
      </fieldset>
    </>
  );
}

/** Karte eines Umlaufbeschlusses: Stimmen je Stimmrecht, Auszählung, Ergebnis in die Beschluss-Sammlung. */
export function UmlaufZusatz(p: { u: Zeile }) {
  const tag = () => String(p.u.werte.versandt || heute());
  const rechte = createMemo(() => stimmrechte(prinzip(), hole('einheit'), hole('eigentum'), tag()));
  const stimmen = () => hole('stimme').filter((s) => s.werte.umlauf === p.u.id).sort((a, b) => String(a.werte.datum ?? '').localeCompare(String(b.werte.datum ?? '')));
  const schluesselVon = (s: Zeile) => (prinzip() === 'kopf' ? String(s.werte.kontakt) : String(s.werte.einheit ?? ''));
  const auszaehlung = createMemo(() => umlaufAuszaehlen(rechte(), stimmen().map((s) => ({ schluessel: schluesselVon(s), stimme: String(s.werte.stimme) }))));
  const mehrheit = () => String(p.u.werte.mehrheit || 'allstimmig') as Mehrheit;
  const ergebnis = () => angenommen(mehrheit(), auszaehlung());
  const offen = () => rechte().filter((r) => !stimmen().some((s) => schluesselVon(s) === r.schluessel));
  const name = (schluessel: string) => (prinzip() === 'kopf' ? kontaktName(schluessel)
    : `${String(sicht.einheit?.[schluessel]?.werte.nr ?? '')} ${hole('eigentum').filter((e) => e.werte.einheit === schluessel && (!e.werte.bis || String(e.werte.bis) >= tag())).map((e) => kontaktName(e.werte.kontakt)).join(', ')}`);
  const abstimmen = (schluessel: string, stimme: string) => {
    const kontakt = prinzip() === 'kopf' ? schluessel : String(hole('eigentum').find((e) => e.werte.einheit === schluessel && (!e.werte.bis || String(e.werte.bis) >= tag()))?.werte.kontakt ?? '');
    if (!kontakt) return;
    ausfuehren({ objekt: 'stimme', art: 'anlegen', objektId: neueKennung(), werte: { projekt: projektId()!, umlauf: p.u.id, kontakt, ...(prinzip() === 'kopf' ? {} : { einheit: schluessel }), stimme, datum: heute(), weg: 'email' } }, 'Stimme eintragen');
  };
  const abschliessen = () => {
    const ok = mehrheit() === 'allstimmig' ? ergebnis() === true : ergebnis() === true;
    const a = auszaehlung();
    ausfuehrenMehrere([
      { objekt: 'umlauf', art: 'aendern', objektId: p.u.id, werte: { stand: ok ? 'zustande' : 'gescheitert' } },
      ...(ok ? [{ objekt: 'beschluss', art: 'anlegen' as const, objektId: neueKennung(), werte: { projekt: projektId()!, datum: heute(), art: 'umlauf', ort: 'Umlaufverfahren (§ 23 Abs. 3 WEG)',
        gegenstand: String(p.u.werte.gegenstand ?? ''), wortlaut: String(p.u.werte.antrag ?? ''), ergebnis: 'angenommen', stimmen: `${a.ja} / ${a.nein} / ${a.enthaltung}`, umlauf: p.u.id } }] : []),
    ], `Umlaufbeschluss „${String(p.u.werte.gegenstand)}“ auswerten`);
  };
  return (
    <fieldset><legend>Stimmen<span class="anzahl">{stimmen().length}</span></legend>
      <p class="still-text">Ja {auszaehlung().ja} · Nein {auszaehlung().nein} · Enthaltung {auszaehlung().enthaltung} · offen {offen().length} von {rechte().length}</p>
      <p classList={{ ok: ergebnis() === true, rot: ergebnis() === false }}>{ergebnis() ? '✓ Die nötige Mehrheit ist erreicht.' : mehrheit() === 'allstimmig' ? 'Zustande kommt der Beschluss nur, wenn alle zustimmen.' : 'Die Mehrheit ist (noch) nicht erreicht.'}</p>
      <ul class="kontakt-projekte"><For each={rechte()}>{(r) => {
        const s = () => stimmen().filter((x) => schluesselVon(x) === r.schluessel).at(-1);
        return <li><span>{name(r.schluessel)}</span>
          <Show when={darf('stimme', 'schreiben') && p.u.werte.stand !== 'zustande' && p.u.werte.stand !== 'gescheitert'} fallback={<span class="still-text">{String(s()?.werte.stimme ?? '–')}</span>}>
            <span class="reihe">
              <For each={['ja', 'nein', 'enthaltung']}>{(w) => <button class="knopf klein" classList={{ haupt: s()?.werte.stimme === w }} onClick={() => abstimmen(r.schluessel, w)}>{w === 'enthaltung' ? 'Enth.' : w === 'ja' ? 'Ja' : 'Nein'}</button>}</For>
            </span>
          </Show></li>;
      }}</For></ul>
      <Show when={darf('beschluss', 'schreiben') && p.u.werte.stand !== 'zustande' && p.u.werte.stand !== 'gescheitert'}>
        <div class="reihe"><button class="knopf haupt" disabled={!!offen().length && ergebnis() !== false} onClick={abschliessen}>Ergebnis feststellen</button></div>
      </Show>
    </fieldset>
  );
}

// ================= Objektbetreuung =================

/** Übliche Pflichtprüfungen und Wartungen für die gewählte Gemeinschaft anlegen (was es schon gibt, bleibt). */
export function wartungenAnlegen(): void {
  const projekt = projektId();
  if (!projekt) { hinweis('Bitte oben eine Gemeinschaft wählen.', { art: 'fehler' }); return; }
  const da = new Set(hole('wartung').map((w) => String(w.werte.titel).toLowerCase()));
  const neu = WARTUNG_VORLAGEN.filter((w) => !da.has(w.titel.toLowerCase()));
  if (!neu.length) { hinweis('Alle üblichen Prüfungen sind schon da.'); return; }
  ausfuehrenMehrere(neu.map((w): Vorlage => ({ objekt: 'wartung', art: 'anlegen', objektId: neueKennung(), werte: { projekt, titel: w.titel, intervall: w.intervall, pflicht: w.pflicht, grundlage: w.grundlage } })), 'Übliche Prüfungen anlegen');
  hinweis(`${neu.length} Prüfungen angelegt – bitte bei jeder das letzte Datum eintragen; was es in dieser Gemeinschaft nicht gibt, löschen.`);
}

export function WartungZusatz(p: { w: Zeile }) {
  const erledigt = () => ausfuehren({ objekt: 'wartung', art: 'aendern', objektId: p.w.id, werte: { letzte: heute(), naechste: datumPlus(heute(), { monate: Number(p.w.werte.intervall || 12) }) } }, 'Wartung erledigt');
  const ueberfaellig = () => !!p.w.werte.naechste && String(p.w.werte.naechste) < heute();
  return (
    <fieldset><legend>Fälligkeit</legend>
      <p classList={{ rot: ueberfaellig() }}>{p.w.werte.naechste ? `${ueberfaellig() ? 'Überfällig seit' : 'Fällig am'} ${datumText(p.w.werte.naechste)}` : 'Noch kein Datum – bitte „zuletzt am“ eintragen oder „Heute erledigt“.'}</p>
      <Show when={darf('wartung', 'schreiben')}><div class="reihe"><button class="knopf haupt" onClick={erledigt}>Heute erledigt</button></div></Show>
    </fieldset>
  );
}

/** Karte eines Vorgangs: Auftrag an einen Dienstleister erteilen (mit Verweis zurück). */
export function VorgangZusatz(p: { v: Zeile }) {
  const [firma, setFirma] = createSignal('');
  const auftraege = () => hole('auftrag').filter((a) => a.werte.vorgang === p.v.id);
  const firmen = () => lebende('kontakt').filter((k) => k.werte.art === 'firma').sort((a, b) => String(a.werte.name).localeCompare(String(b.werte.name), 'de'));
  const erteilen = () => {
    if (!firma()) { hinweis('Bitte den Dienstleister wählen.', { art: 'fehler' }); return; }
    ausfuehrenMehrere([
      { objekt: 'auftrag', art: 'anlegen', objektId: neueKennung(), werte: { projekt: projektId()!, titel: String(p.v.werte.titel ?? ''), firma: firma(), stand: 'erteilt', erteilt: heute(),
        termin: String(p.v.werte.faellig || datumPlus(heute(), { tage: p.v.werte.dringend ? 1 : 14 })), vorgang: p.v.id, beschreibung: String(p.v.werte.beschreibung ?? '') } },
      { objekt: 'vorgang', art: 'aendern', objektId: p.v.id, werte: { stand: 'in_arbeit' } },
    ], 'Auftrag erteilen');
  };
  return (
    <fieldset><legend>Aufträge<span class="anzahl">{auftraege().length}</span></legend>
      <ul class="kontakt-projekte"><For each={auftraege()}>{(a) => <li><span>{kontaktName(a.werte.firma)} · {String(a.werte.stand ?? '')}{a.werte.termin ? ` · bis ${datumText(a.werte.termin)}` : ''}</span></li>}</For></ul>
      <Show when={darf('auftrag', 'schreiben')}>
        <div class="reihe"><Auswahlliste titel="Dienstleister" platzhalter="Dienstleister …" wert={firma() || null} optionen={firmen().map((k) => ({ wert: k.id, titel: `${String(k.werte.name)}${k.werte.gewerk ? ` (${String(k.werte.gewerk)})` : ''}` }))} onWert={setFirma} />
          <button class="knopf" onClick={erteilen}>Auftrag erteilen</button></div>
      </Show>
    </fieldset>
  );
}

/** Karte eines Auftrags: freigegebene Rechnung als Kostenbuchung buchen (Hausgeld- oder Rücklagenkonto). */
export function AuftragZusatz(p: { a: Zeile }) {
  const gebucht = () => hole('buchung').find((b) => b.werte.kennung === `auftrag|${p.a.id}`);
  const konto = () => hole('bankkonto').find((k) => k.werte.art === (p.a.werte.aus_ruecklage ? 'ruecklage' : 'hausgeld')) ?? hole('bankkonto')[0];
  const buchen = () => {
    const w = p.a.werte;
    if (!w.rechnung || !w.kostenart || !konto()) { hinweis('Für die Buchung fehlen Rechnungsbetrag, Kostenart oder ein Bankkonto.', { art: 'fehler' }); return; }
    ausfuehrenMehrere([
      { objekt: 'buchung', art: 'anlegen', objektId: neueKennung(), werte: { projekt: projektId()!, datum: heute(), art: 'kosten', betrag: -Number(w.rechnung), bankkonto: konto()!.id, kostenart: String(w.kostenart),
        text: `${kontaktName(w.firma)}: ${String(w.titel ?? '')}`, beleg: String(w.rechnung_nr ?? ''), ...(w.rechnung_datum ? { belegdatum: String(w.rechnung_datum) } : {}), partner: String(w.firma),
        ...(w.arbeitskosten !== null && w.arbeitskosten !== undefined && w.arbeitskosten !== '' ? { arbeitskosten: Number(w.arbeitskosten) } : {}), kennung: `auftrag|${p.a.id}` } },
      { objekt: 'auftrag', art: 'aendern', objektId: p.a.id, werte: { stand: 'abgerechnet' } },
    ], 'Rechnung buchen');
  };
  return (
    <Show when={darf('buchung', 'schreiben') && p.a.werte.freigegeben}>
      <fieldset><legend>Buchung</legend>
        <Show when={gebucht()} fallback={<><p class="still-text">Bucht {String(p.a.werte.rechnung ?? '–')} € auf „{String(konto()?.werte.name ?? 'kein Konto')}“ (wenn bezahlt; sonst nach dem Kontoauszug zuordnen).</p>
          <div class="reihe"><button class="knopf haupt" onClick={buchen}>Rechnung buchen</button></div></>}>
          {(b) => <p class="still-text">Gebucht als {String(b().werte.nr ?? '')}.</p>}
        </Show>
      </fieldset>
    </Show>
  );
}

// ================= KI-Telefon =================

/** Karte der Telefon-Einstellungen: Kennwort und Schlüssel (verschlüsselt), Stand des Containers, Schlüssel erneuern. */
export function TelefonZusatz() {
  const [z, { refetch }] = createResource(() => ruf<{ geheim: Record<string, boolean>; container: { angemeldet: boolean; text: string; version: string; aktuell: boolean } | null }>('/api/telefon/zustand'));
  const [setzen, setSetzen] = createSignal<{ welches: string; titel: string } | null>(null);
  const zeile = (welches: string, titel: string) => (
    <div class="reihe"><span>{titel}: {z()?.geheim[welches] ? 'gesetzt' : <span class="rot">fehlt</span>}</span><button class="knopf klein" onClick={() => setSetzen({ welches, titel })}>{z()?.geheim[welches] ? 'Ändern' : 'Eintragen'}</button></div>
  );
  return (
    <Show when={darf('telefon', 'schreiben')}>
      <fieldset><legend>Zugänge</legend>
        <Show when={z()}>
          {zeile('sip', 'Kennwort des IP-Telefons (Fritzbox)')}
          {zeile('deepgram', 'Deepgram-Schlüssel (Spracherkennung)')}
          {zeile('claude', 'Claude-Schlüssel (KI)')}
          <p class="still-text">{z()!.container ? (z()!.container!.aktuell ? `Telefon-Container meldet sich: ${z()!.container!.angemeldet ? 'an der Fritzbox angemeldet' : 'nicht angemeldet'}${z()!.container!.text ? ` – ${z()!.container!.text}` : ''}` : 'Der Telefon-Container hat sich seit drei Minuten nicht gemeldet.') : 'Der Telefon-Container hat sich noch nicht gemeldet.'}</p>
          <div class="reihe"><button class="knopf still" onClick={async () => { await ruf('/api/telefon/schluessel-neu', {}); hinweis('Neuer Schlüssel – der Container im selben Stack übernimmt ihn sofort.'); void refetch(); }}>Schlüssel für den Container erneuern</button></div>
        </Show>
      </fieldset>
      <Show when={setzen()}>{(s) =>
        <Dialog titel={s().titel} onAbbrechen={() => setSetzen(null)} knoepfe={<button class="knopf" onClick={() => setSetzen(null)}>Abbrechen</button>}>
          <Formular knopf="Speichern" pfad="/api/telefon/geheimnis" fest={{ welches: s().welches }} felder={[{ name: 'wert', titel: s().titel, typ: 'password', auto: 'new-password' }]}
            onFertig={() => { setSetzen(null); hinweis('Gespeichert – der Telefon-Container übernimmt es innerhalb einer Minute.'); void refetch(); }} />
        </Dialog>}
      </Show>
    </Show>
  );
}

// ================= Mietverwaltung =================

/** Karte eines Mietvertrags: Mietkonto und Betriebskostenabrechnung eines Jahres erstellen (festgehalten, druckbar). */
export function MietvertragZusatz(p: { v: Zeile }) {
  const konto = createMemo(() => mietkonto(p.v, hole('buchung'), heute()));
  const [jahr, setJahr] = createSignal(new Date().getFullYear() - 1);
  const nk = createMemo(() => betriebskosten(jahr(), hole, p.v, gemeinschaft()));
  const vorhanden = () => hole('nkabrechnung').find((x) => x.werte.mietvertrag === p.v.id && String(x.werte.jahr) === String(jahr()));
  const erstellen = () => {
    const r = nk(), alt = vorhanden();
    const werte = { projekt: projektId()!, mietvertrag: p.v.id, jahr: String(jahr()), zeitraum: `${datumText(r.mietzeit.von)} – ${datumText(r.mietzeit.bis)} (${r.mietzeit.tage} Tage)`,
      kosten: euro(r.kosten), vorauszahlung: euro(r.vorauszahlung), ergebnis: euro(r.ergebnis), frist: r.frist, zeilen: JSON.stringify(r.zeilen.map((z) => ({ ...z, einheit: euro(z.einheit), anteil: euro(z.anteil) }))) };
    ausfuehren(alt ? { objekt: 'nkabrechnung', art: 'aendern', objektId: alt.id, werte } : { objekt: 'nkabrechnung', art: 'anlegen', objektId: neueKennung(), werte }, `Betriebskostenabrechnung ${jahr()}`);
    hinweis('Erstellt – drucken unter Miete → Betriebskostenabrechnungen.');
  };
  return (
    <>
      <fieldset><legend>Mietkonto</legend>
        <p>Soll {geldC(konto().soll)} ({konto().monate} Monate) · gezahlt {geldC(konto().gezahlt)} · <span classList={{ rot: konto().saldo > 0 }}>Saldo {geldC(konto().saldo)}</span></p>
        <p class="still-text">Monatsmiete {geldC(monatsmiete(p.v.werte))}. Zahlungen sind Buchungen der Art „Miete“ mit diesem Vertrag.</p>
      </fieldset>
      <fieldset><legend>Betriebskostenabrechnung</legend>
        <div class="reihe"><Auswahlliste titel="Jahr" aussehen="kapsel" vorsatz="Jahr" wert={String(jahr())} optionen={[0, 1, 2, 3].map((i) => String(new Date().getFullYear() - i)).map((j) => ({ wert: j, titel: j }))} onWert={(w) => setJahr(Number(w))} /></div>
        <p class="still-text">Mietzeit {datumText(nk().mietzeit.von)} – {datumText(nk().mietzeit.bis)} · umlegbar {geldC(nk().kosten)} · Vorauszahlungen {geldC(nk().vorauszahlung)} · <b>{nk().ergebnis >= 0 ? `Nachzahlung ${geldC(nk().ergebnis)}` : `Guthaben ${geldC(-nk().ergebnis)}`}</b></p>
        <p class="still-text">Muss bis {datumText(nk().frist)} zugehen (§ 556 Abs. 3 BGB).{nk().zeilen.length ? '' : ' Noch keine umlegbaren Kosten – an den Kostenarten „auf Mieter:innen umlegbar“ ankreuzen.'}</p>
        <Show when={darf('nkabrechnung', 'schreiben') && nk().mietzeit.tage > 0}><div class="reihe"><button class="knopf haupt" onClick={erstellen}>{vorhanden() ? 'Neu erstellen' : 'Erstellen'}</button></div></Show>
      </fieldset>
    </>
  );
}

export function Mietkonten() {
  const zeilen = createMemo(() => hole('mietvertrag').map((v) => ({ v, ...mietkonto(v, hole('buchung'), heute()) })));
  return (
    <Rahmen schluessel="miete.mietkonten" inhalt={<Show when={projektId()} fallback={<section class="blatt"><p class="still-text">Bitte oben eine Gemeinschaft wählen.</p></section>}><section class="blatt">
      <h2>Mietkonten</h2>
      <table class="bericht"><thead><tr><th>Einheit</th><th>Mieter:in</th><th class="zahl">Monatsmiete</th><th class="zahl">Soll</th><th class="zahl">Gezahlt</th><th class="zahl">Saldo</th></tr></thead>
        <tbody><For each={zeilen()} fallback={<tr><td colSpan={6} class="still-text">Noch keine Mietverträge.</td></tr>}>{(x) => <tr>
          <td>{String(sicht.einheit?.[String(x.v.werte.einheit)]?.werte.nr ?? '')}</td><td>{kontaktName(x.v.werte.mieter)}{x.v.werte.ende ? ` (bis ${datumText(x.v.werte.ende)})` : ''}</td>
          <td class="zahl">{geldC(monatsmiete(x.v.werte))}</td><td class="zahl">{geldC(x.soll)}</td><td class="zahl">{geldC(x.gezahlt)}</td><td class="zahl" classList={{ rot: x.saldo > 0 }}>{geldC(x.saldo)}</td></tr>}</For></tbody></table>
    </section></Show>} />
  );
}

// ================= Bank (FinTS) =================

type Abrufantwort = { neu?: number; gesamt?: number; tan?: { hinweis: string; app: boolean; bild: string | null } };

/** Karte eines Bankkontos mit Abruf per FinTS: PIN (verschlüsselt), jetzt abrufen, TAN-Freigabe. */
export function BankkontoZusatz(p: { k: Zeile }) {
  const [z, { refetch }] = createResource(() => p.k.werte.zugang === 'fints' && darf('umsatz', 'schreiben') ? p.k.id : null, (id) => ruf<{ pin: boolean; tanOffen: boolean }>('/api/bank/zustand', { bankkonto: id }));
  const [pinDialog, setPinDialog] = createSignal(false);
  const [tan, setTan] = createSignal<Abrufantwort['tan'] | null>(null);
  const [tanText, setTanText] = createSignal('');
  const [laeuft, setLaeuft] = createSignal(false);
  const abrufen = async (weiter = false) => {
    setLaeuft(true);
    try {
      const a = await ruf<Abrufantwort>('/api/bank/abrufen', { bankkonto: p.k.id, ...(weiter ? { tan: tanText() } : { neu: true }) });
      if (a.tan) { setTan(a.tan); setTanText(''); return; }
      setTan(null);
      hinweis(`${a.neu ?? 0} neue Umsätze abgerufen${a.gesamt && a.gesamt !== a.neu ? ` (${(a.gesamt ?? 0) - (a.neu ?? 0)} waren schon da)` : ''} – zuordnen unter Bank → Bankumsätze.`);
    } catch (err) { hinweis((err as Error).message, { art: 'fehler' }); }
    finally { setLaeuft(false); void refetch(); }
  };
  return (
    <Show when={p.k.werte.zugang === 'fints' && darf('umsatz', 'schreiben')}>
      <fieldset><legend>Abruf per FinTS</legend>
        <p class="still-text">PIN: {z()?.pin ? 'gesetzt' : <span class="rot">fehlt</span>}{p.k.werte.letzter_abruf ? ` · zuletzt abgerufen ${String(p.k.werte.letzter_abruf)}` : ''}</p>
        <div class="reihe"><button class="knopf" onClick={() => setPinDialog(true)}>{z()?.pin ? 'PIN ändern' : 'PIN eintragen'}</button>
          <button class="knopf haupt" disabled={!z()?.pin || laeuft()} onClick={() => void abrufen()}>{laeuft() ? 'Ruft ab …' : 'Jetzt abrufen'}</button></div>
      </fieldset>
      <Show when={pinDialog()}>
        <Dialog titel="PIN für das Online-Banking" onAbbrechen={() => setPinDialog(false)} knoepfe={<button class="knopf" onClick={() => setPinDialog(false)}>Abbrechen</button>}>
          <Formular knopf="Speichern" pfad="/api/bank/pin" fest={{ bankkonto: p.k.id }} text="Die PIN liegt verschlüsselt in Casalo und geht nur an die Bank."
            felder={[{ name: 'pin', titel: 'PIN', typ: 'password', auto: 'new-password' }]} onFertig={() => { setPinDialog(false); hinweis('PIN gespeichert.'); void refetch(); }} />
        </Dialog>
      </Show>
      <Show when={tan()}>{(t) =>
        <Dialog titel="Freigabe der Bank" onAbbrechen={() => setTan(null)}
          knoepfe={<><button class="knopf" onClick={() => setTan(null)}>Abbrechen</button><button class="knopf haupt" disabled={laeuft()} onClick={() => void abrufen(true)}>{t().app ? 'Freigegeben – weiter' : 'TAN senden'}</button></>}>
          <p>{t().hinweis}</p>
          <Show when={t().bild}>{(b) => <img src={b()} alt="TAN-Grafik der Bank" style={{ 'max-width': '240px' }} />}</Show>
          <Show when={!t().app}><div class="feld"><label for="tan-eingabe">TAN</label><input id="tan-eingabe" class="feld-eingabe" type="text" inputmode="numeric" autocomplete="one-time-code" value={tanText()} onInput={(e) => setTanText(e.currentTarget.value)} /></div></Show>
        </Dialog>}
      </Show>
    </Show>
  );
}

/** Karte einer Mahnung: per E-Mail (oder Post) an die Schuldner:in. */
export function MahnungZusatz(p: { m: Zeile }) {
  const kontakt = () => String(sicht.eigentum?.[String(p.m.werte.eigentum ?? '')]?.werte.kontakt ?? '');
  return (
    <Show when={darf('nachricht', 'schreiben') && kontakt() && p.m.werte.stand === 'offen'}>
      <fieldset><legend>Versand</legend><div class="reihe"><button class="knopf" onClick={() => versenden([{ kontakt: kontakt(), ausdruck: 'hausgeld.mahnung', eintrag: p.m.id,
        betreff: `${['', 'Zahlungserinnerung', 'Mahnung', 'Letzte Mahnung'][Number(p.m.werte.stufe)]} – Hausgeld ${String(gemeinschaft().name ?? '')}`,
        kern: `auf Ihrem Hausgeldkonto sind Beträge offen. Bitte überweisen Sie bis ${datumText(p.m.werte.frist)}.`, dokument: 'Aufstellung der offenen Beträge' }], 'Mahnung senden')}>Per E-Mail senden</button></div></fieldset>
    </Show>
  );
}

/** Karte einer Betriebskostenabrechnung: an die Mieter:in senden und den Versand vermerken (Frist § 556 BGB). */
export function NkZusatz(p: { n: Zeile }) {
  const mieter = () => String(sicht.mietvertrag?.[String(p.n.werte.mietvertrag ?? '')]?.werte.mieter ?? '');
  const senden = () => {
    versenden([{ kontakt: mieter(), ausdruck: 'miete.nk', eintrag: p.n.id, betreff: `Betriebskostenabrechnung ${String(p.n.werte.jahr)}`,
      kern: `die Betriebskostenabrechnung für ${String(p.n.werte.jahr)} ist erstellt.`, dokument: `Betriebskostenabrechnung ${String(p.n.werte.jahr)}` }], 'Betriebskostenabrechnung senden');
    ausfuehren({ objekt: 'nkabrechnung', art: 'aendern', objektId: p.n.id, werte: { versandt: heute() } }, 'Versand vermerken');
  };
  return (
    <fieldset><legend>Versand</legend>
      <p classList={{ rot: !p.n.werte.versandt && String(p.n.werte.frist ?? '9999') < heute() }}>{p.n.werte.versandt ? `Versandt am ${datumText(p.n.werte.versandt)}.` : `Muss bis ${datumText(p.n.werte.frist)} zugehen – danach keine Nachforderung mehr (§ 556 Abs. 3 BGB).`}</p>
      <Show when={darf('nachricht', 'schreiben') && mieter()}><div class="reihe"><button class="knopf" onClick={senden}>An die Mieter:in senden</button></div></Show>
    </fieldset>
  );
}

/** Karte eines Kontakts mit Eigentum oder Mietvertrag: Anmeldelink für das Eigentümerportal erzeugen (7 Tage gültig) und weitergeben. */
export function KontaktPortal(p: { k: Zeile }) {
  const hat = () => lebende('eigentum').some((e) => e.werte.kontakt === p.k.id) || lebende('mietvertrag').some((m) => m.werte.mieter === p.k.id);
  const [link, setLink] = createSignal<{ url: string; tage: number } | null>(null);
  const erzeugen = async () => setLink(await ruf<{ url: string; tage: number }>('/api/portal/link', { kontakt: p.k.id }));
  const kopieren = async () => { await navigator.clipboard.writeText(link()!.url); hinweis('Link kopiert.'); };
  return (
    <Show when={hat() && darf('nachricht', 'schreiben')}>
      <fieldset><legend>Eigentümerportal</legend>
        <p class="still-text">Anmeldung im Portal mit einem Link an {String(p.k.werte.email || 'die E-Mail-Adresse')}{p.k.werte.versand === 'portal' ? ' – Dokumente gehen über das Portal.' : '.'} Für ein Telefonat oder zum Ansehen: Link erzeugen und weitergeben.</p>
        <div class="reihe"><button class="knopf" onClick={() => void erzeugen()}>Anmeldelink erzeugen</button></div>
      </fieldset>
      <Show when={link()}>{(l) => (
        <Dialog titel="Anmeldelink für das Portal" onAbbrechen={() => setLink(null)} knoepfe={<>
          <a class="knopf" href={l().url} target="_blank" rel="noopener">Portal so ansehen</a>
          <button class="knopf haupt" onClick={() => void kopieren()}>Kopieren</button>
        </>}>
          <p>Der Link gilt {l().tage} Tage und nur einmal. Wer ihn öffnet, ist als {String(p.k.werte.name)} im Portal angemeldet.</p>
          <p class="portal-text"><code>{l().url}</code></p>
        </Dialog>
      )}</Show>
    </Show>
  );
}
