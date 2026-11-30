// SEPA-Lastschrift: IBAN prüfen und die Datei für die Bank (pain.008.001.08, Basislastschrift CORE) aus den Hausgeld-Posten eines Laufs.
// Rein gerechnet – die Datei entsteht im Browser, das Hochladen ins Online-Banking macht die Verwaltung.

/** IBAN ohne Leerzeichen, groß geschrieben. */
export const ibanRein = (iban: unknown) => String(iban ?? '').replace(/\s+/g, '').toUpperCase();

/** Prüfsumme nach ISO 13616 (Modulo 97) – dazu Länge 15–34 und Aufbau Land + Prüfziffern + Kontokennung. */
export function ibanGueltig(iban: unknown): boolean {
  const i = ibanRein(iban);
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(i) || (i.startsWith('DE') && i.length !== 22)) return false;
  const ziffern = (i.slice(4) + i.slice(0, 4)).replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
  let rest = 0;
  for (const z of ziffern) rest = (rest * 10 + Number(z)) % 97;
  return rest === 1;
}

/** Gläubiger-Identifikationsnummer (z. B. DE98ZZZ09999999999): gleicher Aufbau wie die IBAN, ohne die Geschäftsbereichskennung (Stelle 5–7). */
export function glaeubigerIdGueltig(id: unknown): boolean {
  const g = ibanRein(id);
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{3}[A-Z0-9]{1,28}$/.test(g)) return false;
  const ziffern = (g.slice(7) + g.slice(0, 4)).replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
  let rest = 0;
  for (const z of ziffern) rest = (rest * 10 + Number(z)) % 97;
  return rest === 1;
}

/** Text im erlaubten SEPA-Zeichensatz: Umlaute ausgeschrieben, Unerlaubtes als Leerzeichen, gekürzt. */
export function sepaText(t: unknown, laenge = 70): string {
  return String(t ?? '').replace(/Ä/g, 'Ae').replace(/Ö/g, 'Oe').replace(/Ü/g, 'Ue').replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9/\-?:().,'+ ]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, laenge);
}
const xml = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
const euro = (n: number) => (Math.round(n * 100) / 100).toFixed(2);

export interface Glaeubiger { name: string; iban: string; bic?: string; glaeubigerId: string }
export interface Einzug { endToEnd: string; betrag: number; mandat: string; mandatDatum: string; name: string; iban: string; bic?: string; zweck: string }

/** Fehler, die die Bank ablehnen würde – je Einzug und für die Gemeinschaft. Leer: die Datei kann raus. */
export function pruefen(g: Glaeubiger, einzuege: Einzug[]): string[] {
  const f: string[] = [];
  if (!g.name.trim()) f.push('Name der Gemeinschaft fehlt (Gemeinschaft → Abrechnung bzw. Bankkonto)');
  if (!ibanGueltig(g.iban)) f.push('IBAN des Gemeinschaftskontos fehlt oder ist ungültig (Gemeinschaft → Abrechnung bzw. Bankkonto)');
  if (!glaeubigerIdGueltig(g.glaeubigerId)) f.push('Gläubiger-ID fehlt oder ist ungültig (Gemeinschaft → Abrechnung bzw. Bankkonto)');
  if (!einzuege.length) f.push('Keine Posten im Lauf');
  for (const e of einzuege) {
    if (!ibanGueltig(e.iban)) f.push(`${e.name}: IBAN fehlt oder ist ungültig`);
    if (!e.mandat.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(e.mandatDatum)) f.push(`${e.name}: Mandatsreferenz oder Datum des Mandats fehlt`);
    if (!(e.betrag > 0)) f.push(`${e.name}: Betrag muss über 0 € liegen`);
  }
  return f;
}

const institut = (bic?: string) => (bic && /^[A-Z0-9]{8}([A-Z0-9]{3})?$/.test(bic.toUpperCase())
  ? `<FinInstnId><BICFI>${bic.toUpperCase()}</BICFI></FinInstnId>` : '<FinInstnId><Othr><Id>NOTPROVIDED</Id></Othr></FinInstnId>');

/** Die Lastschriftdatei (pain.008.001.08). Wiederkehrende Lastschrift (RCUR) – seit 2016 auch für die erste Abbuchung zulässig. */
export function lastschriftDatei(g: Glaeubiger, einzuege: Einzug[], einzugsdatum: string, nachricht: string, jetzt = new Date()): string {
  const summe = euro(einzuege.reduce((s, e) => s + e.betrag, 0));
  const tx = einzuege.map((e) => `<DrctDbtTxInf><PmtId><EndToEndId>${xml(sepaText(e.endToEnd, 35))}</EndToEndId></PmtId>`
    + `<InstdAmt Ccy="EUR">${euro(e.betrag)}</InstdAmt><DrctDbtTx><MndtRltdInf><MndtId>${xml(sepaText(e.mandat, 35))}</MndtId><DtOfSgntr>${e.mandatDatum}</DtOfSgntr></MndtRltdInf></DrctDbtTx>`
    + `<DbtrAgt>${institut(e.bic)}</DbtrAgt><Dbtr><Nm>${xml(sepaText(e.name))}</Nm></Dbtr><DbtrAcct><Id><IBAN>${ibanRein(e.iban)}</IBAN></Id></DbtrAcct>`
    + `<RmtInf><Ustrd>${xml(sepaText(e.zweck, 140))}</Ustrd></RmtInf></DrctDbtTxInf>`).join('');
  const id = xml(sepaText(nachricht, 35));
  return `<?xml version="1.0" encoding="UTF-8"?>\n<Document xmlns="urn:iso:std:iso:20022:tech:xsd:pain.008.001.08" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">`
    + `<CstmrDrctDbtInitn><GrpHdr><MsgId>${id}</MsgId><CreDtTm>${jetzt.toISOString().slice(0, 19)}</CreDtTm><NbOfTxs>${einzuege.length}</NbOfTxs><CtrlSum>${summe}</CtrlSum>`
    + `<InitgPty><Nm>${xml(sepaText(g.name))}</Nm></InitgPty></GrpHdr>`
    + `<PmtInf><PmtInfId>${id}</PmtInfId><PmtMtd>DD</PmtMtd><NbOfTxs>${einzuege.length}</NbOfTxs><CtrlSum>${summe}</CtrlSum>`
    + `<PmtTpInf><SvcLvl><Cd>SEPA</Cd></SvcLvl><LclInstrm><Cd>CORE</Cd></LclInstrm><SeqTp>RCUR</SeqTp></PmtTpInf><ReqdColltnDt>${einzugsdatum}</ReqdColltnDt>`
    + `<Cdtr><Nm>${xml(sepaText(g.name))}</Nm></Cdtr><CdtrAcct><Id><IBAN>${ibanRein(g.iban)}</IBAN></Id></CdtrAcct><CdtrAgt>${institut(g.bic)}</CdtrAgt><ChrgBr>SLEV</ChrgBr>`
    + `<CdtrSchmeId><Id><PrvtId><Othr><Id>${ibanRein(g.glaeubigerId)}</Id><SchmeNm><Prtry>SEPA</Prtry></SchmeNm></Othr></PrvtId></Id></CdtrSchmeId>`
    + `${tx}</PmtInf></CstmrDrctDbtInitn></Document>\n`;
}
