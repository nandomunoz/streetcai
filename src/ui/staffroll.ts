// Créditos y agradecimientos al estilo de las recreativas: rodillo de texto sobre los escenarios del juego, que
// van pasando en gris y casi transparentes. Se abren desde el menú o el botón junto a pantalla completa y pasan
// solos al ganar el arcade.
import { FIGHTERS, FIGHTER_IDS, FighterId, SECRET, STAGES, STAGE_IDS, StageId, VH, VW } from '../game/data';
import { Renderer } from '../render/renderer';

type Line = { kind: 'logo' | 'head' | 'name' | 'small' | 'gap' | 'cast'; text?: string; sub?: string; id?: string };

/** Créditos editables. */
const LINES: Line[] = [
  { kind: 'logo' },
  { kind: 'small', text: '© 2026 · HECHO EN CADIZ' },
  { kind: 'gap' },
  { kind: 'head', text: 'UNA IDEA DE' }, { kind: 'name', text: 'NANDO MUÑOZ' },
  { kind: 'small', text: 'SOYNANDO.COM' },
  { kind: 'gap' },
  { kind: 'head', text: 'PROGRAMACION' }, { kind: 'name', text: 'CLAUDE (ANTHROPIC)' },
  { kind: 'small', text: 'CON LA DIRECCION DE NANDO MUÑOZ' },
  { kind: 'gap' },
  { kind: 'head', text: 'REPARTO' },
  // los secretos salen ocultos: los créditos se pueden ver desde la portada
  ...FIGHTER_IDS.map((id): Line => (SECRET.has(id) ? { kind: 'cast', id, text: '???', sub: 'LUCHADOR SECRETO' } : { kind: 'cast', id, text: FIGHTERS[id].name, sub: FIGHTERS[id].title })),
  { kind: 'gap' },
  { kind: 'head', text: 'ESCENARIOS' },
  ...STAGE_IDS.map((id): Line => ({ kind: 'name', text: STAGES[id].name })),
  { kind: 'name', text: 'PUERTA DE TIERRA' },
  { kind: 'small', text: 'Y EL MAPA DE CADIZ' },
  { kind: 'gap' },
  { kind: 'head', text: 'ARTE PIXEL' }, { kind: 'name', text: 'EQUIPO DE STREET CAI' },
  { kind: 'small', text: 'ILUSTRACIONES CREADAS CON IA A PARTIR' }, { kind: 'small', text: 'DE FOTOS Y REFERENCIAS DE CADIZ' },
  { kind: 'gap' },
  { kind: 'head', text: 'VOZ DEL LOCUTOR' }, { kind: 'name', text: 'PIPER TTS' },
  { kind: 'small', text: 'OPEN HOME FOUNDATION · CODIGO ABIERTO' },
  { kind: 'small', text: 'VOZ ES_ES SHARVARD · CORPUS SHARVARD' },
  { kind: 'small', text: 'AUBANEL, GARCIA LECUMBERRI, COOKE,' }, { kind: 'small', text: 'CUTUGNO, BORSKY Y WOLTERS · CC BY 3.0' },
  { kind: 'small', text: 'ACENTO GADITANO "A MANO"' },
  { kind: 'gap' },
  { kind: 'head', text: 'MUSICA Y EFECTOS' }, { kind: 'name', text: 'SINTETIZADOS EN VIVO' },
  { kind: 'small', text: 'WEB AUDIO · CADENCIA ANDALUZA' },
  { kind: 'gap' },
  { kind: 'head', text: 'TIPOGRAFIA' }, { kind: 'name', text: 'PRESS START 2P' }, { kind: 'small', text: 'CODEMAN38 · SIL OPEN FONT LICENSE 1.1' },
  { kind: 'gap' },
  { kind: 'head', text: 'HERRAMIENTAS' },
  { kind: 'small', text: 'TYPESCRIPT · VITE · PYTHON · PILLOW' }, { kind: 'small', text: 'NUMPY · SCIPY · OPENCV · FFMPEG' },
  { kind: 'gap' },
  { kind: 'head', text: 'AGRADECIMIENTOS' },
  { kind: 'name', text: 'A LA GENTE DE CADIZ' },
  { kind: 'name', text: 'A LOS BARES CON MAQUINITAS' },
  { kind: 'name', text: 'A ' + FIGHTER_IDS.filter((id) => !SECRET.has(id)).map((id) => FIGHTERS[id].name).join(', ').replace(/, ([^,]*)$/, ' Y $1') },
  { kind: 'small', text: 'POR PRESTAR SU CARA' },
  { kind: 'name', text: 'A LOS CLASICOS DE LOS 90' },
  { kind: 'small', text: 'QUE NOS QUITARON LAS MONEDAS' },
  { kind: 'gap' }, { kind: 'gap' },
  { kind: 'head', text: 'GRACIAS POR JUGAR' },
  { kind: 'small', text: 'CADIZ · 2026 · SOYNANDO.COM' },
  { kind: 'small', text: 'TODOS LOS DERECHOS RESERVADOS' },
];
const H: Record<Line['kind'], number> = { logo: 70, head: 22, name: 15, small: 11, gap: 20, cast: 30 };
const SPEED = 0.55;
/** El rodillo empieza con el logo ya a la vista y se para con "GRACIAS POR JUGAR" en el centro. */
const ROLL_H = VH, Y0 = 40;
const lastHead = LINES.findIndex((l) => l.text === 'GRACIAS POR JUGAR');
const STOP_AT = LINES.slice(0, lastHead).reduce((a, l) => a + H[l.kind], 0) + H.head / 2;
const T_STOP = (Y0 + STOP_AT - ROLL_H / 2) / SPEED;
/** Frames que dura: rodillo + unos segundos quieto al final. */
export const STAFF_FRAMES = Math.ceil(T_STOP) + 60 * 5;

