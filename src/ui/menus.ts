// Pantallas al estilo de las recreativas que rodean al combate: aviso inicial, menú principal, opciones,
// prueba de sonido, controles, récords con iniciales, mapa de viaje, «¡NUEVO RETADOR!», cómo jugar y la fase
// de bonus. Todo dibujado en el canvas con lo que ya hay (mapa, retratos, escenarios), sin imágenes nuevas.
import { FIGHTERS, FighterId, GROUND_Y, SECRET, VH, VW } from '../game/data';
import { Input } from '../game/fighter';
import { Bonus, BONUS_X, BARRELS } from '../game/bonus';
import { Renderer } from '../render/renderer';
import { Button, HOMES } from './screens';
import { Record } from './records';

const YEL = '#ffd800', BLUE = '#9ab0ff';

function blink(r: Renderer, period = 30) { return Math.floor(r.time / period) % 2 === 0; }

/** Fondo de las pantallas de configuración: azul con rejilla, como las de las recreativas. */
function panel(r: Renderer, title: string) {
  r.time++;
  r.begin();
  const c = r.ctx;
  const g = c.createLinearGradient(0, 0, 0, VH);
  g.addColorStop(0, '#0a1070'); g.addColorStop(1, '#02041e');
  c.fillStyle = g; c.fillRect(-10, -10, VW + 20, VH + 20);
  c.fillStyle = 'rgba(120,150,255,0.07)';
  const off = (r.time * 0.3) % 20;
  for (let x = -20 + off; x < VW; x += 20) c.fillRect(Math.round(x), 0, 1, VH);
  for (let y = -20 + off; y < VH; y += 20) c.fillRect(0, Math.round(y), VW, 1);
  c.fillStyle = '#000'; c.fillRect(0, 18, VW, 34);
  c.fillStyle = '#ff5a00'; c.fillRect(0, 50, VW, 2);
  c.fillStyle = YEL; c.fillRect(0, 18, VW, 2);
  r.bigText(title, VW / 2, 36, 16);
}

// ---------- Aviso inicial ----------
export const WARNING_FRAMES = 60 * 5;
export function drawWarning(r: Renderer, t: number, touch: boolean) {
  r.time++;
  r.begin();
  const c = r.ctx;
  c.fillStyle = '#000'; c.fillRect(-10, -10, VW + 20, VH + 20);
  const a = Math.min(1, t / 30, (WARNING_FRAMES - t) / 30);
  c.globalAlpha = Math.max(0, a);
  // sello: estrella de ocho puntas dentro de dos círculos
  const cx = VW / 2, cy = 92;
  c.strokeStyle = YEL; c.lineWidth = 3; c.beginPath(); c.arc(cx, cy, 42, 0, Math.PI * 2); c.stroke();
  c.lineWidth = 1; c.beginPath(); c.arc(cx, cy, 35, 0, Math.PI * 2); c.stroke();
  c.fillStyle = '#ff5a00'; c.beginPath();
  for (let i = 0; i < 16; i++) { const rr = i % 2 ? 12 : 28, an = (i / 16) * Math.PI * 2 - Math.PI / 2 + t * 0.004; c.lineTo(cx + Math.cos(an) * rr, cy + Math.sin(an) * rr); }
  c.closePath(); c.fill();
  r.text('CAI', cx, cy + 1, 9, '#fff');
  r.text('AVISO', VW / 2, 160, 12, YEL);
  r.text('LOS CAMPEONES Y CAMPEONAS DE CADI CADI...', VW / 2, 196, 10, '#fff');
  r.text('EN ESTE JUEGO NADIE SE PELEA DE VERDAD:', VW / 2, 228, 7, BLUE);
  r.text('EN CADIZ LAS COSAS SE ARREGLAN CON GUASA,', VW / 2, 244, 7, BLUE);
  r.text('UN TANGUILLO Y UNA TORTILLITA DE CAMARONES.', VW / 2, 260, 7, BLUE);
  r.text('ASOCIACION GADITANA DE LA CARGUITA GADITANA', VW / 2, 300, 6, '#ff7a50');
  c.globalAlpha = 1;
  if (t > 40 && blink(r)) r.text(touch ? 'TOCA PARA SEGUIR' : 'ENTER PARA SEGUIR', VW / 2, 338, 6, '#5a5a8a');
}

