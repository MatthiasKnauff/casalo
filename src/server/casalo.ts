// Fachregeln der Hausverwaltung auf dem Server – laufen in derselben Transaktion wie der Befehl.
// GoBD: Buchungen bekommen eine fortlaufende Nummer je Gemeinschaft und Jahr; festgeschriebene Buchungen bleiben unverändert
// (weder ändern noch löschen – korrigiert wird mit einer Stornobuchung). Die Historie jeder Buchung hält das Befehlsprotokoll.
import { Ablehnung, regelAnmelden } from './protokoll';
import { abgleichen, empfaenger } from './erinnerung';

export function casaloRegelnAnmelden(): void {
  regelAnmelden('buchung', 'gobd', {
    async vor(c, b, vorher, werte) {
      if (vorher?.festgeschrieben === true && b.art !== 'anlegen') {
        throw new Ablehnung(b.art === 'loeschen' ? 'Festgeschriebene Buchungen lassen sich nicht löschen – bitte stornieren'
          : 'Festgeschriebene Buchungen lassen sich nicht ändern – bitte stornieren und neu buchen');
      }
      if (b.art === 'anlegen' && werte && !werte.nr) {
        const projekt = String(werte.projekt ?? ''), jahr = String(werte.datum ?? '').slice(0, 4);
        await c.query('select pg_advisory_xact_lock(hashtext($1))', [`buchung|${projekt}|${jahr}`]);
        const r = await c.query(`select coalesce(max(substring(nr from '^\\d{4}-(\\d+)$')::int), 0) as n from o_buchung where projekt = $1 and nr like $2`, [projekt, `${jahr}-%`]);
        werte.nr = `${jahr}-${String(Number(r.rows[0].n) + 1).padStart(5, '0')}`;
      }
      if (b.art === 'aendern' && werte && 'nr' in werte && vorher && werte.nr !== vorher.nr) throw new Ablehnung('Die Buchungsnummer vergibt Casalo – sie bleibt');
    },
  });

  // Beschluss-Sammlung (§ 24 Abs. 7 WEG): fortlaufende Nummer je Gemeinschaft; eingetragene Beschlüsse bleiben – ergänzt werden nur Vermerke
  regelAnmelden('beschluss', 'sammlung', {
    async vor(c, b, vorher, werte) {
      if (b.art === 'anlegen' && werte) {
        await c.query('select pg_advisory_xact_lock(hashtext($1))', [`beschluss|${String(werte.projekt ?? '')}`]);
        const r = await c.query('select coalesce(max(nr), 0) as n from o_beschluss where projekt = $1', [werte.projekt]);
        werte.nr = Number(r.rows[0].n) + 1;
        if (!werte.eingetragen) werte.eingetragen = new Date().toISOString().slice(0, 10);
      }
      if (b.art === 'aendern' && vorher && werte) {
        const anders = Object.keys(werte).filter((k) => k !== 'vermerk' && JSON.stringify(werte[k] ?? '') !== JSON.stringify(vorher[k] ?? ''));
        if (anders.length) throw new Ablehnung('Eingetragene Beschlüsse bleiben, wie sie sind – Änderungen bitte als Vermerk');
      }
      if (b.art === 'loeschen') throw new Ablehnung('Aus der Beschluss-Sammlung wird nichts gelöscht – bitte einen Vermerk eintragen');
    },
  });

  // Wartung: zwei Wochen vor der Fälligkeit erinnert Casalo die Objektbetreuung der Gemeinschaft (über die zentrale Versandstelle)
  regelAnmelden('wartung', 'erinnerung', {
    async nach(c, b, vorher, werte) {
      const w = { ...(vorher ?? {}), ...(werte ?? {}) } as Record<string, unknown>;
      const quelle = `wartung:${b.objektId}`;
      if (b.art === 'loeschen' || !w.naechste) return abgleichen(c, b, quelle, null, [], false, w.projekt);
      const p = (await c.query('select name, verantwortlich from o_projekt where id = $1', [w.projekt])).rows[0];
      const an = await empfaenger(c, p?.verantwortlich, w.projekt);
      const faellig = new Date(Date.parse(String(w.naechste)) - 14 * 86400000).toISOString().slice(0, 10);
      const neu = b.art === 'anlegen' || String(vorher?.naechste ?? '') !== String(w.naechste);
      return abgleichen(c, b, quelle, { betreff: `${w.pflicht ? 'Pflichtprüfung' : 'Wartung'} fällig: ${String(w.titel ?? '')} – ${String(p?.name ?? '')}`,
        text: `Am ${String(w.naechste).split('-').reverse().join('.')} ist „${String(w.titel ?? '')}“ fällig${w.grundlage ? ` (${String(w.grundlage)})` : ''}. Bitte den Dienstleister beauftragen und danach in Casalo als erledigt eintragen.`, faellig }, an, neu, w.projekt);
    },
  });
}
