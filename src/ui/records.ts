// Récords del arcade (localStorage): los 5 mejores, con iniciales, luchador, puntos y fecha.
import { FighterId } from '../game/data';

export interface Record { char: FighterId; score: number; date: string; name?: string }
const KEY = 'sc-records';
const TOP = 5;

export function loadRecords(): Record[] {
  try { return JSON.parse(localStorage.getItem(KEY) || '[]') as Record[]; } catch { return []; }
}
/** Puesto que tendría una puntuación (0 = el mejor) o -1 si no entra entre los 5 primeros. */
export function rankOf(score: number): number {
  if (score <= 0) return -1;
  const list = loadRecords();
  const pos = list.filter((r) => r.score >= score).length;
  return pos < TOP ? pos : -1;
}
/** Guarda una puntuación; devuelve su puesto (0 = el mejor) o -1 si no entra entre los 5 primeros. */
export function saveRecord(char: FighterId, score: number, name = '---'): number {
  if (score <= 0) return -1;
  const list = loadRecords();
  const rec = { char, score, name, date: new Date().toISOString().slice(0, 10) };
  list.push(rec); list.sort((a, b) => b.score - a.score);
  const top = list.slice(0, TOP), pos = top.indexOf(rec);
  try { localStorage.setItem(KEY, JSON.stringify(top)); } catch { /* sin almacenamiento */ }
  return pos;
}
export const bestScore = () => loadRecords()[0]?.score ?? 0;

/** Puntos por ganar un combate del arcade: base, tiempo que sobra y vida que queda. */
export const matchPoints = (timer: number, hp: number, maxHp: number, perfects: number) =>
  1000 + timer * 10 + Math.round((hp / maxHp) * 500) + perfects * 1000;