// ---------- Menú principal (encima de la portada) ----------
export type MenuItem = [label: string, action: string];
export const MAIN_MENU: MenuItem[] = [['1 JUGADOR', 'm:1p'], ['2 JUGADORES', 'm:2p'], ['OPCIONES', 'm:opts'], ['RECORDS', 'm:records'], ['CREDITOS', 'm:credits']];
export const ONE_P_MENU: MenuItem[] = [['ARCADE', 'm:arcade'], ['SUPERVIVENCIA', 'm:surv'], ['ENTRENAMIENTO', 'm:train'], ['VOLVER', 'm:back']];
const MENU_Y = 188, MENU_STEP = 21, MENU_W = 220;
export function menuButtons(items: MenuItem[]): Button[] {
  return items.map(([label, action], i) => ({ x: VW / 2 - MENU_W / 2, y: MENU_Y + i * MENU_STEP - 9, w: MENU_W, h: 18, label, action }));
}
export function drawMainMenu(r: Renderer, items: MenuItem[], sel: number, sub: string | null, touch: boolean) {
  const c = r.ctx, n = items.length;
  const top = MENU_Y - 20 - (sub ? 12 : 0), h = n * MENU_STEP + 26 + (sub ? 12 : 0);
  c.fillStyle = 'rgba(0,0,20,0.72)'; c.fillRect(VW / 2 - MENU_W / 2 - 16, top, MENU_W + 32, h);
  c.fillStyle = YEL; c.fillRect(VW / 2 - MENU_W / 2 - 16, top, MENU_W + 32, 2); c.fillRect(VW / 2 - MENU_W / 2 - 16, top + h - 2, MENU_W + 32, 2);
  if (sub) r.text(sub, VW / 2, MENU_Y - 18, 6, BLUE);
  items.forEach(([label], i) => {
    const y = MENU_Y + i * MENU_STEP, on = i === sel;
    if (on) {
      c.fillStyle = 'rgba(255,90,0,0.35)'; c.fillRect(VW / 2 - MENU_W / 2, y - 9, MENU_W, 18);
      const bob = blink(r, 12) ? 0 : 2;
      r.text('>', VW / 2 - 90 + bob, y + 1, 10, YEL); r.text('<', VW / 2 + 90 - bob, y + 1, 10, YEL);
    }
    r.text(label, VW / 2, y + 1, on ? 11 : 9, on ? YEL : '#fff');
  });
  r.text(touch ? 'JOYSTICK: ELEGIR · OK: ACEPTAR' : 'FLECHAS: ELEGIR · ENTER: ACEPTAR · ESC: VOLVER', VW / 2, VH - 10, 5, '#c8c8e0');
}

// ---------- Listas de opciones (OPCIONES y PRUEBA DE SONIDO) ----------
export interface Row { label: string; value?: string; action: string }
const ROW_X = 120, ROW_W = 400, ROW_Y0 = 80, ROW_H = 26;
export function rowButtons(rows: Row[]): Button[] {
  const b: Button[] = [];
  rows.forEach((row, i) => {
    const y = ROW_Y0 + i * ROW_H - 10;
    if (row.value !== undefined) {
      b.push({ x: ROW_X + 220, y, w: 30, h: 20, label: '', action: 'dec:' + i });
      b.push({ x: ROW_X + ROW_W - 30, y, w: 30, h: 20, label: '', action: 'inc:' + i });
    }
    b.push({ x: ROW_X, y, w: ROW_W, h: 20, label: row.label, action: 'row:' + i });
  });
  return b;
}
export function drawRows(r: Renderer, title: string, rows: Row[], sel: number, help: string[]) {
  panel(r, title);
  const c = r.ctx;
  rows.forEach((row, i) => {
    const y = ROW_Y0 + i * ROW_H, on = i === sel;
    if (on) { c.fillStyle = 'rgba(255,90,0,0.3)'; c.fillRect(ROW_X - 8, y - 11, ROW_W + 16, 22); c.fillStyle = YEL; c.fillRect(ROW_X - 8, y - 11, 3, 22); }
    r.text(row.label, ROW_X + 6, y + 1, 8, on ? YEL : '#fff', 'left');
    if (row.value !== undefined) {
      const mid = ROW_X + 220 + (ROW_W - 220) / 2;
      r.text('<', ROW_X + 235, y + 1, 9, on ? YEL : BLUE);
      r.text(row.value, mid, y + 1, row.value.length > 14 ? 6 : 8, on ? '#fff' : '#d8d8e8');
      r.text('>', ROW_X + ROW_W - 15, y + 1, 9, on ? YEL : BLUE);
    } else if (on) r.text(blink(r, 12) ? '>' : '', ROW_X + ROW_W - 10, y + 1, 9, YEL);
  });
  help.forEach((h, i) => r.text(h, VW / 2, VH - 26 + i * 11, 5, '#c8c8e0'));
}

