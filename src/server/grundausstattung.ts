// Grundausstattung: was nach dem Anlegen des Schemas als Daten da sein muss –
// die Rechte ab Werk (aus den Beipackzetteln), die Bürodaten und die Übernahme älterer Stände.
import { createHash, randomUUID } from 'node:crypto';
import type { Modulregister } from '../kern/modul';
import { ROLLEN, rolleId } from '../kern/rechte';
import { SYSTEM, type Db } from './db';
import { befehlAusfuehren, ALLES_GESEHEN } from './protokoll';
import { ABLAGE_ID, BUERO_ID, MAILSERVER_ID } from '../module/verwaltung/beipackzettel';
import { TELEFON_ID } from '../module/telefon/beipackzettel';
import { VORINSTALLIERT } from '../kern/design';

/** Aus einem Text immer dieselbe Kennung – so entsteht ein Eintrag auch bei mehreren Starts nur einmal. */
export function festeKennung(text: string): string {
  const h = createHash('sha1').update('bauportal:' + text).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

export async function grundausstattung(db: Db, register: Modulregister): Promise<void> {
  const system = (objekt: string, objektId: string, werte: Record<string, unknown>) =>
    befehlAusfuehren(db, register, SYSTEM, { id: randomUUID(), objekt, art: 'anlegen', objektId, werte, gesehen: ALLES_GESEHEN });

  // Benutzer aus dem ersten Stand (Tabelle kern_benutzer) werden zu Objekten; Kennwörter ziehen mit um.
  const alt = await db.query("select to_regclass('kern_benutzer') as t");
  if (alt.rows[0].t) {
    const benutzer = await db.query("select * from kern_benutzer order by (rolle = 'admin') desc, erstellt");
    for (const b of benutzer.rows) {
      if ((await db.query('select 1 from o_benutzer where id = $1', [b.id])).rowCount) continue;
      await system('benutzer', b.id, { name: b.name, anmeldename: b.anmeldename, rolle: rolleId(b.rolle === 'admin' ? 'admin' : 'hausmeister') });
      await db.query('insert into kern_kennwort (benutzer_id, kennwort) values ($1,$2) on conflict do nothing', [b.id, b.kennwort]);
    }
    await db.query('drop table kern_benutzer');
  }

  // Rollen ab Werk (Entscheidung 28.11.2026: Rollen lassen sich selbst anlegen) – einmal; Umbenanntes bleibt, wie es ist
  for (const r of ROLLEN) {
    if ((await db.query('select 1 from o_rolle where id = $1', [r.id])).rowCount) continue;
    await system('rolle', r.id, { titel: r.titel, erklaerung: r.erklaerung, alle_projekte: r.alleProjekte, kennung: r.name });
  }
  // Rechte ab Werk: je Rolle und Objekt ein Eintrag. Vorhandene (vom Büro geänderte) bleiben, wie sie sind.
  const da = new Set((await db.query('select id from o_recht')).rows.map((z) => z.id as string));
  const recht = async (r: string, objekt: string, w: { lesen: boolean; schreiben: boolean; loeschen: boolean }) => {
    const id = festeKennung(`recht:${r}:${objekt}`);
    if (!da.has(id)) await system('recht', id, { rolle: rolleId(r), objekt, ...w });
  };
  for (const r of ROLLEN) {
    if (r.name === 'admin') continue;   // darf immer alles
    for (const m of register.alleModelle) await recht(r.name, m.name, { lesen: m.rechte.lesen.includes(r.name), schreiben: m.rechte.schreiben.includes(r.name), loeschen: m.rechte.loeschen.includes(r.name) });
    // Bereiche der Verwaltung: ab Werk „ändern“, wo die Rolle schon alle Objekte des Bereichs schreiben darf (z. B. Büroleitung: Büro), sonst –
    for (const b of register.bereiche) {
      const o = (b.objekte ?? []).map((n) => register.modell(n)!);
      const aendern = o.length > 0 && o.every((m) => m.rechte.schreiben.includes(r.name));
      await recht(r.name, `bereich:${b.id}`, { lesen: aendern, schreiben: aendern, loeschen: false });
    }
    for (const z of register.module) await recht(r.name, `app:${z.id}`, { lesen: true, schreiben: false, loeschen: false });   // Kachel: ab Werk an
  }
  if (!(await db.query('select 1 from o_buero where id = $1', [BUERO_ID])).rowCount) await system('buero', BUERO_ID, {});
  if (!(await db.query('select 1 from o_ablage where id = $1', [ABLAGE_ID])).rowCount) await system('ablage', ABLAGE_ID, {});
  if (!(await db.query('select 1 from o_telefon where id = $1', [TELEFON_ID])).rowCount) await system('telefon', TELEFON_ID, { begruessung: 'Guten Tag, hier ist die Hausverwaltung. Wie kann ich helfen?', buerozeiten: 'Mo-Do 08:00-17:00; Fr 08:00-13:00', anonymisieren: true, hinweis_ki: true, fritzbox: 'fritz.box', sip_port: 5070, rtp_von: 10000, rtp_bis: 10100, deepgram_modell: 'nova-2', claude_modell: 'claude-haiku-5-5' });
  // Versandstelle: zurückhaltend voreingestellt – Erinnerungen einmal am Tag um 07:00
  if (!(await db.query('select 1 from o_mailserver where id = $1', [MAILSERVER_ID])).rowCount) await system('mailserver', MAILSERVER_ID, { port: 587, sicherheit: 'starttls', buendeln: 'tag', uhrzeit: '07:00' });
  // Vorinstallierte Designs (die Farbschemen des bisherigen Bauportals): je einmal; was das Büro gelöscht oder geändert hat, bleibt so
  for (const v of VORINSTALLIERT) {
    const id = festeKennung(`design:${v.schluessel}`);
    if ((await db.query('select 1 from o_design where id = $1', [id])).rowCount) continue;
    await system('design', id, { name: v.name, hell: JSON.stringify(v.design.hell), dunkel: JSON.stringify(v.design.dunkel), quelle: 'vorinstalliert', gruppe: v.gruppe, beschreibung: v.beschreibung });
  }
  // Bauherr:in aus dem Text einer Übernahme: einmal dem Kontakt zuordnen
}

/** Bauherr:in als Kontakt (Projektdaten wie bisher): ein Projekt mit dem Text aus einer Übernahme bekommt einmal den Kontakt mit
 *  diesem Namen – gibt es keinen, entsteht er (Art Bauherr:in). Der Text wird danach geleert, damit es bei einem späteren Leeren
 *  des Kontakts nicht wieder passiert. Alles als Befehle im Protokoll. */
