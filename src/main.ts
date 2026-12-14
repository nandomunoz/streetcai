// Arranque, bucle principal a paso fijo (60 Hz) y navegación entre pantallas.
import '@fontsource/press-start-2p';
import './style.css';
import { loadAssets } from './engine/assets';
import { AudioManager, Sfx } from './engine/audio';
import { InputManager, KEY_NAMES, KEY_ORDER } from './engine/input';
import { AI } from './game/ai';
import { BOSS, DIFFICULTY_NAMES, Difficulty, FIGHTERS, ROSTER, SECRET, FIGHTER_IDS, FighterId, HOME_STAGE, STAGES, STAGE_IDS, STAGE_W, StageId, VH, VW } from './game/data';
import { Match } from './game/match';
import { Input, emptyInput } from './game/fighter';
import { Bonus } from './game/bonus';
import { Renderer } from './render/renderer';
import { ENDING_FRAMES, drawEnding, CHAMPION_FRAMES, CONTINUE_FROM, CONTINUE_SECOND, drawChampion, STAGE_CHOICES, Settings, VERSUS_FRAMES, continueButtons, drawContinue, randomQuote, CARD_COLS, drawDemoOverlay, drawPause, drawResult, drawSelect, drawTitle, drawVersus, freezeTitleIntro, skipTitleIntro, titleIntroPlaying, hitButton, pauseButtons, resultButtons, selectButtons, shownName } from './ui/screens';
import { isTouchDevice, setupTouch } from './ui/touch';
import { STAFF_FRAMES, drawStaffRoll } from './ui/staffroll';
import { bestScore, loadRecords, matchPoints, rankOf, saveRecord } from './ui/records';
import {
  CHALLENGER_FRAMES, CTL_ROWS, HOWTO, INITIAL_CHARS, MAIN_MENU, ONE_P_MENU, Row, TRAVEL_FRAMES, WARNING_FRAMES, bonusBreak, controlButtons,
  drawBonusHud, drawBonusWorld, drawChallengeHint, drawChallenger, drawControls, drawHowto, drawInitials, drawMainMenu, drawRecords, drawRows,
  drawTravel, drawWarning, initialsButtons, menuButtons, resetBonusFx, rowButtons,
} from './ui/menus';

type Screen = 'warning' | 'credits' | 'title' | 'menu' | 'options' | 'sound' | 'controls' | 'records' | 'initials' | 'travel' | 'challenger'
  | 'select' | 'versus' | 'fight' | 'result' | 'continue';

