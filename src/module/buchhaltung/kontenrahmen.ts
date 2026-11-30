// Kontenrahmen einer WEG ab Werk: die üblichen Kostenarten mit Verteilerschlüssel, Umlagefähigkeit (§ 2 BetrKV) und § 35a EStG.
// Wird je Gemeinschaft angelegt (Kostenarten → „Kontenrahmen anlegen“) und lässt sich danach frei anpassen.
// Schlüssel nach der Regel des § 16 Abs. 2 WEG (Miteigentumsanteile), Verbrauch dort, wo gemessen wird.
import type { Werte } from '../../kern/modell';

export const KONTENRAHMEN: (Werte & { name: string })[] = [
  { nr: '4000', name: 'Grundsteuer (falls über die Gemeinschaft)', gruppe: 'bewirtschaftung', schluessel: 'mea', umlagefaehig: true },
  { nr: '4010', name: 'Wasserversorgung', gruppe: 'bewirtschaftung', schluessel: 'verbrauch', umlagefaehig: true, stichworte: 'stadtwerke wasser, wasserwerk' },
  { nr: '4020', name: 'Entwässerung / Abwasser', gruppe: 'bewirtschaftung', schluessel: 'verbrauch', umlagefaehig: true, stichworte: 'abwasser, kanal, niederschlagswasser' },
  { nr: '4030', name: 'Heizkosten und Warmwasser', gruppe: 'bewirtschaftung', schluessel: 'heizung', umlagefaehig: true, stichworte: 'gas, fernwärme, heizöl, wärme' },
  { nr: '4040', name: 'Aufzug', gruppe: 'bewirtschaftung', schluessel: 'mea', umlagefaehig: true, stichworte: 'aufzug, lift, schindler, otis, kone, thyssen' },
  { nr: '4050', name: 'Straßenreinigung und Müllbeseitigung', gruppe: 'bewirtschaftung', schluessel: 'einheiten', umlagefaehig: true, stichworte: 'müll, abfall, entsorgung, straßenreinigung' },
  { nr: '4060', name: 'Gebäudereinigung', gruppe: 'bewirtschaftung', schluessel: 'mea', umlagefaehig: true, p35a: 'dienstleistung', p35a_anteil: 100, stichworte: 'reinigung, treppenhaus' },
  { nr: '4070', name: 'Gartenpflege', gruppe: 'bewirtschaftung', schluessel: 'mea', umlagefaehig: true, p35a: 'dienstleistung', p35a_anteil: 100, stichworte: 'garten, grünpflege' },
  { nr: '4080', name: 'Allgemeinstrom', gruppe: 'bewirtschaftung', schluessel: 'mea', umlagefaehig: true, stichworte: 'strom, energie, eon, rwe' },
  { nr: '4090', name: 'Schornsteinreinigung', gruppe: 'bewirtschaftung', schluessel: 'einheiten', umlagefaehig: true, p35a: 'handwerker', p35a_anteil: 100, stichworte: 'schornstein, kaminkehrer' },
  { nr: '4100', name: 'Sach- und Haftpflichtversicherung', gruppe: 'bewirtschaftung', schluessel: 'mea', umlagefaehig: true, stichworte: 'versicherung, allianz, provinzial, huk' },
  { nr: '4110', name: 'Hausmeister', gruppe: 'bewirtschaftung', schluessel: 'mea', umlagefaehig: true, p35a: 'dienstleistung', p35a_anteil: 100, stichworte: 'hausmeister, hauswart' },
  { nr: '4120', name: 'Winterdienst', gruppe: 'bewirtschaftung', schluessel: 'mea', umlagefaehig: true, p35a: 'dienstleistung', p35a_anteil: 100, stichworte: 'winterdienst, schnee' },
  { nr: '4130', name: 'Kabel / Gemeinschaftsantenne', gruppe: 'bewirtschaftung', schluessel: 'einheiten', umlagefaehig: false, stichworte: 'kabel, vodafone, antenne' },
  { nr: '4140', name: 'Rauchwarnmelder (Wartung)', gruppe: 'bewirtschaftung', schluessel: 'einheiten', umlagefaehig: true, p35a: 'handwerker', p35a_anteil: 100, stichworte: 'rauchwarnmelder, rauchmelder' },
  { nr: '4150', name: 'Wartung Heizung / Lüftung', gruppe: 'bewirtschaftung', schluessel: 'mea', umlagefaehig: true, p35a: 'handwerker', p35a_anteil: 100, stichworte: 'wartung' },
  { nr: '4200', name: 'Instandhaltung Gemeinschaftseigentum', gruppe: 'instandhaltung', schluessel: 'mea', umlagefaehig: false, p35a: 'handwerker', stichworte: 'reparatur, sanierung' },
  { nr: '4300', name: 'Verwaltervergütung', gruppe: 'verwaltung', schluessel: 'einheiten', umlagefaehig: false, stichworte: 'verwaltervergütung, verwaltung' },
  { nr: '4310', name: 'Bankgebühren', gruppe: 'verwaltung', schluessel: 'mea', umlagefaehig: false, stichworte: 'entgelt, kontoführung, gebühr' },
  { nr: '4320', name: 'Rechts- und Beratungskosten', gruppe: 'verwaltung', schluessel: 'mea', umlagefaehig: false, stichworte: 'rechtsanwalt, gericht' },
  { nr: '4330', name: 'Sonstige Verwaltungskosten (Porto, Versammlung)', gruppe: 'verwaltung', schluessel: 'mea', umlagefaehig: false, stichworte: 'porto, raummiete' },
  { nr: '4400', name: 'Direkt zuzuordnende Kosten (je Einheit)', gruppe: 'verwaltung', schluessel: 'direkt', umlagefaehig: false },
  { nr: '8000', name: 'Zinserträge', gruppe: 'einnahme', schluessel: 'mea', umlagefaehig: false, stichworte: 'zinsen, zinsgutschrift' },
  { nr: '8010', name: 'Sonstige Einnahmen (z. B. Vermietung Gemeinschaftseigentum)', gruppe: 'einnahme', schluessel: 'mea', umlagefaehig: false },
];
