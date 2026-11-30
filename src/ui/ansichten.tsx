// Ansichten der Module. Die Ansicht eines Objekts kommt von selbst (ObjektAnsicht: Baum, Tabelle, Detailkarte im Rahmen).
// Hier steht nur, was ein Modul darüber hinaus zeigt – und was es an den Bausteinen über die Stellschrauben einstellt.
import { AuftragZusatz, BankkontoZusatz, KontaktPortal, MahnungZusatz, MietvertragZusatz, NkZusatz, Mietkonten, TelefonZusatz, UmlaufZusatz, VersammlungZusatz, VorgangZusatz, WartungZusatz, wartungenAnlegen } from './casalo-betrieb';
import { BuchungZusatz, EinheitEigentuemer, Hausgeldkonten, Jahresabrechnung, Lastschriftlauf, PlanBearbeiten, Salden, SonderumlageZusatz, Steuer35a, UmsatzBuchen, Vermoegensbericht, kontenrahmenAnlegen, kontoauszugEinlesen, vorschlaegeBuchen, vorschlagSpalte } from './casalo';
import { MeineUnterschrift } from './baukasten/unterschrift';
import { HandyGeraete } from './handy';
import { FeldEingabe } from './baukasten/feld';
import { MeinPostfach } from './versand';
import { BueroLogo } from './buerologo';
import { Darstellungsseite } from './designwahl';
import { KontaktOben, Kontaktwege, mitAnsprechpartner } from './kontaktwege';
import { Nachschlagen } from './baukasten/nachschlagen';
import { For, Show, createMemo, createSignal, type JSX } from 'solid-js';
import type { Ansicht, Beipackzettel } from '../kern/modul';
import type { Zeile } from '../kern/befehl';
import { ausfuehren, ausfuehrenMehrere, gemerkt, sicht, lebende, rueckgaengig, verlauf, verweisname } from './unterbau/abgleich';
import { ausdrucke, darf, darfBereich, ich, istAdmin, modell, neueKennung, ruf, zustand } from './unterbau/api';
import { verantwortlichVon, gewaehlteVersion, projektId, waehleVersion } from './projekt';
import { versionenBauen } from './baukasten/versionen';
import type { Versionsweg } from '../kern/modul';
import { Auswahlliste } from './baukasten/auswahlliste';
import { Dialog } from './baukasten/dialog';
import { Formular } from './baukasten/formular';
import { hinweis } from './unterbau/meldungen';
import type { Anpassung } from './baukasten/anpassung';
import { Detailkarte, inEigenemFenster } from './baukasten/detailkarte';
import { Rahmen } from './baukasten/rahmen';
import { ObjektAnsicht } from './objektansicht';
import { AlleDateien, DateienAnsicht, OrdnerFenster } from './dateien';
import { druckOeffnen, layoutOeffnen } from './druck';
import { LayoutBearbeiten } from './layouteditor';
import { Updates } from './updates';
import { AufbauAnsicht } from './aufbau';
import { KiEinrichten } from './baukasten/ki';
import { springeZu } from './sprung';
import { aufraeumenOeffnen } from './aufraeumen';
import { adressenEinlesen } from './adresseneinlesen';
import { EingangAnsicht } from './dokumentablage';
import { kontaktAuswahl } from './kontaktauswahl';
import { PruefSchluessel } from './pruefki';
import { MailVersand, NachrichtAnhaenge } from './versand';
import { Rechte } from './rechte';
import { karteImFenster, setKarteImFenster } from './kartendialog';

const rolle = (id: unknown) => sicht.rolle?.[String(id ?? '')]?.werte;

// ---------- Projekte: wer arbeitet mit ----------
function Mitglieder(p: { projekt: Zeile }) {
  const darfAendern = () => darf('projekt_mitglied', 'schreiben');
  const eintrag = (benutzerId: string) => Object.values(sicht.projekt_mitglied ?? {}).find((m) => m.werte.projekt === p.projekt.id && m.werte.benutzer === benutzerId);
  const leute = createMemo(() => lebende('benutzer').filter((b) => !b.werte.gesperrt).sort((a, b) => String(a.werte.name).localeCompare(String(b.werte.name), 'de')));
  const schalten = (b: Zeile) => {
    const e = eintrag(b.id);
    const kopf = { objekt: 'projekt_mitglied', objektId: e?.id ?? neueKennung() };
    const wo = `„${b.werte.name}“ – Gemeinschaft „${p.projekt.werte.name}“`;
    if (!e) ausfuehren({ ...kopf, art: 'anlegen', werte: { projekt: p.projekt.id, benutzer: b.id } }, `Mitglied ${wo} hinzufügen`);
    else if (e.geloescht) ausfuehren({ ...kopf, art: 'wiederherstellen' }, `Mitglied ${wo} hinzufügen`);
    else ausfuehren({ ...kopf, art: 'loeschen' }, `Mitglied ${wo} entfernen`);
  };
  return (
    <fieldset>
      <legend>Wer arbeitet mit</legend>
      <p class="still-text klein-text">Zuständige sehen diese Gemeinschaft und alles, was daran hängt.</p>
      <ul class="schaltliste">
        <For each={leute()}>{(b) => {
          const alle = () => rolle(b.werte.rolle)?.alle_projekte === true;
          const an = () => { const e = eintrag(b.id); return !!e && !e.geloescht; };
          return (
            <li>
              <span><strong>{String(b.werte.name)}</strong><small>{String(rolle(b.werte.rolle)?.titel ?? '')}{alle() ? ' – sieht alle Gemeinschaften' : ''}</small></span>
              <Show when={!alle()}>
                <button type="button" role="switch" aria-checked={an()} aria-label={`${b.werte.name} ist Mitglied`} class="schalter" classList={{ aktiv: an() }} disabled={!darfAendern()} onClick={() => schalten(b)}><span /></button>
              </Show>
            </li>
          );
        }}</For>
      </ul>
    </fieldset>
  );
}

