// Alle Module des Programms. Ein neues Modul wird hier eingetragen – sonst nirgends.
import { Modulregister } from '../kern/modul';
import { abrechnungModul } from './abrechnung/beipackzettel';
import { adressen } from './adressen/beipackzettel';
import { bank } from './bank/beipackzettel';
import { buchhaltung } from './buchhaltung/beipackzettel';
import { dateien } from './dateien/beipackzettel';
import { hausgeld } from './hausgeld/beipackzettel';
import { projekte } from './projekte/beipackzettel';
import { stammdaten } from './stammdaten/beipackzettel';
import { verwaltung } from './verwaltung/beipackzettel';
import { versammlungModul } from './versammlung/beipackzettel';
import { betreuung } from './betreuung/beipackzettel';
import { telefonModul } from './telefon/beipackzettel';
import { miete } from './miete/beipackzettel';

export const register = new Modulregister([stammdaten, buchhaltung, bank, hausgeld, abrechnungModul, versammlungModul, betreuung, telefonModul, miete, adressen, projekte, dateien, verwaltung]);
