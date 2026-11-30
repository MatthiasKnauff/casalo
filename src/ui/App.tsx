// Das Portal: Einrichtung, Anmeldung, Startseite mit den Kacheln und der Rahmen um jedes Modul (Kopfleiste, Reiter, Rückgängig).
import { Ansehen } from './baukasten/ansehen';
import { AppSymbol } from './baukasten/zeichen';
import { designBeobachten, meineWahl } from './unterbau/design';
import { ERSATZ, desktopGewaehlt, desktopWaehlen, handy, handyPlus, handyleistePlaetze, setHandystufe } from './unterbau/geraet';
import { Projektwahl } from './projektwahl';
import { For, Match, Show, Switch, createEffect, createMemo, createSignal, onCleanup, onMount, untrack } from 'solid-js';
import { createStore } from 'solid-js/store';
import { MERKER, Netzfehler, Serverfehler, darf, darfBereich, ich, istAdmin, merkeZustand, modell, ruf, setZustand, wartetLange, zustand, type Zustand } from './unterbau/api';
import { abgelaufen, geraetLeeren, lage, letzteSchritte, rueckgaengig, rueckgaengigBis, sicht, starte, verlauf, wartendAnzahl, wiederholen } from './unterbau/abgleich';
import { MeldenFenster, meineFragen } from './melden';
import { LiveHelfen, LiveTeilen, liveOffen, teiltGerade } from './live';
import { AnmeldungAmHandy, HandyBestaetigen, HandyEinrichten, type HandyVorgang } from './handy';
import { WasIstNeu, neuFuerMich } from './wasistneu';
import { Scheinwerfer, type Schritt } from './baukasten/scheinwerfer';
import { Verlauf } from './baukasten/verlauf';
import { WerDarfHier } from './rechte';
import { AnsichtZeigen, FENSTER, HANDY_APPS, KarteImFensterZeigen, karteVon, kartenZusatz, sichtbar } from './ansichten';
import { Kontextmenue, type Menuepunkt } from './baukasten/kontextmenue';
import { Detailkarte } from './baukasten/detailkarte';
import { Abfolgeleiste } from './baukasten/abfolgeleiste';
import { Kopfleiste } from './baukasten/kopfleiste';
import { Suche, type Seite, type Treffer } from './suche';
import { Hilfe } from './hilfe';
import { setSprung, springeZu, sprung } from './sprung';
import { AppUmgebung } from './baukasten/rahmen';
import { projektId } from './projekt';
import { Uebernahmefenster } from './uebernahme';
import { Aufraeumen } from './aufraeumen';
import { TabelleEinlesen } from './baukasten/tabelleeinlesen';
import { DokumentAblage } from './dokumentablage';
import { KontaktAuswahlFenster } from './kontaktauswahl';
import { FeldSetzen } from './baukasten/feldsetzen';
import { ProjektLoeschen } from './projektloeschen';
import { Druck } from './druck';
import { KiFenster } from './baukasten/ki';
import { Auswahlliste } from './baukasten/auswahlliste';
import { Formular } from './baukasten/formular';
import { Hinweise } from './baukasten/hinweise';
import { hinweis } from './unterbau/meldungen';
import { BUERO_ID, BUNDESLAENDER } from '../module/verwaltung/beipackzettel';
import { MailAnAlleFenster } from './versand';