function grad(r: Renderer, s: string, y: number, size: number, top: string, bottom: string) {
  const c = r.ctx;
  c.font = `${size}px "Press Start 2P", monospace`; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.lineWidth = size / 3.5; c.strokeStyle = '#000'; c.strokeText(s, VW / 2, y + 1);
  const g = c.createLinearGradient(0, y - size / 2, 0, y + size / 2);
  g.addColorStop(0, top); g.addColorStop(1, bottom);
  c.fillStyle = g; c.fillText(s, VW / 2, y);
}

/** Escenarios en escala de grises (se calculan una vez, a la resolución lógica). */
const greyCache = new Map<StageId, HTMLCanvasElement>();
function greyStage(r: Renderer, id: StageId): HTMLCanvasElement | null {
  const done = greyCache.get(id);
  if (done) return done;
  const img = r.assets.stages[id];
  if (!img) return null;
  const w = VW * 1.25, h = Math.round((img.height * w) / img.width);
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const c = cv.getContext('2d')!;
  c.drawImage(img, 0, 0, w, h);
  try {
    const d = c.getImageData(0, 0, w, h), p = d.data;
    for (let i = 0; i < p.length; i += 4) { const g = p[i] * 0.3 + p[i + 1] * 0.59 + p[i + 2] * 0.11; p[i] = p[i + 1] = p[i + 2] = g; }
    c.putImageData(d, 0, 0);
  } catch { /* lienzo contaminado: se queda en color */ }
  greyCache.set(id, cv);
  return cv;
}
/** Cada escenario se ve unos 6 s y se funde con el siguiente durante 1 s. */
const STAGE_SHOW = 360, STAGE_FADE = 60;

export function drawStaffRoll(r: Renderer, t: number, touch: boolean) {
  r.time++;
  r.begin();
  const c = r.ctx;
  c.fillStyle = '#000'; c.fillRect(-10, -10, VW + 20, VH + 20);
  // fondo: los escenarios en gris, con un leve desplazamiento, fundiéndose uno con otro
  const ready = STAGE_IDS.filter((id) => r.assets.stages[id]);
  if (ready.length) {
    const k = Math.floor(t / STAGE_SHOW), inT = t % STAGE_SHOW;
    const layers: [StageId, number, number][] = [[ready[k % ready.length], Math.min(1, inT / STAGE_FADE), inT]];
    if (inT < STAGE_FADE && k > 0) layers.unshift([ready[(k - 1) % ready.length], 1, inT + STAGE_SHOW]);
    for (const [id, a, lt] of layers) {
      const g = greyStage(r, id); if (!g) continue;
      const pan = (lt / (STAGE_SHOW + STAGE_FADE)) * (g.width - VW);
      c.globalAlpha = 0.3 * a;
      c.drawImage(g, -pan, VH - g.height);
    }
    c.globalAlpha = 1;
    // velo para que el texto se lea bien en el centro
    const v = c.createLinearGradient(VW / 2 - 200, 0, VW / 2 + 200, 0);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(0.5, 'rgba(0,0,0,0.45)'); v.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = v; c.fillRect(VW / 2 - 200, 0, 400, VH);
    const cur = ready[k % ready.length];
    c.globalAlpha = Math.min(1, inT / STAGE_FADE) * 0.8;
    r.text(STAGES[cur].name, VW - 8, VH - 10, 5, '#8a8a9a', 'right');
    c.globalAlpha = 1;
  }
  // rodillo
  let y = Y0 - Math.min(t, T_STOP) * SPEED;
  for (const l of LINES) {
    const h = H[l.kind], cy = y + h / 2;
    if (cy > -40 && cy < VH + 40) {
      if (l.kind === 'logo') { r.bigText('STREET', VW / 2, cy - 16, 26); r.bigText('CAI', VW / 2, cy + 16, 32); }
      else if (l.kind === 'head') grad(r, l.text!, cy, 10, '#ffd060', '#ff5a00');
      else if (l.kind === 'name') r.text(l.text!, VW / 2, cy, 8, '#fff');
      else if (l.kind === 'small') r.text(l.text!, VW / 2, cy, 6, '#9ab0ff');
      else if (l.kind === 'cast') {
        c.fillStyle = '#ffd800'; c.fillRect(VW / 2 - 92, cy - 13, 26, 26);
        if (SECRET.has(l.id as FighterId)) r.drawSecret(VW / 2 - 91, cy - 12, 24); else r.drawPortrait(l.id!, VW / 2 - 91, cy - 12, 24);
        r.text(l.text!, VW / 2 - 56, cy - 5, 9, '#fff', 'left');
        r.text(l.sub!, VW / 2 - 56, cy + 8, 6, '#9ab0ff', 'left');
      }
    }
    y += h;
  }
  // fundidos arriba y abajo
  const top = c.createLinearGradient(0, 0, 0, 30); top.addColorStop(0, '#000'); top.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = top; c.fillRect(0, 0, VW, 30);
  const bot = c.createLinearGradient(0, VH - 30, 0, VH); bot.addColorStop(0, 'rgba(0,0,0,0)'); bot.addColorStop(1, '#000');
  c.fillStyle = bot; c.fillRect(0, VH - 30, VW, 30);
  if (Math.floor(t / 40) % 2 === 0) r.text(touch ? 'TOCA PARA SALIR' : 'ENTER O ESC PARA SALIR', 8, 10, 5, '#5a5a8a', 'left');
}
