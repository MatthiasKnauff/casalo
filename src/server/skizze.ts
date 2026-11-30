// Gemeinsam skizzieren (E5, wie bisher): wo die anderen gerade zeigen – ein Zeiger je Person mit Namen, nur der letzten Sekunden.
// Die Striche selbst sind Einträge „skizzenstrich“ (über den Abgleich); die Zeiger liegen nur im Speicher des Servers.
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { Ablehnung } from './protokoll';

const FRISCH = 4000;   // so lange gilt ein Zeiger ohne neue Bewegung
export interface Skizzenzeiger { von: string; name: string; anker: string; x: number; y: number }
const ZEIGER = new Map<string, Map<string, Skizzenzeiger & { zeit: number }>>();   // je Ziel, je Person

export function skizzeRouten(app: FastifyInstance, e: { nurAngemeldet: (req: FastifyRequest, reply: FastifyReply) => Promise<unknown> }): void {
  // eigenen Zeiger setzen (oder mit leerem Anker zurücknehmen) – Antwort: die Zeiger der anderen auf diesem Ziel
  app.post('/api/skizze/zeiger', { preHandler: e.nurAngemeldet }, async (req) => {
    const b = (req.body ?? {}) as { ziel?: unknown; anker?: unknown; x?: unknown; y?: unknown };
    const ziel = String(b.ziel ?? '').slice(0, 600);
    if (!/^(druck|datei):/.test(ziel)) throw new Ablehnung('Worauf gezeigt wird, fehlt');
    const wer = req.benutzer!, jetzt = Date.now();
    const hier = ZEIGER.get(ziel) ?? new Map();
    ZEIGER.set(ziel, hier);
    const anker = String(b.anker ?? '').slice(0, 300), x = Number(b.x), y = Number(b.y);
    if (anker && Number.isFinite(x) && Number.isFinite(y)) hier.set(wer.id, { von: wer.id, name: wer.name, anker, x, y, zeit: jetzt });
    else if (b.anker === '') hier.delete(wer.id);
    for (const [k, z] of hier) if (jetzt - z.zeit > FRISCH) hier.delete(k);
    if (!hier.size) ZEIGER.delete(ziel);
    return { zeiger: [...hier.values()].filter((z) => z.von !== wer.id).map(({ zeit: _, ...z }) => z) };
  });
}