// ---------- Controles ----------
export const CTL_ROWS = 12; // 10 acciones + RESTAURAR + VOLVER
const CTL_Y0 = 70, CTL_H = 19, CTL_COL = [300, 440];
export function controlButtons(): Button[] {
  const b: Button[] = [];
  for (let i = 0; i < 10; i++) for (const c of [0, 1]) b.push({ x: CTL_COL[c] - 60, y: CTL_Y0 + i * CTL_H - 8, w: 120, h: 16, label: '', action: `ctl:${i}:${c}` });
  b.push({ x: 160, y: CTL_Y0 + 10 * CTL_H + 4 - 8, w: 320, h: 16, label: '', action: 'ctl:10:0' });
  b.push({ x: 160, y: CTL_Y0 + 11 * CTL_H + 4 - 8, w: 320, h: 16, label: '', action: 'ctl:11:0' });
  return b;
}
export function drawControls(r: Renderer, names: string[], keys: [string[], string[]], sel: number, col: number, waiting: boolean) {
  panel(r, 'CONTROLES');
  const c = r.ctx;
  r.text('J1', CTL_COL[0], CTL_Y0 - 14, 8, YEL); r.text('J2', CTL_COL[1], CTL_Y0 - 14, 8, '#3cb8ff');
  for (let i = 0; i < 10; i++) {
    const y = CTL_Y0 + i * CTL_H;
    r.text(names[i], 100, y + 1, 7, i === sel ? YEL : '#fff', 'left');
    for (const k of [0, 1]) {
      const on = i === sel && k === col;
      if (on) { c.fillStyle = waiting ? (blink(r, 8) ? '#ff5a00' : '#7a1c00') : 'rgba(255,90,0,0.4)'; c.fillRect(CTL_COL[k] - 60, y - 8, 120, 16); }
      r.text(on && waiting ? '¿TECLA?' : keys[k][i], CTL_COL[k], y + 1, 7, on ? '#fff' : '#d8d8e8');
    }
  }
  ['RESTAURAR DE FABRICA', 'VOLVER'].forEach((l, j) => {
    const y = CTL_Y0 + (10 + j) * CTL_H + 4, on = sel === 10 + j;
    if (on) { c.fillStyle = 'rgba(255,90,0,0.3)'; c.fillRect(160, y - 8, 320, 16); }
    r.text(l, VW / 2, y + 1, 7, on ? YEL : '#fff');
  });
  r.text(waiting ? 'PULSA LA TECLA NUEVA · ESC: CANCELAR' : 'ENTER: CAMBIAR TECLA · LOS MANDOS SE DETECTAN SOLOS', VW / 2, VH - 26, 5, '#c8c8e0');
  r.text('SOLO 1 JUGADOR: TAMBIEN FLECHAS + Z X C V, ESPACIO Y B', VW / 2, VH - 15, 5, '#c8c8e0');
}

// ---------- Récords ----------
export function drawRecords(r: Renderer, list: Record[], hi: number, touch: boolean) {
  panel(r, 'RECORDS');
  const c = r.ctx;
  r.text('PUESTO', 70, 72, 6, BLUE, 'left'); r.text('NOMBRE', 150, 72, 6, BLUE, 'left'); r.text('LUCHADOR', 230, 72, 6, BLUE, 'left');
  r.text('PUNTOS', 470, 72, 6, BLUE, 'right'); r.text('FECHA', 570, 72, 6, BLUE, 'right');
  const COLS = ['#ffd800', '#e0e0f0', '#e09a50', '#fff', '#fff'];
  for (let i = 0; i < 5; i++) {
    const rec = list[i], y = 100 + i * 40;
    const on = i === hi && blink(r, 10);
    c.fillStyle = i % 2 ? 'rgba(255,255,255,0.04)' : 'rgba(255,255,255,0.08)'; c.fillRect(56, y - 17, 528, 34);
    r.text(`${i + 1}º`, 70, y + 1, 10, COLS[i], 'left');
    if (!rec) { r.text('- - -', 150, y + 1, 9, '#5a5a8a', 'left'); continue; }
    const col = on ? '#fff' : COLS[i];
    r.text(rec.name || '---', 150, y + 1, 10, col, 'left');
    c.fillStyle = '#000'; c.fillRect(229, y - 14, 30, 30);
    if (SECRET.has(rec.char)) r.drawSecret(230, y - 13, 28); else r.drawPortrait(rec.char, 230, y - 13, 28);
    r.text(SECRET.has(rec.char) ? '???' : FIGHTERS[rec.char]?.name ?? rec.char, 268, y + 1, 7, '#fff', 'left');
    r.text(String(rec.score), 470, y + 1, 10, col, 'right');
    r.text(rec.date.slice(2).split('-').reverse().join('/'), 570, y + 1, 6, '#c8c8e0', 'right');
  }
  if (blink(r)) r.text(touch ? 'TOCA PARA VOLVER' : 'ENTER O ESC PARA VOLVER', VW / 2, VH - 14, 6, '#c8c8e0');
}