async function boot() {
  const canvas = document.getElementById('game') as HTMLCanvasElement;
  const touchRoot = document.getElementById('touch')!;
  const loading = document.getElementById('loading')!;
  const params = new URLSearchParams(location.search);
  const touch = isTouchDevice() || params.has('touch');

  // Al arrancar solo hace falta la portada; lo demás se descarga en segundo plano (ver Assets.warm)
  const [assets] = await Promise.all([
    loadAssets(),
    document.fonts.load('10px "Press Start 2P"').catch(() => undefined),
  ]);
  // con parámetros de prueba (?screen=, ?demo=...) se espera a tenerlo todo para que las capturas salgan completas
  if ([...params.keys()].some((k) => k !== 'touch' && k !== 'debug')) await assets.all();
  loading.remove();

  const r = new Renderer(canvas, assets);
  // Resolución interna: 640x360 (escala 1) si el lienzo ocupa pocos píxeles reales o el móvil va justo; 1280x720 si no.
  let lowQuality = false;
  try { lowQuality = localStorage.getItem('sc-low') === '1'; } catch { /* sin almacenamiento */ }
  if (params.has('lowq')) lowQuality = true; // ?lowq=1 fuerza la resolución pequeña (pruebas); ?hq=1 desactiva el cambio automático
  const applyScale = () => {
    const realPx = Math.min(innerWidth, (innerHeight * 16) / 9) * (devicePixelRatio || 1);
    r.setScale(lowQuality || realPx < 700 ? 1 : 2);
  };
  applyScale();
  addEventListener('resize', applyScale);
  let slowEma = 16.7, slowFrames = 0;
  // frases del locutor (MP3 generados con Piper TTS)
  // Solo las frases comunes se piden al arrancar; las de cada luchador (win_, super_) y los "X contra Y" (vs_)
  // se piden cuando se va a pelear, que son muchos archivos pequeños que casi nunca se usan todos.
  const voiceIds = ['round1', 'round2', 'round3', 'round4', 'round5', 'fight', 'ko', 'time', 'perfect', 'draw', 'title', 'gameover', 'select', 'continue', 'champion'];
  const input = new InputManager();
  const audio = new AudioManager();
  audio.loadVoices(voiceIds);
  const fighterVoices = (...ids: FighterId[]) => audio.loadVoices(ids.flatMap((a) => [`win_${a}`, `super_${a}`]));
  const settings: Settings = { char: 'chapa', char2: 'ares', difficulty: 1, twoPlayers: false, training: false, survival: false, rounds: 2, time: 99, pickTurn: 0, stage: 'home', rnd: [false, false] };
  // Entrenamiento: qué hace el saco de boxeo (el J2)
  const DUMMY = ['QUIETO', 'AGACHADO', 'BLOQUEA', 'SALTA', 'CPU'] as const;
  let dummy = 0, dummyAi: AI | null = null, lastMove = '';
  const dummyInput = (m: Match): Input => {
    const inp: Input = { left: false, right: false, up: false, down: false, lp: false, hp: false, lk: false, hk: false, block: false, special: false };
    const me = m.f[1], opp = m.f[0];
    if (DUMMY[dummy] === 'AGACHADO') inp.down = true;
    else if (DUMMY[dummy] === 'BLOQUEA') { inp.block = true; inp.down = !!opp.move?.low; }
    else if (DUMMY[dummy] === 'SALTA') inp.up = m.frame % 70 < 3;
    else if (DUMMY[dummy] === 'CPU') return (dummyAi ??= new AI(1)).next(me, opp, m.projectiles);
    return inp;
  };
  try {
    const o = JSON.parse(localStorage.getItem('sc-opts') || '{}');
    if (o.rounds) settings.rounds = o.rounds; if (o.time !== undefined) settings.time = o.time;
    if (o.difficulty !== undefined && o.difficulty >= 0 && o.difficulty < DIFFICULTY_NAMES.length) settings.difficulty = o.difficulty;
  } catch { /* */ }
  const saveOpts = () => { try { localStorage.setItem('sc-opts', JSON.stringify({ rounds: settings.rounds, time: settings.time, difficulty: settings.difficulty })); } catch { /* */ } };
  // Supervivencia: vida que se arrastra y rivales vencidos
  let survHp = 0, survWins = 0;
  let fightStage: StageId = 'plaza';
  const pickStage = () => {
    fightStage = settings.stage === 'random' ? STAGE_IDS[Math.floor(Math.random() * STAGE_IDS.length)]
      : settings.stage === 'home' ? HOME_STAGE[rivalId()] : settings.stage;
  };
  // Modo arcade (1P): rivales en orden aleatorio y combate actual.
  let ladder: FighterId[] = [];
  let stage = 0;
  let vsT = 0;
  let vsFrozen = false, contFrozen = false;
  const newLadder = () => {
    // con AL AZAR (el luchador cambia cada round) el arcade incluye a todos como rivales;
    // el jefe final va siempre el último (salvo que se juegue con él, en ?debug)
    ladder = FIGHTER_IDS.filter((id) => id !== BOSS && (settings.rnd[0] || id !== settings.char));
    for (let i = ladder.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ladder[i], ladder[j]] = [ladder[j], ladder[i]]; }
    if (settings.rnd[0] || settings.char !== BOSS) ladder.push(BOSS);
    stage = 0; arcadeScore = 0; perfects = 0; bonusDone = -1;
  };
  const rivalId = (): FighterId => (settings.twoPlayers ? settings.char2 : ladder[stage]);
  let screen: Screen = 'title';
  let match: Match | null = null;
  let ai: AI | null = null;
  let demoAi: AI | null = null;
  // Modo exhibición: combate CPU contra CPU tras un rato sin tocar nada en la portada.
  let demoMode = false;
  let titleIdle = 0;
  const DEMO_AFTER = 60 * 20, DEMO_MAX = 60 * 45;
  let paused = false;
  /** Solo pruebas (?untilProj): el combate se queda quieto sin el cartel de pausa. */
  let fightFrozen = false;
  let endT = 0;
  // CONTINUE?: contT = frames de cuenta atrás; overT = frames de GAME OVER (-1 mientras cuenta)
  let contT = 0, overT = -1, quote = '';
  // Pantallas de alrededor (como en las recreativas): aviso, menú, opciones, sonido, controles, récords...
  /** Pruebas (?freeze): las pantallas con tiempo (aviso, viaje, retador, récords) se quedan quietas. */
  const uiFrozen = params.has('freeze');
  let warnT = 0, menuSel = 0, menu1p = false, optSel = 0, sndSel = 0;
  const snd = { music: 0, voice: 0, sfx: 0, grunt: 0 };
  let ctlSel = 0, ctlCol: 0 | 1 = 0, ctlWait = false;
  let recT = 0, recHi = -1, recBack: Screen = 'menu';
  let travelT = 0, chalT = 0;
  /** Iniciales del récord: letras (índices en INITIAL_CHARS), casilla actual (3 = OK) y qué hacer al terminar. */
  let ini = { letters: [0, 0, 0], pos: 0, score: 0, rank: -1, char: 'chapa' as FighterId, then: () => {} };
  /** Bucle de la portada sin tocar nada: exhibición, récords y cómo jugar, por turnos. */
  let attract = 0;
  /** Fase de bonus (tras el 3.er y el 6.º combate del arcade) y combate en el que ya se jugó. */
  let bonus: Bonus | null = null, bonusDone = -1;
  const BONUS_AFTER = [2, 5];
  /** Cómo jugar: paso del guion, frame dentro del paso y lo que se está pulsando. */
  let howto: { step: number; t: number; inp: Input } | null = null;
  /** «¡NUEVO RETADOR!»: el J2 ha interrumpido el arcade; se guarda con quién jugaba el J1. */
  let challenge: { old: FighterId } | null = null;

  if (touch) { setupTouch(touchRoot, input.touch); document.body.classList.add('touch'); }
  const setScreen = (s: Screen) => {
    // la música cambia de estilo al entrar o salir del combate
    if ((s === 'fight') !== (screen === 'fight')) { audio.stopMusic(); if (s !== 'fight') audio.setStyle('menu'); }
    screen = s;
    document.body.dataset.screen = s;
    titleIdle = 0;
    audio.startMusic();
  };

  /** Siguiente combate: en el arcade, primero el viaje por el mapa; después la presentación VS. */
  const goVersus = () => {
    if (!settings.twoPlayers && ladder.length === 0) newLadder();
    if (!settings.twoPlayers && !settings.survival && !settings.training) startTravel();
    else showVersus();
  };
  const startTravel = () => {
    travelT = 0;
    setScreen('travel');
    void assets.ensureMap();
    void assets.needFight(fightIds(), HOME_STAGE[rivalId()]);
    audio.play('whoosh');
  };
  /** Presentación VS y después el combate. */
  const showVersus = () => {
    pickStage();
    vsT = 0;
    setScreen('versus');
    audio.play('start');
    // pide ya lo que falte (luchadores, escenario, caras de derrota y voces); el combate espera si no ha llegado
    void assets.needFight(fightIds(), fightStage);
    fighterVoices(...fightIds());
    // con un luchador secreto o AL AZAR el locutor no dice nombres
    const vsId = anyRandom() || SECRET.has(settings.char) || SECRET.has(rivalId()) ? 'mystery' : `vs_${settings.char}_${rivalId()}`;
    audio.loadVoices([vsId]);
    audio.prime([vsId, 'round1', 'fight', 'ko', 'perfect', `win_${settings.char}`, `win_${rivalId()}`, `super_${settings.char}`, `super_${rivalId()}`]);
    audio.voice(vsId);
  };
  const fightReady = () => assets.fightReady(fightIds(), fightStage);
  const startFight = () => {
    // AL AZAR: un luchador al sortear el combate y otro distinto en cada round (nunca el mismo que el rival)
    const r0 = settings.rnd[0], r1 = settings.twoPlayers && settings.rnd[1];
    let a = r0 ? roll(rivalId()) : settings.char;
    const b = r1 ? roll(a) : rivalId();
    if (r0 && a === b) a = roll(b);
    match = new Match(FIGHTERS[a], FIGHTERS[b]);
    match.training = settings.training;
    const surv = settings.survival && !settings.twoPlayers;
    match.configure({ roundsToWin: surv ? 1 : settings.rounds, roundTime: settings.time, startHp0: surv ? survHp : 0 });
    if (settings.training) { r.debug = true; lastMove = ''; }
    if (r0 || r1) match.onRound = (m) => {
      if (r0) m.f[0].def = FIGHTERS[roll(m.f[1].def.id, m.f[0].def.id)];
      if (r1) m.f[1].def = FIGHTERS[roll(m.f[0].def.id, m.f[1].def.id)];
    };
    // el jefe final pelea un nivel por encima de la dificultad elegida
    ai = settings.twoPlayers ? null : new AI(rivalId() === BOSS ? (Math.min(2, settings.difficulty + 1) as Difficulty) : settings.difficulty);
    paused = false; endT = 0;
    r.resetFight();
    audio.play('start');
    audio.setStyle(fightStage);
    setScreen('fight');
    // en el arcade, adelanta el siguiente rival mientras se pelea
    const next = !settings.twoPlayers ? ladder[stage + 1] : undefined;
    if (next) { void assets.needFight([next], HOME_STAGE[next]); fighterVoices(next); if (!anyRandom()) audio.loadVoices([`vs_${settings.char}_${next}`]); }
  };

  // Créditos: rodillo; al terminar (o al pulsar) vuelve a la pantalla de la que se vino.
  let staffT = 0, staffBack: Screen = 'title';
  /** Al ser campeón: unos segundos de celebración y después los créditos. */
  let champT = 0, champFrozen = false;
  /** Fin de la pantalla de campeón (por tiempo o al pulsar): créditos y después la portada. */
  // primero la celebración, luego el final del luchador y después los créditos
  const skipChampion = () => {
    if (champT < 40) return;
    if (champT <= CHAMPION_FRAMES) { champT = CHAMPION_FRAMES + 1; return; }
    if (champT < CHAMPION_FRAMES + 40) return;
    champT = 0; ladder = [];
    // récord: primero las iniciales; después los créditos
    if (recordPos >= 0) startInitials(() => openStaff('title')); else openStaff('title');
  };
  // puntos del arcade y récord
  let arcadeScore = 0, recordPos = -1, perfects = 0;
  const openStaff = (back?: Screen) => {
    if (screen === 'credits' || screen === 'fight') return;
    if (demoMode) endDemo();
    staffBack = back ?? (screen === 'versus' ? 'select' : screen); staffT = 0;
    setScreen('credits');
  };
  const closeStaff = () => { if (screen === 'credits') setScreen(staffBack); };
  const startDemo = () => {
    // la exhibición solo usa lo que ya se ha descargado: si aún no hay dos luchadores y un escenario, espera
    const ids = FIGHTER_IDS.filter((id) => assets.hasFighter(id)).sort(() => Math.random() - 0.5);
    const stages = STAGE_IDS.filter((s) => assets.stages[s]);
    if (ids.length < 2 || !stages.length) { titleIdle = 0; return; }
    match = new Match(FIGHTERS[ids[0]], FIGHTERS[ids[1]]);
    fightStage = stages[Math.floor(Math.random() * stages.length)];
    demoAi = new AI(2); ai = new AI(2);
    demoMode = true; paused = false; endT = 0;
    r.resetFight();
    setScreen('fight');
    document.body.dataset.screen = 'demo'; // sin mandos táctiles ni botón de pausa
  };
  const endDemo = () => {
    demoMode = false; demoAi = null; match = null;
    setScreen('title');
  };
  /** Cómo jugar: dos luchadores repiten un guion de movimientos con la palanca y los botones dibujados. */
  const startHowto = () => {
    const ids = FIGHTER_IDS.filter((id) => assets.hasFighter(id) && !SECRET.has(id)).sort(() => Math.random() - 0.5);
    const stages = STAGE_IDS.filter((s) => assets.stages[s]);
    if (ids.length < 2 || !stages.length) { titleIdle = 0; return; }
    match = new Match(FIGHTERS[ids[0]], FIGHTERS[ids[1]]);
    match.training = true; match.configure({ roundTime: 0 });
    match.phase = 'fight'; match.phaseT = 0; match.message = '';
    fightStage = stages[Math.floor(Math.random() * stages.length)];
    ai = null; demoAi = null; paused = false; endT = 0;
    howto = { step: 0, t: 0, inp: emptyInput() };
    r.resetFight(); r.noHud = true;
    howtoPlace(0);
    setScreen('fight');
    document.body.dataset.screen = 'demo';
  };
  const howtoPlace = (i: number) => {
    const m = match!, g = HOWTO[i].gap;
    m.f[0].reset(STAGE_W / 2 - g / 2, 1); m.f[1].reset(STAGE_W / 2 + g / 2, -1); m.projectiles = [];
    if (HOWTO[i].super) m.f[0].meter = 100;
  };
  const endHowto = () => { howto = null; match = null; setScreen('title'); };
  const toInput = (p: Partial<Input>): Input => { const o = emptyInput(); for (const k in p) if (p[k as keyof Input]) o[k as keyof Input] = true; return o; };
  const stepHowto = () => {
    const h = howto!, m = match!, s = HOWTO[h.step];
    h.inp = toInput(s.me(h.t));
    m.step([h.inp, toInput(s.foe?.(h.t) ?? {})]);
    processEvents(m, false);
    if (++h.t >= s.dur) { h.t = 0; if (++h.step >= HOWTO.length) endHowto(); else howtoPlace(h.step); }
  };
  const startAttract = () => {
    const k = attract++ % 3;
    if (k === 0) startDemo(); else if (k === 1) openRecords(-1, 'title'); else startHowto();
  };
  const openRecords = (hi: number, back: Screen) => { recHi = hi; recT = 0; recBack = back; setScreen('records'); };

  /** Fase de bonus: destrozar el vaporcito con el luchador del J1. */
  const startBonus = () => {
    const b = new Bonus(FIGHTERS[settings.rnd[0] ? roll() : settings.char]);
    bonus = b; match = b.m; ai = null; demoAi = null; paused = false; endT = 0;
    fightStage = 'zonafranca'; void assets.ensureStage(fightStage); void assets.ensureBoat();
    r.resetFight(); r.hide = [false, true]; r.noHud = true; r.worldHook = (cx) => drawBonusWorld(r, b, cx);
    resetBonusFx();
    audio.play('start');
    audio.setStyle(fightStage);
    setScreen('fight');
  };
  const stepBonus = () => {
    const b = bonus!;
    b.step(input.get(0, false));
    if (b.justBroke) { bonusBreak(b.justBroke, true); audio.play('heavy'); } else if (b.hitT === 10) bonusBreak(1, false);
    processEvents(b.m, false);
    if (b.result && b.endT === 1) { arcadeScore += b.points; audio.play(b.result === 'win' ? 'win' : 'gameover'); }
    if (b.done) { bonus = null; match = null; act('arcade:next'); }
  };

  /** El J2 pulsa START durante el arcade: «¡NUEVO RETADOR!» y elige luchador. */
  const tryChallenge = () => {
    if (screen !== 'fight' || paused || !match || demoMode || howto || bonus || challenge || settings.twoPlayers || settings.training || match.phase === 'matchEnd') return;
    challenge = { old: settings.char };
    chalT = 0;
    setScreen('challenger');
    audio.play('guardbreak'); audio.play('coin');
  };
  const challengerSelect = () => {
    settings.twoPlayers = true; settings.training = false; settings.pickTurn = 1; settings.rnd[1] = false;
    if (settings.char2 === settings.char) settings.char2 = ROSTER[(ROSTER.indexOf(settings.char) + 1) % ROSTER.length];
    audio.voice('select');
    setScreen('select');
  };
  /** Fin del combate del retador: si gana el J2, sigue él el arcade con su luchador desde el mismo rival. */
  const endChallenge = (w: number) => {
    const old = challenge!.old;
    challenge = null;
    if (w === 1) {
      settings.char = settings.char2; settings.rnd[0] = settings.rnd[1];
      for (let i = stage; i < ladder.length; i++) if (ladder[i] === settings.char) ladder[i] = old;
    }
    settings.rnd[1] = false; settings.twoPlayers = false;
    goVersus();
  };
  const cancelChallenge = () => { challenge = null; settings.twoPlayers = false; settings.rnd[1] = false; goVersus(); };

  /** Iniciales para el récord; al confirmar se guarda y se sigue con then. */
  const startInitials = (then: () => void) => {
    ini = { letters: [0, 0, 0], pos: 0, score: arcadeScore, rank: rankOf(arcadeScore), char: settings.char, then };
    setScreen('initials');
    audio.play('coin');
  };
  const iniKey = (k: 'up' | 'down' | 'next' | 'back') => {
    const n = INITIAL_CHARS.length;
    if (k === 'up' && ini.pos < 3) ini.letters[ini.pos] = (ini.letters[ini.pos] + 1) % n;
    else if (k === 'down' && ini.pos < 3) ini.letters[ini.pos] = (ini.letters[ini.pos] + n - 1) % n;
    else if (k === 'back') ini.pos = Math.max(0, ini.pos - 1);
    else if (k === 'next') {
      if (ini.pos < 3) ini.pos++;
      else { recHi = saveRecord(ini.char, ini.score, ini.letters.map((i) => INITIAL_CHARS[i]).join('')); audio.play('start'); ini.then(); return; }
    }
    audio.play('select');
  };
  /** Después del GAME OVER: iniciales si la puntuación entra en los récords, y la tabla. */
  const afterGameOver = () => {
    if (!settings.twoPlayers && rankOf(arcadeScore) >= 0) startInitials(() => openRecords(recHi, 'title'));
    else setScreen('title');
  };

  // ---- Menú principal, opciones, prueba de sonido y controles ----
  const menuItems = () => (menu1p ? ONE_P_MENU : MAIN_MENU);
  const menuAct = (a: string) => {
    audio.play('select');
    if (a === 'm:1p') { menu1p = true; menuSel = 0; }
    else if (a === 'm:back') { menu1p = false; menuSel = 0; }
    else if (a === 'm:arcade' || a === 'm:surv' || a === 'm:train' || a === 'm:2p') {
      settings.twoPlayers = a === 'm:2p' || a === 'm:train'; settings.training = a === 'm:train'; settings.survival = a === 'm:surv';
      settings.pickTurn = 0; challenge = null;
      // en 2 jugadores se proponen dos distintos (luego se puede repetir; el J2 sale con otros colores)
      if (settings.twoPlayers && settings.char2 === settings.char) settings.char2 = ROSTER[(ROSTER.indexOf(settings.char) + 1) % ROSTER.length];
      audio.play('start'); audio.voice('select');
      setScreen('select');
    }
    else if (a === 'm:opts') { optSel = 0; setScreen('options'); }
    else if (a === 'm:records') openRecords(-1, 'menu');
    else if (a === 'm:credits') openStaff('menu');
  };
  const optRows = (): Row[] => [
    { label: 'DIFICULTAD', value: DIFFICULTY_NAMES[settings.difficulty], action: 'diff' },
    { label: 'ROUNDS', value: String(settings.rounds * 2 - 1), action: 'rounds' },
    { label: 'TIEMPO', value: settings.time ? String(settings.time) : 'SIN RELOJ', action: 'time' },
    { label: 'MUSICA', value: audio.musicOn ? 'SI' : 'NO', action: 'music' },
    { label: 'EFECTOS', value: audio.sfxOn ? 'SI' : 'NO', action: 'sfx' },
    { label: 'PRUEBA DE SONIDO', action: 'sound' },
    { label: 'CONTROLES', action: 'controls' },
    { label: 'VOLVER', action: 'back' },
  ];
  const cyc = <T,>(list: T[], cur: T, dir: number) => list[(list.indexOf(cur) + (dir || 1) + list.length) % list.length];
  const optChange = (i: number, dir: number) => {
    const a = optRows()[i]?.action;
    if (!a) return;
    if (a === 'diff') settings.difficulty = cyc([0, 1, 2, 3] as Difficulty[], settings.difficulty, dir);
    else if (a === 'rounds') settings.rounds = cyc([1, 2, 3], settings.rounds, dir);
    else if (a === 'time') settings.time = cyc([99, 60, 0], settings.time, dir);
    else if (a === 'music') audio.setMusicOn(!audio.musicOn);
    else if (a === 'sfx') audio.setSfxOn(!audio.sfxOn);
    else if (dir !== 0) return;
    else if (a === 'sound') { sndSel = 0; setScreen('sound'); }
    else if (a === 'controls') { ctlSel = 0; ctlCol = 0; ctlWait = false; setScreen('controls'); }
    else if (a === 'back') setScreen('menu');
    saveOpts(); audio.play('select');
  };
  const MUSIC_IDS = ['menu', ...STAGE_IDS];
  const SFX_IDS: Sfx[] = ['punch', 'kick', 'heavy', 'block', 'jump', 'land', 'whoosh', 'ko', 'special', 'select', 'start', 'win', 'fall', 'guardbreak', 'tick', 'gameover', 'coin'];
  const sndRows = (): Row[] => [
    { label: 'MUSICA', value: MUSIC_IDS[snd.music] === 'menu' ? 'MENU' : STAGES[MUSIC_IDS[snd.music] as StageId].name, action: 'music' },
    { label: 'LOCUTOR', value: voiceIds[snd.voice].toUpperCase(), action: 'voice' },
    { label: 'EFECTO', value: SFX_IDS[snd.sfx].toUpperCase(), action: 'sfx' },
    { label: 'GRITO', value: FIGHTERS[FIGHTER_IDS[snd.grunt]].name, action: 'grunt' },
    { label: 'VOLVER', action: 'back' },
  ];
  const leaveSound = () => { audio.stopMusic(); audio.setStyle('menu'); setScreen('options'); };
  const sndChange = (i: number, dir: number) => {
    const a = sndRows()[i]?.action;
    const lens: Record<string, number> = { music: MUSIC_IDS.length, voice: voiceIds.length, sfx: SFX_IDS.length, grunt: FIGHTER_IDS.length };
    if (a === 'back') { if (dir === 0) leaveSound(); return; }
    if (!a) return;
    const key = a as keyof typeof snd;
    if (dir !== 0) { snd[key] = (snd[key] + dir + lens[a]) % lens[a]; audio.play('select'); return; }
    if (a === 'music') { audio.stopMusic(); audio.setStyle(MUSIC_IDS[snd.music]); if (!audio.musicOn) audio.setMusicOn(true); audio.startMusic(); }
    else if (a === 'voice') audio.voice(voiceIds[snd.voice]);
    else if (a === 'sfx') audio.play(SFX_IDS[snd.sfx]);
    else if (a === 'grunt') audio.grunt(FIGHTER_IDS[snd.grunt], snd.grunt % 2 ? 'pain' : 'attack');
  };
  const ctlEnter = () => {
    if (ctlSel < 10) { ctlWait = true; audio.play('select'); }
    else if (ctlSel === 10) { input.resetKeys(); audio.play('start'); }
    else setScreen('options');
  };

  /** Elegir luchador (o AL AZAR). En 2 jugadores no se permite el mismo luchador fijo para ambos: si coinciden,
   *  se intercambian; AL AZAR sí pueden elegirlo los dos. */
  const pick = (id: FighterId | 'random', who: 0 | 1 = settings.twoPlayers ? settings.pickTurn : 0) => {
    if (challenge) who = 1; // el J1 ya tiene luchador: solo elige el retador
    if (id === 'random') settings.rnd[who] = true;
    else {
      settings.rnd[who] = false;
      if (!settings.twoPlayers) settings.char = id;
      // en 2 jugadores se puede repetir luchador: el J2 sale con otros colores
      else if (who === 0) settings.char = id;
      else settings.char2 = id;
    }
    if (settings.twoPlayers) settings.pickTurn = challenge ? 1 : who === 0 ? 1 : 0;
  };
  /** Mover el cursor de un jugador por las caras y la casilla AL AZAR (salta el luchador fijo del otro jugador). */
  const moveCursor = (who: 0 | 1, dir: number) => {
    if (challenge && who === 0) return;
    const slots: (FighterId | 'random')[] = [...ROSTER, 'random'];
    const cur = settings.rnd[who] ? 'random' : who === 0 ? settings.char : settings.char2;
    const other = settings.rnd[1 - who] ? 'random' : who === 0 ? settings.char2 : settings.char;
    let i = slots.indexOf(cur);
    void other;
    i = (i + dir + slots.length) % slots.length;
    const id = slots[i];
    if (id === 'random') settings.rnd[who] = true;
    else { settings.rnd[who] = false; if (who === 0) settings.char = id; else settings.char2 = id; }
    audio.play('select');
  };
  /** Subir o bajar una fila en la rejilla de caras (de AL AZAR, abajo va a la primera fila). */
  const moveCursorRow = (who: 0 | 1, dir: 1 | -1) => {
    if (challenge && who === 0) return;
    const cur = settings.rnd[who] ? 'random' : who === 0 ? settings.char : settings.char2;
    if (cur === 'random') return;
    const i = ROSTER.indexOf(cur), rows = Math.ceil(ROSTER.length / CARD_COLS), row = Math.floor(i / CARD_COLS) + dir;
    if (row < 0 || row >= rows) return;
    // a la última fila, que puede estar incompleta: la cara más cercana por debajo
    const id = ROSTER[Math.min(ROSTER.length - 1, row * CARD_COLS + (i % CARD_COLS))];
    if (who === 0) settings.char = id; else settings.char2 = id;
    audio.play('select');
  };
  /** Un luchador al azar distinto de los indicados. */
  const roll = (...not: FighterId[]): FighterId => {
    const ok = ROSTER.filter((id) => !not.includes(id));
    return ok[Math.floor(Math.random() * ok.length)];
  };
  const anyRandom = () => settings.rnd[0] || (settings.twoPlayers && settings.rnd[1]);
  /** Luchadores que hay que tener descargados para el próximo combate (con AL AZAR, todos). */
  const fightIds = (): FighterId[] => (anyRandom() ? [...new Set([...ROSTER, rivalId()])] : [settings.char, rivalId()]);

  const act = (a: string | null) => {
    if (!a) return;
    audio.init();
    if (a.startsWith('char:')) { pick(a.slice(5) as FighterId | 'random'); audio.play('select'); }
    else if (a.startsWith('diff:')) { settings.difficulty = Number(a.slice(5)) as Difficulty; settings.twoPlayers = false; settings.training = false; audio.play('select'); }
    else if (a.startsWith('stage:')) { settings.stage = a.slice(6) as Settings['stage']; audio.play('select'); }
    else if (a === 'mode:cpu' || a === 'mode:surv') { settings.twoPlayers = false; settings.training = false; settings.survival = a === 'mode:surv'; audio.play('select'); }
    else if (a === 'opt:rounds') { settings.rounds = settings.rounds % 3 + 1; saveOpts(); audio.play('select'); }
    else if (a === 'opt:time') { settings.time = settings.time === 99 ? 60 : settings.time === 60 ? 0 : 99; saveOpts(); audio.play('select'); }
    else if (a === 'mode:2p' || a === 'mode:train') {
      settings.twoPlayers = true; settings.training = a === 'mode:train'; settings.survival = false; audio.play('select');
      // al entrar se proponen dos distintos (luego se puede repetir; el J2 sale con otros colores)
      if (settings.char2 === settings.char) settings.char2 = ROSTER[(ROSTER.indexOf(settings.char) + 1) % ROSTER.length];
    }
    else if (a === 'fight') { if (challenge) { goVersus(); return; } ladder = []; survHp = 0; survWins = 0; goVersus(); }
    else if (a === 'arcade:next') {
      if (stage < ladder.length - 1) {
        // tras el 3.er y el 6.º combate, fase de bonus
        if (BONUS_AFTER.includes(stage) && bonusDone !== stage && !settings.survival) { bonusDone = stage; startBonus(); }
        else { stage++; goVersus(); }
      }
    }
    else if (a === 'skip') { if (screen === 'versus' && vsT > 20 && fightReady()) startFight(); }
    else if (a === 'menu') { paused = false; bonus = null; challenge = null; audio.play('select'); setScreen('select'); }
    else if (a === 'resume') paused = false;
    else if (a === 'dummy') { dummy = (dummy + 1) % DUMMY.length; audio.play('select'); }
    else if (a === 'opt:music') { audio.setMusicOn(!audio.musicOn); audio.play('select'); if (paused) draw(); }
    else if (a === 'opt:sfx') { audio.setSfxOn(!audio.sfxOn); audio.play('select'); if (paused) draw(); }
    else if (a === 'pause') { if (screen === 'fight' && match && match.phase !== 'matchEnd') paused = !paused; }
    else if (a === 'title') { audio.play('start'); menuSel = 0; menu1p = false; setScreen('menu'); }
    else if (a === 'continue:yes') { if (overT < 0 && contT > 20) goVersus(); }
    else if (a === 'continue:no') { if (overT < 0) gameOver(); else if (overT > 60) afterGameOver(); }
  };

  // Puntero sobre el canvas (menús)
  canvas.addEventListener('pointerdown', (e) => {
    const b = canvas.getBoundingClientRect();
    const x = ((e.clientX - b.left) / b.width) * VW, y = ((e.clientY - b.top) / b.height) * VH;
    titleIdle = 0;
    if (screen === 'credits') { if (staffT > 30) closeStaff(); return; }
    if (demoMode) endDemo();
    else if (howto) endHowto();
    else if (screen === 'warning') { if (warnT > 20) setScreen('title'); }
    else if (screen === 'menu') {
      const a = hitButton(menuButtons(menuItems()), x, y);
      if (a) { menuSel = menuItems().findIndex((it) => it[1] === a); menuAct(a); }
    }
    else if (screen === 'options' || screen === 'sound') {
      const a = hitButton(rowButtons(screen === 'options' ? optRows() : sndRows()), x, y);
      if (a) {
        const [kind, n] = a.split(':'), i = Number(n), dir = kind === 'dec' ? -1 : kind === 'inc' ? 1 : 0;
        if (screen === 'options') { optSel = i; optChange(i, dir); } else { sndSel = i; sndChange(i, dir); }
      }
    }
    else if (screen === 'controls') {
      const a = hitButton(controlButtons(), x, y);
      if (a && !ctlWait) { const [, i, c] = a.split(':').map(Number); ctlSel = i; ctlCol = c as 0 | 1; ctlEnter(); }
    }
    else if (screen === 'records') { if (recT > 20) setScreen(recBack); }
    else if (screen === 'initials') {
      const a = hitButton(initialsButtons(), x, y);
      if (a === 'ini:ok') { ini.pos = 3; iniKey('next'); }
      else if (a) { const [, d, i] = a.split(':'); ini.pos = Number(i); iniKey(d as 'up' | 'down'); }
    }
    else if (screen === 'travel') { if (travelT > 20) showVersus(); }
    else if (screen === 'challenger') { if (chalT > 40) challengerSelect(); }
    else if (screen === 'title') { if (titleIntroPlaying()) skipTitleIntro(r); else act('title'); }
    else if (screen === 'select') act(hitButton(selectButtons(settings), x, y));
    else if (screen === 'result') { if (champT > 0) skipChampion(); else act(hitButton(resultButtons(), x, y)); }
    else if (screen === 'versus') act('skip');
    else if (screen === 'fight' && paused) act(hitButton(pauseButtons(settings.training ? DUMMY[dummy] : undefined, audio), x, y));
    else if (screen === 'continue') act(overT >= 0 ? 'continue:no' : touch ? hitButton(continueButtons(), x, y) : 'continue:yes');
    else audio.init();
  });

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    audio.init();
    const k = e.code;
    // CONTROLES: la siguiente tecla que se pulse es la nueva (ESC cancela)
    if (screen === 'controls' && ctlWait) {
      e.preventDefault();
      if (k !== 'Escape') input.setKey(ctlCol, KEY_ORDER[ctlSel], k);
      ctlWait = false; audio.play('select');
      return;
    }
    if (k === 'KeyM' && screen !== 'fight') { toggleSound(); return; }
    if (k === 'F2') { r.debug = !r.debug; e.preventDefault(); return; }
    handleKey(k);
  });
  /** Teclas de menú (también las usa el panel táctil en vertical). */
  function handleKey(k: string) {
    titleIdle = 0;
    if (screen === 'credits') { if (staffT > 30 && (k === 'Enter' || k === 'Space' || k === 'Escape')) closeStaff(); return; }
    if (demoMode) { endDemo(); return; }
    if (howto) { endHowto(); return; }
    const ok = k === 'Enter' || k === 'Space', back = k === 'Escape' || k === 'Backspace';
    const up = k === 'ArrowUp' || k === 'KeyW', down = k === 'ArrowDown' || k === 'KeyS';
    const left = k === 'ArrowLeft' || k === 'KeyA', right = k === 'ArrowRight' || k === 'KeyD';
    if (screen === 'warning') { if ((ok || back) && warnT > 20) setScreen('title'); }
    else if (screen === 'title') { if (ok) { if (titleIntroPlaying()) skipTitleIntro(r); else act('title'); } }
    else if (screen === 'menu') {
      const n = menuItems().length;
      if (up || down) { menuSel = (menuSel + (up ? n - 1 : 1)) % n; audio.play('select'); }
      else if (ok) menuAct(menuItems()[menuSel][1]);
      else if (back) { if (menu1p) menuAct('m:back'); else setScreen('title'); }
    }
    else if (screen === 'options') {
      const n = optRows().length;
      if (up || down) { optSel = (optSel + (up ? n - 1 : 1)) % n; audio.play('select'); }
      else if (left || right) optChange(optSel, left ? -1 : 1);
      else if (ok) optChange(optSel, 0);
      else if (back) setScreen('menu');
    }
    else if (screen === 'sound') {
      const n = sndRows().length;
      if (up || down) { sndSel = (sndSel + (up ? n - 1 : 1)) % n; audio.play('select'); }
      else if (left || right) sndChange(sndSel, left ? -1 : 1);
      else if (ok) sndChange(sndSel, 0);
      else if (back) leaveSound();
    }
    else if (screen === 'controls') {
      if (up || down) { ctlSel = (ctlSel + (up ? CTL_ROWS - 1 : 1)) % CTL_ROWS; audio.play('select'); }
      else if ((left || right) && ctlSel < 10) { ctlCol = left ? 0 : 1; audio.play('select'); }
      else if (ok) ctlEnter();
      else if (back) setScreen('options');
    }
    else if (screen === 'records') { if ((ok || back) && recT > 20) setScreen(recBack); }
    else if (screen === 'initials') {
      if (up) iniKey('up'); else if (down) iniKey('down');
      else if (ok || right) iniKey('next'); else if (back || left) iniKey('back');
    }
    else if (screen === 'travel') { if (ok && travelT > 20) showVersus(); }
    else if (screen === 'challenger') { if (ok && chalT > 40) challengerSelect(); }
    else if (screen === 'select') {
      const two = settings.twoPlayers;
      if (k === 'KeyA' || (!two && k === 'ArrowLeft')) moveCursor(0, -1);
      else if (k === 'KeyD' || (!two && k === 'ArrowRight')) moveCursor(0, 1);
      else if (two && k === 'ArrowLeft') moveCursor(1, -1);
      else if (two && k === 'ArrowRight') moveCursor(1, 1);
      else if (k === 'KeyW' || (!two && k === 'ArrowUp')) moveCursorRow(0, -1);
      else if (k === 'KeyS' || (!two && k === 'ArrowDown')) moveCursorRow(0, 1);
      else if (two && k === 'ArrowUp') moveCursorRow(1, -1);
      else if (two && k === 'ArrowDown') moveCursorRow(1, 1);
      else if (k === 'KeyE') act('stage:' + STAGE_CHOICES[(STAGE_CHOICES.indexOf(settings.stage as 'home') + 1) % STAGE_CHOICES.length]);
      else if (k === 'Enter' || k === 'Space') act('fight');
      else if (k === 'Escape') { if (challenge) cancelChallenge(); else setScreen('menu'); }
    } else if (screen === 'versus') {
      if (k === 'Enter' || k === 'Space' || k === 'Escape') act('skip');
    } else if (screen === 'fight') {
      if (k === 'Digit2' || k === 'Numpad2') tryChallenge();
      else if (k === 'Escape' || k === 'KeyP') act('pause');
      else if (paused && k === 'Enter') act('resume');
      else if (paused && k === 'KeyQ') act('menu');
      else if (paused && k === 'KeyB' && settings.training) act('dummy');
    } else if (screen === 'continue') {
      if (k === 'Escape') act('continue:no');
      else if (k === 'Enter' || k === 'Space') act(overT >= 0 ? 'continue:no' : 'continue:yes');
    } else if (screen === 'result') {
      if (champT > 0) { if (k === 'Enter' || k === 'Space' || k === 'Escape') skipChampion(); }
      else if (k === 'Enter' || k === 'Space') act('arcade:next');
      else if (k === 'Escape') act('menu');
    }
  }

  // Panel táctil fuera del combate (sobre todo en vertical): el joystick mueve el cursor y los botones
  // hacen de OK / ATRAS / 1P-2P / BARRIO / NIVEL / SONIDO.
  type PadAct = 'left' | 'right' | 'up' | 'down' | 'ok' | 'back' | 'mode' | 'stage' | 'diff' | 'sound';
  const PAD_NAV: [keyof Input, PadAct][] = [
    ['left', 'left'], ['right', 'right'], ['up', 'up'], ['down', 'down'],
    ['lp', 'ok'], ['lk', 'back'], ['hp', 'mode'], ['hk', 'stage'], ['special', 'diff'], ['block', 'sound'],
  ];
  const padHeld: Partial<Record<keyof Input, number>> = {};
  const padNav = (a: PadAct) => {
    audio.init(); titleIdle = 0;
    const two = settings.twoPlayers;
    if (a === 'sound') { toggleSound(); return; }
    if (demoMode) { endDemo(); return; }
    if (howto) { endHowto(); return; }
    if (screen === 'fight') { if (paused && a === 'ok') act('resume'); else if (paused && a === 'back') act('menu'); return; }
    if (screen === 'select') {
      if (a === 'left' || a === 'right') { moveCursor(two ? settings.pickTurn : 0, a === 'left' ? -1 : 1); return; }
      if (a === 'up' || a === 'down') { moveCursorRow(two ? settings.pickTurn : 0, a === 'up' ? -1 : 1); return; }
      if (a === 'mode' || a === 'diff') return;
      // 2 jugadores: el primer OK confirma al J1 y pasa el cursor al J2; ATRAS vuelve al J1
      if (two && a === 'ok' && settings.pickTurn === 0 && !challenge) { settings.pickTurn = 1; audio.play('select'); return; }
      if (two && a === 'back' && settings.pickTurn === 1 && !challenge) { settings.pickTurn = 0; audio.play('select'); return; }
    }
    const key = ({ ok: 'Enter', back: 'Escape', left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown', stage: 'KeyE' } as Record<string, string>)[a];
    if (key) handleKey(key);
  };
  const stepPad = () => {
    const t = input.touch, inMenu = screen !== 'fight' || paused || demoMode;
    for (const [k, a] of PAD_NAV) {
      const held = t[k] ? (padHeld[k] || 0) + 1 : 0;
      padHeld[k] = held;
      if (!inMenu || !held) continue;
      // al pulsar, y con el joystick mantenido a los lados, repetición como en un teclado
      if (held === 1 || ((a === 'left' || a === 'right') && held > 24 && held % 8 === 0)) padNav(a);
    }
  };
  const PANEL_HINT: Record<string, () => string> = {
    title: () => 'OK: EMPEZAR',
    warning: () => 'OK: SEGUIR',
    menu: () => 'JOYSTICK: ELEGIR · OK: ACEPTAR · ATRAS: VOLVER',
    options: () => 'JOYSTICK: ELEGIR Y CAMBIAR · OK: ACEPTAR · ATRAS: VOLVER',
    sound: () => 'JOYSTICK: ELEGIR Y CAMBIAR · OK: ESCUCHAR · ATRAS: VOLVER',
    controls: () => 'LOS CONTROLES TACTILES NO SE CAMBIAN · ATRAS: VOLVER',
    records: () => 'OK: VOLVER',
    initials: () => 'JOYSTICK ARRIBA/ABAJO: LETRA · OK: SIGUIENTE',
    travel: () => 'OK: SALTAR',
    challenger: () => 'OK: SEGUIR',
    select: () => (settings.twoPlayers
      ? `JOYSTICK: ELIGE J${settings.pickTurn + 1} · OK: ${settings.pickTurn ? 'A LUCHAR' : 'CONFIRMAR'}\nJ1 ${settings.rnd[0] ? 'AL AZAR' : shownName(settings.char)}  VS  J2 ${settings.rnd[1] ? 'AL AZAR' : shownName(settings.char2)}`
      : `JOYSTICK: ELEGIR · OK: A LUCHAR · ATRAS: MENU\n${settings.rnd[0] ? 'AL AZAR' : shownName(settings.char)} · ${DIFFICULTY_NAMES[settings.difficulty]} · ${settings.stage === 'random' ? 'AL AZAR' : 'BARRIO RIVAL'}`),
    versus: () => 'OK: SALTAR',
    continue: () => 'OK: SEGUIR · ATRAS: ABANDONAR',
    result: () => 'OK: SEGUIR · ATRAS: MENU',
    credits: () => 'OK: CERRAR',
    fight: () => (demoMode ? 'PULSA CUALQUIER BOTON' : paused ? 'OK: SEGUIR · ATRAS: SALIR'
      : 'ATRAS = BLOQUEAR · DOBLE TOQUE = DASH\nSP = ESPECIAL · CON LA BARRA LLENA, SUPER'),
  };
  const panelHint = document.getElementById('panel-hint');
  let lastHint = '';
  const syncHint = () => {
    if (!panelHint) return;
    const h = PANEL_HINT[screen]?.() ?? '';
    if (h !== lastHint) { panelHint.textContent = h; lastHint = h; }
  };

  const btnPause = document.getElementById('btn-pause')!;
  btnPause.addEventListener('click', () => act('pause'));
  document.getElementById('btn-credits')!.addEventListener('click', () => { audio.init(); titleIdle = 0; openStaff(); });
  const btnMute = document.getElementById('btn-mute')!;
  const syncMute = () => {
    btnMute.classList.toggle('off', audio.muted);
    const label = audio.muted ? 'Poner sonido' : 'Quitar sonido';
    btnMute.setAttribute('aria-label', label); btnMute.title = label;
  };
  syncMute();
  function toggleSound() {
    audio.init();
    audio.toggleMute();
    syncMute();
  }
  btnMute.addEventListener('click', toggleSound);
  // Primer gesto en cualquier parte de la página: arranca el audio (y la música).
  window.addEventListener('pointerdown', () => audio.init(), { once: true, capture: true });
  const btnFull = document.getElementById('btn-full')!;
  type FsDoc = Document & { webkitFullscreenElement?: Element; webkitExitFullscreen?: () => Promise<void>; webkitFullscreenEnabled?: boolean };
  type FsEl = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };
  const fsDoc = document as FsDoc, fsRoot = document.documentElement as FsEl;
  const isFull = () => !!(fsDoc.fullscreenElement || fsDoc.webkitFullscreenElement);
  // iPhone no soporta la API de pantalla completa: ocultamos el botón.
  if (!(fsDoc.fullscreenEnabled || fsDoc.webkitFullscreenEnabled)) btnFull.classList.add('hidden');
  const syncFull = () => {
    const on = isFull();
    btnFull.classList.toggle('on', on);
    btnFull.setAttribute('aria-label', on ? 'Salir de pantalla completa' : 'Pantalla completa');
    btnFull.title = btnFull.getAttribute('aria-label')!;
  };
  document.addEventListener('fullscreenchange', syncFull);
  document.addEventListener('webkitfullscreenchange', syncFull);
  btnFull.addEventListener('click', async () => {
    try {
      if (isFull()) await (fsDoc.exitFullscreen ? fsDoc.exitFullscreen() : fsDoc.webkitExitFullscreen?.());
      else {
        await (fsRoot.requestFullscreen ? fsRoot.requestFullscreen() : fsRoot.webkitRequestFullscreen?.());
        const so = window.screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
        if (so && so.lock) await so.lock(so.type.startsWith('portrait') ? 'portrait' : 'landscape').catch(() => undefined);
      }
    } catch { /* no soportado (iOS) */ }
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden && screen === 'fight' && !demoMode) paused = true; });

  const SFX: Record<string, Parameters<AudioManager['play']>[0]> = {
    block: 'block', jump: 'jump', land: 'land', whoosh: 'whoosh', ko: 'ko', special: 'special', fall: 'fall', guardbreak: 'guardbreak', clash: 'heavy',
  };

  function startContinue() {
    contT = 0; overT = -1;
    if (match) quote = randomQuote(match.f[match.matchWinner < 0 ? 1 : match.matchWinner].def.id);
    setScreen('continue');
    audio.voice('continue');
    audio.stopMusic();
    audio.play('tick');
  }
  function gameOver() {
    overT = 0;
    audio.play('gameover');
    audio.voice('gameover');
  }
  const stepContinue = () => {
    if (overT >= 0) { if (++overT > 240) afterGameOver(); return; }
    const before = Math.floor(contT / CONTINUE_SECOND);
    contT++;
    const now = Math.floor(contT / CONTINUE_SECOND);
    if (now !== before) { if (now > CONTINUE_FROM) gameOver(); else audio.play('tick'); }
  };

  const stepFight = () => {
    const m = match!;
    if (m.phase === 'matchEnd') {
      if (++endT === 1) {
        audio.play('win');
        if (!settings.twoPlayers && !demoMode && m.matchWinner === 0) arcadeScore += matchPoints(m.timer, m.f[0].hp, m.f[0].def.maxHp, perfects);
        perfects = 0;
      }
      if (demoMode) { if (endT > 120) endDemo(); return; }
      if (endT > 50) {
        if (challenge) { endChallenge(m.matchWinner); return; }
        // Si pierde un humano (contra la CPU, o cualquiera en 2 jugadores): ¿CONTINUE?
        if (settings.survival && !settings.twoPlayers) {
          // supervivencia: si gana, recupera un poco y sigue con otro rival; si pierde, se acabó
          if (m.matchWinner === 0) {
            survWins++; survHp = Math.min(m.f[0].def.maxHp, m.f[0].hp + m.f[0].def.maxHp * 0.25);
            stage++;
            if (stage >= ladder.length) { const pool = ROSTER.filter((id) => id !== settings.char && id !== ladder[stage - 1]); ladder.push(pool[Math.floor(Math.random() * pool.length)]); }
            goVersus();
          } else { startContinue(); gameOver(); }
        }
        else if (settings.twoPlayers || m.matchWinner === 1) startContinue();
        else {
          setScreen('result');
          if (stage >= ladder.length - 1) { audio.voice('champion'); champT = 1; recordPos = rankOf(arcadeScore); }
        }
      }
      return;
    }
    const p1 = demoAi ? demoAi.next(m.f[0], m.f[1], m.projectiles) : input.get(0, settings.twoPlayers && !settings.training);
    const p2 = ai ? ai.next(m.f[1], m.f[0], m.projectiles) : settings.training ? dummyInput(m) : input.get(1, true);
    const wasIntro = m.phase === 'intro';
    m.step([p1, p2]);
    if (settings.training) {
      const mv = m.f[0].move;
      if (mv && m.f[0].attacking) lastMove = `${mv.id.toUpperCase()}  ARRANQUE ${mv.startup}  ACTIVO ${mv.active}  RECUPERA ${mv.recovery}  DAÑO ${mv.damage}`;
    }
    if (wasIntro && m.phase === 'fight') audio.play('start');
    if (!demoMode && m.phase === 'intro' && m.phaseT === 5) audio.voice(`round${Math.min(5, m.round)}`);
    if (!demoMode && m.phase === 'intro' && m.phaseT === 78) audio.voice('fight');
    if (m.phase === 'ko' && m.phaseT === 80 && m.roundWinner === 0 && m.perfect) perfects++;
    if (m.phase === 'ko' && m.phaseT === 82) audio.voice(m.roundWinner < 0 ? 'draw' : m.perfect ? 'perfect' : `win_${m.f[m.roundWinner].def.id}`);
    processEvents(m, true);
  };
  /** Sonidos de los eventos del combate y efectos del renderer (voices: el locutor dice K.O./TIEMPO). */
  function processEvents(m: Match, voices: boolean) {
    for (const e of m.events) {
      if (e.type === 'ko' && voices) audio.voice(m.message === 'K.O.' ? 'ko' : 'time');
      if (e.type === 'super' && e.who !== undefined) { audio.play('guardbreak'); audio.voice(`super_${m.f[e.who].def.id}`); }
      if (e.type === 'hit') { audio.play(e.heavy ? 'heavy' : e.kick ? 'kick' : 'punch'); if (e.heavy && e.who !== undefined) audio.grunt(m.f[e.who].def.id, 'pain'); }
      else if (e.type === 'projectile' && e.who !== undefined) audio.projSfx(m.f[e.who].def.proj.kind);
      else if (e.type === 'whoosh' && e.heavy && e.who !== undefined && Math.random() < 0.6) { audio.play('whoosh'); audio.grunt(m.f[e.who].def.id, 'attack'); }
      else if (SFX[e.type]) audio.play(SFX[e.type]);
    }
    r.consume(m.events);
    m.events.length = 0;
  }

  const titleHooks = { play: (s: Parameters<AudioManager['play']>[0]) => audio.play(s), voice: (id: string) => audio.voice(id), music: () => audio.setMusicHold(false) };
  const draw = () => {
    r.stage = screen === 'versus' || screen === 'fight' || screen === 'result' ? fightStage : 'plaza';
    if (screen === 'credits') drawStaffRoll(r, staffT, touch);
    else if (screen === 'warning') drawWarning(r, warnT, touch);
    else if (screen === 'title') drawTitle(r, touch, titleHooks);
    else if (screen === 'menu') { drawTitle(r, touch, titleHooks, false); drawMainMenu(r, menuItems(), menuSel, menu1p ? '1 JUGADOR' : null, touch); }
    else if (screen === 'options') drawRows(r, 'OPCIONES', optRows(), optSel, touch ? ['TOCA UNA OPCION O SUS FLECHAS'] : ['ARRIBA/ABAJO: ELEGIR · IZQ/DER: CAMBIAR', 'ENTER: ACEPTAR · ESC: VOLVER']);
    else if (screen === 'sound') drawRows(r, 'PRUEBA DE SONIDO', sndRows(), sndSel, touch ? ['TOCA UNA FILA PARA ESCUCHARLA'] : ['IZQ/DER: CAMBIAR · ENTER: ESCUCHAR', 'ESC: VOLVER']);
    else if (screen === 'controls') drawControls(r, KEY_ORDER.map((k) => KEY_NAMES[k]), [KEY_ORDER.map((k) => input.label(0, k)), KEY_ORDER.map((k) => input.label(1, k))], ctlSel, ctlCol, ctlWait);
    else if (screen === 'records') drawRecords(r, loadRecords(), recHi, touch);
    else if (screen === 'initials') drawInitials(r, ini.letters, ini.pos, ini.score, ini.rank, ini.char, touch);
    else if (screen === 'travel') drawTravel(r, stage > 0 ? ladder[stage - 1] : settings.char, rivalId(), ladder.slice(0, stage), travelT, rivalId() === BOSS ? '¡JEFE FINAL!' : `RIVAL ${stage + 1} DE ${ladder.length}`);
    else if (screen === 'challenger') drawChallenger(r, chalT);
    else if (screen === 'fight' && match && howto) {
      r.drawFight(match, ['', '']);
      const lbl = (k: keyof Input) => input.label(0, k);
      drawHowto(r, howto.step, howto.t, howto.inp, HOWTO[howto.step].keys(lbl, touch), touch);
    }
    else if (screen === 'fight' && match && bonus) {
      r.drawFight(match, ['', '']);
      drawBonusHud(r, bonus, arcadeScore);
      if (paused) drawPause(r, match.f[0].def.id, touch, undefined, audio);
    }
    else if (screen === 'select') drawSelect(r, settings, touch);
    else if (screen === 'fight' && match) {
      const you = demoMode ? 'CPU' : settings.training ? 'TU' : settings.twoPlayers ? 'J1' : 'TU';
      const other = settings.training ? 'SACO' : settings.twoPlayers && !demoMode ? 'J2' : 'CPU';
      r.drawFight(match, [you, other]);
      if (settings.training && !paused) {
        r.text(`ENTRENAMIENTO · SACO: ${DUMMY[dummy]} · ESC: OPCIONES`, VW / 2, VH - 22, 6, '#9fd8ff', 'center');
        if (lastMove) r.text(lastMove, VW / 2, VH - 34, 6, '#fff', 'center');
      }
      if (demoMode) drawDemoOverlay(r, touch);
      else if (!paused && !settings.twoPlayers && !settings.training && !touch && match.phase !== 'matchEnd') drawChallengeHint(r);
      if (demoMode) { /* sin pausa */ }
      else if (paused) drawPause(r, match.f[0].def.id, touch, settings.training ? DUMMY[dummy] : undefined, audio);
    } else if (screen === 'continue' && match) {
      const w = match.matchWinner < 0 ? 1 : match.matchWinner;
      drawContinue(r, match.f[w].def.id, match.f[1 - w].def.id, quote, contT, overT, touch);
      if (settings.survival && !settings.twoPlayers) r.text(`SUPERVIVENCIA: ${survWins} RIVALES VENCIDOS`, VW / 2, 40, 9, '#ffd800', 'center');
    } else if (screen === 'versus') {
      const sub = challenge ? '¡NUEVO RETADOR!' : settings.training ? 'ENTRENAMIENTO' : settings.survival && !settings.twoPlayers ? `SUPERVIVENCIA · RIVAL ${survWins + 1}` : settings.twoPlayers ? 'J1  VS  J2' : rivalId() === BOSS ? '¡JEFE FINAL!' : `RIVAL ${stage + 1} DE ${ladder.length}`;
      const help = touch ? ['JOYSTICK MOVER - P/K FLOJOS - PF/KF FUERTES - SP ESPECIAL', 'ATRAS = BLOQUEAR - DOBLE TOQUE = DASH - BARRA LLENA + SP = SUPER']
        : settings.twoPlayers ? ['1P: WASD + F/G FLOJOS - T/Y FUERTES - R BLOQUEO - H ESPECIAL', '2P: FLECHAS + J/K FLOJOS - U/I FUERTES - O BLOQUEO - L ESPECIAL']
        : ['WASD/FLECHAS MOVER - F/G FLOJOS - T/Y FUERTES - R BLOQUEO - H ESPECIAL', 'ATRAS = BLOQUEAR - DOBLE TOQUE = DASH - BARRA LLENA + ESPECIAL = SUPER - ESC PAUSA'];
      // si aún falta algo por descargar, en lugar de la ayuda sale CARGANDO...
      help.push(touch ? 'ABAJO + K = BARRIDA - PEGADO + PF = AGARRE - EN PAUSA, TUS MOVIMIENTOS' : 'ABAJO + PATADA = BARRIDA - PEGADO + PUÑO FUERTE = AGARRE - ESC: PAUSA Y MOVIMIENTOS');
      const waiting = vsT >= VERSUS_FRAMES && !fightReady();
      drawVersus(r, settings.rnd[0] ? 'random' : settings.char, settings.twoPlayers && settings.rnd[1] ? 'random' : rivalId(), vsT, sub, fightStage, waiting ? [] : help);
      if (waiting) r.text('CARGANDO...', VW / 2, 300, 8, Math.floor(r.time / 20) % 2 ? '#fff' : '#ffd800');
    } else if (screen === 'result' && match) {
      const w = match.matchWinner, win = match.f[w].def.id, lose = match.f[1 - w].def.id;
      if (champT > CHAMPION_FRAMES) drawEnding(r, win, champT - CHAMPION_FRAMES, touch);
      else if (champT > 0) {
        if (drawChampion(r, win, lose, ladder.length, champT) > 0) audio.play('land');
        const best = bestScore();
        r.text(`PUNTOS ${arcadeScore}   ·   RECORD ${Math.max(best, arcadeScore)}`, VW / 2, 342, 8, '#fff', 'center');
        if (recordPos === 0 && Math.floor(r.time / 15) % 2) r.text('¡NUEVO RECORD!', VW / 2, 326, 9, '#ffd800', 'center');
      }
      else {
        const head = settings.twoPlayers ? `GANA J${w + 1}` : '¡HAS GANADO!';
        drawResult(r, win, lose, head, settings.twoPlayers ? `${match.f[0].wins} - ${match.f[1].wins}` : `${match.f[0].wins} - ${match.f[1].wins}  ·  RIVAL ${stage + 1} DE ${ladder.length}  ·  ${arcadeScore} PTS`);
      }
    }
  };

  if (params.has('wt')) warnT = Number(params.get('wt'));
  if (params.has('introAt')) freezeTitleIntro(Number(params.get('introAt')));
  const sp = params.get('stage') as StageId;
  if (STAGE_IDS.includes(sp)) settings.stage = sp;
  // Modo demo para pruebas automáticas: ?demo=1 lanza IA contra IA; ?ff=N avanza N frames.
  if (params.has('demo')) {
    settings.difficulty = 2;
    const dc = params.get('demo') as FighterId;
    if (FIGHTER_IDS.includes(dc)) settings.char = dc;
    newLadder();
    const vs = params.get('vs') as FighterId;
    if (FIGHTER_IDS.includes(vs) && (vs !== settings.char || params.has('train'))) ladder = [vs];
    // &train=1: entrenamiento (con &dummy=N el saco hace QUIETO/AGACHADO/BLOQUEA/SALTA/CPU)
    if (params.has('train')) { settings.training = settings.twoPlayers = true; settings.char2 = ladder[0]; dummy = Number(params.get('dummy') || 0) % DUMMY.length; }
    pickStage(); startFight(); demoAi = new AI(2);
    const ff = Number(params.get('ff') || 0);
    for (let i = 0; i < ff; i++) {
      stepFight(); if (i % 2 === 0) draw();
      if (params.has('untilSuper') && match!.superFreeze > 0 && match!.superFreeze < 30) { paused = true; break; }
      // &untilProj=N: para con un proyectil en vuelo desde hace N frames (pruebas de los dibujos de cada técnica)
      if (params.has('untilProj') && match!.projectiles.some((p) => p.alive && p.t === Number(params.get('untilProj')))) { fightFrozen = true; break; }
    }
    if (params.has('pause')) { paused = true; demoAi = null; }
    if (paused || fightFrozen) draw();
  } else if (params.has('super')) {
    // Pruebas del súper: ?super=<luchador>[&vs=<rival>][&stage=<escenario>][&sf=N]
    // el J1 lanza el súper nada más empezar; con sf se congela cuando a la congelación le quedan N frames
    // (42 = empieza, 32 = franja entera, 0 = termina); sin sf se ve en movimiento y sigue un combate de CPU
    const sc = params.get('super') as FighterId, vs = params.get('vs') as FighterId;
    if (FIGHTER_IDS.includes(sc)) settings.char = sc;
    newLadder(); if (FIGHTER_IDS.includes(vs)) ladder = [vs];
    pickStage(); startFight(); ai = null;
    const m = match!, frozenAt = params.has('sf') ? Number(params.get('sf')) : -1;
    let fired = false;
    for (let i = 0; i < 600; i++) {
      const inp = emptyInput();
      if (!fired && m.phase === 'fight' && m.f[0].actionable) { m.f[0].meter = 100; inp.special = true; fired = true; }
      m.step([inp, emptyInput()]); processEvents(m, false);
      if (i % 2 === 0) draw();
      if (frozenAt >= 0 ? m.superFreeze > 0 && m.superFreeze <= frozenAt : m.superFreeze > 0) break;
    }
    if (frozenAt >= 0) fightFrozen = true; else { demoAi = new AI(2); ai = new AI(2); }
    draw();
  } else if (params.get('screen') === 'select') {
    // Pruebas: ?screen=select[&char=<luchador>] abre la selección con ese luchador elegido
    const cp = params.get('char') as FighterId;
    if (FIGHTER_IDS.includes(cp)) settings.char = cp;
    setScreen('select');
  } else if (params.get('screen') === 'continue') {
    // Pruebas: ?screen=continue&lose=<luchador>[&ct=N] abre la cuenta atrás (ct la congela en el frame N).
    const lp = params.get('lose') as FighterId;
    const lose: FighterId = FIGHTER_IDS.includes(lp) ? lp : 'chapa';
    settings.char = lose;
    newLadder();
    match = new Match(FIGHTERS[lose], FIGHTERS[ladder[0]]);
    match.matchWinner = 1;
    startContinue();
    if (params.has('ct')) { contT = Number(params.get('ct')); contFrozen = true; }
  } else if (params.get('screen') === 'versus') {
    // Pruebas: ?screen=versus[&vst=60][&final=1] (vst congela la animación en ese frame; final, contra el jefe)
    if (params.has('2p')) settings.twoPlayers = true;
    newLadder(); if (params.has('final')) stage = ladder.length - 1;
    goVersus();
    if (params.has('vst')) { vsT = Number(params.get('vst')); vsFrozen = true; }
  } else if (params.get('screen') === 'result') {
    // Pruebas: ?screen=result[&final=1][&char=<luchador>]
    const cp = params.get('char') as FighterId;
    if (FIGHTER_IDS.includes(cp)) settings.char = cp;
    newLadder(); if (params.has('final')) stage = ladder.length - 1;
    match = new Match(FIGHTERS[settings.char], FIGHTERS[ladder[stage]]);
    match.matchWinner = 0; match.f[0].wins = 2;
    setScreen('result');
    // ?final=1 abre la pantalla de campeón; &ch=N la congela en el frame N
    if (params.has('final')) {
      champT = Number(params.get('ch') || 1); champFrozen = params.has('ch');
      // al congelar, simula los frames previos para que haya fuegos y confeti en pantalla
      if (champFrozen) { for (let i = 1; i < Math.min(champT, CHAMPION_FRAMES); i++) drawChampion(r, match.f[0].def.id, match.f[1].def.id, ladder.length, i); draw(); }
    }
  } else if (params.get('screen') === 'bonus') {
    // Pruebas: ?screen=bonus[&char=<luchador>][&ff=N] (con ff, un guion sencillo pega al vaporcito N frames y se para)
    const cp = params.get('char') as FighterId;
    if (FIGHTER_IDS.includes(cp)) settings.char = cp;
    newLadder(); startBonus();
    const ff = Number(params.get('ff') || 0);
    for (let i = 0; i < ff && bonus; i++) {
      const b: Bonus = bonus, me = b.m.f[0], inp = emptyInput();
      if (Math.abs(b.m.f[1].x - me.x) > 75) inp.right = true; else { const k = i % 40; inp.lp = k === 0; inp.hk = k === 12; inp.hp = k === 26; }
      b.step(inp); if (b.justBroke) bonusBreak(b.justBroke, true); processEvents(b.m, false);
      if (i % 2 === 0) draw();
    }
    if (ff) { fightFrozen = true; draw(); }
  } else if (params.get('screen') === 'howto') {
    // Pruebas: ?screen=howto[&hs=PASO][&ff=N]
    startHowto();
    const hw = howto as { step: number } | null;
    if (hw && params.has('hs')) { hw.step = Number(params.get('hs')) % HOWTO.length; howtoPlace(hw.step); }
    const ff = Number(params.get('ff') || 0);
    for (let i = 0; i < ff && (howto as unknown); i++) { stepHowto(); if (i % 2 === 0) draw(); }
    if (ff) { fightFrozen = true; draw(); }
  } else if (params.get('screen') === 'travel') {
    // Pruebas: ?screen=travel[&st=N][&tt=FRAME]&freeze=1
    newLadder(); stage = Math.min(ladder.length - 1, Number(params.get('st') || 0));
    startTravel(); travelT = Number(params.get('tt') || 0); draw();
  } else if (params.get('screen') === 'initials') {
    arcadeScore = Number(params.get('score') || 23450);
    startInitials(() => openRecords(recHi, 'title')); draw();
  } else if (params.get('screen') === 'records') {
    openRecords(Number(params.get('hi') ?? -1), 'menu'); draw();
  } else if (params.get('screen') === 'credits') {
    setScreen('title'); openStaff(); if (params.has('st')) staffT = Number(params.get('st'));
  } else if (params.get('screen') === 'demo') {
    startDemo();
  } else if (params.has('screen')) { if (params.has('2p')) settings.twoPlayers = true; if (params.has('surv')) settings.survival = true; setScreen(params.get('screen') as Screen); draw(); }
  else setScreen(params.has('noWarn') ? 'title' : 'warning');
  if (params.has('debug')) r.debug = true;

  if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__sc = { get match() { return match; }, get screen() { return screen; }, get paused() { return paused; } };
  let last = performance.now(), acc = 0, p2Start = false;
  const STEP = 1000 / 60;
  const loop = (now: number) => {
    const dt = now - last;
    acc += Math.max(0, Math.min(100, dt)); last = now; // el primer frame puede traer una marca anterior a performance.now()
    // si en pleno combate el dispositivo no llega a ~48 fps sostenidos, baja a la resolución pequeña para siempre
    if (screen === 'fight' && !paused && dt < 100 && r.scale > 1) {
      slowEma = slowEma * 0.97 + dt * 0.03;
      if (++slowFrames > 240 && slowEma > 21 && !params.has("hq")) { lowQuality = true; applyScale(); try { localStorage.setItem('sc-low', '1'); } catch { /* ok */ } }
    }
    let n = 0;
    while (acc >= STEP && n++ < 5) {
      acc -= STEP;
      if (touch) stepPad();
      if (screen === 'fight' && !paused && !fightFrozen) {
        if (howto) stepHowto(); else if (bonus) stepBonus();
        else { stepFight(); if (demoMode && match && match.frame > DEMO_MAX) endDemo(); }
      }
      else if (screen === 'title' && !titleIntroPlaying() && ++titleIdle > DEMO_AFTER) startAttract();
      else if (uiFrozen) { /* pruebas: pantalla quieta */ }
      else if (screen === 'warning') { if (++warnT >= WARNING_FRAMES) setScreen('title'); }
      else if (screen === 'travel') { if (++travelT >= TRAVEL_FRAMES) showVersus(); }
      else if (screen === 'challenger') { if (++chalT >= CHALLENGER_FRAMES) challengerSelect(); }
      else if (screen === 'records') { if (++recT > 60 * 8 && recBack === 'title') setScreen('title'); }
      else if (screen === 'menu' && ++titleIdle > DEMO_AFTER * 2) setScreen('title');
      else if (screen === 'continue' && !contFrozen) stepContinue();
      else if (screen === 'credits' && ++staffT >= STAFF_FRAMES) closeStaff();
      if (champT > 0 && screen === 'result' && !champFrozen && ++champT > CHAMPION_FRAMES + ENDING_FRAMES) skipChampion();
      else if (champT > 0 && screen !== 'result') champT = 0;
      else if (screen === 'versus' && !vsFrozen) {
        if (vsT < VERSUS_FRAMES) vsT++;
        else if (fightReady()) startFight();
        else if (vsT++ % 120 === 0) void assets.needFight(fightIds(), fightStage); // reintenta si falló
      }
    }
    // Se dibuja solo cuando la simulación ha avanzado: en pantallas de 120 Hz son la mitad de frames y las
    // animaciones de los menús (que cuentan frames dibujados) van a la misma velocidad que en 60 Hz.
    if (n > 0) draw();
    // START del mando del J2: ¡nuevo retador!
    const p2s = input.padStart(1);
    if (p2s && !p2Start) tryChallenge();
    p2Start = p2s;
    if (touch) syncHint();
    btnPause.classList.toggle('on', paused); // en pausa el botón muestra el triángulo de seguir
    if (screen === 'select') { assets.ensureFighter(settings.char); if (settings.twoPlayers) assets.ensureFighter(settings.char2); }
    if (screen === 'select' || screen === 'title') for (const id of [settings.char, settings.char2]) assets.ensurePortrait(id);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  // el resto de recursos, en segundo plano y por orden de uso (en pruebas ya se ha cargado todo)
  const warmed = assets.warm([settings.char]);
  // caché sin conexión: las visitas siguientes cargan de golpe y el juego funciona sin red
  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js?v=${__BUILD__}`).catch(() => undefined);
    // lo descargado antes de que el worker tomara el control no pasó por él: al terminar la carga se le pasa la
    // lista para que lo guarde (sale de la caché del navegador, apenas cuesta red)
    void warmed.then(async () => {
      const reg = await navigator.serviceWorker.ready;
      const urls = performance.getEntriesByType('resource').map((e) => e.name).filter((u) => u.startsWith(location.origin));
      reg.active?.postMessage({ type: 'cache', urls: [...new Set([location.origin + location.pathname, ...urls])] });
    });
  }
}

boot().catch((e) => {
  const l = document.getElementById('loading');
  if (l) l.textContent = 'Error cargando el juego: ' + (e as Error).message;
  console.error(e);
});
