// Test de atlas: cada frame que el juego puede pedir existe en el atlas de cada luchador.
// Recorre combates IA contra IA anotando todos los nombres que devuelve Fighter.frame() y añade los que pinta
// directamente el renderer o las pantallas (victoria, KO, entrada, desfile de los créditos).
import { readFileSync } from 'node:fs';
import { FIGHTERS, FIGHTER_IDS } from '../src/game/data';
import { Match } from '../src/game/match';
import { AI } from '../src/game/ai';
import { RENDER_FRAMES } from '../src/game/fighter';

let seed = 777;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const used = new Set<string>(RENDER_FRAMES);
for (const a of FIGHTER_IDS) {
  for (const b of FIGHTER_IDS) {
    if (a === b) continue;
    const m = new Match(FIGHTERS[a], FIGHTERS[b]);
    const ais = [new AI(2, rnd), new AI(1, rnd)];
    let n = 0;
    while (m.phase !== 'matchEnd' && n++ < 60 * 60 * 6) {
      m.step([ais[0].next(m.f[0], m.f[1], m.projectiles), ais[1].next(m.f[1], m.f[0], m.projectiles)]);
      for (const f of m.f) used.add(f.frame());
    }
  }
}
let fails = 0;
for (const id of FIGHTER_IDS) {
  const meta = JSON.parse(readFileSync(`public/assets/fighters/${id}/atlas.json`, 'utf8'));
  const missing = [...used].filter((n) => !meta.frames[n]);
  if (missing.length) { fails++; console.error(`FALLO: a ${id} le faltan ${missing.join(', ')}`); }
}
console.log(`${used.size} frames distintos comprobados en ${FIGHTER_IDS.length} atlas`);
if (fails) process.exit(1);
console.log('OK atlas');