export function App() {
  const [bereit, setBereit] = createSignal(false);
  const [stoerung, setStoerung] = createSignal('');

  const laden = async () => {
    setStoerung('');
    let z: Zustand;
    try {
      z = await ruf<Zustand>('/api/zustand');
      merkeZustand(z);
    } catch (e) {
      // ohne Netz: mit dem zuletzt bekannten Zustand und den Daten im Gerät weiterarbeiten
      const alt = localStorage.getItem(MERKER);
      if (!(e instanceof Netzfehler) || !alt) { setStoerung((e as Error).message); return; }
      z = JSON.parse(alt) as Zustand;
    }
    setZustand(z);
    if (z.benutzer) { await starte(z); setBereit(true); }
  };
  onMount(laden);

  return (
    <>
      <Show when={zustand()?.umgebung === 'test'}><div class="banner">Testserver – wird {zustand()!.version}</div></Show>
      <Switch fallback={<div class="mitte"><p class="still-text">{stoerung() || 'Casalo wird geladen …'}</p><Show when={stoerung()}><button class="knopf" onClick={laden}>Erneut versuchen</button></Show></div>}>
        {/* Handy: Seiten hinter den QR-Codes der Handy-Anmeldung – auch ohne Anmeldung am Handy */}
        <Match when={zustand() && handyLink.anmelden}><HandyBestaetigen token={handyLink.anmelden!} /></Match>
        <Match when={zustand() && handyLink.einrichten}><HandyEinrichten token={handyLink.einrichten!} /></Match>
        <Match when={zustand() && !zustand()!.eingerichtet}><Einrichtung /></Match>
        <Match when={zustand() && (!zustand()!.benutzer || abgelaufen())}><Anmeldung hinweis={abgelaufen() ? 'Deine Anmeldung ist abgelaufen. Deine Änderungen im Gerät bleiben erhalten.' : ''} /></Match>
        <Match when={bereit() && einzelkarte}><Kartenfenster objekt={einzelkarte![0]!} id={einzelkarte![1]!} /></Match>
        <Match when={bereit()}><Portal /></Match>
      </Switch>
      <Hinweise />
      <Kontextmenue />
      <Uebernahmefenster />
      <Aufraeumen />
      <TabelleEinlesen />
      <Ansehen />
      <KontaktAuswahlFenster />
      <FeldSetzen />
      <ProjektLoeschen />
      <MailAnAlleFenster />
      <KarteImFensterZeigen />
      <Druck />
      <KiFenster />
      <Show when={wartetLange() > 0}><div class="warte" role="status">Einen Moment …</div></Show>
    </>
  );
}

function Einrichtung() {
  const [schritt, setSchritt] = createSignal(1);
  const [w, setW] = createStore({ bueroname: '', bundesland: '', name: '', anmeldename: '', kennwort: '', gemeinschaft: '', g_strasse: '', g_plz: '', g_ort: '', g_iban: '', musterprojekt: true });
  const [fehler, setFehler] = createStore<{ text: string; felder: Record<string, string> }>({ text: '', felder: {} });
  const [laeuft, setLaeuft] = createSignal(false);
  const weiter = async (e: Event) => {
    e.preventDefault();
    setFehler({ text: '', felder: {} });
    if (schritt() === 2) {
      const f: Record<string, string> = {};
      if (!w.name.trim()) f.name = 'Bitte deinen Namen eintragen';
      if (w.anmeldename.trim().length < 2) f.anmeldename = 'Bitte einen Anmeldenamen eintragen';
      if (w.kennwort.length < 10) f.kennwort = 'Das Kennwort braucht mindestens 10 Zeichen';
      if (Object.keys(f).length) { setFehler({ text: '', felder: f }); return; }
    }
    if (schritt() < 4) { setSchritt(schritt() + 1); return; }
    setLaeuft(true);
    try { await ruf('/api/einrichtung', { ...w }); location.reload(); }
    catch (err) {
      const felder = err instanceof Serverfehler ? err.felder ?? {} : {};
      setFehler({ text: Object.keys(felder).length ? '' : (err as Error).message, felder });
      if (Object.keys(felder).length) setSchritt(2);
    } finally { setLaeuft(false); }
  };
  const feld = (name: 'bueroname' | 'name' | 'anmeldename' | 'kennwort' | 'gemeinschaft' | 'g_strasse' | 'g_plz' | 'g_ort' | 'g_iban', titel: string, typ = 'text', auto = 'off') => (
    <div class="feld" classList={{ 'mit-fehler': !!fehler.felder[name] }}>
      <label for={'e-' + name}>{titel}</label>
      <input id={'e-' + name} type={typ} autocomplete={auto} value={w[name]} onInput={(e) => setW(name, e.currentTarget.value)} />
      <Show when={fehler.felder[name]}><div class="feld-fehler">{fehler.felder[name]}</div></Show>
    </div>
  );
  return (
    <div class="mitte">
      <form class="formular" onSubmit={weiter}>
        <Abfolgeleiste bisher eingebettet aktiv={String(schritt())} onWahl={(id) => setSchritt(Number(id))} schritte={[{ id: '1', titel: 'Verwaltung' }, { id: '2', titel: 'Konto' }, { id: '3', titel: 'Gemeinschaft' }, { id: '4', titel: 'Ausprobieren' }]} />
        <Switch>
          <Match when={schritt() === 1}>
            <h1>Casalo einrichten</h1>
            <p class="still-text">Casalo ist neu. In vier Schritten ist es startklar – alles lässt sich später in der Verwaltung ändern.</p>
            {feld('bueroname', 'Name der Hausverwaltung')}
            <div class="feld">
              <label for="e-land">Bundesland</label>
              <Auswahlliste id="e-land" titel="Bundesland" wert={w.bundesland} onWert={(x) => setW('bundesland', x)}
                optionen={[{ wert: '', titel: 'später wählen' }, ...BUNDESLAENDER.map((b) => ({ wert: b, titel: b }))]} />
              <div class="still-text klein-text">Für Feiertage und Landesrecht, später in der Verwaltung änderbar.</div>
            </div>
          </Match>
          <Match when={schritt() === 2}>
            <h1>Dein Konto</h1>
            <p class="still-text">Das erste Konto darf alles (Administrator:in). Weitere Benutzer legst du danach in der Verwaltung an.</p>
            {feld('name', 'Dein Name', 'text', 'name')}
            {feld('anmeldename', 'Anmeldename (z. B. Kürzel oder E-Mail-Adresse)', 'text', 'username')}
            {feld('kennwort', 'Kennwort (mindestens 10 Zeichen)', 'password', 'new-password')}
          </Match>
          <Match when={schritt() === 3}>
            <h1>Erste Gemeinschaft</h1>
            <p class="still-text">Die erste WEG, die du verwaltest – Einheiten, Eigentümer:innen und Kontenrahmen kommen danach. Leer lassen, wenn du erst die Musterdaten ansehen willst.</p>
            {feld('gemeinschaft', 'Name (z. B. WEG Musterstraße 12)')}
            {feld('g_strasse', 'Straße und Hausnummer')}
            <div class="reihe">{feld('g_plz', 'PLZ')}{feld('g_ort', 'Ort')}</div>
            {feld('g_iban', 'IBAN des Hausgeldkontos (freiwillig)')}
          </Match>
          <Match when={schritt() === 4}>
            <h1>Zum Ausprobieren</h1>
            <p class="still-text">Eine Muster-WEG mit sechs Einheiten, Eigentümer:innen, Kontenrahmen, Wirtschaftsplan, Buchungen und Bankumsätzen zeigt, wie alles zusammenhängt – bis zur Jahresabrechnung. Sie lässt sich jederzeit löschen.</p>
            <div class="feld quer">
              <label for="e-muster">Muster-WEG anlegen</label>
              <button type="button" id="e-muster" role="switch" aria-checked={w.musterprojekt} class="schalter" classList={{ aktiv: w.musterprojekt }} onClick={() => setW('musterprojekt', !w.musterprojekt)}><span /></button>
            </div>
          </Match>
        </Switch>
        <Show when={fehler.text}><div class="feld-fehler" role="alert">{fehler.text}</div></Show>
        <div class="reihe">
          <Show when={schritt() > 1}><button type="button" class="knopf" onClick={() => setSchritt(schritt() - 1)}>Zurück</button></Show>
          <button class="knopf haupt" type="submit" disabled={laeuft()}>{schritt() < 4 ? 'Weiter' : 'Einrichten und anmelden'}</button>
        </div>
      </form>
    </div>
  );
}