// ---------- Projekte: Beteiligte aus den Adressen ----------
function Beteiligte(p: { projekt: Zeile }) {
  const schreiben = () => darf('projekt_kontakt', 'schreiben');
  const name = (id: unknown) => String(sicht.kontakt?.[String(id)]?.werte.name ?? '(Kontakt nicht sichtbar)');
  const eintraege = createMemo(() => lebende('projekt_kontakt').filter((e) => e.werte.projekt === p.projekt.id).sort((a, b) => name(a.werte.kontakt).localeCompare(name(b.werte.kontakt), 'de')));
  const frei = createMemo(() => {
    const drin = new Set(eintraege().map((e) => e.werte.kontakt));
    return lebende('kontakt').filter((k) => !drin.has(k.id)).map((k) => ({ wert: k.id, titel: [k.werte.name, k.werte.gewerk].filter(Boolean).join(' – ') })).sort((a, b) => a.titel.localeCompare(b.titel, 'de'));
  });
  const dazu = (kontaktId: string) => {
    const alt = Object.values(sicht.projekt_kontakt ?? {}).find((e) => e.geloescht && e.werte.projekt === p.projekt.id && e.werte.kontakt === kontaktId);
    const titel = `„${name(kontaktId)}“ an der Gemeinschaft „${p.projekt.werte.name}“ beteiligen`;
    if (alt) ausfuehren({ objekt: 'projekt_kontakt', art: 'wiederherstellen', objektId: alt.id }, titel);
    else ausfuehren({ objekt: 'projekt_kontakt', art: 'anlegen', objektId: neueKennung(), werte: { projekt: p.projekt.id, kontakt: kontaktId, aufgabe: String(sicht.kontakt?.[kontaktId]?.werte.gewerk ?? '') } }, titel);
  };
  return (
    <Show when={darf('projekt_kontakt', 'lesen')}>
      <fieldset>
        <legend>Beteiligte</legend>
        <p class="still-text klein-text">Firmen, Personen und Behörden aus den Adressen, die an dieser Gemeinschaft mitwirken.</p>
        <ul class="schaltliste">
          <For each={eintraege()}>{(e) => (
            <li>
              <span class="beteiligt">
                <strong>{name(e.werte.kontakt)}</strong>
                <input aria-label={`Aufgabe von ${name(e.werte.kontakt)}`} placeholder="Aufgabe in der Gemeinschaft" value={String(e.werte.aufgabe ?? '')} readOnly={!schreiben()}
                  onKeyDown={(x) => { if (x.key === 'Enter') x.currentTarget.blur(); }}
                  onChange={(x) => ausfuehren({ objekt: 'projekt_kontakt', art: 'aendern', objektId: e.id, werte: { aufgabe: x.currentTarget.value.trim() } }, `Aufgabe von „${name(e.werte.kontakt)}“ ändern`)} />
                <Auswahlliste titel={`Vergabe an ${name(e.werte.kontakt)}`} wert={String(e.werte.vergabe ?? '')} gesperrt={!schreiben()}
                  optionen={modell('projekt_kontakt').felder.find((f) => f.name === 'vergabe')!.optionen!.map((o) => ({ wert: o.wert, titel: o.wert ? o.titel : 'Vergabe …' }))}
                  onWert={(w) => ausfuehren({ objekt: 'projekt_kontakt', art: 'aendern', objektId: e.id, werte: { vergabe: w } }, `Vergabe an „${name(e.werte.kontakt)}“ ändern`)} />
              </span>
              <Show when={darf('projekt_kontakt', 'loeschen')}>
                <button class="knopf klein still" aria-label={`${name(e.werte.kontakt)} entfernen`} title="Entfernen"
                  onClick={() => ausfuehren({ objekt: 'projekt_kontakt', art: 'loeschen', objektId: e.id }, `„${name(e.werte.kontakt)}“ aus Gemeinschaft „${p.projekt.werte.name}“ entfernen`)}>×</button>
              </Show>
            </li>
          )}</For>
        </ul>
        <Show when={schreiben() && darf('kontakt', 'lesen')}>
          <Auswahlliste titel="Kontakt hinzufügen" platzhalter="+ Kontakt hinzufügen …" optionen={frei()} wert={null} onWert={dazu} />
        </Show>
      </fieldset>
    </Show>
  );
}

// ---------- Adressen: ein Kontakt als Kachel ----------
/** Kachel eines Projekts: Nummer und Stand, Name, Bauherr:in, Baustelle – darunter, was es im Projekt schon gibt. */
function ProjektKachel(p: { projekt: Zeile }) {
  const w = () => p.projekt.werte;
  const status = () => modell('projekt').felder.find((f) => f.name === 'status')?.optionen?.find((o) => o.wert === w().status)?.titel;
  const zahl = (objekt: string) => gemerkt(objekt, 'je-projekt', () => { const m = new Map<string, number>(); for (const z of lebende(objekt)) m.set(String(z.werte.projekt), (m.get(String(z.werte.projekt)) ?? 0) + 1); return m; }).get(p.projekt.id) ?? 0;
  const inhalt = () => [[zahl('projekt_mitglied'), 'Mitwirkende:r', 'Mitwirkende']]
    .filter(([n]) => Number(n) > 0).map(([n, e, m]) => `${n} ${n === 1 ? e : m}`).join(' · ');
  return (
    <div class="kontakt-kachel projekt-kachel">
      <span class="leise">{[w().nummer, status()].filter(Boolean).join(' · ')}</span>
      <strong>{String(w().name ?? '')}</strong>
      <Show when={verantwortlichVon(w(), sicht.benutzer)}>{(n) => <span>{n()}</span>}</Show>
      <Show when={w().ort || w().strasse}><span class="leise">{[w().strasse, [w().plz, w().ort].filter(Boolean).join(' ')].filter(Boolean).join(', ')}</span></Show>
      <Show when={inhalt()}><span class="leise klein-text">{inhalt()}</span></Show>
    </div>
  );
}

function KontaktKachel(p: { kontakt: Zeile }) {
  const w = () => p.kontakt.werte;
  const art = () => modell('kontakt').felder.find((f) => f.name === 'art')?.optionen?.find((o) => o.wert === w().art)?.titel;
  const tel = (t: unknown) => String(t ?? '').replace(/[^\d+]/g, '');
  return (
    <div class="kontakt-kachel">
      <strong>{String(w().name ?? '')}</strong>
      <span class="leise">{[art(), w().gewerk].filter(Boolean).join(' · ')}</span>
      <Show when={w().ansprechpartner}><span>{String(w().ansprechpartner)}</span></Show>
      <Show when={w().ort}><span class="leise">{[w().plz, w().ort].filter(Boolean).join(' ')}</span></Show>
      <span class="kontakt-wege">
        <Show when={w().telefon}><a href={`tel:${tel(w().telefon)}`}>☎ {String(w().telefon)}</a></Show>
        <Show when={w().mobil}><a href={`tel:${tel(w().mobil)}`}>📱 {String(w().mobil)}</a></Show>
        <Show when={w().email}><a href={`mailto:${String(w().email)}`}>✉ {String(w().email)}</a></Show>
      </span>
    </div>
  );
}

