// Eigentümerportal: die Seite für Eigentümer:innen und Mieter:innen (/portal). Anmelden mit einem Link an die eigene E-Mail-Adresse,
// dann je Gemeinschaft: Einheiten mit Hausgeldkonto, Dokumente (PDF), Abstimmungen im Umlauf, Versammlungen, Schaden melden.
// Was hier steht, rechnet der Server (module/stammdaten/portal.ts) – die Seite zeigt es nur an.
import { For, Match, Show, Switch, createResource, createSignal, onMount } from 'solid-js';
import { datumText } from '../kern/datum';
import { geldC } from '../module/buchhaltung/rechnen';
import type { PortalDokument, PortalGemeinschaft, PortalSicht } from '../module/stammdaten/portal';
import { Dialog } from './baukasten/dialog';
import { Formular } from './baukasten/formular';
import { Hinweise } from './baukasten/hinweise';
import { Kopfleiste } from './baukasten/kopfleiste';
import { PdfAnsicht } from './baukasten/pdfansicht';
import { Serverfehler, ruf } from './unterbau/api';
import { hinweis } from './unterbau/meldungen';

type Sicht = PortalSicht & { verwaltung: { name: string; anschrift: string; telefon: string; email: string; web: string } };

const STAND: Record<string, string> = { neu: 'eingegangen', in_arbeit: 'in Arbeit', wartet: 'wartet', erledigt: 'erledigt', eingeladen: 'eingeladen', durchgefuehrt: 'durchgeführt', protokolliert: 'Protokoll liegt vor' };
const STIMME: Record<string, string> = { ja: 'Ja', nein: 'Nein', enthaltung: 'Enthaltung' };

async function laden(): Promise<Sicht | null> {
  try { return await ruf<Sicht>('/api/portal/sicht'); }
  catch (e) { if (e instanceof Serverfehler && e.status === 401) return null; throw e; }
}

export function Eigentuemerportal() {
  const [bereit, setBereit] = createSignal(false);
  const [linkFehler, setLinkFehler] = createSignal('');
  // Anmeldelink aus der E-Mail: einlösen, dann aus der Adresszeile nehmen (er gilt nur einmal)
  onMount(async () => {
    const t = new URLSearchParams(location.search).get('t');
    if (t) {
      try { await ruf('/api/portal/einloesen', { t }); } catch (e) { setLinkFehler((e as Error).message); }
      history.replaceState(null, '', '/portal');
    }
    setBereit(true);
  });
  const [sicht, { refetch }] = createResource(bereit, async (b) => (b ? laden() : undefined));
  document.title = 'Eigentümerportal';
  return (
    <div class="portal">
      <Switch>
        <Match when={!bereit() || sicht.loading}><div class="mitte"><p class="still-text">Einen Moment …</p></div></Match>
        <Match when={sicht.error}><div class="mitte"><p class="fehler-text">{(sicht.error as Error).message}</p></div></Match>
        <Match when={sicht() === null}><PortalAnmeldung fehler={linkFehler()} /></Match>
        <Match when={sicht()}>{(s) => <PortalInhalt s={s()} neu={() => void refetch()} />}</Match>
      </Switch>
      <Hinweise />
    </div>
  );
}

function PortalAnmeldung(p: { fehler: string }) {
  const [gesendet, setGesendet] = createSignal('');
  return (
    <div class="mitte">
      <Show when={!gesendet()} fallback={<div class="formular"><h1>E-Mail ist unterwegs</h1><p class="still-text">{gesendet()}</p></div>}>
        <Formular titel="Eigentümerportal" text={p.fehler || 'Geben Sie die E-Mail-Adresse ein, die bei Ihrer Hausverwaltung hinterlegt ist. Sie bekommen einen Link, mit dem Sie sich ohne Kennwort anmelden.'}
          knopf="Anmeldelink anfordern" pfad="/api/portal/anmelden" onFertig={(a) => setGesendet(String((a as { text?: string }).text ?? ''))}
          felder={[{ name: 'email', titel: 'E-Mail-Adresse', typ: 'email', auto: 'email' }]} />
      </Show>
    </div>
  );
}