const handyLink = (() => { const q = new URLSearchParams(location.search); return { anmelden: q.get('handy'), einrichten: q.get('handy-einrichten') }; })();

function Anmeldung(p: { hinweis: string }) {
  // außerhalb des Büronetzes kommt nach dem Kennwort der QR-Code für das Handy (ui/handy.tsx)
  const [handy, setHandy] = createSignal<HandyVorgang | null>(null);
  return (
    <div class="mitte">
      <Show when={handy()} keyed fallback={
      <Formular titel="Casalo" text={p.hinweis || undefined} knopf="Anmelden" pfad="/api/anmelden" onFertig={(a) => { const h = (a as { handy?: HandyVorgang }).handy; if (h) setHandy(h); else location.reload(); }}
        felder={[
          { name: 'anmeldename', titel: 'Anmeldename', auto: 'username' },
          { name: 'kennwort', titel: 'Kennwort', typ: 'password', auto: 'current-password' },
        ]} />}>{(v) => <AnmeldungAmHandy v={v} onZurueck={() => setHandy(null)} />}</Show>
    </div>
  );
}

// Eine Karte im eigenen Browserfenster (?karte=objekt:kennung) – z. B. für den zweiten Bildschirm.
const einzelkarte = new URLSearchParams(location.search).get('karte')?.split(':') ?? null;