// ---------- Adressen: in welchen Projekten ein Kontakt beteiligt ist – dazunehmen (＋) und lösen (✕) wie bisher ----------
function KontaktProjekte(p: { kontakt: Zeile }) {
  const vergabe = (w: unknown) => modell('projekt_kontakt').felder.find((f) => f.name === 'vergabe')?.optionen?.find((o) => o.wert === w)?.titel;
  const schreiben = () => darf('projekt_kontakt', 'schreiben');
  const liste = () => lebende('projekt_kontakt').filter((b) => b.werte.kontakt === p.kontakt.id)
    .map((b) => ({ b, projekt: sicht.projekt?.[String(b.werte.projekt)] })).filter((x) => x.projekt && !x.projekt.geloescht)
    .sort((a, b) => String(a.projekt!.werte.nummer ?? '').localeCompare(String(b.projekt!.werte.nummer ?? ''), 'de', { numeric: true }));
  const pname = (z: Zeile) => [z.werte.nummer, z.werte.name].filter(Boolean).join(' · ');
  const frei = () => { const drin = new Set(liste().map((x) => x.projekt!.id)); return lebende('projekt').filter((z) => !drin.has(z.id)).sort((a, b) => pname(a).localeCompare(pname(b), 'de', { numeric: true })).map((z) => ({ wert: z.id, titel: pname(z) })); };
  const dazu = (pid: string) => {
    const alt = Object.values(sicht.projekt_kontakt ?? {}).find((e) => e.geloescht && e.werte.projekt === pid && e.werte.kontakt === p.kontakt.id);
    const titel = `„${String(p.kontakt.werte.name ?? '')}“ an der Gemeinschaft beteiligen`;
    if (alt) ausfuehren({ objekt: 'projekt_kontakt', art: 'wiederherstellen', objektId: alt.id }, titel);
    else ausfuehren({ objekt: 'projekt_kontakt', art: 'anlegen', objektId: neueKennung(), werte: { projekt: pid, kontakt: p.kontakt.id, aufgabe: String(p.kontakt.werte.gewerk ?? '') } }, titel);
  };
  return (
    <fieldset>
      <legend>Gemeinschaften<span class="anzahl">{liste().length}</span></legend>
      <Show when={liste().length} fallback={<p class="still-text klein-text">An keiner Gemeinschaft beteiligt, die du siehst.</p>}>
        <ul class="kontakt-projekte"><For each={liste()}>{(x) => (
          <li><button class="verweis" onClick={() => springeZu('projekt', x.projekt!.id)}>{pname(x.projekt!)}</button>
            <span class="still-text klein-text">{[x.b.werte.aufgabe, vergabe(x.b.werte.vergabe)].filter(Boolean).join(' · ')}</span>
            <Show when={darf('projekt_kontakt', 'loeschen')}><button type="button" class="knopf klein still" aria-label={`Von der Gemeinschaft lösen: ${pname(x.projekt!)}`} title="Von der Gemeinschaft lösen (Rückgängig möglich)"
              onClick={() => ausfuehren({ objekt: 'projekt_kontakt', art: 'loeschen', objektId: x.b.id }, `„${String(p.kontakt.werte.name ?? '')}“ von der Gemeinschaft lösen`)}>✕</button></Show></li>
        )}</For></ul>
      </Show>
      <Show when={schreiben() && frei().length}><Auswahlliste titel="Gemeinschaft aus der Liste dazunehmen" platzhalter="Gemeinschaft aus der Liste wählen …" wert={null} optionen={frei()} onWert={(w) => { if (w) dazu(w); }} /></Show>
    </fieldset>
  );
}

// ---------- Adressen: Schriftverkehr mit einem Kontakt (wie bisher Reiter „Schriftverkehr“) – alle Mails der Versandstelle an ihn ----------
function KontaktSchriftverkehr(p: { kontakt: Zeile }) {
  const adressen = () => new Set([p.kontakt.werte.email, ...lebende('kontaktweg').filter((w) => w.werte.kontakt === p.kontakt.id).flatMap((w) => [w.werte.art === 'email' ? w.werte.wert : '', w.werte.email])]
    .map((x) => String(x ?? '').trim().toLowerCase()).filter((x) => x.includes('@')));
  const zeit = (n: Zeile) => String(n.werte.verschickt_am || n.werte.faellig || '');
  const liste = () => lebende('nachricht').filter((n) => n.werte.kontakt === p.kontakt.id || adressen().has(String(n.werte.an ?? '').trim().toLowerCase())).sort((a, b) => zeit(b).localeCompare(zeit(a)));
  const stand = (w: unknown) => modell('nachricht').felder.find((f) => f.name === 'stand')?.optionen?.find((o) => o.wert === w)?.titel ?? '';
  return (
    <fieldset>
      <legend>Schriftverkehr<span class="anzahl">{liste().length}</span></legend>
      <Show when={liste().length} fallback={<p class="still-text klein-text">Noch keine Mails an diesen Kontakt (Bieteranfragen, Erinnerungen, Mail an alle …).</p>}>
        <ul class="kontakt-projekte"><For each={liste()}>{(n) => (
          <li><button class="verweis" onClick={() => inEigenemFenster(modell('nachricht'), n.id)}>{String(n.werte.betreff ?? '')}</button>
            <span class="still-text klein-text">{[zeit(n).slice(0, 10).split('-').reverse().join('.'), stand(n.werte.stand), n.werte.projekt ? verweisname('projekt', String(n.werte.projekt)) : ''].filter(Boolean).join(' · ')}</span></li>
        )}</For></ul>
      </Show>
    </fieldset>
  );
}

