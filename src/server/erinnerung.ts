// Erinnerung zur Frist der Bautagebuch-Einträge (module/bautagebuch/erinnerung.ts): Wer eine Frist setzt, wird daran erinnert.
// Die Erinnerung ist eine Nachricht im Postausgang (Art „Erinnerung“, fällig am Tag der Frist) – die zentrale Versandstelle bündelt
// und verschickt sie. Ändert sich die Frist oder wird der Eintrag erledigt bzw. gelöscht, ändert sich die wartende Erinnerung mit.
import { randomUUID } from 'node:crypto';
import type { Befehl } from '../kern/befehl';
import type { Werte } from '../kern/modell';

export function erinnerungsregelnAnmelden(): void {
  // Erinnerungen der Module melden sich hier an (regelAnmelden) – im Verein: Fälligkeiten der Beiträge folgen
}

type Abfrage = { query: (sql: string, werte?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }> };
/** An wen eine Erinnerung geht: wer die Frist gesetzt hat – mit der Einstellung „an mich und die Bauleitung des Projekts“ auch die
 *  Mitglieder des Projekts. */
export async function empfaenger(c: Abfrage, wer: unknown, projekt: unknown): Promise<string[]> {
  const setzer = wer ? (await c.query('select email, erinnerung from o_benutzer where id = $1 and not geloescht and not gesperrt', [wer])).rows[0] : undefined;
  const weitere = setzer?.erinnerung === 'projekt' && projekt ? (await c.query(`select b.email from o_projekt_mitglied m join o_benutzer b on b.id = m.benutzer
    where m.projekt = $1 and not m.geloescht and not b.geloescht and not b.gesperrt and b.id <> $2`, [projekt, wer])).rows.map((z) => String(z.email ?? '')) : [];
  return [...new Set([String(setzer?.email ?? ''), ...weitere].map((x) => x.trim().toLowerCase()).filter((x) => x.includes('@')))];
}
/** Die wartende Erinnerung einer Quelle auf den Sollstand bringen: ändern, verwerfen oder (neu gesetzt) anlegen – je Empfänger:in eine. */
export async function abgleichen(c: Abfrage, b: Befehl, quelle: string, soll: { betreff: string; text: string; faellig: string } | null, an: string[], neu: boolean, projekt: unknown): Promise<Befehl[]> {
  const warten = (await c.query("select id, an from o_nachricht where quelle = $1 and stand = 'wartet' and not geloescht", [quelle])).rows.map((z) => ({ id: String(z.id), an: String(z.an).trim().toLowerCase() }));
  const folge = (objektId: string, art: Befehl['art'], w: Werte): Befehl => ({ id: randomUUID(), objekt: 'nachricht', art, objektId, werte: w, gesehen: b.gesehen });
  if (!soll) return warten.map((x) => folge(x.id, 'aendern', { stand: 'verworfen' }));
  const w: Werte = { betreff: soll.betreff, text: soll.text, faellig: soll.faellig };
  return [
    ...warten.map((x) => (an.includes(x.an) ? folge(x.id, 'aendern', w) : folge(x.id, 'aendern', { stand: 'verworfen' }))),
    ...(neu || warten.length ? an.filter((a) => !warten.some((x) => x.an === a)).map((a) => folge(randomUUID(), 'anlegen', { ...w, an: a, art: 'erinnerung', stand: 'wartet', projekt: (projekt as string | null) ?? null, quelle })) : []),
  ];
}