function PortalInhalt(p: { s: Sicht; neu: () => void }) {
  const [gid, setGid] = createSignal(p.s.gemeinschaften[0]?.id ?? '');
  const g = () => p.s.gemeinschaften.find((x) => x.id === gid()) ?? p.s.gemeinschaften[0]!;
  const [dokument, setDokument] = createSignal<PortalDokument | null>(null);
  const [melden, setMelden] = createSignal(false);
  const abmelden = async () => { await ruf('/api/portal/abmelden', {}); location.reload(); };
  return (
    <>
      <Kopfleiste marke={p.s.verwaltung.name || 'Hausverwaltung'} aktuell="Eigentümerportal" onStart={() => window.scrollTo({ top: 0 })} status={{ text: 'Verbunden', art: 'gut' }}
        benutzer={p.s.name} benutzerMenue={[{ titel: 'Abmelden', tun: () => void abmelden() }]} />
      <main class="portal-inhalt">
        <Show when={p.s.gemeinschaften.length > 1}>
          <div class="portal-wahl" role="tablist">
            <For each={p.s.gemeinschaften}>{(x) => <button class="knopf" role="tab" aria-selected={x.id === gid()} classList={{ haupt: x.id === gid() }} onClick={() => setGid(x.id)}>{x.name}</button>}</For>
          </div>
        </Show>
        <header class="portal-kopf"><h1>{g().name}</h1><p class="still-text">{g().anschrift}</p></header>
        <Show when={g().umlaeufe.length}><Umlaeufe g={g()} neu={p.neu} /></Show>
        <Einheiten g={g()} />
        <section class="portal-karte"><h2>Dokumente</h2>
          <Show when={g().dokumente.length} fallback={<p class="still-text">Noch keine Dokumente.</p>}>
            <ul class="portal-liste"><For each={g().dokumente}>{(d) => (
              <li><button class="knopf still" onClick={() => setDokument(d)}>📄 {d.titel}</button><span class="still-text">{d.art} · {datumText(d.datum)}</span></li>
            )}</For></ul>
          </Show>
        </section>
        <Show when={g().versammlungen.length}>
          <section class="portal-karte"><h2>Versammlungen</h2>
            <ul class="portal-liste"><For each={g().versammlungen}>{(v) => (
              <li><span><b>{v.titel}</b> – {datumText(v.datum)}{v.uhrzeit ? `, ${v.uhrzeit} Uhr` : ''}{v.ort ? ` · ${v.ort}` : ''}</span>
                <span class="still-text">{STAND[v.stand] ?? v.stand}<Show when={v.online && v.link && v.stand === 'eingeladen'}> · <a href={v.link} target="_blank" rel="noopener">online teilnehmen</a></Show></span></li>
            )}</For></ul>
          </section>
        </Show>
        <section class="portal-karte"><h2>Schäden und Anliegen</h2>
          <p class="still-text">Melden Sie hier, was in der Wohnanlage zu tun ist. Bei Notfällen (Wasser, Gas, Strom) bitte sofort anrufen{p.s.verwaltung.telefon ? `: ${p.s.verwaltung.telefon}` : ''}.</p>
          <div class="reihe"><button class="knopf haupt" onClick={() => setMelden(true)}>Schaden oder Anliegen melden</button></div>
          <Show when={g().vorgaenge.length}>
            <ul class="portal-liste"><For each={g().vorgaenge}>{(v) => <li><span>{v.titel}{v.einheit ? ` · Einheit ${v.einheit}` : ''}</span><span class="still-text">{datumText(v.eingang)} · {STAND[v.stand] ?? v.stand}</span></li>}</For></ul>
          </Show>
        </section>
        <section class="portal-karte"><h2>Ihre Hausverwaltung</h2>
          <p class="portal-text">{[p.s.verwaltung.name, p.s.verwaltung.anschrift].filter(Boolean).join('\n')}</p>
          <Show when={p.s.verwaltung.telefon}><p class="portal-text">Telefon <a href={`tel:${p.s.verwaltung.telefon}`}>{p.s.verwaltung.telefon}</a></p></Show>
          <Show when={p.s.verwaltung.email}><p class="portal-text">E-Mail <a href={`mailto:${p.s.verwaltung.email}`}>{p.s.verwaltung.email}</a></p></Show>
        </section>
      </main>
      <Show when={dokument()} keyed>{(d) => <DokumentAnsehen d={d} onZu={() => setDokument(null)} />}</Show>
      <Show when={melden()}><Melden g={g()} onZu={(ok) => { setMelden(false); if (ok) p.neu(); }} /></Show>
    </>
  );
}