// ---------- Iniciales ----------
export const INITIAL_CHARS = 'ABCDEFGHIJKLMNÑOPQRSTUVWXYZ.!?';
const INI_X = VW / 2 - 60, INI_Y = 210;
export function initialsButtons(): Button[] {
  const b: Button[] = [];
  for (let i = 0; i < 3; i++) {
    b.push({ x: INI_X + i * 48 - 4, y: INI_Y - 44, w: 32, h: 20, label: '', action: 'ini:up:' + i });
    b.push({ x: INI_X + i * 48 - 4, y: INI_Y + 24, w: 32, h: 20, label: '', action: 'ini:down:' + i });
  }
  b.push({ x: VW / 2 - 50, y: INI_Y + 58, w: 100, h: 22, label: 'OK', action: 'ini:ok' });
  return b;
}
function tri(r: Renderer, x: number, y: number, up: boolean, col: string) {
  const c = r.ctx; c.fillStyle = col; c.beginPath();
  if (up) { c.moveTo(x, y - 6); c.lineTo(x + 9, y + 5); c.lineTo(x - 9, y + 5); } else { c.moveTo(x, y + 6); c.lineTo(x + 9, y - 5); c.lineTo(x - 9, y - 5); }
  c.closePath(); c.fill();
}
export function drawInitials(r: Renderer, letters: number[], pos: number, score: number, rank: number, char: FighterId, touch: boolean) {
  panel(r, '¡NUEVO RECORD!');
  const c = r.ctx;
  c.fillStyle = '#000'; c.fillRect(VW / 2 - 25, 64, 50, 50);
  if (SECRET.has(char)) r.drawSecret(VW / 2 - 24, 65, 48); else r.drawPortrait(char, VW / 2 - 24, 65, 48);
  r.text(`PUESTO ${rank + 1}º  ·  ${score} PUNTOS`, VW / 2, 130, 8, '#fff');
  r.text('ESCRIBE TUS INICIALES', VW / 2, 152, 7, BLUE);
  for (let i = 0; i < 3; i++) {
    const x = INI_X + i * 48 + 12, on = i === pos;
    c.fillStyle = on ? '#7a1c00' : '#1b1b2e'; c.fillRect(x - 18, INI_Y - 20, 36, 40);
    c.fillStyle = on ? YEL : '#8a8aa0'; c.fillRect(x - 18, INI_Y + 18, 36, 2);
    if (on || touch) { tri(r, x, INI_Y - 34, true, on ? YEL : '#5a5a8a'); tri(r, x, INI_Y + 34, false, on ? YEL : '#5a5a8a'); }
    r.text(INITIAL_CHARS[letters[i]], x, INI_Y + 1, 20, on && blink(r, 10) ? '#fff' : YEL);
  }
  const ok = pos >= 3;
  c.fillStyle = ok ? '#7a1c00' : '#1b1b2e'; c.fillRect(VW / 2 - 50, INI_Y + 58, 100, 22);
  r.text('OK', VW / 2, INI_Y + 70, 9, ok ? YEL : '#d8d8e8');
  r.text(touch ? 'TOCA LAS FLECHAS Y OK' : 'ARRIBA/ABAJO: LETRA · ENTER: SIGUIENTE · ESC: ATRAS', VW / 2, VH - 14, 5, '#c8c8e0');
}