// ---------- Projekte: Ordner auf dem Dateiserver zuordnen ----------
function OrdnerWahl(p: { projekt: Zeile }) {
  const [offen, setOffen] = createSignal(false);
  return (
    <Show when={darf('projekt', 'schreiben')}>
      <div><button class="knopf" onClick={() => setOffen(true)}>Ordner auf dem Dateiserver wählen …</button></div>
      <Show when={offen()}>
        <OrdnerFenster start={String(p.projekt.werte.ordner ?? '')} onZu={() => setOffen(false)}
          onWahl={(pfad) => { setOffen(false); ausfuehren({ objekt: 'projekt', art: 'aendern', objektId: p.projekt.id, werte: { ordner: pfad } }, `Ordner von „${p.projekt.werte.name}“ zuordnen`); }} />
      </Show>
    </Show>
  );
}

// ---------- Verwaltung: Verbindung zur Ablage ----------
function AblageVerbindung() {
  const m = () => modell('ablage');
  const z = () => sicht.ablage?.[m().einzeln!];
  const [lage, setLage] = createSignal<{ eingerichtet: boolean; kennwortGesetzt: boolean; nurLesen: boolean } | null>(null);
  const [ergebnis, setErgebnis] = createSignal<{ gut: boolean; text: string } | null>(null);
  const [kennwort, setKennwort] = createSignal(false);
  const holeLage = () => ruf<{ eingerichtet: boolean; kennwortGesetzt: boolean; nurLesen: boolean }>('/api/ablage/zustand').then(setLage, () => undefined);
  void holeLage();
  const pruefen = async () => {
    setErgebnis({ gut: true, text: 'Verbindung wird geprüft …' });
    try { const r = await ruf<{ ordner: number; dateien: number }>('/api/ablage/pruefen', {}); setErgebnis({ gut: true, text: `Verbindung steht. In der Freigabe liegen ${r.ordner} Ordner und ${r.dateien} Dateien.` }); }
    catch (e) { setErgebnis({ gut: false, text: (e as Error).message }); }
  };
  return (
    <Rahmen schluessel="verwaltung.ablage" inhalt={<section class="blatt frei"><Show when={z()} fallback={<p class="still-text">Wird geladen …</p>}>{(zeile) => (
      <Detailkarte modell={m()} zeile={zeile()} zusatz={() => (
        <fieldset>
          <legend>Kennwort und Prüfung</legend>
          
          <Show when={lage()?.nurLesen}><p class="hinweis-kasten">Testserver: Die Ablage wird hier nur gelesen. Auf dem Dateiserver wird nichts angelegt, geändert oder gelöscht.</p></Show>
          <div class="reihe"><button class="knopf" onClick={() => setKennwort(true)}>Kennwort eintragen …</button><button class="knopf haupt" onClick={pruefen}>Verbindung prüfen</button></div>
          <Show when={ergebnis()}>{(e) => <p classList={{ 'feld-fehler': !e().gut, 'gut-text': e().gut }} role="status">{e().text}</p>}</Show>
          <Show when={kennwort()}>
            <Dialog titel="Kennwort für den Dateiserver" onAbbrechen={() => setKennwort(false)} knoepfe={<button class="knopf" onClick={() => setKennwort(false)}>Abbrechen</button>}>
              <Formular knopf="Speichern" pfad="/api/ablage/kennwort" felder={[{ name: 'kennwort', titel: 'Kennwort des Benutzers auf dem Dateiserver', typ: 'password', auto: 'new-password' }]}
                onFertig={() => { setKennwort(false); hinweis('Kennwort gespeichert.'); void holeLage(); }} />
            </Dialog>
          </Show>
        </fieldset>
      )} />
    )}</Show><AblageRollen /></section>} />
  );
}

// ---------- Verwaltung: Ablageordner je Rolle (kern/ablageordner) – Vorgabe des Büros oder fest ----------
function AblageRollen() {
  const rollen = () => zustand()!.module.flatMap((m) => m.ablagerollen ?? []);
  const arten = (rolle: string) => zustand()!.module.flatMap((m) => [...(m.dokumentarten ?? []).filter((d) => d.rolle === rolle).map((d) => d.titel), ...(m.ausdrucke ?? []).filter((a) => a.rolle === rolle).map((a) => `${a.titel} (Ausdruck)`)]);
  const regel = (rolle: string) => lebende('ablageregel').find((x) => x.werte.rolle === rolle);
  const setze = (rolle: string, werte: { ordner?: string; fest?: boolean }) => {
    const r = regel(rolle);
    if (r) ausfuehren({ objekt: 'ablageregel', art: 'aendern', objektId: r.id, werte }, 'Ablageordner einstellen');
    else ausfuehren({ objekt: 'ablageregel', art: 'anlegen', objektId: neueKennung(), werte: { rolle, ordner: '', fest: false, ...werte } }, 'Ablageordner einstellen');
  };
  const schreiben = () => darf('ablageregel', 'schreiben');
  return (
    <fieldset>
      <legend>Ablage je Dokumentart</legend>
      <p class="still-text klein-text">Beim Ablegen wird der Ordner nur vorgeschlagen; eine andere Wahl merkt sich das Projekt. Leer: Vorschlag wie im Projektordner A481. „fest“: Es wird immer dieser Ordner genommen. Platzhalter: {'{projekt} {lv} {gewerk} {firma} {datum}'}.</p>
      <table class="ablagerollen">
        <thead><tr><th>Rolle</th><th>Ordner im Ordner der Gemeinschaft</th><th>fest</th></tr></thead>
        <tbody>
          <For each={rollen()}>{(r) => (
            <tr>
              <td>{r.titel}<small class="still-text">{arten(r.id).join(' · ')}</small></td>
              <td><input value={String(regel(r.id)?.werte.ordner ?? '')} placeholder={r.ordner} disabled={!schreiben()} aria-label={`Ordner für ${r.titel}`}
                onChange={(e) => setze(r.id, { ordner: e.currentTarget.value.trim() })} /></td>
              <td><input type="checkbox" checked={regel(r.id)?.werte.fest === true} disabled={!schreiben()} aria-label={`${r.titel} fest`}
                onChange={(e) => setze(r.id, { fest: e.currentTarget.checked })} /></td>
            </tr>
          )}</For>
        </tbody>
      </table>
    </fieldset>
  );
}