function Einheiten(p: { g: PortalGemeinschaft }) {
  return (
    <section class="portal-karte"><h2>{p.g.einheiten.length === 1 ? 'Ihre Einheit' : 'Ihre Einheiten'}</h2>
      <table class="bericht">
        <thead><tr><th>Einheit</th><th>Lage</th><th class="zahl">MEA</th><th class="zahl">Fläche</th><th>Zeitraum</th><th class="zahl">Hausgeld offen</th></tr></thead>
        <tbody><For each={p.g.einheiten}>{(e) => (
          <tr classList={{ 'still-text': !e.aktuell }}>
            <td>{e.nr}{e.rolle === 'miete' ? ' (Miete)' : ''}</td><td>{e.lage}</td><td class="zahl">{e.mea || ''}</td><td class="zahl">{e.flaeche ? `${e.flaeche} m²` : ''}</td>
            <td>{e.von ? `seit ${datumText(e.von)}` : ''}{e.bis ? ` bis ${datumText(e.bis)}` : ''}</td>
            <td class="zahl" classList={{ rot: (e.konto?.saldo ?? 0) > 0 }}>{e.konto ? (e.konto.saldo > 0 ? geldC(e.konto.saldo) : e.konto.saldo < 0 ? `Guthaben ${geldC(-e.konto.saldo)}` : 'ausgeglichen') : ''}</td>
          </tr>
        )}</For></tbody>
      </table>
      <For each={p.g.einheiten.filter((e) => e.konto?.offen.length)}>{(e) => (
        <p class="still-text">Einheit {e.nr} – offen: {e.konto!.offen.map((o) => `${o.zeitraum || datumText(o.faellig)} ${geldC(o.offen)}`).join(' · ')}</p>
      )}</For>
    </section>
  );
}

function Umlaeufe(p: { g: PortalGemeinschaft; neu: () => void }) {
  const abstimmen = async (umlauf: string, stimme: string) => {
    await ruf('/api/portal/stimme', { umlauf, stimme });
    hinweis(`Ihre Stimme „${STIMME[stimme]}“ ist eingegangen.`);
    p.neu();
  };
  return (
    <section class="portal-karte portal-hervor"><h2>Abstimmung ohne Versammlung</h2>
      <For each={p.g.umlaeufe}>{(u) => (
        <div class="portal-umlauf">
          <h3>{u.gegenstand}</h3>
          <p class="portal-text">{u.antrag}</p>
          <p class="still-text">Ein Beschluss ohne Versammlung kommt nur zustande, wenn alle zustimmen (§ 23 Abs. 3 WEG).{u.frist ? ` Bitte bis ${datumText(u.frist)} abstimmen.` : ''}
            {u.meine ? ` Ihre Stimme: ${STIMME[u.meine]} – Sie können sie bis zur Frist ändern.` : ''}</p>
          <div class="portal-wahl">
            <For each={['ja', 'nein', 'enthaltung']}>{(s) => <button class="knopf" classList={{ haupt: u.meine === s }} onClick={() => void abstimmen(u.id, s)}>{STIMME[s]}</button>}</For>
          </div>
        </div>
      )}</For>
    </section>
  );
}