// ---------- Mapa de viaje entre combates ----------
export const TRAVEL_FRAMES = 170;
const TM_W = 540, TM_H = 360, TM_X = (VW - TM_W) / 2;
const tmPt = (id: FighterId): [number, number] => [TM_X + (HOMES[id].x * TM_W) / 1536, (HOMES[id].y * TM_H) / 1024];
function drawBoat(r: Renderer, x: number, y: number, dir: number, t: number) {
  const c = r.ctx;
  c.save(); c.translate(x, y + Math.sin(t * 0.15) * 1.5); c.scale(dir, 1); c.rotate(Math.sin(t * 0.1) * 0.06);
  c.fillStyle = 'rgba(255,255,255,0.6)';
  for (let i = 1; i < 4; i++) c.fillRect(-12 - i * 7, 5 + (i % 2), 5, 1.5);
  c.fillStyle = '#000'; c.beginPath(); c.moveTo(-14, 0); c.lineTo(14, 0); c.lineTo(9, 7); c.lineTo(-10, 7); c.closePath(); c.fill();
  c.fillStyle = '#c0392b'; c.beginPath(); c.moveTo(-12, 1); c.lineTo(12, 1); c.lineTo(8, 6); c.lineTo(-9, 6); c.closePath(); c.fill();
  c.fillStyle = '#fff'; c.fillRect(-12, 1, 24, 1.5);
  c.fillStyle = '#3a2410'; c.fillRect(-1, -20, 2, 21);
  c.fillStyle = '#fff6e0'; c.beginPath(); c.moveTo(1, -19); c.lineTo(12, -2); c.lineTo(1, -2); c.closePath(); c.fill();
  c.beginPath(); c.moveTo(-1, -16); c.lineTo(-10, -2); c.lineTo(-1, -2); c.closePath(); c.fill();
  c.restore();
}
export function drawTravel(r: Renderer, from: FighterId, to: FighterId, beaten: FighterId[], t: number, sub: string) {
  r.time++;
  r.begin();
  const c = r.ctx;
  c.fillStyle = '#00034a'; c.fillRect(-10, -10, VW + 20, VH + 20);
  if (r.assets.map) { c.save(); c.imageSmoothingEnabled = true; c.drawImage(r.assets.map, TM_X, 0, TM_W, TM_H); c.restore(); }
  c.fillStyle = 'rgba(0,0,30,0.25)'; c.fillRect(-10, -10, VW + 20, VH + 20);
  for (const id of beaten) {
    const [x, y] = tmPt(id);
    c.strokeStyle = '#000'; c.lineWidth = 5; c.beginPath(); c.moveTo(x - 7, y - 7); c.lineTo(x + 7, y + 7); c.moveTo(x + 7, y - 7); c.lineTo(x - 7, y + 7); c.stroke();
    c.strokeStyle = '#ff3020'; c.lineWidth = 3; c.stroke();
  }
  const [x0, y0] = tmPt(from), [x1, y1] = tmPt(to);
  const k = Math.min(1, Math.max(0, (t - 25) / 100)), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
  // arco del viaje (curva hacia arriba), punteado hasta donde va el barco
  const mx = (x0 + x1) / 2, my = Math.min(y0, y1) - 60;
  const at = (u: number): [number, number] => [(1 - u) * (1 - u) * x0 + 2 * (1 - u) * u * mx + u * u * x1, (1 - u) * (1 - u) * y0 + 2 * (1 - u) * u * my + u * u * y1];
  c.fillStyle = '#fff';
  for (let u = 0; u <= e; u += 0.025) { const [px, py] = at(u); c.fillStyle = '#000'; c.fillRect(px - 2, py - 2, 4, 4); c.fillStyle = YEL; c.fillRect(px - 1, py - 1, 2, 2); }
  for (const [px, py, col] of [[x0, y0, YEL], [x1, y1, '#ff3020']] as const) {
    c.fillStyle = '#000'; c.beginPath(); c.arc(px, py, 5, 0, Math.PI * 2); c.fill();
    c.fillStyle = blink(r, 10) ? col : '#fff'; c.beginPath(); c.arc(px, py, 3.5, 0, Math.PI * 2); c.fill();
  }
  const [bx, by] = at(e), [nx] = at(Math.min(1, e + 0.01));
  drawBoat(r, bx, by - 4, nx >= bx ? 1 : -1, t);
  // cartel del rival
  const secret = SECRET.has(to);
  c.fillStyle = 'rgba(0,0,20,0.8)'; c.fillRect(0, VH - 58, VW, 58);
  c.fillStyle = YEL; c.fillRect(0, VH - 58, VW, 2);
  c.fillStyle = '#000'; c.fillRect(13, VH - 53, 48, 48);
  if (secret) r.drawSecret(14, VH - 52, 46); else r.drawPortrait(to, 14, VH - 52, 46);
  r.text(sub, 72, VH - 44, 6, BLUE, 'left');
  r.bigText(secret ? '???' : FIGHTERS[to].name, 72 + (secret ? 30 : FIGHTERS[to].name.length * 7.5), VH - 26, 14);
  r.text(HOMES[to].place, VW - 12, VH - 26, 7, '#fff', 'right');
  c.fillStyle = 'rgba(0,0,20,0.85)'; c.fillRect(0, 0, VW, 28); c.fillStyle = YEL; c.fillRect(0, 28, VW, 2);
  r.text('PROXIMO COMBATE', VW / 2, 15, 9, YEL);
}

