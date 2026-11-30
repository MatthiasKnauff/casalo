// Gehört eine Adresse zum Büronetz? (Handy-Anmeldung: dort reicht das Kennwort.) Angaben wie in der Verwaltung: IPv4-Bereiche
// in CIDR-Schreibweise oder einzelne Adressen, mit Komma, Leerzeichen oder Zeilenumbruch getrennt – z. B. „192.168.131.0/24, 10.0.0.5“.
// IPv4 auch in IPv6-Schreibweise (::ffff:192.168.131.7). Reine Rechnung.

const v4 = (s: string): number | null => {
  const t = s.trim().replace(/^::ffff:/i, '').split('.');
  if (t.length !== 4 || t.some((x) => !/^\d{1,3}$/.test(x) || Number(x) > 255)) return null;
  return t.reduce((n, x) => n * 256 + Number(x), 0);
};

/** Die Angabe aus der Verwaltung als Liste von Bereichen; unlesbare Teile meldet `fehler`. */
export function netzeLesen(angabe: string): { bereiche: { basis: number; maske: number }[]; fehler: string[] } {
  const bereiche: { basis: number; maske: number }[] = [], fehler: string[] = [];
  for (const teil of angabe.split(/[\s,;]+/).filter(Boolean)) {
    const [ip, bits] = teil.split('/'), n = v4(ip ?? ''), b = bits == null ? 32 : Number(bits);
    if (n == null || !Number.isInteger(b) || b < 0 || b > 32) { fehler.push(teil); continue; }
    const maske = b === 0 ? 0 : (0xffffffff << (32 - b)) >>> 0;
    bereiche.push({ basis: (n & maske) >>> 0, maske });
  }
  return { bereiche, fehler };
}

export function imNetz(adresse: string, angabe: string): boolean {
  const n = v4(adresse);
  if (n == null) return false;
  return netzeLesen(angabe).bereiche.some((b) => ((n & b.maske) >>> 0) === b.basis);
}