// ---------- Verwaltung: Kennwort eines Benutzers setzen ----------
function KennwortSetzen(p: { benutzer: Zeile }) {
  const [offen, setOffen] = createSignal(false);
  return (
    <Show when={istAdmin()}>
      <fieldset>
        <legend>Anmeldung</legend>
        <p class="still-text klein-text">Neue Benutzer können sich erst anmelden, wenn ein Kennwort gesetzt ist. Sie ändern es danach selbst über das Menü oben rechts.</p>
        <div><button class="knopf" onClick={() => setOffen(true)}>Kennwort setzen …</button></div>
      </fieldset>
      <Show when={offen()}>
        <Dialog titel={`Kennwort für ${p.benutzer.werte.name}`} onAbbrechen={() => setOffen(false)} knoepfe={<button class="knopf" onClick={() => setOffen(false)}>Abbrechen</button>}>
          <Formular knopf="Kennwort setzen" pfad="/api/kennwort" fest={{ benutzerId: p.benutzer.id }}
            text="Andere Anmeldungen dieses Benutzers werden dabei beendet."
            felder={[{ name: 'kennwort', titel: 'Neues Kennwort (mindestens 10 Zeichen)', typ: 'password', auto: 'new-password' }]}
            onFertig={() => { setOffen(false); hinweis(`Kennwort für ${p.benutzer.werte.name} gesetzt.`); }} />
        </Dialog>
      </Show>
    </Show>
  );
}

// ---------- Verwaltung: Bürodaten (gibt es genau einmal) ----------
function Buero() {
  const m = () => modell('buero');
  const z = () => sicht.buero?.[m().einzeln!];
  return <Rahmen schluessel="verwaltung.buero" inhalt={<section class="blatt frei"><Show when={z()} fallback={<p class="still-text">Bürodaten werden geladen …</p>}>{(zeile) => <Detailkarte modell={m()} zeile={zeile()} zusatz={() => <BueroLogo />} />}</Show></section>} />;
}

// Für mich: eigenes Konto (Kennwort) und Darstellung (Design) – für jede:n, wie im bisherigen Bauportal
function MeinKonto() {
  const rolle = () => String(sicht.rolle?.[ich().rolle]?.werte.titel ?? '');
  return <Rahmen schluessel="verwaltung.konto" inhalt={<section class="blatt frei">
    <h2>{ich().name}</h2><p class="still-text">{rolle()} · angemeldet als {ich().anmeldename}</p>
    <Formular titel="Kennwort ändern" knopf="Kennwort ändern" pfad="/api/kennwort" text="Auf anderen Geräten wirst du dabei abgemeldet."
      felder={[
        { name: 'altesKennwort', titel: 'Bisheriges Kennwort', typ: 'password', auto: 'current-password' },
        { name: 'kennwort', titel: 'Neues Kennwort (mindestens 10 Zeichen)', typ: 'password', auto: 'new-password' },
      ]}
      onFertig={() => hinweis('Kennwort geändert.')} />
    <h3>Erinnerungen</h3>
    <p class="still-text klein-text">Setzt du im Bautagebuch eine Frist (Mangel, Aufgabe, Weisung), kommt am Tag der Frist eine Erinnerung – gebündelt über den Postausgang.{String(sicht.benutzer?.[ich().id]?.werte.email ?? '').includes('@') ? '' : ' Dafür fehlt noch deine E-Mail-Adresse (Verwaltung → Benutzer).'}</p>
    <FeldEingabe feld={modell('benutzer').felder.find((f) => f.name === 'erinnerung')!} wert={sicht.benutzer?.[ich().id]?.werte.erinnerung ?? ''}
      onWert={(w) => void ruf('/api/konto/einstellung', { feld: 'erinnerung', wert: w ?? '' }).then(() => hinweis('Gespeichert.'), (e: Error) => hinweis(e.message, { art: 'fehler' }))} />
    <HandyGeraete einrichten />
    <MeineUnterschrift />
    <MeinPostfach />
  </section>} />;
}
function Darstellung() {
  return <Rahmen schluessel="verwaltung.darstellung" inhalt={<Darstellungsseite />} />;
}