// ---------- ¡NUEVO RETADOR! ----------
export const CHALLENGER_FRAMES = 150;
export function drawChallenger(r: Renderer, t: number) {
  r.time++;
  r.begin(t < 20 ? 6 : 0);
  const c = r.ctx;
  c.fillStyle = t % 8 < 4 && t < 40 ? '#fff' : '#000'; c.fillRect(-10, -10, VW + 20, VH + 20);
  c.fillStyle = '#c0101a';
  for (let i = 0; i < 6; i++) { const y = 40 + i * 50, x = ((t * (6 + i)) % (VW + 300)) - 300; c.fillRect(i % 2 ? VW - x - 300 : x, y, 300, 6); }
  const k = Math.min(1, t / 18), s = 1 + (1 - k) * 3;
  c.save(); c.translate(VW / 2, VH / 2 - 14); c.scale(s, s);
  r.bigText('¡NUEVO', 0, -22, 30); r.bigText('RETADOR!', 0, 22, 30);
  c.restore();
  if (t > 30 && blink(r, 8)) r.text('EL J2 ENTRA EN LA PELEA', VW / 2, VH - 70, 9, '#fff');
}
/** Aviso en el combate de 1 jugador: el J2 puede retar pulsando 2 (o START en el mando). */
export function drawChallengeHint(r: Renderer) {
  if (blink(r, 40)) r.text('J2: PULSA 2 PARA RETAR', VW - 8, VH - 8, 5, '#3cb8ff', 'right');
}

