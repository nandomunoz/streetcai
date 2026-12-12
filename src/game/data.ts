// Datos de juego: constantes, luchadores y frame data. Sin dependencias de render.
export const VW = 640;
export const VH = 360;
export const STAGE_W = 720;
export const GROUND_Y = 344;
export const GRAVITY = 0.62;
export const SPRITE_SCALE = 1.1;
export const ROUND_TIME = 99;
export const ROUNDS_TO_WIN = 2;

/** sw: barrida (abajo + patada); th: agarre (puño fuerte pegado al rival); cp: puño agachado (abajo + puño). */
export type MoveId = 'lp' | 'hp' | 'lk' | 'hk' | 'jk' | 'special' | 'sw' | 'th' | 'cp';

/** Caja relativa al luchador: x = distancia hacia delante, y = altura sobre el suelo. */
export interface Box { x: number; y: number; w: number; h: number }

export interface MoveData {
  id: MoveId;
  anim: 'punch' | 'hpunch' | 'kick' | 'jumpkick' | 'special' | 'sweep' | 'cpunch';
  startup: number;
  active: number;
  recovery: number;
  damage: number;
  hitstun: number;
  blockstun: number;
  push: number;
  hitbox: Box;
  /** Nivel para cancelar en combo: solo se cancela a un nivel superior. */
  level: number;
  knockdown?: boolean;
  lunge?: number;
  heavy?: boolean;
  kick?: boolean;
  projectile?: boolean;
  /** Golpe bajo: solo se bloquea agachado. */
  low?: boolean;
  /** Golpe desde arriba (patada en salto): no se bloquea agachado. */
  overhead?: boolean;
  /** Se hace agachado: la zona que se puede golpear es la del agachado. */
  crouch?: boolean;
  /** Agarre: no se puede bloquear. */
  unblockable?: boolean;
  /** Frames de animación por fase (startup / active / recovery). */
  timeline: { s: number[]; a: number[]; r: number[] };
}

const BASE_MOVES: Record<MoveId, MoveData> = {
  lp: {
    id: 'lp', anim: 'punch', startup: 4, active: 3, recovery: 7, damage: 5, hitstun: 15, blockstun: 9, push: 3.2,
    hitbox: { x: 8, y: 92, w: 62, h: 26 }, level: 1, timeline: { s: [0, 2], a: [1], r: [2, 5] },
  },
  lk: {
    id: 'lk', anim: 'kick', startup: 6, active: 4, recovery: 9, damage: 7, hitstun: 17, blockstun: 10, push: 4,
    hitbox: { x: 8, y: 66, w: 74, h: 44 }, level: 2, kick: true, timeline: { s: [0, 1], a: [2], r: [4, 5] },
  },
  hp: {
    id: 'hp', anim: 'hpunch', startup: 8, active: 4, recovery: 15, damage: 10, hitstun: 21, blockstun: 13, push: 5.5,
    hitbox: { x: 8, y: 88, w: 68, h: 32 }, level: 3, heavy: true, lunge: 2.4, timeline: { s: [0, 0, 1], a: [2], r: [3, 3, 4, 5] },
  },
  hk: {
    id: 'hk', anim: 'kick', startup: 10, active: 5, recovery: 18, damage: 12, hitstun: 22, blockstun: 15, push: 6,
    hitbox: { x: 8, y: 78, w: 82, h: 62 }, level: 4, heavy: true, kick: true, knockdown: true,
    timeline: { s: [0, 1, 2], a: [3], r: [3, 4, 5] },
  },
  jk: {
    id: 'jk', anim: 'jumpkick', startup: 4, active: 16, recovery: 60, damage: 10, hitstun: 19, blockstun: 12, push: 4.5,
    hitbox: { x: -6, y: -8, w: 70, h: 52 }, level: 9, heavy: true, kick: true, overhead: true, timeline: { s: [2], a: [3], r: [4] },
  },
  // Barrida: la patada extendida del salto a ras de suelo, deslizándose. Baja y derriba.
  sw: {
    id: 'sw', anim: 'sweep', startup: 8, active: 6, recovery: 21, damage: 9, hitstun: 20, blockstun: 14, push: 4,
    hitbox: { x: 10, y: 0, w: 80, h: 30 }, level: 3, kick: true, low: true, knockdown: true, lunge: 3.2,
    timeline: { s: [0, 1], a: [2], r: [3, 4, 5] },
  },
  // Puño agachado: rápido, a media altura, sin derribar; esquiva los golpes altos.
  cp: {
    id: 'cp', anim: 'cpunch', startup: 5, active: 3, recovery: 9, damage: 6, hitstun: 15, blockstun: 9, push: 3,
    hitbox: { x: 8, y: 50, w: 60, h: 26 }, level: 1, crouch: true, timeline: { s: [0, 1], a: [2], r: [4, 5] },
  },
  // Agarre: muy corto, no se bloquea; el puño fuerte pegado a un rival en el suelo lo convierte en agarre.
  th: {
    id: 'th', anim: 'punch', startup: 3, active: 3, recovery: 22, damage: 12, hitstun: 20, blockstun: 0, push: 7,
    hitbox: { x: 0, y: 40, w: 56, h: 80 }, level: 9, heavy: true, unblockable: true, knockdown: true,    timeline: { s: [0], a: [3], r: [4, 4, 5] },
  },
  special: {
    id: 'special', anim: 'special', startup: 13, active: 2, recovery: 24, damage: 12, hitstun: 20, blockstun: 13, push: 5,
    hitbox: { x: 0, y: 0, w: 0, h: 0 }, level: 5, heavy: true, projectile: true,
    timeline: { s: [0, 0, 1, 1], a: [2], r: [3, 4, 4, 1, 5] },
  },
};