const EIGENE: Record<string, () => JSX.Element> = { 'buchhaltung.salden': Salden, 'hausgeld.konten': Hausgeldkonten, 'abrechnung.jahresabrechnung': Jahresabrechnung, 'abrechnung.vermoegen': Vermoegensbericht, 'abrechnung.steuer': Steuer35a, 'miete.mietkonten': Mietkonten, 'verwaltung.konto': MeinKonto, 'verwaltung.darstellung': Darstellung, 'verwaltung.rechte': () => <Rahmen schluessel="verwaltung.rechte" inhalt={<Rechte />} />, 'verwaltung.buero': Buero, 'verwaltung.ablage': AblageVerbindung, 'verwaltung.mail': MailVersand, 'verwaltung.updates': Updates, 'verwaltung.aufbau': AufbauAnsicht, 'dateien.dateien': DateienAnsicht, 'dateien.alle': AlleDateien, 'dateien.eingang': EingangAnsicht };
// Was die Module an den Bausteinen einstellen – nur über die vorgesehenen Stellschrauben (baukasten/anpassung.ts).
// Mehrere wählen: ein Feld für alle setzen und die Auswahl als Excel – dazu kommt vom Baustein der Papierkorb
const ANPASSUNG: Record<string, Anpassung> = {
  // Hausverwaltung (ui/casalo.tsx): GoBD an der Buchung, Kontenrahmen, Kontoauszug und Buchen, Wirtschaftsplan, Lastschrift, Sonderumlage
  buchung: { kartenZusatz: (z) => <BuchungZusatz b={z} />, zelle: (f, z) => (f.name === 'festgeschrieben' ? <span>{z.werte.festgeschrieben ? '🔒' : ''}</span> : undefined) },
  kostenart: { knoepfe: () => (darf('kostenart', 'schreiben') ? [{ titel: 'Kontenrahmen anlegen', zeichen: 'liste', gruppe: 'Kostenarten', tun: () => kontenrahmenAnlegen() }] : []) },
  umsatz: {
    kartenZusatz: (z) => <UmsatzBuchen u={z} />,
    zelle: (f, z) => (f.name === 'vorschlag' ? <span>{vorschlagSpalte(z)}</span> : undefined),
    knoepfe: () => (darf('umsatz', 'schreiben') ? [{ titel: 'Kontoauszug einlesen …', zeichen: 'datei_hoch', gruppe: 'Bank', haupt: true, tun: () => kontoauszugEinlesen() },
      { titel: 'Sichere Vorschläge buchen', zeichen: 'haken', gruppe: 'Bank', tun: () => vorschlaegeBuchen() }] : []),
  },
  wirtschaftsplan: { kartenZusatz: (z) => <PlanBearbeiten plan={z} /> },
  lastschrift: { kartenZusatz: (z) => <Lastschriftlauf lauf={z} /> },
  sonderumlage: { kartenZusatz: (z) => <SonderumlageZusatz s={z} /> },
  einheit: { kartenZusatz: (z) => <EinheitEigentuemer e={z} /> },
  versammlung: { kartenZusatz: (z) => <VersammlungZusatz v={z} /> },
  umlauf: { kartenZusatz: (z) => <UmlaufZusatz u={z} /> },
  vorgang: { kartenZusatz: (z) => <VorgangZusatz v={z} /> },
  auftrag: { kartenZusatz: (z) => <AuftragZusatz a={z} /> },
  wartung: { kartenZusatz: (z) => <WartungZusatz w={z} />,
    knoepfe: () => (darf('wartung', 'schreiben') ? [{ titel: 'Übliche Prüfungen anlegen', zeichen: 'liste', gruppe: 'Wartung', tun: () => wartungenAnlegen() }] : []) },
  telefon: { kartenZusatz: () => <TelefonZusatz /> },
  mietvertrag: { kartenZusatz: (z) => <MietvertragZusatz v={z} /> },
  bankkonto: { kartenZusatz: (z) => <BankkontoZusatz k={z} /> },
  mahnung: { kartenZusatz: (z) => <MahnungZusatz m={z} /> },
  nkabrechnung: { kartenZusatz: (z) => <NkZusatz n={z} /> },
  projekt: {
    kachel: (z) => <ProjektKachel projekt={z} />,   // Projekte als Karten (wie im bisherigen Bauportal)
    kartenZusatz: (z) => <><OrdnerWahl projekt={z} /><Beteiligte projekt={z} /><Mitglieder projekt={z} /></>,
    zelle: (f, z) => (f.name === 'status' ? <span class={`marke-${z.werte.status}`}>{f.optionen!.find((o) => o.wert === z.werte.status)?.titel}</span> : undefined),
  },
  nachricht: { kartenZusatz: (z) => <NachrichtAnhaenge nachricht={z} /> },
  // Fehler & Fragen: das Bildschirmfoto der Meldung (verkleinert, nur für den Bereich „System“)
  meldung: { kartenZusatz: (z) => <Show when={z.werte.bild === true}><img class="meldung-bild" src={`/api/meldung/${z.id}/bild`} alt="Bildschirmfoto zur Meldung" /></Show> },
  drucklayout: { kartenZusatz: (z) => <LayoutBearbeiten layout={z} oeffnen={layoutOeffnen} objektVon={(id) => zustand()!.module.flatMap((x) => x.ausdrucke ?? []).find((x) => x.id === id)?.objekt} /> },
  kontakt: {
    kachel: (z) => <KontaktKachel kontakt={z} />,
    kartenZusatz: (z) => <KontaktPortal k={z} />,
    // wie im bisherigen Bauportal: oben Anrufen, E-Mail, Route, Ins Handy
    kartenOben: (z) => <KontaktOben kontakt={z} />,
    // weitere Kontaktwege jeweils unter dem ersten Eintrag ihrer Art; ohne Gruppe Ansprechpartner:in (Privatperson) stehen Ansprechpartner:innen unter der Anschrift
    kartenEinschub: { 'Ansprechpartner:in': (z) => <Kontaktwege kontakt={z} art="person" />, mobil: (z) => <Kontaktwege kontakt={z} art="telefon" />, web: (z) => <Kontaktwege kontakt={z} art="email" />,
      Anschrift: (z) => <><Kontaktwege kontakt={z} art="anschrift" /><Show when={!mitAnsprechpartner(z)}><Kontaktwege kontakt={z} art="person" /></Show></> },
    kartenReiter: (z) => [{ titel: 'Gemeinschaften', inhalt: () => <KontaktProjekte kontakt={z} /> }, ...(darf('nachricht', 'lesen') ? [{ titel: 'Schriftverkehr', inhalt: () => <KontaktSchriftverkehr kontakt={z} /> }] : [])],
    knoepfe: () => [...(darf('kontakt', 'schreiben') ? [{ titel: 'Einlesen …', zeichen: 'datei_hoch', gruppe: 'Datei', rechts: true, tun: () => adressenEinlesen() }] : []), ...(darf('kontakt', 'loeschen') ? [{ titel: 'Aufräumen', zeichen: 'aufraeumen', gruppe: 'Liste', tun: () => aufraeumenOeffnen() }] : [])],
    auswahl: kontaktAuswahl,   // mehrere wählen: Projekt, Ändern, Ausgeben, Zusammenführen
  },
  ki_anbindung: { kartenZusatz: (z) => <KiEinrichten anbindung={z} /> },
  pruefzugang: { kartenZusatz: (z) => <PruefSchluessel zugang={z} /> },
  benutzer: {
    kartenZusatz: (z) => <><KennwortSetzen benutzer={z} /><HandyGeraete benutzer={z.id} /></>,
    zelle: (f, z) => (f.name === 'gesperrt' && z.werte.gesperrt ? <span class="marke-gesperrt">gesperrt</span> : undefined),
  },
};

// Anpassung je Objekt; eine einzelne Ansicht kann darüber eigene Stellschrauben haben (Schlüssel „modul.ansicht“, z. B. die 3D-Ansicht der Bauteile)
// und eine ganze App eigene für alle ihre Ansichten (Schlüssel „modul“, z. B. AVA: Kopf des LV und Ablauf)
const anpassung = (objekt: string, ansicht?: string): Anpassung => ({ ...ANPASSUNG[objekt], ...(ansicht ? { ...MODUL_ANPASSUNG[ansicht.split('.')[0]!], ...ANSICHT_ANPASSUNG[ansicht] } : {}), kartenZusatz: kartenZusatz(objekt) });
const MODUL_ANPASSUNG: Record<string, Anpassung> = {};

/** Karte im Fenster (kartendialog.ts): dieselbe Karte mit ihren Stellschrauben. Jede Änderung ist sofort ein Schritt; OK schließt,
 *  Abbrechen nimmt mit Rückfrage alle Schritte zurück, die im Fenster gemacht wurden. */