// ---------- Cómo jugar ----------
export interface HowtoStep { name: string; keys: (lbl: (k: keyof Input) => string, touch: boolean) => string; dur: number; gap: number; me: (t: number) => Partial<Input>; foe?: (t: number) => Partial<Input>; super?: boolean }
const tap = (t: number, at: number) => t >= at && t < at + 4;
export const HOWTO: HowtoStep[] = [
  { name: 'ANDAR', keys: (l, tc) => (tc ? 'JOYSTICK A LOS LADOS' : `${l('left')} / ${l('right')}`), dur: 120, gap: 220, me: (t) => ({ right: t < 60, left: t >= 70 && t < 105 }) },
  { name: 'SALTAR', keys: (l, tc) => (tc ? 'JOYSTICK ARRIBA' : l('up')), dur: 110, gap: 160, me: (t) => ({ up: tap(t, 10) || tap(t, 60), right: t >= 58 && t < 64 }) },
  { name: 'AGACHARSE', keys: (l, tc) => (tc ? 'JOYSTICK ABAJO' : l('down')), dur: 90, gap: 140, me: (t) => ({ down: t > 10 && t < 80 }) },
  { name: 'PUÑO FLOJO Y FUERTE', keys: (l, tc) => (tc ? 'P Y PF' : `${l('lp')} Y ${l('hp')}`), dur: 100, gap: 70, me: (t) => ({ lp: tap(t, 12), hp: tap(t, 50) }) },
  { name: 'PATADA FLOJA Y FUERTE', keys: (l, tc) => (tc ? 'K Y KF' : `${l('lk')} Y ${l('hk')}`), dur: 100, gap: 70, me: (t) => ({ lk: tap(t, 12), hk: tap(t, 50) }) },
  { name: 'BARRIDA: ABAJO + PATADA', keys: (l, tc) => (tc ? 'ABAJO + K' : `${l('down')} + ${l('lk')}`), dur: 100, gap: 80, me: (t) => ({ down: t > 4 && t < 50, lk: tap(t, 14) }) },
  { name: 'BLOQUEAR: HACIA ATRAS', keys: (l, tc) => (tc ? 'JOYSTICK HACIA ATRAS' : `${l('left')} (O ${l('block')})`), dur: 110, gap: 70, me: () => ({ left: true }), foe: (t) => ({ lp: tap(t, 20), hk: tap(t, 60) }) },
  { name: 'TECNICA ESPECIAL', keys: (l, tc) => (tc ? 'SP' : l('special')), dur: 120, gap: 200, me: (t) => ({ special: tap(t, 12) }) },
  { name: 'AGARRE: PEGADO + PUÑO FUERTE', keys: (l, tc) => (tc ? 'PEGADO + PF' : `PEGADO + ${l('hp')}`), dur: 130, gap: 56, me: (t) => ({ hp: tap(t, 14) }) },
  { name: 'SUPER: BARRA LLENA + ESPECIAL', keys: (l, tc) => (tc ? 'BARRA LLENA + SP' : `BARRA LLENA + ${l('special')}`), dur: 150, gap: 200, me: (t) => ({ special: tap(t, 12) }), super: true },
];
export function drawHowto(r: Renderer, step: number, t: number, inp: Input, keys: string, touch: boolean) {
  r.begin();
  const c = r.ctx, s = HOWTO[step];
  c.fillStyle = 'rgba(0,0,20,0.75)'; c.fillRect(0, 0, VW, 54);
  c.fillStyle = YEL; c.fillRect(0, 54, VW, 2);
  r.text('COMO JUGAR', 12, 14, 7, '#ff7a50', 'left');
  r.text(`${step + 1}/${HOWTO.length}`, VW - 12, 14, 7, '#ff7a50', 'right');
  r.bigText(s.name, VW / 2, 30, s.name.length > 22 ? 11 : 14);
  r.text(keys, VW / 2, 47, 7, '#fff');
  // palanca y botones con lo que se está pulsando
  const bx = 70, by = VH - 50;
  c.fillStyle = 'rgba(0,0,20,0.7)'; c.fillRect(bx - 50, by - 34, 250, 68);
  c.fillStyle = '#222'; c.beginPath(); c.arc(bx, by, 22, 0, Math.PI * 2); c.fill();
  const dx = (inp.right ? 1 : 0) - (inp.left ? 1 : 0), dy = (inp.down ? 1 : 0) - (inp.up ? 1 : 0);
  c.fillStyle = '#555'; c.fillRect(bx - 2 + dx * 5, by - 2 + dy * 5, 4, 4);
  c.fillStyle = dx || dy ? '#ff3020' : '#a01010'; c.beginPath(); c.arc(bx + dx * 12, by + dy * 12, 9, 0, Math.PI * 2); c.fill();
  const btns: [keyof Input, string][] = [['lp', 'P'], ['hp', 'PF'], ['special', 'SP'], ['lk', 'K'], ['hk', 'KF'], ['block', 'BL']];
  btns.forEach(([k, l], i) => {
    const x = bx + 50 + (i % 3) * 40, y = by - 13 + Math.floor(i / 3) * 27, on = inp[k];
    c.fillStyle = '#000'; c.beginPath(); c.arc(x, y, 11, 0, Math.PI * 2); c.fill();
    c.fillStyle = on ? YEL : '#3a3a5a'; c.beginPath(); c.arc(x, y, 9, 0, Math.PI * 2); c.fill();
    r.text(l, x, y + 1, 5, on ? '#000' : '#fff', 'center', null);
  });
  if (blink(r)) r.text(touch ? 'TOCA PARA JUGAR' : 'PULSA ENTER PARA JUGAR', VW - 12, VH - 14, 7, YEL, 'right');
  void t;
}

