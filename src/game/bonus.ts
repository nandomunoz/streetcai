// Fase de bonus del arcade: destrozar el vaporcito antes de que se acabe el tiempo.
// Por dentro es un combate normal contra un luchador invisible que no se mueve: sus golpes, cajas y
// chispas son los de siempre; el barco se dibuja encima (ui/menus.ts) según la vida que le queda.
import { FighterDef, STAGE_W } from './data';
import { Input, emptyInput } from './fighter';
import { Match } from './match';

export const BONUS_TIME = 30;
export const BONUS_HP = 300;
/** Tramos de destrozo (cada uno suena y suelta astillas al romperse; casillas del marcador). */
export const BARRELS = 6;
/** Sitio del barco: en el centro, algo a la derecha para que el luchador quepa delante de la proa. */
export const BONUS_X = STAGE_W / 2 + 20;
/** Frames que se queda el resultado en pantalla antes de seguir. */
const END_FRAMES = 170;

export class Bonus {
  m: Match;
  time = BONUS_TIME;
  private tick = 0;
  endT = 0;
  result: 'win' | 'lose' | null = null;
  /** Tramos rotos en el último step (para las astillas y el sonido). */
  justBroke = 0;
  /** Frames de temblor del barco tras un golpe. */
  hitT = 0;

  constructor(def: FighterDef) {
    this.m = new Match(def, def);
    this.m.configure({ roundsToWin: 1, roundTime: 0 });
    this.m.f[0].reset(BONUS_X - 200, 1);
    this.m.f[1].reset(BONUS_X, -1);
    this.m.f[1].hp = BONUS_HP;
  }
  /** Fracción del barco que queda (1 = entero). */
  get left() { return Math.max(0, this.m.f[1].hp) / BONUS_HP; }
  get barrels() { return Math.ceil(this.left * BARRELS - 1e-6); }
  get done() { return this.endT > END_FRAMES; }
  /** Puntos: por romperla entera, más los segundos que sobran; si no, por lo que se haya roto. */
  get points() { return this.result === 'win' ? 5000 + this.time * 200 : Math.round((1 - this.left) * 3000); }

  step(inp: Input) {
    const m = this.m, b = m.f[1], before = this.barrels, hp0 = b.hp;
    const playing = m.phase === 'fight' && !this.result;
    m.step([playing ? inp : emptyInput(), emptyInput()]);
    // el barco no se mueve ni cae: vuelve a su sitio (con la vida que le quede) tras cada golpe
    if (!this.result && m.phase !== 'ko') {
      const hp = b.hp;
      if (b.state !== 'idle') { b.reset(BONUS_X, -1); b.hp = hp; }
      b.x = BONUS_X;
    }
    if (m.phase === 'fight' && !this.result) {
      if (++this.tick >= 60) { this.tick = 0; this.time--; }
      if (this.time <= 0) this.result = 'lose';
    }
    if (!this.result && b.hp <= 0) this.result = 'win';
    if (this.result) this.endT++;
    this.justBroke = Math.max(0, before - this.barrels);
    if (b.hp < hp0) this.hitT = 10; else if (this.hitT > 0) this.hitT--;
  }
}
