// Gestor de entrada: teclado (2 mapas configurables), táctil (lo escribe ui/touch.ts) y mando (Gamepad API).
import { Input, emptyInput } from '../game/fighter';

export type Key = keyof Input;
/** Orden de las acciones en la pantalla de CONTROLES. */
export const KEY_ORDER: Key[] = ['up', 'down', 'left', 'right', 'lp', 'lk', 'hp', 'hk', 'block', 'special'];
export const KEY_NAMES: Record<Key, string> = {
  up: 'ARRIBA', down: 'ABAJO', left: 'IZQUIERDA', right: 'DERECHA', lp: 'PUÑO FLOJO', lk: 'PATADA FLOJA',
  hp: 'PUÑO FUERTE', hk: 'PATADA FUERTE', block: 'BLOQUEO', special: 'ESPECIAL',
};
/** Teclas de fábrica (acción -> código de tecla). */
export const DEFAULT_KEYS: [Record<Key, string>, Record<Key, string>] = [
  { left: 'KeyA', right: 'KeyD', up: 'KeyW', down: 'KeyS', lp: 'KeyF', lk: 'KeyG', hp: 'KeyT', hk: 'KeyY', block: 'KeyR', special: 'KeyH' },
  { left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown', lp: 'KeyJ', lk: 'KeyK', hp: 'KeyU', hk: 'KeyI', block: 'KeyO', special: 'KeyL' },
];
/** Alternativa con flechas para un solo jugador (fija). */
const MAP_SOLO: Record<string, Key> = {
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
  KeyZ: 'lp', KeyX: 'lk', KeyC: 'hp', KeyV: 'hk', Space: 'block', KeyB: 'special',
};
const STORE = 'sc-keys';

/** Nombre corto de una tecla para mostrarlo (la fuente no tiene flechas). */
export function keyLabel(code: string): string {
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return 'NUM ' + code.slice(6).toUpperCase();
  const m: Record<string, string> = {
    ArrowLeft: 'FL.IZQ', ArrowRight: 'FL.DER', ArrowUp: 'FL.ARR', ArrowDown: 'FL.ABA', Space: 'ESPACIO', ShiftLeft: 'MAYUS', ShiftRight: 'MAYUS D',
    ControlLeft: 'CTRL', ControlRight: 'CTRL D', AltLeft: 'ALT', AltRight: 'ALT D', Comma: ',', Period: '.', Slash: '-', Semicolon: 'Ñ',
    Backquote: 'º', Minus: "'", Equal: '¡', BracketLeft: '`', BracketRight: '+', Backslash: 'Ç', Quote: '´', IntlBackslash: '<', Tab: 'TAB',
  };
  return m[code] ?? code.toUpperCase().slice(0, 7);
}

export class InputManager {
  private keys = new Set<string>();
  /** Estado táctil compartido; lo actualiza la capa de controles en pantalla. */
  touch: Input = emptyInput();
  /** Teclas de cada jugador (acción -> código), guardadas en localStorage. */
  keymap: [Record<Key, string>, Record<Key, string>] = [{ ...DEFAULT_KEYS[0] }, { ...DEFAULT_KEYS[1] }];
  private maps: [Record<string, Key>, Record<string, Key>] = [{}, {}];

  constructor() {
    try {
      const s = JSON.parse(localStorage.getItem(STORE) || 'null') as [Record<Key, string>, Record<Key, string>] | null;
      if (s && s[0] && s[1]) this.keymap = [{ ...DEFAULT_KEYS[0], ...s[0] }, { ...DEFAULT_KEYS[1], ...s[1] }];
    } catch { /* sin almacenamiento */ }
    this.rebuild();
    window.addEventListener('keydown', (e) => {
      this.keys.add(e.code);
      if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => { this.keys.clear(); this.touch = Object.assign(this.touch, emptyInput()); });
  }

  private rebuild() {
    this.maps = [{}, {}];
    for (const p of [0, 1] as const) for (const k of KEY_ORDER) this.maps[p][this.keymap[p][k]] = k;
  }
  private save() { try { localStorage.setItem(STORE, JSON.stringify(this.keymap)); } catch { /* */ } }

  /** Asigna una tecla; si ya la usaba otra acción (de cualquiera de los dos jugadores), se intercambian. */
  setKey(player: 0 | 1, action: Key, code: string) {
    const old = this.keymap[player][action];
    for (const p of [0, 1] as const) for (const k of KEY_ORDER) if (this.keymap[p][k] === code) this.keymap[p][k] = old;
    this.keymap[player][action] = code;
    this.rebuild(); this.save();
  }
  resetKeys() { this.keymap = [{ ...DEFAULT_KEYS[0] }, { ...DEFAULT_KEYS[1] }]; this.rebuild(); this.save(); }
  label(player: 0 | 1, action: Key) { return keyLabel(this.keymap[player][action]); }

  private fromMap(map: Record<string, Key>, out: Input) {
    for (const code in map) if (this.keys.has(code)) out[map[code]] = true;
  }

  private fromPad(index: number, out: Input) {
    const pad = navigator.getGamepads ? navigator.getGamepads()[index] : null;
    if (!pad) return;
    const b = (i: number) => !!pad.buttons[i] && pad.buttons[i].pressed;
    const ax = pad.axes[0] || 0, ay = pad.axes[1] || 0;
    if (ax < -0.45 || b(14)) out.left = true;
    if (ax > 0.45 || b(15)) out.right = true;
    if (ay < -0.55 || b(12)) out.up = true;
    if (ay > 0.55 || b(13)) out.down = true;
    if (b(2)) out.lp = true;
    if (b(0)) out.lk = true;
    if (b(3)) out.hp = true;
    if (b(1)) out.hk = true;
    if (b(4) || b(6)) out.block = true;
    if (b(5) || b(7)) out.special = true;
  }
  /** Botón START (9) de un mando: para el «¡NUEVO RETADOR!» del J2. */
  padStart(index: number) {
    const pad = navigator.getGamepads ? navigator.getGamepads()[index] : null;
    return !!pad && !!pad.buttons[9]?.pressed;
  }

  /** player 0 o 1; twoPlayers decide si las flechas son del J1 o del J2. */
  get(player: number, twoPlayers: boolean): Input {
    const out = emptyInput();
    if (player === 0) {
      this.fromMap(this.maps[0], out);
      if (!twoPlayers) this.fromMap(MAP_SOLO, out);
      (Object.keys(out) as Key[]).forEach((k) => { if (this.touch[k]) out[k] = true; });
      this.fromPad(0, out);
    } else {
      this.fromMap(this.maps[1], out);
      this.fromPad(1, out);
    }
    if (out.left && out.right) out.left = out.right = false;
    return out;
  }
}
