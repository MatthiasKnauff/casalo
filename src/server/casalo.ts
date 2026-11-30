// Fachregeln der Hausverwaltung auf dem Server – laufen in derselben Transaktion wie der Befehl.
// GoBD: Buchungen bekommen eine fortlaufende Nummer je Gemeinschaft und Jahr; festgeschriebene Buchungen bleiben unverändert
// (weder ändern noch löschen – korrigiert wird mit einer Stornobuchung). Die Historie jeder Buchung hält das Befehlsprotokoll.
import { Ablehnung, regelAnmelden } from './protokoll';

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
}