export function KarteImFensterZeigen() {
  return <Show when={karteImFenster()} keyed>{(k) => {
    const m = modell(k.objekt), a = anpassung(k.objekt), start = verlauf().zurueck;
    const zeile = () => sicht[k.objekt]?.[k.id];
    const schritte = () => Math.max(0, verlauf().zurueck - start);
    const zu = () => setKarteImFenster(null);
    const verwerfen = () => { for (let i = schritte(); i > 0; i--) rueckgaengig(); zu(); };
    return <Dialog titel={k.titel} breit onAbbrechen={verwerfen} geaendert={() => schritte() > 0}
      knoepfe={<><button type="button" class="knopf" data-abbrechen onClick={verwerfen}>Abbrechen</button><button type="button" class="knopf haupt" onClick={zu}>OK</button></>}>
      <Show when={zeile()} fallback={<p class="still-text">Nicht (mehr) vorhanden.</p>}>{(z) =>
        <Detailkarte modell={m} zeile={z()} ohneKopf ohneRahmen zusatz={k.nurGruppen ? undefined : a.kartenZusatz} oben={k.ohneOben || k.nurGruppen ? undefined : a.kartenOben} einschub={a.kartenEinschub} reiter={k.nurGruppen ? undefined : a.kartenReiter} nurGruppen={k.nurGruppen} />}</Show>
    </Dialog>;
  }}</Show>;
}
const ANSICHT_ANPASSUNG: Record<string, Anpassung> = {
};
/** Unter der Karte: was das Modul dort ergänzt, und – für alles, was sich drucken lässt – der Weg zum Ausdruck. */
export const kartenZusatz = (objekt: string) => (z: Zeile): JSX.Element => <>
  {ANPASSUNG[objekt]?.kartenZusatz?.(z)}
  <For each={ausdrucke(objekt).filter((a) => !a.verzeichnis)}>{(a) => <div class="karte-fuss"><button class="knopf" onClick={() => druckOeffnen(a.id, z.id)}>⎙ Drucken / PDF{ausdrucke(objekt).filter((a) => !a.verzeichnis).length > 1 ? ` – ${a.titel}` : ''}</button></div>}</For>
</>;

/** Alles, was ein Modul der Karte eines Objekts mitgibt – auch für die Karte im eigenen Fenster. */
export const karteVon = (objekt: string) => ({ zusatz: kartenZusatz(objekt), oben: ANPASSUNG[objekt]?.kartenOben, einschub: ANPASSUNG[objekt]?.kartenEinschub, reiter: ANPASSUNG[objekt]?.kartenReiter });

export function sichtbar(a: Ansicht): boolean {
  if (a.bereich && !darfBereich(a.bereich)) return false;
  return a.objekt ? darf(a.objekt, 'lesen') : true;
}

// Ansicht, die zum oben gewählten Projekt gehört – bei Modulen mit Versionen zusätzlich zur gewählten Version.
/** Links oben über den Ansichten einer App, in allen ihren Ansichten gleich (Ausschreibung: die Suche wie bisher). */
const LINKS_OBEN: Record<string, () => JSX.Element> = {};