/** Escenarios: imagen en public/assets/stages/<id>/bg.webp. */
export const STAGE_IDS = ['plaza', 'caleta', 'candelaria', 'falla', 'santamaria', 'rinconada', 'zonafranca', 'tiza'] as const;
export type StageId = (typeof STAGE_IDS)[number];
/** city: lo que sale tras el nombre en el VS ('' si no está en Cádiz). */
export const STAGES: Record<StageId, { name: string; ambient: 'petals' | 'gulls'; city?: string }> = {
  plaza: { name: 'PLAZA DE LAS FLORES', ambient: 'petals' },
  caleta: { name: 'LA CALETA', ambient: 'gulls' },
  candelaria: { name: 'PLAZA DE LA CANDELARIA', ambient: 'petals' },
  falla: { name: 'TEATRO FALLA', ambient: 'petals' },
  santamaria: { name: 'BARRIO DE SANTA MARIA', ambient: 'petals' },
  rinconada: { name: 'SAN JOSE DE LA RINCONADA', ambient: 'petals', city: '' },
  zonafranca: { name: 'ZONA FRANCA', ambient: 'gulls' },
  tiza: { name: 'PLAZA DEL TIO DE LA TIZA', ambient: 'petals' },
};

/** Todos los luchadores (el último es el jefe final). */
export const FIGHTER_IDS = ['chapa', 'ares', 'alba', 'martin', 'selu', 'canijo', 'bizcocho', 'heredero', 'cheza', 'tiza'] as const;
export type FighterId = (typeof FIGHTER_IDS)[number];
/** Jefe final del arcade: es el último rival y no se puede elegir en el mapa. */
export const BOSS: FighterId = 'tiza';
/** Con ?debug en la URL (o ?=debug) el mapa enseña y deja elegir a todos, jefe incluido. */
export const DEBUG = typeof location !== 'undefined' && (() => { const q = new URLSearchParams(location.search); return q.has('debug') || [...q.values()].includes('debug'); })();
/** Luchadores que se pueden elegir, en el orden en que aparecen en la selección. */
export const ROSTER: readonly FighterId[] = DEBUG ? FIGHTER_IDS : FIGHTER_IDS.filter((id) => id !== BOSS);