function DokumentAnsehen(p: { d: PortalDokument; onZu: () => void }) {
  const adresse = () => `/api/portal/dokument?ausdruck=${encodeURIComponent(p.d.ausdruck)}&id=${encodeURIComponent(p.d.id)}`;
  const [pdf] = createResource(async () => {
    const r = await fetch(adresse());
    if (!r.ok) throw new Error(((await r.json().catch(() => ({}))) as { fehler?: string }).fehler ?? 'Das Dokument lässt sich nicht laden');
    return r.blob();
  });
  return (
    <Dialog titel={p.d.titel} gross onAbbrechen={p.onZu} knoepfe={<>
      <button class="knopf" onClick={p.onZu}>Schließen</button>
      <a class="knopf haupt" href={adresse()} download="">Herunterladen</a>
    </>}>
      <Switch>
        <Match when={pdf.loading}><p class="still-text">Das Dokument wird erstellt …</p></Match>
        <Match when={pdf.error}><p class="fehler-text">{(pdf.error as Error).message}</p></Match>
        <Match when={pdf()}>{(b) => <PdfAnsicht inhalt={b()} titel={p.d.titel} />}</Match>
      </Switch>
    </Dialog>
  );
}

function Melden(p: { g: PortalGemeinschaft; onZu: (ok: boolean) => void }) {
  const einheiten = () => p.g.einheiten.filter((e) => e.aktuell);
  const [einheit, setEinheit] = createSignal(einheiten().length === 1 ? einheiten()[0]!.einheit : '');
  const [titel, setTitel] = createSignal(''), [text, setText] = createSignal(''), [dringend, setDringend] = createSignal(false);
  const [fehler, setFehler] = createSignal('');
  const senden = async () => {
    try {
      await ruf('/api/portal/meldung', { gemeinschaft: p.g.id, einheit: einheit(), titel: titel(), beschreibung: text(), dringend: dringend() });
      hinweis('Danke – Ihre Meldung ist bei der Hausverwaltung eingegangen.');
      p.onZu(true);
    } catch (e) { setFehler((e as Error).message); }
  };
  return (
    <Dialog titel="Schaden oder Anliegen melden" onAbbrechen={() => p.onZu(false)} geaendert={() => !!(titel() || text())} knoepfe={<>
      <button class="knopf" onClick={() => p.onZu(false)}>Abbrechen</button>
      <button class="knopf haupt" disabled={!titel().trim()} onClick={() => void senden()}>Melden</button>
    </>}>
      <div class="portal-felder">
        <Show when={einheiten().length > 1}>
          <div class="feld"><label>Betrifft</label><div class="portal-wahl">
            <button class="knopf" classList={{ haupt: einheit() === '' }} onClick={() => setEinheit('')}>Gemeinschaftseigentum</button>
            <For each={einheiten()}>{(e) => <button class="knopf" classList={{ haupt: einheit() === e.einheit }} onClick={() => setEinheit(e.einheit)}>Einheit {e.nr}</button>}</For>
          </div></div>
        </Show>
        <div class="feld"><label for="m-titel">Worum geht es?</label><input id="m-titel" value={titel()} onInput={(e) => setTitel(e.currentTarget.value)} placeholder="z. B. Licht im Treppenhaus defekt" /></div>
        <div class="feld"><label for="m-text">Beschreibung (wo, seit wann …)</label><textarea id="m-text" rows={5} value={text()} onInput={(e) => setText(e.currentTarget.value)} /></div>
        <label class="haken-zeile"><input type="checkbox" checked={dringend()} onChange={(e) => setDringend(e.currentTarget.checked)} /> dringend</label>
        <Show when={fehler()}><div class="feld-fehler" role="alert">{fehler()}</div></Show>
      </div>
    </Dialog>
  );
}