// ---------- Fase de bonus ----------
interface Chip { x: number; y: number; vx: number; vy: number; a: number; va: number; life: number; kind: 0 | 1 }
let chips: Chip[] = [];
/** Posición de cada barril de la pila (desde abajo; se rompen de arriba abajo). */
const PILE: [number, number][] = [[-36, 0], [0, 0], [36, 0], [-18, 40], [18, 40], [0, 80]];
export function resetBonusFx() { chips = []; }
export function bonusBreak(n: number, big: boolean) {
  for (let i = 0; i < n * (big ? 14 : 4); i++) {
    chips.push({ x: BONUS_X + (Math.random() - 0.5) * 60, y: 40 + Math.random() * 70, vx: (Math.random() - 0.3) * 7, vy: 3 + Math.random() * 6, a: Math.random() * 6, va: (Math.random() - 0.5) * 0.5, life: 80, kind: Math.random() < 0.2 ? 1 : 0 });
  }
}
function barrel(r: Renderer, x: number, y: number) {
  const c = r.ctx, w = 34, h = 40;
  c.fillStyle = '#000'; c.beginPath(); c.ellipse(x, y - h / 2, w / 2 + 2, h / 2 + 2, 0, 0, Math.PI * 2); c.fill();
  c.fillRect(x - w / 2 - 1, y - h, w + 2, h);
  const g = c.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
  g.addColorStop(0, '#5a2e12'); g.addColorStop(0.4, '#a8642c'); g.addColorStop(1, '#4a240c');
  c.fillStyle = g; c.fillRect(x - w / 2 + 1, y - h + 1, w - 2, h - 2);
  c.fillStyle = 'rgba(0,0,0,0.3)';
  for (const sx of [-10, -3, 4, 11]) c.fillRect(x + sx, y - h + 2, 1, h - 4);
  c.fillStyle = '#8a8a96'; c.fillRect(x - w / 2 + 1, y - h + 6, w - 2, 3); c.fillRect(x - w / 2 + 1, y - 9, w - 2, 3);
  c.fillStyle = '#d0d0dc'; c.fillRect(x - w / 2 + 3, y - h + 6, w - 6, 1);
  c.fillStyle = '#2a1408'; c.beginPath(); c.ellipse(x + 8, y - h / 2, 2, 2, 0, 0, Math.PI * 2); c.fill();
}
export function drawBonusWorld(r: Renderer, b: Bonus, camX: number) {
  const c = r.ctx, n = b.barrels, hit = b.hitT > 0;
  const sx = BONUS_X - camX + (hit ? (Math.random() - 0.5) * 4 : 0);
  if (n > 0) { c.fillStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.ellipse(sx, GROUND_Y + 2, 60, 6, 0, 0, Math.PI * 2); c.fill(); }
  for (let i = 0; i < Math.min(n, BARRELS); i++) barrel(r, sx + PILE[i][0], GROUND_Y - PILE[i][1]);
  for (const p of chips) {
    p.x += p.vx; p.y += p.vy; p.vy -= 0.35; p.a += p.va; p.life--;
    if (p.y < 0) { p.y = 0; p.vy *= -0.3; p.vx *= 0.6; p.va *= 0.5; }
    c.save(); c.translate(p.x - camX, GROUND_Y - p.y); c.rotate(p.a); c.globalAlpha = Math.min(1, p.life / 20);
    if (p.kind) { c.strokeStyle = '#a0a0ac'; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, 9, 0, Math.PI * 1.3); c.stroke(); }
    else { c.fillStyle = '#000'; c.fillRect(-7, -2.5, 14, 5); c.fillStyle = '#a8642c'; c.fillRect(-6, -1.5, 12, 3); }
    c.restore();
  }
  chips = chips.filter((p) => p.life > 0);
}
export function drawBonusHud(r: Renderer, b: Bonus, score: number) {
  r.begin();
  const c = r.ctx;
  c.fillStyle = 'rgba(0,0,20,0.6)'; c.fillRect(VW / 2 - 150, 6, 300, 52);
  r.text('FASE DE BONUS', VW / 2, 16, 7, '#ff7a50');
  r.bigText(String(Math.max(0, b.time)).padStart(2, '0'), VW / 2, 38, 20);
  for (let i = 0; i < BARRELS; i++) {
    const x = VW / 2 + 50 + (i % 3) * 14, y = 26 + Math.floor(i / 3) * 14, on = i < b.barrels;
    c.fillStyle = on ? '#a8642c' : '#333'; c.fillRect(x, y, 10, 11); c.fillStyle = on ? '#8a8a96' : '#222'; c.fillRect(x, y + 2, 10, 2);
  }
  r.text(`${score} PTS`, VW / 2 - 70, 38, 7, '#fff');
  const m = b.m;
  if (m.phase === 'intro') {
    r.bigText(m.phaseT < 70 ? '¡FASE DE BONUS!' : '¡ROMPE LOS BARRILES!', VW / 2, 150, m.phaseT < 70 ? 22 : 18);
  } else if (b.result) {
    r.bigText(b.result === 'win' ? '¡DESTROZADOS!' : '¡SE ACABO EL TIEMPO!', VW / 2, 140, 20);
    if (b.endT > 30) r.text(`BONUS +${b.points}`, VW / 2, 176, 12, YEL);
  }
}