function Kartenfenster(p: { objekt: string; id: string }) {
  const m = modell(p.objekt);
  const z = () => { const x = m && sicht[p.objekt]?.[p.id]; return x && !x.geloescht ? x : undefined; };
  createEffect(() => { document.title = `${z()?.werte[m?.anzeigeFeld ?? ''] ?? 'Casalo'}`; });
  return (
    <div class="kartenfenster">
      <Show when={z()} fallback={<div class="mitte"><p class="still-text">Diesen Eintrag gibt es nicht (mehr) oder du darfst ihn nicht sehen.</p></div>}>
        {(zeile) => <Detailkarte modell={m} zeile={zeile()} {...karteVon(p.objekt)} />}
      </Show>
      <div class="status" classList={{ getrennt: lage() === 'getrennt', wartet: wartendAnzahl() > 0 }}><i />{lage() === 'verbunden' ? (wartendAnzahl() ? 'Wird gespeichert …' : 'Alles gespeichert') : 'Ohne Verbindung'}</div>
    </div>
  );
}

function Portal() {
  const z = () => zustand()!;
  // App „aus“ für die Rolle (wie bisher): keine Kachel; die Verwaltung bleibt (Mein Konto, Darstellung gehören jeder:m)
  const module = createMemo(() => z().module.filter((m) => m.id === 'verwaltung' || istAdmin() || darf(`app:${m.id}`, 'lesen')).map((m) => ({ modul: m, ansichten: m.ansichten.filter(sichtbar) })).filter((m) => m.ansichten.length));
  // '' = Startseite mit den Kacheln. Beim Neuladen bleibt man, wo man war; nach dem Anmelden beginnt man auf der Startseite.
  const gemerkt = (() => { try { return sessionStorage.getItem('bp_modul') ?? ''; } catch { return ''; } })();
  const [modulId, setModulIdRoh] = createSignal(gemerkt);
  const setModulId = (id: string) => { setModulIdRoh(id); try { sessionStorage.setItem('bp_modul', id); } catch { /* gesperrt */ } };
  const [ansichtId, setAnsichtId] = createSignal('');
  const modul = () => module().find((m) => m.modul.id === modulId());
  const ansicht = () => modul()?.ansichten.find((a) => a.id === ansichtId() && !a.fenster) ?? modul()?.ansichten.find((a) => !a.fenster);
  // Ansicht mit „fenster“: öffnet ihr Fenster über der gezeigten Ansicht (FENSTER in ansichten.tsx)
  const [fensterId, setFensterId] = createSignal<string | null>(null);
  const ansichtWaehlen = (id: string) => { if (modul()?.ansichten.find((a) => a.id === id)?.fenster) setFensterId(`${modul()!.modul.id}.${id}`); else setAnsichtId(id); };
  const projekte = createMemo(() => Object.values(sicht.projekt ?? {}).filter((x) => !x.geloescht && x.werte.status !== 'archiviert')
    .map((x) => ({ wert: x.id, titel: [x.werte.nummer, x.werte.name].filter(Boolean).join(' · ') })).sort((x, y) => x.titel.localeCompare(y.titel, 'de', { numeric: true })));
  const schluessel = createMemo(() => (ansicht() ? `${modul()!.modul.id}.${ansicht()!.id}` : undefined));
  designBeobachten();
  const [suche, setSuche] = createSignal(false);
  const [hilfe, setHilfe] = createSignal(false);
  // Was ist neu (wie bisher): nach dem Anmelden einmal von selbst, wenn es für dich Neues gibt – sonst über „?“ und das Benutzermenü
  const [wasNeu, setWasNeu] = createSignal(false);
  // „?“ wie bisher als Menü: Hilfe zu dieser App · Was ist neu · Frage stellen · Erkenntnis fürs Wiki · Fehler melden
  const [melden, setMelden] = createSignal<'fehler' | 'frage' | 'live' | null>(null);
  // Live-Hilfe (wie bisher): Helfende (Bereich „System“) sehen am „?“, wer gerade wartet – nur für sie wird nachgesehen
  const [helfen, setHelfen] = createSignal(false);
  const [wartende, setWartende] = createSignal(0);
  const helfer = () => darfBereich('system');
  onMount(() => { const sehen = () => { if (helfer() && document.visibilityState === 'visible') void liveOffen().then((l) => setWartende(l.filter((x) => !x.helfer).length), () => undefined); };
    sehen(); const uhr = setInterval(sehen, 20_000); onCleanup(() => clearInterval(uhr)); });
  const [antworten, setAntworten] = createSignal(0);
  const antwortenZaehlen = () => { void meineFragen().then((l) => setAntworten(l.filter((f) => f.antwort && !f.gelesen).length)).catch(() => undefined); };
  onMount(antwortenZaehlen);
  const hilfeMenue = (): Menuepunkt[] => [
    { zeichen: '📖', titel: 'Hilfe zu dieser App', tun: () => setHilfe(true) },
    { zeichen: '✨', titel: 'Was ist neu', hinweis: neuAnzahl() ? `${neuAnzahl()} neu für dich` : undefined, tun: () => setWasNeu(true) },
    { zeichen: '💬', titel: 'Frage stellen', hinweis: antworten() ? `${antworten()} ${antworten() === 1 ? 'Antwort' : 'Antworten'}` : 'Nachricht mit Foto ans Büro', tun: () => setMelden('frage') },
    { zeichen: '💡', titel: 'Erkenntnis fürs Wiki', hinweis: 'kommt mit der Wiki-App', gesperrt: true },
    { zeichen: '🖥️', titel: 'Live-Hilfe', hinweis: teiltGerade() ? 'du teilst gerade' : 'Bildschirm teilen – das Büro schaut mit', gesperrt: teiltGerade(), tun: () => setMelden('live') },
    { zeichen: '🐞', titel: 'Fehler melden', hinweis: 'kurz beschreiben, gern mit Bildschirmfoto', tun: () => setMelden('fehler') },
    ...(helfer() ? [{ zeichen: '🛟', titel: 'Live-Hilfe geben', hinweis: wartende() ? `${wartende()} ${wartende() === 1 ? 'wartet' : 'warten'}` : 'gerade wartet niemand', tun: () => setHelfen(true) }] : []),
  ];
  const [rundgang, setRundgang] = createSignal<Schritt[] | null>(null);
  const [aeltere, setAeltere] = createSignal<string | null>(null);   // Rückgängig ▾ → „Ältere Stände …“ der Objektart der Ansicht
  const appIds = () => module().map((m) => m.modul.id);
  const neuAnzahl = () => neuFuerMich(appIds()).length;
  createEffect(() => {
    if (!sicht.benutzer?.[ich().id] && !(z().rechte?.benutzer?.lesen === false)) return;   // erst wenn das eigene Konto da ist (Gäste: gleich)
    const schon = (() => { try { return sessionStorage.getItem('bp_neu_gezeigt') === '1'; } catch { return true; } })();
    if (schon || !untrack(neuAnzahl)) return;
    try { sessionStorage.setItem('bp_neu_gezeigt', '1'); } catch { /* gesperrt */ }
    setWasNeu(true);
  });
  const oeffne = (id: string, ansichtId = '') => { setModulId(id); setAnsichtId(ansichtId); };
  // Treffer der Suche: Projekt und Version wählen, Ansicht öffnen, die Ansicht holt den Eintrag ab
  // Seiten und Einstellungen für die Suche – aus den Beipackzetteln (Titel, Abschnitt, Hilfe; bei Einstellungsobjekten die Felder)
  const seiten = createMemo((): Seite[] => module().flatMap(({ modul: z, ansichten }) => ansichten.flatMap((a) => {
    const ort = [z.name, a.abschnitt].filter(Boolean).join(' → ');
    const n = a.objekt ?? a.einstellungen, m = n ? z.objekte.find((o) => o.name === n) : undefined;
    const klein = (t: string) => t.toLowerCase();
    return [
      { modul: z.id, ansicht: a.id, titel: a.titel, unter: `Seite · ${ort}`, worte: klein(`${a.titel} ${ort} ${a.hilfe ?? ''}`) },
      // Einstellungen (ein Eintrag für alles, z. B. Büro, Ablage): jedes Feld einzeln
      ...(m?.einzeln ? m.felder.filter((f) => !f.verborgen).map((f) => ({ modul: z.id, ansicht: a.id, titel: f.titel, unter: `Einstellung · ${ort} → ${a.titel}`, worte: klein(`${f.titel} ${f.gruppe ?? ''} ${a.titel} ${ort}`), stelle: f.titel })) : []),
    ];
  })));
  // Treffer „Seite“: App und Ansicht öffnen, das Feld kurz hervorheben
  const zurSeite = (s: Seite) => {
    oeffne(s.modul, s.ansicht);
    if (!s.stelle) return;
    setTimeout(() => {
      const l = [...document.querySelectorAll<HTMLElement>('.platz-mitte label, .platz-mitte legend, .platz-mitte h3')].find((x) => x.textContent?.trim().startsWith(s.stelle!));
      if (l) { l.scrollIntoView({ block: 'center' }); l.classList.add('treffer-blink'); l.addEventListener('animationend', () => l.classList.remove('treffer-blink'), { once: true }); }
    }, 350);
  };
  const springe = (t: Treffer) => springeZu(t.m.name, t.id, { projekt: t.projekt, version: t.version, modul: t.modul.id, ansicht: t.ansicht });
  // Ein Sprung (aus der Suche oder aus einer Karte) öffnet Modul und Ansicht; den Eintrag holt die Ansicht selbst ab
  createEffect(() => { const s = sprung(); if (s) untrack(() => { oeffne(s.modul, s.ansicht); if (!s.objekt) setSprung(null); }); });
  // Handystufe der geöffneten App (Startseite: alles) – danach richten sich Rechte, Hinweis und das ＋ unten
  createEffect(() => setHandystufe(modul()?.modul.handy ?? (modulId() ? 'lesen' : 'voll')));
  // App-Farbe der geöffneten App als --app (Verlauf und Strich der Flächen in der Darstellung); ohne App der Akzent
  createEffect(() => { const f = modul()?.modul.farbe; if (f) document.documentElement.style.setProperty('--app', f); else document.documentElement.style.removeProperty('--app'); });
  // Leiste unten am Handy (wie im bisherigen Bauportal): bis zu fünf Plätze, je Person in der Darstellung gewählt.
  // Hat die geöffnete App ein ＋, steht es in der Mitte und nimmt den Platz der App selbst ein.
  const plaetze = () => {
    const da = (k: string) => k === 'start' || k === 'suche' || module().some((m) => m.modul.id === k);
    const L = handyleistePlaetze(meineWahl()?.werte.handyleiste).filter(da).slice(0, 5);
    for (const k of ERSATZ) { if (L.length >= 5) break; if (da(k) && !L.includes(k)) L.splice(L.includes('suche') ? L.indexOf('suche') : L.length, 0, k); }
    return L;
  };
  const leiste = () => {
    const P = handyPlus(), L = plaetze().filter((k) => !P || k !== modulId()).slice(0, P ? 4 : 5);
    return P ? [...L.slice(0, Math.ceil(L.length / 2)), '+', ...L.slice(Math.ceil(L.length / 2))] : L;
  };
  const platzTitel = (k: string) => (k === 'start' ? 'Start' : k === 'suche' ? 'Suche' : (module().find((m) => m.modul.id === k)?.modul.name ?? k).replace(/ und .*$/, ''));

  const taste = (e: KeyboardEvent) => {
    const ziel = e.target as HTMLElement;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setSuche(true); return; }   // Suche über alles – auch aus Feldern
    if (!(e.ctrlKey || e.metaKey) || ziel.matches('input, textarea')) return;   // in Feldern gilt das Rückgängig des Browsers
    const k = e.key.toLowerCase();
    if (k === 'z' && !e.shiftKey) { e.preventDefault(); rueckgaengig(); }
    else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); wiederholen(); }
  };
  onMount(() => document.addEventListener('keydown', taste));
  onCleanup(() => document.removeEventListener('keydown', taste));

  const abmelden = async () => {
    if (wartendAnzahl() > 0) { hinweis('Es warten noch Änderungen auf den Server. Bitte erst abmelden, wenn die Verbindung wieder steht.', { art: 'fehler' }); return; }
    try { await ruf('/api/abmelden', {}); } catch { hinweis('Abmelden geht nur mit Verbindung zum Server.', { art: 'fehler' }); return; }
    localStorage.removeItem(MERKER);
    await geraetLeeren();
    location.reload();
  };

  const status = () => lage() === 'verbunden'
    ? (wartendAnzahl() ? 'Wird gespeichert …' : 'Alles gespeichert')
    : lage() === 'laden' ? 'Verbinde …'
    : (wartendAnzahl() ? `Ohne Verbindung – ${wartendAnzahl()} ${wartendAnzahl() === 1 ? 'Änderung wartet' : 'Änderungen warten'}` : 'Ohne Verbindung');

  return (
    <div class="portal">
      <DokumentAblage module={z().module} modul={modul()?.modul} ansicht={ansicht()} />
      <Kopfleiste marke={String(sicht.buero?.[BUERO_ID]?.werte.kurzname || sicht.buero?.[BUERO_ID]?.werte.name || 'Casalo')} aktuell={modul()?.modul.name} onStart={() => { setModulId(''); setAnsichtId(''); }}
        status={{ text: status(), art: lage() === 'getrennt' ? 'getrennt' : wartendAnzahl() > 0 ? 'wartet' : 'gut' }}
        projekt={<Show when={projekte().length || darf('projekt', 'schreiben')}><Projektwahl kartenZusatz={kartenZusatz('projekt')} /></Show>}
        onSuche={() => setSuche(true)} hilfe={hilfeMenue} hilfeNeu={neuAnzahl() + antworten() + wartende()}
        apps={module().map((m) => ({ id: m.modul.id, titel: m.modul.name, zeichen: m.modul.zeichen }))} projektName={projektId() && sicht.projekt?.[projektId()!] ? String(sicht.projekt[projektId()!]!.werte.name ?? '') : ''} onApp={(id) => oeffne(id)}
        benutzer={ich().name} menueFuss={`${String(sicht.rolle?.[ich().rolle]?.werte.titel ?? '')} · Version ${z().version}`}
        benutzerMenue={[{ titel: 'Mein Konto · Kennwort …', tun: () => oeffne('verwaltung', 'konto') }, { titel: 'Darstellung …', tun: () => oeffne('verwaltung', 'darstellung') }, { titel: 'Abmelden', tun: abmelden }]} />
      <main>
        {/* Schlüssel ist der Name der Ansicht: sie bleibt stehen (Auswahl, Suche), auch wenn sich Rechte oder Zustand ändern. */}
        <AppUmgebung.Provider value={{ reiter: () => modul()?.ansichten.filter((a) => a.imMenue !== false || a.id === ansicht()?.id).map((a) => ({ id: a.id, titel: a.titel, abschnitt: a.abschnitt, zeichen: a.zeichen, abgesetzt: !!a.abschnitt && !!modul()?.modul.abgesetzt?.includes(a.abschnitt) })) ?? [], aktiv: () => ansicht()?.id ?? '', onReiter: ansichtWaehlen,
          rueckgaengig: { zurueck: () => verlauf().zurueck > 0, vor: () => verlauf().vor > 0, onZurueck: rueckgaengig, onVor: wiederholen, zahl: () => verlauf().zurueck, letzte: letzteSchritte, onBis: rueckgaengigBis,
            get aeltere() { const o = ansicht()?.objekt; return o ? () => setAeltere(o) : undefined; } },   // je Ansicht neu gelesen (Getter)
          unterMenue: () => <Show when={ansicht()?.bereich}>{(b) => <WerDarfHier bereich={b()} />}</Show> }}>
          <Show when={schluessel()} keyed fallback={
            <div class="start"><div class="start-innen">
              <h1>Guten Tag, {ich().name.split(' ')[0]}</h1>
              <Show when={module().length} fallback={<p class="still-text">Für dich ist noch nichts freigegeben. Bitte wende dich an eine Administratorin oder einen Administrator.</p>}>
                <p class="still-text">Womit möchtest du arbeiten?</p>
                <div class="kacheln" role="list" aria-label="Module">
                  <For each={module()}>{(m) => <button class="kachel app-kachel" role="listitem" onClick={() => { setModulId(m.modul.id); setAnsichtId(''); }}><AppSymbol id={m.modul.id} zeichen={m.modul.zeichen} /><span class="app-kachel-text"><strong>{m.modul.name}</strong><span title={m.modul.beschreibung}>{m.modul.beschreibung}</span></span></button>}</For>
                  <For each={module().flatMap((m) => (m.modul.kacheln ?? []).map((k) => ({ m, k })))}>{(x) => <button class="kachel app-kachel" role="listitem" onClick={() => oeffne(x.m.modul.id, x.k.ansicht)}><AppSymbol id={x.m.modul.id} zeichen={x.k.zeichen} /><span class="app-kachel-text"><strong>{x.k.titel}</strong><span title={x.k.beschreibung}>{x.k.beschreibung}</span></span></button>}</For>
                </div>
              </Show>
            </div>
            <p class="start-version still-text klein-text">{zustand()!.umgebung === 'test' ? `Testserver · wird ${zustand()!.version}` : `Version ${zustand()!.version}`}</p>
            </div>}>
            {(_s: string) => <Show when={handy() && !desktopGewaehlt(modul()!.modul.id) && HANDY_APPS[modul()!.modul.id]} fallback={<>
              <AnsichtZeigen modul={modul()!.modul} ansicht={ansicht()!} />
              {/* am Handy auf die Desktop-Ansicht umgeschaltet: unten ein kleiner Knopf zurück (wie bisher) */}
              <Show when={handy() && desktopGewaehlt(modul()!.modul.id) && HANDY_APPS[modul()!.modul.id]}><button type="button" class="knopf klein mv-zurueck" onClick={() => desktopWaehlen(modul()!.modul.id, false)}>📱 Handy-Ansicht</button></Show></>}>{(eigen) => eigen()()}</Show>}
          </Show>
        </AppUmgebung.Provider>
        <Show when={FENSTER[fensterId() ?? '']} keyed>{(f) => f(() => setFensterId(null), (id: string) => setFensterId(id))}</Show>
      </main>
      <nav class="handyleiste" aria-label="Schnellzugriff" style={{ 'grid-template-columns': `repeat(${leiste().length}, minmax(0, 1fr))` }}>
        <For each={leiste()}>{(k) => (k === '+'
          ? <button class="handyleiste-plus" aria-label={handyPlus()!.titel} title={handyPlus()!.titel} onClick={() => handyPlus()?.tun()}><i><Symbol name="plus" /></i></button>
          : <button classList={{ an: k === 'start' ? !modulId() : modulId() === k }} onClick={() => (k === 'suche' ? setSuche(true) : oeffne(k === 'start' ? '' : k))}><Symbol name={k} />{platzTitel(k)}</button>)}</For>
      </nav>
      <Show when={suche()}><Suche onTreffer={springe} onZu={() => setSuche(false)} seiten={seiten()} onSeite={zurSeite} /></Show>
      <LiveTeilen />
      <Show when={helfen()}><LiveHelfen onZu={() => { setHelfen(false); setWartende(0); }} /></Show>
      <Show when={melden()}>{(art) => <MeldenFenster art={art()} app={modul()?.modul.name ?? ''} version={z().version}
        projekt={projektId() && sicht.projekt?.[projektId()!] ? [sicht.projekt[projektId()!]!.werte.nummer, sicht.projekt[projektId()!]!.werte.name].filter(Boolean).join(' ') : ''}
        onZu={() => { setMelden(null); antwortenZaehlen(); }} onGelesen={antwortenZaehlen} />}</Show>
      <Show when={hilfe()}><Hilfe modul={modul()?.modul} ansicht={ansicht()} onZu={() => setHilfe(false)} neu={neuAnzahl()} onWasNeu={() => { setHilfe(false); setWasNeu(true); }} /></Show>
      <Show when={wasNeu()}><WasIstNeu apps={appIds()} onZu={() => setWasNeu(false)} onZeigen={(n, alle) => {
        // Rundgang (wie bisher): in die App, dann Schritt für Schritt durch ihre Neuigkeiten – ab der gewählten, neueste zuerst
        setWasNeu(false); oeffne(n.app!, n.ansicht ?? '');
        const l = alle.filter((x) => x.app === n.app && x.ansicht === n.ansicht), ab = l.findIndex((x) => x.id === n.id);
        setRundgang([...l.slice(ab), ...l.slice(0, ab)].map((x) => ({ titel: x.titel, text: x.text, ziel: x.ziel, ueber: `Was ist neu · ${x.zeit.slice(8, 10)}.${x.zeit.slice(5, 7)}. ${x.zeit.slice(11, 16)}` })));
      }} /></Show>
      <Show when={rundgang()}>{(r) => <Scheinwerfer schritte={r()} onZu={() => setRundgang(null)} />}</Show>
      <Show when={aeltere()} keyed>{(o) => <Verlauf alle objekt={o} id="" titel={`Ältere Stände – ${modell(o).titelMehrzahl}`} steuerung={{ offen: () => true, zu: () => setAeltere(null) }} />}</Show>
    </div>
  );
}

// Symbole der Handy-Leiste – schlichte Linien, in der Farbe des Textes
const PFADE: Record<string, string> = {
  start: 'M3 11 12 4l9 7v9h-6v-6H9v6H3z',
  bautagebuch: 'M6 3h10l3 3v15H6zM9 9h7M9 13h7M9 17h4',
  bauzeitenplan: 'M4 5h7M7 10h9M10 15h10M4 20h16',
  adressen: 'M5 4h14v16H5zM12 11a2.5 2.5 0 1 0 0-.01M8 17c1-2.5 7-2.5 8 0',
  suche: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5 20 20',
  dateien: 'M3 6h6l2 2h10v11H3z',
  ava: 'M6 3h12v18H6zM9 8h6M9 12h6M9 16h3',
  gebaeudemodell: 'M4 20V9l8-5 8 5v11H4zM9 20v-6h6v6',
  kataloge: 'M5 4h14v16H5zM5 9h14M5 14h14',
  verwaltung: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v3M12 19v3M2 12h3M19 12h3',
  plus: 'M12 5v14M5 12h14',
};
function Symbol(p: { name: string }) {
  return <svg class="symbol" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d={PFADE[p.name] ?? PFADE.start} fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg>;
}