function ProjektAnsicht(p: { modul: Beipackzettel; ansicht: Ansicht }) {
  const m = modell(p.ansicht.objekt!);
  const schluessel = `${p.modul.id}.${p.ansicht.id}`;
  const bereich = zustand()!.module.flatMap((x) => x.versionen ?? []).find((v) => v.bereich === m.versionsBereich);
  const projekt = () => { const id = projektId(); const z = id ? sicht.projekt?.[id] : undefined; return z && !z.geloescht ? z : undefined; };
  const versionen = createMemo(() => (!bereich || !projekt() ? [] : lebende('version').filter((v) => v.werte.projekt === projekt()!.id && v.werte.bereich === bereich.bereich)
    .sort((x, y) => String(x.werte.name).localeCompare(String(y.werte.name), 'de', { numeric: true }))));
  const aktiv = createMemo(() => { const g = projekt() && bereich ? gewaehlteVersion(projekt()!.id, bereich.bereich) : undefined; return versionen().find((v) => v.id === g) ?? versionen().find((v) => v.werte.gueltig) ?? versionen()[0]; });
  const vorlagen = () => (!bereich ? [] : lebende('version').filter((v) => v.werte.bereich === bereich.bereich && v.werte.projekt !== projekt()?.id)
    .map((v) => ({ wert: v.id, titel: `${sicht.projekt?.[String(v.werte.projekt)]?.werte.name ?? 'Gemeinschaft'} – ${v.werte.name}` })).sort((x, y) => x.titel.localeCompare(y.titel, 'de')));
  const neu = async (weg: Versionsweg, name: string, vorlage?: string) => {
    const pr = projekt()!.id, id = neueKennung();
    if (weg === 'leer') ausfuehren({ objekt: 'version', art: 'anlegen', objektId: id, werte: { projekt: pr, bereich: bereich!.bereich, name, gueltig: !versionen().some((v) => v.werte.gueltig), notiz: '' } }, `Version „${name}“ anlegen`);
    else {
      // Kopieren macht der Server in einem Stück (alle Einträge oder keiner) – das geht nur mit Verbindung.
      try { await ruf('/api/version/kopieren', { vorgang: neueKennung(), quelle: weg === 'kopie' ? aktiv()!.id : vorlage, projekt: pr, name, versionId: id }); }
      catch (e) { hinweis(`Version nicht angelegt: ${(e as Error).message}`, { art: 'fehler' }); return; }
    }
    waehleVersion(pr, bereich!.bereich, id);
  };
  // Versionen links oben in der Gliederung (wie im bisherigen Bauportal); die Dialoge hängen einmal an der Seite
  const appOben = LINKS_OBEN[p.modul.id];
  const linksOben = () => <>{appOben?.()}{versionen_?.Wahl()}</>;
  const versionen_ = bereich ? versionenBauen({
    get titel() { return bereich!.titel; }, get versionen() { return versionen(); }, get aktiv() { return aktiv()?.id ?? null; },
    wege: bereich.wege, get darfAendern() { return darf('version', 'schreiben'); }, vorlagen,
    onWahl: (id) => waehleVersion(projekt()!.id, bereich!.bereich, id), onNeu: neu,
    onGueltig: (id) => ausfuehren({ objekt: 'version', art: 'aendern', objektId: id, werte: { gueltig: true } }, 'Version gültig machen'),
    onUmbenennen: (id, name) => ausfuehren({ objekt: 'version', art: 'aendern', objektId: id, werte: { name } }, 'Version umbenennen'),
    verlauf: zustand()!.module.flatMap((z) => z.objekte).filter((o) => o.versionsBereich === bereich.bereich).map((o) => ({ objekt: o.name, feld: 'version' })),
    // mit der Version gehen ihre Einträge (Leistungen, Bauteile …) – sonst blieben sie verwaist liegen
    onLoeschen: (id) => ausfuehrenMehrere([
      ...zustand()!.module.flatMap((z) => z.objekte).filter((o) => o.versionsBereich === bereich!.bereich)
        .flatMap((o) => lebende(o.name).filter((x) => x.werte.version === id).map((x) => ({ objekt: o.name, art: 'loeschen' as const, objektId: x.id }))),
      { objekt: 'version', art: 'loeschen', objektId: id },
    ], 'Version löschen'),
  }) : null;
  const leer = (text: string) => <div class="mitte"><p class="still-text">{text}</p></div>;
  // Leere Seite wie im bisherigen Bauportal: großer Titel, ein Satz, ein Knopf
  const leerAnlegen = () => (
    <div class="mitte leer-seite">
      <h2>„{bereich!.titel}“ gibt es für {String(projekt()?.werte.name ?? 'diese Gemeinschaft')} noch nicht</h2>
      <p class="still-text">Neu anlegen – leer, aus einer vorhandenen Version oder aus einer anderen Gemeinschaft.</p>
      <Show when={darf('version', 'schreiben')}><div><button class="knopf haupt" onClick={() => versionen_?.oeffneNeu()}>{bereich!.titel} anlegen …</button></div></Show>
    </div>
  );
  // Listen ohne Versionen und ohne eigene Seite: auch über alle Projekte (Schalter über der Liste, gemerkt je Ansicht)
  const umfangMoeglich = !bereich && !anpassung(m.name, schluessel).mitte && !anpassung(m.name, schluessel).fest;   // mit festem Zusammenhang (z. B. eine Türliste) nur im Projekt
  const [alle, setAlle] = createSignal(umfangMoeglich && (() => { try { return localStorage.getItem(`bp.umfang.${schluessel}`) === 'alle'; } catch { return false; } })());
  const umfang = (a: boolean) => { setAlle(a); try { localStorage.setItem(`bp.umfang.${schluessel}`, a ? 'alle' : 'projekt'); } catch { /* gesperrt */ } };
  const umfangLeiste = () => (
    <div class="umfang-leiste">
      <div class="auswahl" role="radiogroup" aria-label="Umfang">
        <button type="button" role="radio" aria-checked={!alle()} classList={{ aktiv: !alle() }} disabled={!projekt()} onClick={() => umfang(false)}>Diese Gemeinschaft</button>
        <button type="button" role="radio" aria-checked={alle()} classList={{ aktiv: alle() }} onClick={() => umfang(true)}>Alle Gemeinschaften</button>
      </div>
      <Show when={alle()}><span class="still-text klein-text">Gegliedert nach Gemeinschaft – du siehst die Gemeinschaften, in denen du mitarbeitest.</span></Show>
    </div>
  );
  return (
    <Show when={!alle()} fallback={
      <ObjektAnsicht schluessel={`${schluessel}.alle`} modell={m} baum={[m.projektFeld!, ...(p.ansicht.baum ?? [])]} anpassung={anpassung(m.name, schluessel)} unterMenue={umfangLeiste()}
        fest={() => ({ ...p.ansicht.filter })} />}>
    <Show when={projekt()} fallback={<Rahmen schluessel={schluessel} unterMenue={umfangMoeglich ? umfangLeiste() : undefined} inhalt={leer('Bitte oben eine Gemeinschaft wählen.')} />}>
      <Show when={!bereich || aktiv()} fallback={<Rahmen schluessel={schluessel} unterMenue={versionen_!.Dialoge()} linksOben={linksOben}
        inhalt={leerAnlegen()} />}>
        <ObjektAnsicht schluessel={schluessel} modell={m} baum={p.ansicht.baum} linksFilter={p.ansicht.linksFilter} suchArten={p.ansicht.suchArten} anpassung={anpassung(m.name, schluessel)} unterMenue={bereich ? versionen_!.Dialoge() : umfangMoeglich ? umfangLeiste() : undefined} linksOben={appOben || versionen_ ? linksOben : undefined}
          fest={() => ({ [m.projektFeld!]: projekt()!.id, ...(bereich ? { version: aktiv()!.id } : {}), ...p.ansicht.filter })} />
      </Show>
    </Show>
    </Show>
  );
}

export function AnsichtZeigen(p: { modul: Beipackzettel; ansicht: Ansicht }) {
  const eigene = EIGENE[`${p.modul.id}.${p.ansicht.id}`];
  if (eigene) return eigene();
  if (p.ansicht.brauchtProjekt) return <ProjektAnsicht modul={p.modul} ansicht={p.ansicht} />;
  if (p.ansicht.nachschlag) return <Nachschlagen schluessel={`${p.modul.id}.${p.ansicht.id}`} nachschlag={p.modul.nachschlagen!.find((n) => n.name === p.ansicht.nachschlag)!} />;
  return <ObjektAnsicht schluessel={`${p.modul.id}.${p.ansicht.id}`} modell={modell(p.ansicht.objekt!)} baum={p.ansicht.baum} linksFilter={p.ansicht.linksFilter} suchArten={p.ansicht.suchArten} anpassung={anpassung(p.ansicht.objekt!, `${p.modul.id}.${p.ansicht.id}`)} fest={p.ansicht.filter ? () => p.ansicht.filter! : undefined} />;
}

/** Ansichten mit „fenster“ (Beipackzettel): sie öffnen ein Fenster über der gerade gezeigten Ansicht – wie bisher. */
export const FENSTER: Record<string, (zu: () => void, oeffne: (id: string) => void) => JSX.Element> = {
};

/** Apps mit eigener Handyansicht (Beipackzettel handy: 'eigen'): am Handy steht sie statt der Ansichten. */
export const HANDY_APPS: Record<string, () => JSX.Element> = {};