/** Escenario del barrio de cada luchador (el suyo en el mapa de la selección). */
export const HOME_STAGE: Record<FighterId, StageId> = {
  chapa: 'candelaria', ares: 'santamaria', alba: 'caleta', martin: 'falla', selu: 'plaza', canijo: 'caleta', bizcocho: 'rinconada',
  heredero: 'zonafranca', cheza: 'santamaria', tiza: 'tiza',
};
/** Luchadores secretos: en la selección y el VS salen como "?" y no se sabe quién es hasta el combate. Ahora ninguno; el mecanismo sigue disponible. */
export const SECRET: ReadonlySet<FighterId> = new Set<FighterId>();

export type ProjKind = 'onda' | 'viento' | 'ola' | 'sombrero' | 'notas' | 'nube' | 'quejio' | 'copla' | 'papelillos' | 'tiza';

export interface FighterDef {
  id: FighterId;
  name: string;
  title: string;
  maxHp: number;
  walk: number;
  jumpV: number;
  jumpVx: number;
  power: number;
  specialName: string;
  /** kind: cómo se dibuja el proyectil (ver Renderer.drawProjectiles). */
  proj: { speed: number; damage: number; core: string; glow: string; size: number; kind: ProjKind };
  stats: { fuerza: number; velocidad: number; tecnica: number; aguante: number };
  moves: Record<MoveId, MoveData>;
}

function scaleMoves(frameMult: number, reach: number): Record<MoveId, MoveData> {
  const out = {} as Record<MoveId, MoveData>;
  (Object.keys(BASE_MOVES) as MoveId[]).forEach((k) => {
    const m = BASE_MOVES[k];
    out[k] = {
      ...m,
      startup: Math.max(2, Math.round(m.startup * frameMult)),
      recovery: Math.max(2, Math.round(m.recovery * frameMult)),
      hitbox: { ...m.hitbox, w: Math.round(m.hitbox.w * reach) },
    };
  });
  return out;
}

export const FIGHTERS: Record<FighterId, FighterDef> = {
  chapa: {
    id: 'chapa', name: 'CHAPA', title: 'EL GUERRERO', maxHp: 150, walk: 2.0, jumpV: 10.6, jumpVx: 2.5, power: 1.06,
    specialName: 'CHAPAZO', proj: { speed: 4.2, damage: 12, core: '#ffe9a0', glow: '#ff7a1a', size: 17, kind: 'onda' },
    stats: { fuerza: 4, velocidad: 2, tecnica: 3, aguante: 5 }, moves: scaleMoves(1.2, 1.0),
  },
  ares: {
    id: 'ares', name: 'ARES', title: 'EL VIAJERO', maxHp: 140, walk: 2.7, jumpV: 11.2, jumpVx: 3.1, power: 1.0,
    specialName: 'LEVANTERA', proj: { speed: 6.2, damage: 10, core: '#e6fff9', glow: '#19c7b0', size: 13, kind: 'viento' },
    stats: { fuerza: 3, velocidad: 4, tecnica: 5, aguante: 3 }, moves: scaleMoves(0.88, 1.0),
  },
  // Boxeador veterano: lento pero muy duro de tumbar, golpes cortos y pesados.
  alba: {
    id: 'alba', name: 'ALBA', title: 'EL MARINERO', maxHp: 150, walk: 2.1, jumpV: 10.2, jumpVx: 2.4, power: 1.08,
    specialName: 'MAREJADA', proj: { speed: 4.8, damage: 12, core: '#eaf7ff', glow: '#2f7de0', size: 15, kind: 'ola' },
    stats: { fuerza: 3, velocidad: 2, tecnica: 3, aguante: 4 }, moves: scaleMoves(1.1, 0.94),
  },
  // Luchador callejero experimentado: equilibrado y rápido de piernas.
  martin: {
    id: 'martin', name: 'MARTIN', title: 'EL VETERANO', maxHp: 136, walk: 2.5, jumpV: 10.9, jumpVx: 2.9, power: 1.0,
    specialName: 'SOMBRERAZO', proj: { speed: 5.4, damage: 11, core: '#ffe9b8', glow: '#b06a2a', size: 14, kind: 'sombrero' },
    stats: { fuerza: 3, velocidad: 4, tecnica: 4, aguante: 4 }, moves: scaleMoves(0.95, 1.0),
  },
  // Dúo de carnaval: improvisación a dos, técnico y con algo más de alcance.
  selu: {
    id: 'selu', name: 'SELU', title: 'EL DUO', maxHp: 140, walk: 2.4, jumpV: 10.6, jumpVx: 2.7, power: 1.0,
    specialName: 'CHIRIGOTA', proj: { speed: 5.0, damage: 11, core: '#fff0ff', glow: '#b040ff', size: 15, kind: 'notas' },
    stats: { fuerza: 3, velocidad: 3, tecnica: 4, aguante: 3 }, moves: scaleMoves(1.0, 1.06),
  },
  // Ogro llegado por mar, de nacionalidad desconocida: lucha torpe y fuerza bruta. Lento y muy duro.
  canijo: {
    id: 'canijo', name: 'CANIJO', title: 'EL OGRO', maxHp: 150, walk: 1.9, jumpV: 10.0, jumpVx: 2.3, power: 1.08,
    specialName: 'ERUCTO', proj: { speed: 4.0, damage: 13, core: '#efffc8', glow: '#6fbf2a', size: 18, kind: 'nube' },
    stats: { fuerza: 5, velocidad: 2, tecnica: 2, aguante: 5 }, moves: scaleMoves(1.22, 1.04),
  },
  // Cantaor llegado por mar: arte, carisma y compás. Completo, sin puntos débiles ni fuertes.
  bizcocho: {
    id: 'bizcocho', name: 'BIZCOCHO', title: 'EL CANTAOR', maxHp: 142, walk: 2.5, jumpV: 10.8, jumpVx: 2.8, power: 1.02,
    specialName: 'QUEJIO', proj: { speed: 5.2, damage: 11, core: '#ffe6ef', glow: '#ff3b6b', size: 15, kind: 'quejio' },
    stats: { fuerza: 4, velocidad: 4, tecnica: 4, aguante: 4 }, moves: scaleMoves(0.95, 1.0),
  },
  // Copla afilá, ingenio y salero. Rápido y técnico, algo frágil.
  heredero: {
    id: 'heredero', name: 'HEREDERO', title: 'DEL LEVANTE', maxHp: 138, walk: 2.6, jumpV: 11.0, jumpVx: 3.0, power: 1.0,
    specialName: 'COPLA AFILA', proj: { speed: 5.8, damage: 10, core: '#e8fff4', glow: '#2fd08a', size: 14, kind: 'copla' },
    stats: { fuerza: 3, velocidad: 4, tecnica: 4, aguante: 3 }, moves: scaleMoves(0.92, 1.0),
  },
  // Carnavalesco y artista de calle: chistera con flores, cara pintada y ropa de remiendos. Equilibrado y algo ligero.
  cheza: {
    id: 'cheza', name: 'CHEZA', title: 'EL CARNAVALESCO', maxHp: 140, walk: 2.5, jumpV: 10.9, jumpVx: 2.9, power: 1.0,
    specialName: 'PAPELILLOS', proj: { speed: 5.0, damage: 11, core: '#fff6b0', glow: '#ff4fa8', size: 15, kind: 'papelillos' },
    stats: { fuerza: 3, velocidad: 4, tecnica: 3, aguante: 3 }, moves: scaleMoves(0.97, 1.0),
  },
  // Jefe final: el maestro de la chirigota con bombín. Empuje elegante, mucha presencia y golpes que duelen.
  tiza: {
    id: 'tiza', name: 'TIO DE LA TIZA', title: 'JEFE FINAL', maxHp: 162, walk: 2.0, jumpV: 10.2, jumpVx: 2.4, power: 1.08,
    specialName: 'TIZAZO', proj: { speed: 4.8, damage: 12, core: '#ffffff', glow: '#b9c4ff', size: 18, kind: 'tiza' },
    stats: { fuerza: 5, velocidad: 2, tecnica: 4, aguante: 4 }, moves: scaleMoves(1.12, 1.06),
  },
};

export type Difficulty = 0 | 1 | 2 | 3;
export const DIFFICULTY_NAMES = ['FACIL', 'NORMAL', 'DIFICIL', 'MASTER'];
