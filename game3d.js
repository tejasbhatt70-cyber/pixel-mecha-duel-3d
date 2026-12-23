/* =========================================================================
   PIXEL MECHA DUEL 3D — ASH & AETHER
   -------------------------------------------------------------------------
   Sections
     1. CONST        physics, move frame data, fighter lore, power-ups
     2. AUDIO        procedural Web Audio synthesizer (taiko, parry, clash)
     3. INPUT        P1/P2 keys, double-tap dash, input buffer
     4. TEXTURES     procedural basalt stone, banners, runes, sky glow
     5. SCENE        Sekiro-inspired Gate of Embers courtyard & atmosphere
     6. FX           shockwaves, strike arcs, afterimages, sparks, UI stamps
     7. RIG          procedural fallback rig + Mixamo bone aimer + cloth sway
     8. FIGHTER      entity state machine, 3D movement, combos, parry, buffs
     9. WORLD        projectiles & arena power-up orbs
    10. COMBAT       hitboxes, clashes, parries, corner bounce, throws
    11. AI           optional smart P2 opponent (toggle with F2)
    12. CINEMATICS   Act I Story Intro, Round Beats, Super Cut-In, Victory
    13. HUD & LOOP   dynamic camera, DOM sync, fixed-clamped game loop
   ========================================================================= */
(() => {
'use strict';

window.__selftest = { ready: false, frames: 0, error: '' };
window.onerror = function (m) { window.__selftest.error = String(m); return false; };

/* ============================ 1. CONST ============================ */
const ARENA_X = 8.4;
const ARENA_Z = 3.3;

const GRAVITY       = 24;
const WALK_SPD      = 4.5;
const RUN_SPD       = 8.4;   /* double-tap + hold = run */
const STRAFE_SPD    = 3.9;
const JUMP_V        = 9.6;
const DOUBLE_JUMP_V = 8.5;
const AIR_ACC       = 14;
const AIR_MAX       = 6.0;
const BODY_R        = 0.56;
const BODY_H        = 2.42;

const DASH_SPD      = 10.6;
const DASH_TIME     = 0.23;
const DASH_IFRAME   = 0.16;
const DASH_CD       = 0.28;
const DOUBLE_TAP_T  = 0.26;
const BUFFER_T      = 0.15;

const MAX_HP        = 120;
const MAX_SHIELD    = 100;
const SHIELD_DRAIN  = 22;
const SHIELD_REGEN  = 28;
const SHIELD_DELAY  = 0.45;
const SHIELD_BREAK  = 35;
const PARRY_WINDOW  = 0.20;

const ROUND_TIME    = 75;
const WINS_NEEDED   = 2;

const MAX_METER      = 100;
const METER_PASSIVE  = 2.0;
const METER_DEAL     = 1.05;
const METER_TAKE     = 0.65;
const COST_RUSH      = 18;
const COST_SPIN      = 22;
const COST_WAVE      = 20;
const COST_UPPER     = 26;
const COST_DIVE      = 20;
const COST_OVERDRIVE = 50;
const SUPER_COST     = MAX_METER;

const HITSTOP_LIGHT  = 0.045;
const HITSTOP_HEAVY  = 0.078;
const HITSTOP_BLOCK  = 0.035;
const HITSTOP_PARRY  = 0.14;
const HITSTOP_BREAK  = 0.11;
const HITSTOP_KO     = 0.28;

const COMBO_RESET_T  = 0.72;
const ORB_INTERVAL   = 11.5;

/* Fighter lore & subtle stat specialization */
const ROSTER = {
  0: {
    id: 0, code: 'AZURE-01', name: 'KAIRO', title: 'The Pale Warden',
    spdMul: 1.06, dmgMul: 0.98, hpMul: 1.0,
    pal: {
      main: 0x3fa9ff, dark: 0x1c5d9e, light: 0xb6e6ff, accent: 0x39ffd0,
      metal: 0x93a9bf, eye: 0xfff36b,
      tint: 0x7db8ff, glow: 0x0b2a57, slash: 0x4df7ff, aura: 0x39ffd0,
    },
    moves: {
      jab1: 'STEEL JAB', jab2: 'CROSS FANG', jab3: 'PALE SNAP',
      heavy: 'TEMPEST KICK', lunge: 'WARDEN THRUST', sweep: 'ASH SWEEP',
      rush: 'SONIC RUSH', spin: 'TEMPEST SPIN', wave: 'ARCWAVE',
      upper: 'SKY UPPER', dive: 'AETHER DIVE', grab: 'OATH BREAKER',
      super: 'ZERO-TEMPEST', overdrive: 'AETHER OVERDRIVE',
    },
  },
  1: {
    id: 1, code: 'CRIMSON-X', name: 'VEXOR', title: 'The Ash-General',
    spdMul: 0.96, dmgMul: 1.05, hpMul: 1.0,
    pal: {
      main: 0xff5d4a, dark: 0x9d291a, light: 0xffc2ac, accent: 0xffd23f,
      metal: 0xc0a184, eye: 0xa9ff5c,
      tint: 0xff8b73, glow: 0x591208, slash: 0xff6e38, aura: 0xff9b38,
    },
    moves: {
      jab1: 'IRON KNUCKLE', jab2: 'HOOK MAUL', jab3: 'RENDING FIST',
      heavy: 'CLEAVE KICK', lunge: 'LEGION LANCE', sweep: 'SCORCH SWEEP',
      rush: 'HAMMER CHARGE', spin: 'MAGMA AXE', wave: 'EMBER LANCE',
      upper: 'HELLFIRE RISER', dive: 'METEOR CRASH', grab: 'WAR SLAM',
      super: 'ASHFALL REIGN', overdrive: 'EMBER OVERDRIVE',
    },
  },
};

/* Attack frame data */
const ATTACKS = {
  jab1:     { startup: 0.055, active: 0.075, recovery: 0.13, dmg: 6,  reach: 1.35, zTol: 0.85, kb: 2.2, lift: 0.4,  lim: 'arm', cancel: ['jab2','heavy','lunge','sweep','rush','spin','wave','upper','super'], hitstun: 0.30, arc: 'h' },
  jab2:     { startup: 0.065, active: 0.080, recovery: 0.15, dmg: 7,  reach: 1.45, zTol: 0.88, kb: 2.8, lift: 0.7,  lim: 'arm', cancel: ['jab3','heavy','lunge','sweep','rush','spin','wave','upper','super'], hitstun: 0.34, arc: 'h2' },
  jab3:     { startup: 0.085, active: 0.095, recovery: 0.22, dmg: 10, reach: 1.60, zTol: 0.92, kb: 5.8, lift: 2.8,  lim: 'arm', cancel: ['heavy','rush','spin','wave','upper','super'], hitstun: 0.42, arc: 'cross', heavyHit: true },
  heavy:    { startup: 0.13,  active: 0.10,  recovery: 0.26, dmg: 14, reach: 1.78, zTol: 0.92, kb: 6.8, lift: 4.0,  lim: 'leg', cancel: ['rush','spin','upper','wave','super'], hitstun: 0.44, arc: 'wide', heavyHit: true },
  lunge:    { startup: 0.12,  active: 0.12,  recovery: 0.24, dmg: 13, reach: 2.05, zTol: 0.88, kb: 7.4, lift: 1.8,  lim: 'arm', keepVx: true, cancel: ['rush','spin','upper','super'], hitstun: 0.40, arc: 'thrust', heavyHit: true },
  sweep:    { startup: 0.11,  active: 0.11,  recovery: 0.27, dmg: 11, reach: 1.85, zTol: 0.92, kb: 2.4, lift: 5.4,  lim: 'leg', low: true, cancel: ['upper','super'], hitstun: 0.56, arc: 'low', heavyHit: true },
  airLight: { startup: 0.06,  active: 0.10,  recovery: 0.14, dmg: 7,  reach: 1.45, zTol: 0.92, kb: 2.6, lift: 2.8,  lim: 'arm', cancel: ['airHeavy','dive'], hitstun: 0.30, arc: 'h' },
  airHeavy: { startup: 0.10,  active: 0.13,  recovery: 0.19, dmg: 12, reach: 1.75, zTol: 0.95, kb: 5.6, lift: -3.2, lim: 'leg', cancel: ['dive'], hitstun: 0.40, arc: 'down', heavyHit: true },
  grab:     { startup: 0.10,  active: 0.10,  recovery: 0.34, dmg: 16, reach: 1.38, zTol: 0.88, kb: 8.6, lift: 4.8,  lim: 'arm', isGrab: true, hitstun: 0.58, heavyHit: true },
  rush:     { startup: 0.09,  active: 0.20,  recovery: 0.24, dmg: 14, reach: 1.95, zTol: 0.95, kb: 7.2, lift: 1.8,  lim: 'arm', keepVx: true, cancel: ['upper','super'], hitstun: 0.44, arc: 'thrust', heavyHit: true },
  spin:     { startup: 0.10,  active: 0.18,  recovery: 0.24, dmg: 15, reach: 2.15, zTol: 1.15, kb: 7.6, lift: 2.8,  lim: 'leg', keepVx: true, cancel: ['super'], hitstun: 0.46, arc: 'ring', heavyHit: true },
  upper:    { startup: 0.075, active: 0.16,  recovery: 0.28, dmg: 16, reach: 1.45, zTol: 0.95, kb: 4.2, lift: 9.8,  lim: 'arm', invincible: 0.16, cancel: ['dive','super'], hitstun: 0.62, arc: 'up', heavyHit: true },
  wave:     { startup: 0.14,  active: 0.08,  recovery: 0.24, dmg: 0,  reach: 0.0,  zTol: 0.0,  kb: 0,   lift: 0,    lim: 'arm', projectile: true, cancel: ['super'] },
  dive:     { startup: 0.08,  active: 0.26,  recovery: 0.20, dmg: 14, reach: 1.75, zTol: 0.95, kb: 6.2, lift: 2.6,  lim: 'leg', keepVx: true, cancel: ['super'], hitstun: 0.44, arc: 'down', heavyHit: true },
  super:    { startup: 0.24,  active: 0.22,  recovery: 0.40, dmg: 34, reach: 2.75, zTol: 1.45, kb: 12.0, lift: 5.8, lim: 'arm', keepVx: true, isSuper: true, invincible: 0.45, hitstun: 0.72, arc: 'super', heavyHit: true },
};

const ORB_TYPES = {
  vitality: { label: 'VITALITY +HP', color: 0x4dff9a, css: '#4dff9a' },
  fury:     { label: 'FURY +45% DMG', color: 0xffa630, css: '#ffad33' },
  haste:    { label: 'HASTE +35% SPD', color: 0x39ffd0, css: '#39ffd0' },
  surge:    { label: 'SURGE +35 METER', color: 0xc28cff, css: '#c28cff' },
  aegis:    { label: 'AEGIS ARMOR', color: 0xa8d8ff, css: '#a8d8ff' },
};
const ORB_KEYS = Object.keys(ORB_TYPES);

/* ============================ 2. AUDIO ============================ */
const AUDIO = {
  ctx: null, muted: false, noiseBuf: null, windGain: null,
  unlock() {
    if (this.muted) return null;
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        this.ctx = new AC();
        // create reusable white noise buffer
        const len = this.ctx.sampleRate * 1.2;
        const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        this.noiseBuf = buf;
        this.startWind();
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return this.ctx;
    } catch (e) { return null; }
  },
  toggleMute() {
    this.muted = !this.muted;
    if (this.muted) {
      VOICE.stop();
      try { if (DEATH_SFX.el) DEATH_SFX.el.pause(); } catch (e) { /* ignore */ }
      try { if (JOJO_SFX.el) JOJO_SFX.el.pause(); } catch (e) { /* ignore */ }
    }
    if (this.windGain && this.ctx) {
      this.windGain.gain.setTargetAtTime(this.muted ? 0 : 0.018, this.ctx.currentTime, 0.1);
    }
    return this.muted;
  },
  startWind() {
    if (!this.ctx || !this.noiseBuf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf; src.loop = true;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass'; flt.frequency.value = 260; flt.Q.value = 0.7;
    const g = this.ctx.createGain();
    g.gain.value = 0.018;
    src.connect(flt); flt.connect(g); g.connect(this.ctx.destination);
    src.start();
    this.windGain = g;
  },
  tone(freq, endFreq, dur, type, vol, delay) {
    const ctx = this.unlock(); if (!ctx) return;
    const t = ctx.currentTime + (delay || 0);
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(Math.max(25, freq), t);
    if (endFreq !== null && endFreq !== undefined) {
      o.frequency.exponentialRampToValueAtTime(Math.max(25, endFreq), t + dur);
    }
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol || 0.04, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(ctx.destination);
    o.start(t); o.stop(t + dur + 0.02);
  },
  noise(dur, filterFreq, vol, type, q) {
    const ctx = this.unlock(); if (!ctx || !this.noiseBuf) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const flt = ctx.createBiquadFilter();
    flt.type = type || 'bandpass';
    flt.frequency.setValueAtTime(filterFreq || 800, t);
    flt.frequency.exponentialRampToValueAtTime(Math.max(120, (filterFreq || 800) * 0.4), t + dur);
    flt.Q.value = q || 1.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol || 0.04, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(flt); flt.connect(g); g.connect(ctx.destination);
    src.start(t); src.stop(t + dur + 0.02);
  },
  taiko(vol) {
    this.tone(118, 42, 0.55, 'triangle', vol || 0.14);
    this.tone(72, 34, 0.72, 'sine', (vol || 0.14) * 1.1);
    this.noise(0.18, 220, (vol || 0.14) * 0.35, 'lowpass', 0.8);
  },
  clang(pitch) {
    const p = pitch || 1;
    // Sekiro-inspired crisp metallic deflect clang
    this.tone(1480 * p, 920 * p, 0.36, 'triangle', 0.08);
    this.tone(2220 * p, 1780 * p, 0.28, 'sine', 0.055);
    this.tone(3110 * p, 2400 * p, 0.20, 'square', 0.02);
    this.noise(0.09, 3200 * p, 0.06, 'highpass', 2.0);
  },
  clash() {
    this.clang(0.85);
    this.clang(1.25);
    this.taiko(0.18);
    this.noise(0.35, 1600, 0.09, 'bandpass', 1.1);
  },
  whoosh() { this.noise(0.11, 900, 0.025, 'bandpass', 1.4); },
  dash()   { this.noise(0.16, 1300, 0.032, 'highpass', 0.9); this.tone(280, 140, 0.10, 'sine', 0.025); },
  jump()   { this.tone(190, 420, 0.11, 'sine', 0.028); },
  hitLight() { this.tone(260, 95, 0.08, 'square', 0.045); this.noise(0.07, 700, 0.04, 'bandpass'); },
  hitHeavy() { this.tone(150, 48, 0.18, 'sawtooth', 0.075); this.noise(0.14, 420, 0.075, 'lowpass'); },
  block()    { this.tone(680, 360, 0.07, 'square', 0.035); this.noise(0.06, 1800, 0.03, 'highpass'); },
  guardBreak(){ this.clang(0.65); this.tone(190, 52, 0.38, 'sawtooth', 0.08); this.noise(0.28, 1200, 0.07, 'bandpass'); },
  wave()     { this.tone(420, 180, 0.24, 'sawtooth', 0.042); this.noise(0.2, 1500, 0.03, 'bandpass'); },
  orb()      { this.tone(520, 780, 0.12, 'triangle', 0.05); this.tone(780, 1170, 0.22, 'sine', 0.045, 0.07); },
  overdrive(){ this.taiko(0.15); this.tone(180, 620, 0.42, 'sawtooth', 0.055); this.noise(0.4, 1400, 0.05, 'bandpass'); },
  gong()     { this.tone(185, 178, 1.35, 'triangle', 0.085); this.tone(277, 270, 1.1, 'sine', 0.05); this.tone(440, 420, 0.85, 'sine', 0.025); },
  ko()       { this.taiko(0.22); this.gong(); this.clang(0.58); },
  superCast(){ this.taiko(0.18); this.tone(140, 520, 0.38, 'sawtooth', 0.06); this.tone(880, 440, 0.32, 'triangle', 0.04, 0.12); },
};

/* ---- Death sound: 16_2.mp3, saved next to the game as death.mp3 ----------
   The page runs from file://, so a plain audio element loads the file and the
   WebAudio graph is not used for it. Mute still applies. */
const DEATH_SFX = { el: null, failed: false };
function initDeathSfx() {
  if (DEATH_SFX.el || DEATH_SFX.failed) return DEATH_SFX.el;
  try {
    const a = new Audio('death.mp3');
    a.preload = 'auto';
    a.volume = 0.9;
    a.addEventListener('error', () => { DEATH_SFX.failed = true; }, { once: true });
    DEATH_SFX.el = a;
  } catch (e) {
    DEATH_SFX.failed = true;
  }
  return DEATH_SFX.el;
}
function playDeathSfx() {
  if (AUDIO.muted) return;
  const a = initDeathSfx();
  if (!a) return;
  try {
    a.currentTime = 0;
    const p = a.play();
    if (p && p.catch) p.catch(() => {});
  } catch (e) { /* if the file is missing the KO gong still plays */ }
}

/* ---- JoJo attack sound: jojo-punch.mp3, saved next to the game ----------
   It plays only for P1, and only on a super or on a big combo. */
const JOJO_SFX = { el: null, failed: false, lastT: 0 };
function initJojoSfx() {
  if (JOJO_SFX.el || JOJO_SFX.failed) return JOJO_SFX.el;
  try {
    const a = new Audio('jojo-punch.mp3');
    a.preload = 'auto';
    a.volume = 0.85;
    a.addEventListener('error', () => { JOJO_SFX.failed = true; }, { once: true });
    JOJO_SFX.el = a;
  } catch (e) {
    JOJO_SFX.failed = true;
  }
  return JOJO_SFX.el;
}
function playJojoSfx() {
  if (AUDIO.muted) return;
  const now = performance.now();
  if (now - JOJO_SFX.lastT < 400) return;   /* no stacking in one moment */
  JOJO_SFX.lastT = now;
  const a = initJojoSfx();
  if (!a) return;
  try {
    a.currentTime = 0;
    const p = a.play();
    if (p && p.catch) p.catch(() => {});
  } catch (e) { /* the normal hit sound still plays */ }
}

/* ============================ 2B. VOICE & MUSIC ============================ */
const VOICE = {
  voices: [], enabled: true,
  refresh() {
    try {
      if (!window.speechSynthesis) return;
      this.voices = window.speechSynthesis.getVoices() || [];
    } catch (e) {}
  },
  /* the narrator's one robot voice */
  pick() {
    if (!this.voices.length) this.refresh();
    const en = this.voices.filter(v => /en/i.test(v.lang));
    const pool = en.length ? en : this.voices;
    return pool.find(v => /david|mark|george|daniel|guy|male/i.test(v.name)) || pool[0] || null;
  },
  speak(kind, text) {
    /* A guy has one voice only: his own clip. The robot voice is the
       narrator's only, so P1 and P2 never speak with a second voice. */
    if (!this.enabled || AUDIO.muted || !text) return;
    if (kind === 'p1' || kind === 'p2') return;
    try {
      if (!window.speechSynthesis) return;
      window.speechSynthesis.cancel();
      const clean = text.replace(/["“”]/g, '').replace(/…/g, '...').replace(/—/g, ', ');
      const u = new SpeechSynthesisUtterance(clean);
      const v = this.pick();
      if (v) u.voice = v;
      u.rate = 0.89; u.pitch = 0.78; u.volume = 0.95;
      window.speechSynthesis.speak(u);
    } catch (e) {}
  },
  /* ---- Real voice clips from the Jotaro vs DIO pack (vo_jNN.mp3 / vo_dNNN.mp3) ---- */
  clips: {},
  unlocked: false,
  /* Phones play no sound until the player touches the screen. A silent,
     muted play at the first touch unlocks a clip for later lines.
     A computer never blocks sound, so this step does no harm there. */
  prime(a) {
    try {
      a.muted = true;
      const back = () => {
        if (!a.muted) return;        /* a real line took over: leave it */
        a.pause(); a.currentTime = 0; a.muted = false;
      };
      const p = a.play();
      if (p && p.then) p.then(back, back); else back();
    } catch (e) { a.muted = false; }
  },
  unlock() {
    if (this.unlocked || AUDIO.muted) return;
    this.unlocked = true;
    for (const k in this.clips) this.prime(this.clips[k]);
    try {   /* the narrator's phone voice needs one silent word too */
      const u = new SpeechSynthesisUtterance(' ');
      u.volume = 0;
      window.speechSynthesis.speak(u);
    } catch (e) {}
  },
  make(name) {
    const a = new Audio('vo_' + name + '.mp3');
    a.preload = 'auto';
    a.volume = 0.95;
    return a;
  },
  clip(name) {
    if (!this.enabled || AUDIO.muted || !name) return false;
    let a = this.clips[name];
    if (!a) {
      try { a = this.clips[name] = this.make(name); } catch (e) { return false; }
      if (this.unlocked) this.prime(a);
    }
    this.stopClips(name);
    try {
      a.muted = false;
      a.currentTime = 0;
      const p = a.play();
      /* a phone that still blocks sound unlocks again at the next touch */
      if (p && p.catch) p.catch(() => { this.unlocked = false; });
    } catch (e) { return false; }
    return true;
  },
  stopClips(keep) {
    for (const k in this.clips) {
      if (k === keep) continue;
      try { this.clips[k].pause(); this.clips[k].currentTime = 0; } catch (e) {}
    }
  },
  preload(names) {
    for (const n of (names || [])) {
      if (this.clips[n]) continue;
      try {
        this.clips[n] = this.make(n);
        if (this.unlocked) this.prime(this.clips[n]);
      } catch (e) {}
    }
  },
  stop() {
    try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) {}
    this.stopClips(null);
  },
  pause(p) {
    try {
      if (!window.speechSynthesis) return;
      if (p) window.speechSynthesis.pause(); else window.speechSynthesis.resume();
    } catch (e) {}
  },
};
try { if (window.speechSynthesis) { VOICE.refresh(); window.speechSynthesis.onvoiceschanged = () => VOICE.refresh(); } } catch (e) {}

const MUSIC = {
  timer: 0, stepIdx: 0,
  calm:  [293.66, 329.63, 349.23, 440.00, 466.16, 587.33],
  tense: [146.83, 174.61, 220.00, 233.08, 293.66],
  ice:   [587.33, 659.25, 698.46, 880.00, 1046.5],
  tick(dt, phase, chIdx) {
    if (AUDIO.muted || !AUDIO.ctx) return;
    if (phase !== 'story' && phase !== 'victory' && phase !== 'fight') return;
    this.timer -= dt;
    if (this.timer > 0) return;
    const isIntense = (phase === 'story' && (chIdx === 1 || chIdx >= 4)) || (phase === 'fight' && G.round >= 3);
    this.timer = phase === 'story' ? (chIdx === 5 ? 0.34 : chIdx === 4 ? 0.44 : chIdx === 1 ? 0.48 : 0.78)
               : phase === 'victory' ? 0.85 : 0.65;
    const i = this.stepIdx++;
    if (phase === 'story' && chIdx === 0) {
      const f = this.calm[i % this.calm.length];
      AUDIO.tone(f, f * 0.996, 1.35, 'triangle', 0.028);
      if (i % 4 === 0) AUDIO.tone(146.83, 146.0, 2.4, 'sine', 0.032);
    } else if (phase === 'story' && chIdx === 2) {
      const f = this.ice[(i * 2) % this.ice.length];
      AUDIO.tone(f, f * 0.998, 1.8, 'sine', 0.022);
      if (i % 3 === 0) AUDIO.tone(196, 194, 2.2, 'triangle', 0.024);
    } else if (isIntense) {
      const f = this.tense[i % this.tense.length];
      AUDIO.tone(f, f * 0.98, 0.42, 'sawtooth', 0.024);
      if (i % 2 === 0) AUDIO.taiko(chIdx === 5 ? 0.12 : 0.08);
      if (i % 4 === 3) AUDIO.tone(f * 2, f * 1.98, 0.55, 'triangle', 0.022);
    } else {
      const f = this.calm[(i * 2) % this.calm.length] * 0.5;
      AUDIO.tone(f, f * 0.99, 1.1, 'triangle', 0.02);
      if (i % 4 === 0) AUDIO.taiko(0.055);
    }
  },
};

/* ============================ 3. INPUT ============================ */
const held = {}, edge = {}, edgeTime = {};
let inputClock = 0;

const P1_KEYS = {
  left:'KeyA', right:'KeyD', up:'KeyW', down:'KeyS',
  jump:'KeyQ', block:'KeyE', dash:'ShiftLeft',
  light:'KeyJ', heavy:'KeyK', special:'KeyL',
  grab:'KeyU', overdrive:'KeyI', superKey:'KeyO',
};
const P2_KEYS = {
  left:'ArrowLeft', right:'ArrowRight', up:'ArrowUp', down:'ArrowDown',
  jump:'ShiftRight', block:'ControlRight', dash:'Semicolon',
  light:'Comma', heavy:'Period', special:'Slash',
  grab:'KeyM', overdrive:'Quote', superKey:'KeyP',
};

const tapHist = { 0: { left: -9, right: -9 }, 1: { left: -9, right: -9 } };
const dblDash = { 0: 0, 1: 0 };

function getKeyOwnerDir(code) {
  if (code === P1_KEYS.left)  return [0, 'left', -1];
  if (code === P1_KEYS.right) return [0, 'right', 1];
  if (code === P2_KEYS.left)  return [1, 'left', -1];
  if (code === P2_KEYS.right) return [1, 'right', 1];
  return null;
}

const NEUTRAL = {
  left:false, right:false, up:false, down:false,
  jump:false, block:false, blockEdge:false, dash:false, dashDir:0,
  light:false, heavy:false, special:false, grab:false, overdrive:false, super:false,
};

function buffered(code) {
  return edgeTime[code] !== undefined && (inputClock - edgeTime[code]) <= BUFFER_T;
}
function consumeBuf(code) {
  delete edgeTime[code];
  edge[code] = false;
}

function readInput(m, pid) {
  const superChord = (held[m.light] && buffered(m.heavy)) || (held[m.heavy] && buffered(m.light)) || buffered(m.superKey);
  const dd = dblDash[pid] || 0;
  return {
    left: !!held[m.left],
    right: !!held[m.right],
    up: !!held[m.up],
    down: !!held[m.down],
    jump: buffered(m.jump),
    block: !!held[m.block],
    blockEdge: !!edge[m.block],
    dash: buffered(m.dash) || dd !== 0,
    dashDir: dd,
    light: buffered(m.light),
    heavy: buffered(m.heavy),
    special: buffered(m.special),
    grab: buffered(m.grab) || (held[m.block] && buffered(m.light)),
    overdrive: buffered(m.overdrive),
    super: superChord,
    _map: m,
  };
}

/* a mouse click and a finger tap both unlock the sound */
['pointerdown', 'touchstart'].forEach(ev =>
  addEventListener(ev, () => { AUDIO.unlock(); VOICE.unlock(); }, { passive: true }));
addEventListener('keydown', e => {
  AUDIO.unlock(); VOICE.unlock();
  if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].indexOf(e.code) >= 0) e.preventDefault();
  if (!held[e.code]) {
    edge[e.code] = true;
    edgeTime[e.code] = inputClock;
    const owner = getKeyOwnerDir(e.code);
    if (owner) {
      const [pid, side, dir] = owner;
      if (inputClock - tapHist[pid][side] <= DOUBLE_TAP_T) {
        dblDash[pid] = dir;
        tapHist[pid][side] = -9;
      } else {
        tapHist[pid][side] = inputClock;
      }
    }
  }
  held[e.code] = true;
  onMenuKey(e.code);
});
addEventListener('keyup', e => { held[e.code] = false; });
addEventListener('blur', () => { for (const k in held) held[k] = false; });

/* ---- On-screen controls for phones. They press the SAME key codes as P1, so
   the fight code does not change at all, and the keyboard stays as it is. ---- */
const TOUCH_KEYS = {
  left: P1_KEYS.left, right: P1_KEYS.right, up: P1_KEYS.up, down: P1_KEYS.down,
  jump: P1_KEYS.jump, light: P1_KEYS.light, heavy: P1_KEYS.heavy,
  block: P1_KEYS.block, dash: P1_KEYS.dash, super: P1_KEYS.superKey,
};
function touchPress(k) {
  const code = TOUCH_KEYS[k];
  if (!code) return;
  if (!held[code]) { edge[code] = true; edgeTime[code] = inputClock; }
  held[code] = true;
}
function touchRelease(k) {
  const code = TOUCH_KEYS[k];
  if (code) held[code] = false;
}

(function initTouch() {
  const layer = document.getElementById('touch');
  if (!layer) return;
  const pad = document.getElementById('tpad');
  const knob = document.getElementById('tknob');
  const on = { left: false, right: false, up: false, down: false };
  let pid = null;

  function setDir(k, v) {
    if (on[k] === v) return;
    on[k] = v;
    if (v) touchPress(k); else touchRelease(k);
  }
  function aim(e) {
    const r = pad.getBoundingClientRect();
    const rad = r.width / 2;
    const dx = e.clientX - (r.left + rad);
    const dy = e.clientY - (r.top + rad);
    const k = Math.min(1, (rad * 0.55) / (Math.hypot(dx, dy) || 1));
    knob.style.transform = 'translate(' + (dx * k).toFixed(1) + 'px,' + (dy * k).toFixed(1) + 'px)';
    const dead = rad * 0.30;
    setDir('left',  dx < -dead);
    setDir('right', dx >  dead);
    setDir('up',    dy < -dead);
    setDir('down',  dy >  dead);
  }
  function stop(e) {
    if (pid === null || (e && e.pointerId !== pid)) return;
    pid = null;
    knob.style.transform = '';
    for (const k in on) setDir(k, false);
  }
  pad.addEventListener('pointerdown', e => {
    pid = e.pointerId;
    try { pad.setPointerCapture(pid); } catch (err) {}
    aim(e); e.preventDefault();
  });
  pad.addEventListener('pointermove', e => { if (e.pointerId === pid) aim(e); });
  pad.addEventListener('pointerup', stop);
  pad.addEventListener('pointercancel', stop);
  pad.addEventListener('lostpointercapture', stop);

  layer.querySelectorAll('[data-k]').forEach(btn => {
    const k = btn.dataset.k;
    btn.addEventListener('pointerdown', e => {
      e.preventDefault(); btn.classList.add('on'); touchPress(k);
    });
    const up = () => { btn.classList.remove('on'); touchRelease(k); };
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointercancel', up);
    btn.addEventListener('pointerleave', up);
  });

  /* ---- small menu: pause, restart, story replay ---- */
  const wrap = document.getElementById('tmenup');
  const pauseBtn = wrap.querySelector('[data-m="pause"]');
  document.getElementById('tmenu').addEventListener('pointerdown', e => {
    e.preventDefault(); e.stopPropagation();
    wrap.classList.toggle('open');
    /* the game pauses only inside a story scene */
    pauseBtn.classList.toggle('off', G.phase !== 'story');
  });
  /* a phone has no key for these, so each menu item sends the same key code */
  const MENU_KEY = { pause: 'KeyP', restart: 'KeyR', story: 'KeyT', full: 'KeyF' };
  wrap.querySelectorAll('[data-m]').forEach(btn => {
    btn.addEventListener('pointerdown', e => {
      e.preventDefault(); e.stopPropagation();
      wrap.classList.remove('open');
      onMenuKey(MENU_KEY[btn.dataset.m]);
    });
  });
  layer.addEventListener('pointerdown', e => {
    if (!wrap.contains(e.target)) wrap.classList.remove('open');
  });

  /* the last round waits for a key, so a tap on the arena starts a rematch */
  const canvas = document.getElementById('game');
  if (canvas) canvas.addEventListener('pointerdown', () => {
    if (G.phase === 'match') onMenuKey('Space');
  });
})();

/* ============================ 4. TEXTURES ============================ */
/* ---- Procedural stone ----------------------------------------------------
   One soft noise field, built once, drives both the colour and the bump of the
   rock. It costs no extra draw calls and no extra download. */
function makeNoiseField(size, octaves) {
  const f = new Float32Array(size * size);
  let amp = 1, total = 0;
  for (let o = 0; o < octaves; o++) {
    const cells = 2 << o;
    const grid = new Float32Array(cells * cells);
    for (let i = 0; i < grid.length; i++) grid[i] = Math.random();
    /* wrap the cell grid, so every texture made from this noise tiles without
       a visible seam where the pattern repeats */
    const at = (cxi, cyi) => grid[(((cyi % cells) + cells) % cells) * cells + (((cxi % cells) + cells) % cells)];
    for (let y = 0; y < size; y++) {
      const fy = (y / size) * cells, y0 = Math.floor(fy), ty = fy - y0;
      const sy = ty * ty * (3 - 2 * ty);
      for (let x2 = 0; x2 < size; x2++) {
        const fx = (x2 / size) * cells, x0 = Math.floor(fx), tx = fx - x0;
        const sx2 = tx * tx * (3 - 2 * tx);
        const a = at(x0, y0) * (1 - sx2) + at(x0 + 1, y0) * sx2;
        const b = at(x0, y0 + 1) * (1 - sx2) + at(x0 + 1, y0 + 1) * sx2;
        f[y * size + x2] += (a * (1 - sy) + b * sy) * amp;
      }
    }
    total += amp; amp *= 0.55;
  }
  for (let i = 0; i < f.length; i++) f[i] /= total;
  return f;
}

/* Height field -> tangent-space normal map. One more texture lookup per pixel;
   no extra draw call, so the frame cost stays flat. */
function normalFromCanvas(src, strength, smooth) {
  const S = src.width;
  const d = src.getContext('2d').getImageData(0, 0, S, S).data;
  let h = new Float32Array(S * S);
  for (let i = 0; i < S * S; i++) {
    const o = i * 4;
    h[i] = (d[o] * 0.299 + d[o + 1] * 0.587 + d[o + 2] * 0.114) / 255;
  }
  if (smooth) {
    for (let pass = 0; pass < 1; pass++) {
      const t = new Float32Array(S * S);
      for (let y = 0; y < S; y++) {
        const yu = ((y - 1 + S) % S) * S, yd = ((y + 1) % S) * S, yc = y * S;
        for (let px = 0; px < S; px++) {
          const xl = (px - 1 + S) % S, xr = (px + 1) % S;
          t[yc + px] = (h[yc + xl] + h[yc + xr] + h[yu + px] + h[yd + px]) * 0.25;
        }
      }
      h = t;
    }
  }
  const c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d');
  const img = x.createImageData(S, S);
  const k = strength || 2.4;
  for (let y = 0; y < S; y++) {
    for (let px = 0; px < S; px++) {
      const xl = (px - 1 + S) % S, xr = (px + 1) % S;
      const yu = ((y - 1 + S) % S) * S, yd = ((y + 1) % S) * S, yc = y * S;
      const dx = (h[yc + xr] - h[yc + xl]) * k;
      const dy = (h[yd + px] - h[yu + px]) * k;
      const l = Math.sqrt(dx * dx + dy * dy + 1);
      const o = (yc + px) * 4;
      img.data[o]     = ((-dx / l) * 0.5 + 0.5) * 255;
      img.data[o + 1] = (( dy / l) * 0.5 + 0.5) * 255;
      img.data[o + 2] = (( 1 / l) * 0.5 + 0.5) * 255;
      img.data[o + 3] = 255;
    }
  }
  x.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/* Real stone: colour from rock matrix, mineral grain, crystals and real cracks,
   plus a normal map built from the same height field. Mid grey, so the material
   colour still tints it per surface. */
const STONE = (() => {
  const S = 512;
  const base   = makeNoiseField(S, 5);
  const fine   = makeNoiseField(S, 7);
  const crackN = makeNoiseField(S, 3);
  const colC = document.createElement('canvas'); colC.width = colC.height = S;
  const hC   = document.createElement('canvas'); hC.width   = hC.height   = S;
  const cx = colC.getContext('2d'), hx = hC.getContext('2d');
  const colImg = cx.createImageData(S, S), hImg = hx.createImageData(S, S);
  for (let i = 0; i < base.length; i++) {
    const v = base[i], f = fine[i];
    /* 1 on a crack, 0 away from it */
    const crack = 1 - Math.min(1, Math.abs(crackN[i] - 0.5) / 0.032);
    const h = Math.max(0, v * 0.76 + f * 0.24 - crack * 0.55);
    const speck = 0.92 + Math.random() * 0.16;          /* grain */
    const warm = 1 + (f - v) * 0.28;                    /* mineral colour drift */
    let lum = 255 * 0.46 * (0.55 + h * 0.92) * speck * (1 - crack * 0.5);
    lum = Math.min(255, lum);
    const o = i * 4;
    colImg.data[o]     = Math.min(255, lum * warm * 1.04);
    colImg.data[o + 1] = lum * 0.98;
    colImg.data[o + 2] = lum * 0.95;
    colImg.data[o + 3] = 255;
    const hb = Math.min(255, h * 255);
    hImg.data[o] = hb; hImg.data[o + 1] = hb; hImg.data[o + 2] = hb; hImg.data[o + 3] = 255;
  }
  cx.putImageData(colImg, 0, 0);
  hx.putImageData(hImg, 0, 0);
  const map = new THREE.CanvasTexture(colC);
  const normal = normalFromCanvas(hC, 3.2, true);
  for (const t of [map, normal]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(2, 2);
  }
  return { map, normal };
})();

/* Worn flagstones with uneven, warped joints. The grain sits in the joints and
   the slabs catch the light, so the paving no longer reads as flat polygons. */
function drawFlagstones(x, S, opt) {
  const COLS = 4, ROWS = 4, CW = S / COLS, CH = S / ROWS;
  const wx = makeNoiseField(S, 4), wy = makeNoiseField(S, 3), grain = makeNoiseField(S, 6);
  const img = x.createImageData(S, S);
  const hash = (a, b) => {
    let h = (a * 73856093) ^ (b * 19349663);
    h = (h ^ (h >>> 13)) * 1274126177;
    return ((h ^ (h >>> 16)) & 1023) / 1023;
  };
  for (let y = 0; y < S; y++) {
    for (let px = 0; px < S; px++) {
      const i = y * S + px;
      const sx = px + (wx[i] - 0.5) * CW * 0.34;
      const sy = y + (wy[i] - 0.5) * CH * 0.34;
      let cxi = Math.floor(sx / CW), cyi = Math.floor(sy / CH);
      const lx = sx - cxi * CW, ly = sy - cyi * CH;
      cxi = ((cxi % COLS) + COLS) % COLS; cyi = ((cyi % ROWS) + ROWS) % ROWS;
      const edge = Math.min(lx, CW - lx, ly, CH - ly);   /* px to the joint */
      const joint = Math.min(1, edge / 3);               /* 0 in the joint */
      const bevel = Math.min(1, edge / 26);              /* rounded slab edge */
      const rnd = hash(cxi, cyi), g = grain[i];
      const tone = 0.55 + rnd * 0.7 + (g - 0.5) * 0.35;
      const shade = (0.30 + 0.70 * joint) * (0.80 + 0.20 * bevel);
      let lum = opt.base * tone * shade;
      lum *= 1 - (1 - joint) * 0.42;                     /* dirt in the joints */
      const warm = 1 + (g - 0.5) * 0.14;
      const o = i * 4;
      img.data[o]     = Math.min(255, lum * opt.r * warm);
      img.data[o + 1] = Math.min(255, lum * opt.g);
      img.data[o + 2] = Math.min(255, lum * opt.b * (2 - warm));
      img.data[o + 3] = 255;
    }
  }
  x.putImageData(img, 0, 0);
}

/* Weathering: soot stains in the low areas, pale dust on the high area. Soft
   and broad, so it stays a surface and does not look like noise. */
function addGrime(x, S) {
  const N = 256;
  const a = makeNoiseField(N, 4), b = makeNoiseField(N, 6);
  const c = document.createElement('canvas'); c.width = c.height = N;
  const cx = c.getContext('2d');
  const img = cx.createImageData(N, N);
  for (let i = 0; i < a.length; i++) {
    const v = a[i] * 0.68 + b[i] * 0.32;
    const soot = Math.max(0, 0.52 - v) * 1.6;
    const dust = Math.max(0, v - 0.60) * 1.4;
    const o = i * 4;
    img.data[o]     = 16 + dust * 150;
    img.data[o + 1] = 13 + dust * 140;
    img.data[o + 2] = 18 + dust * 132;
    img.data[o + 3] = Math.min(160, (soot * 0.9 + dust * 0.4) * 255);
  }
  cx.putImageData(img, 0, 0);
  x.save();
  x.globalAlpha = 0.5;
  x.drawImage(c, 0, 0, S, S);
  x.restore();
}

function makeBiomeFloorTexture(kind) {
  const S = 512;
  const c = document.createElement('canvas'); c.width = S; c.height = S;
  const x = c.getContext('2d');

  if (kind === 'lava') {
    // Cracked dark obsidian with glowing molten lava fissures
    x.fillStyle = '#181010'; x.fillRect(0, 0, S, S);
    for (let i = 0; i < 42; i++) {
      const px = Math.random() * S, py = Math.random() * S;
      const w = 40 + Math.random() * 80, h = 35 + Math.random() * 70;
      const v = 24 + (i % 14);
      x.fillStyle = `rgb(${v + 8}, ${v - 2}, ${v - 4})`;
      x.fillRect(px, py, w, h);
    }
    x.strokeStyle = '#ff4d12'; x.lineWidth = 6;
    x.shadowColor = '#ffaa22'; x.shadowBlur = 12;
    for (let i = 0; i < 14; i++) {
      x.beginPath();
      let lx = (i * 47) % S, ly = 0;
      x.moveTo(lx, ly);
      for (let s = 0; s < 6; s++) {
        lx += (Math.random() - 0.5) * 90; ly += S / 6;
        x.lineTo(lx, ly);
      }
      x.stroke();
    }
    x.shadowBlur = 0;
    x.strokeStyle = '#ffe066'; x.lineWidth = 2;
    for (let i = 0; i < 9; i++) {
      x.beginPath();
      let lx = 0, ly = (i * 63 + 20) % S;
      x.moveTo(lx, ly);
      for (let s = 0; s < 6; s++) {
        lx += S / 6; ly += (Math.random() - 0.5) * 55;
        x.lineTo(lx, ly);
      }
      x.stroke();
    }
  } else if (kind === 'jungle') {
    // Ancient mossy temple flagstones with emerald growth
    x.fillStyle = '#182b1c'; x.fillRect(0, 0, S, S);
    const rows = 4, cols = 4, rw = S / cols, rh = S / rows;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (rw * 0.5);
      for (let col = -1; col <= cols; col++) {
        const sx = col * rw + off, sy = r * rh;
        const v = 56 + ((r * 29 + col * 53 + 99) & 18);
        x.fillStyle = `rgb(${v - 4}, ${v + 8}, ${v - 10})`;
        x.fillRect(sx + 5, sy + 5, rw - 10, rh - 10);
        // Moss patches in seams
        x.fillStyle = 'rgba(46, 130, 56, 0.55)';
        x.beginPath(); x.arc(sx + 6, sy + 6, 10 + Math.random() * 14, 0, Math.PI * 2); x.fill();
        x.beginPath(); x.arc(sx + rw - 8, sy + rh - 8, 8 + Math.random() * 12, 0, Math.PI * 2); x.fill();
      }
    }
  } else if (kind === 'ice') {
    // Frozen sapphire glacier ice with bright fractures
    const g = x.createLinearGradient(0, 0, S, S);
    g.addColorStop(0, '#1e4266'); g.addColorStop(0.5, '#2b668f'); g.addColorStop(1, '#193857');
    x.fillStyle = g; x.fillRect(0, 0, S, S);
    for (let i = 0; i < 18; i++) {
      x.strokeStyle = i % 2 === 0 ? 'rgba(200,245,255,0.45)' : 'rgba(120,205,255,0.28)';
      x.lineWidth = i % 3 === 0 ? 3 : 1.5;
      x.beginPath();
      const sx = Math.random() * S, sy = Math.random() * S;
      x.moveTo(sx, sy);
      x.lineTo(sx + (Math.random() - 0.5) * 180, sy + (Math.random() - 0.5) * 180);
      x.stroke();
    }
    x.fillStyle = 'rgba(255,255,255,0.08)';
    x.fillRect(0, 0, S, S);
  } else {
    // Gate of Embers: worn basalt flagstones with uneven, warped joints
    drawFlagstones(x, S, { base: 25, r: 1.08, g: 1.0, b: 1.12 });
    /* damp patches, as if the court was rained on before the duel */
    x.save();
    x.globalAlpha = 0.26;
    for (let i = 0; i < 10; i++) {
      const px2 = Math.random() * S, py2 = Math.random() * S, rr = 36 + Math.random() * 70;
      const g2 = x.createRadialGradient(px2, py2, 0, px2, py2, rr);
      g2.addColorStop(0, 'rgba(6,5,9,0.95)');
      g2.addColorStop(1, 'rgba(6,5,9,0)');
      x.fillStyle = g2;
      x.fillRect(px2 - rr, py2 - rr, rr * 2, rr * 2);
    }
    x.restore();
  }
  addGrime(x, S);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 5);
  /* A real normal map, built from the floor art itself, so the light catches
     the joints and the stone edges instead of a flat painted plane. */
  const nrm = normalFromCanvas(c, 3.6, true);
  nrm.repeat.copy(tex.repeat);
  tex.__nrm = nrm;
  return tex;
}

function makeRuneTexture() {
  const S = 512;
  const c = document.createElement('canvas'); c.width = S; c.height = S;
  const x = c.getContext('2d');
  x.clearRect(0, 0, S, S);
  const cx = S / 2, cy = S / 2;
  x.strokeStyle = 'rgba(245, 208, 138, 0.85)';
  x.lineWidth = 4;
  x.beginPath(); x.arc(cx, cy, 224, 0, Math.PI * 2); x.stroke();
  x.lineWidth = 2;
  x.beginPath(); x.arc(cx, cy, 198, 0, Math.PI * 2); x.stroke();
  x.beginPath(); x.arc(cx, cy, 92, 0, Math.PI * 2); x.stroke();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    x.beginPath();
    x.moveTo(cx + Math.cos(a) * 198, cy + Math.sin(a) * 198);
    x.lineTo(cx + Math.cos(a) * 224, cy + Math.sin(a) * 224);
    x.stroke();
  }
  // Center split line signifying the two factions
  x.strokeStyle = 'rgba(255, 110, 74, 0.65)';
  x.lineWidth = 3;
  x.beginPath(); x.moveTo(cx, 32); x.lineTo(cx, S - 32); x.stroke();
  const tex = new THREE.CanvasTexture(c);
  return tex;
}

function makeBannerTexture(topCol, botCol, glyphCol) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 384;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 384);
  g.addColorStop(0, topCol); g.addColorStop(1, botCol);
  x.fillStyle = g; x.fillRect(0, 0, 128, 384);
  x.strokeStyle = glyphCol; x.lineWidth = 5;
  x.strokeRect(10, 10, 108, 364);
  // Stylized crest
  x.beginPath(); x.arc(64, 150, 34, 0, Math.PI * 2); x.stroke();
  x.beginPath(); x.moveTo(64, 96); x.lineTo(64, 210); x.stroke();
  x.beginPath(); x.moveTo(32, 150); x.lineTo(96, 150); x.stroke();
  // Tattered bottom
  x.globalCompositeOperation = 'destination-out';
  x.beginPath();
  x.moveTo(0, 384); x.lineTo(28, 342); x.lineTo(54, 384);
  x.lineTo(78, 336); x.lineTo(106, 384); x.lineTo(128, 350); x.lineTo(128, 384);
  x.closePath(); x.fill();
  return new THREE.CanvasTexture(c);
}

/* ============================ 5. SCENE ============================ */
const canvas   = document.getElementById('game');
/* This build has to hold 60 fps on an integrated GPU (Intel UHD 620 class),
   so the render resolution is capped and then adapted at runtime. */
const EXPOSURE_BASE = 1.06;
/* 1.0 costs no sharpness you can see on this screen, and it saves a third of
   the pixels, which the laptop needs at a big window size. */
const CAPS = { dprMax: Math.min(window.devicePixelRatio || 1, 1.0) };
const renderer = new THREE.WebGLRenderer({
  canvas, antialias: true, powerPreference: 'high-performance', stencil: false,
});
renderer.setPixelRatio(CAPS.dprMax);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
/* The shadow map is redrawn on every second frame only. A fighter that moves
   one frame behind its shadow is not visible, and the laptop gets back the
   cost of a whole depth pass. */
renderer.shadowMap.autoUpdate = false;
let shadowFrame = 0;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = EXPOSURE_BASE;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0c0710);
scene.fog = new THREE.FogExp2(0x140b16, 0.026);

/* ---- Soft sky environment ------------------------------------------------
   A tiny 6-face gradient cube gives every surface a cheap reflection, so the
   metal and skin no longer look flat. It is 6 small canvases, made once. */
function makeSkyEnv() {
  const faces = [];
  for (let f = 0; f < 6; f++) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d');
    if (f === 2) {            // top: cold sky
      x.fillStyle = '#5b7fae'; x.fillRect(0, 0, 64, 64);
    } else if (f === 3) {     // bottom: warm floor bounce
      x.fillStyle = '#2a1a18'; x.fillRect(0, 0, 64, 64);
    } else {
      const g = x.createLinearGradient(0, 0, 0, 64);
      g.addColorStop(0.0, '#4b6a92');
      g.addColorStop(0.45, '#38283a');
      g.addColorStop(1.0, '#1a1116');
      x.fillStyle = g; x.fillRect(0, 0, 64, 64);
      if (f === 4 || f === 5) {   // the setting sun on the back faces
        const s = x.createRadialGradient(32, 40, 2, 32, 40, 30);
        s.addColorStop(0, 'rgba(255,150,90,0.85)');
        s.addColorStop(1, 'rgba(255,120,60,0)');
        x.fillStyle = s; x.fillRect(0, 0, 64, 64);
      }
    }
    faces.push(c);
  }
  const tex = new THREE.CubeTexture(faces);
  tex.needsUpdate = true;
  return tex;
}
scene.environment = makeSkyEnv();

const camera = new THREE.PerspectiveCamera(44, 16 / 9, 0.1, 160);

const BIOMES = [
  { id: 'embers', name: 'GATE OF EMBERS', sub: 'Moonlit Obsidian Courtyard',
    bg: 0x0c0710, fog: 0x140b16, fogD: 0.025, moon: 0xff5a3c, halo: 0x992318, rune: 0xf5d08a,
    hemiTop: 0x8bb2e8, hemiBot: 0x2e1518, keyCol: 0xffd7b0, backCol: 0xff6b4d, fire: 1.05,
    part1: 0xd8cfc4, part2: 0xff8c3a, part1Dir: -1, part2Dir: 1, rough: 0.88, metal: 0.05 },
  { id: 'lava', name: 'MAGMA SANCTUM', sub: 'Caldera of the Broken Forge',
    bg: 0x1c0704, fog: 0x2c0a05, fogD: 0.028, moon: 0xff7b1f, halo: 0xff2b00, rune: 0xffa630,
    hemiTop: 0xff9d5c, hemiBot: 0x520f05, keyCol: 0xffc080, backCol: 0xff3b14, fire: 1.55,
    part1: 0xff5a22, part2: 0xffe066, part1Dir: 1, part2Dir: 1, rough: 0.48, metal: 0.35 },
  { id: 'jungle', name: 'EMERALD RUINS', sub: 'Overgrown Sanctuary of Echoes',
    bg: 0x0b1f18, fog: 0x112d21, fogD: 0.027, moon: 0xcfffa3, halo: 0x3fb869, rune: 0x7eff9a,
    hemiTop: 0x9ee8b5, hemiBot: 0x1b3320, keyCol: 0xf2ffcf, backCol: 0x4dff88, fire: 0.9,
    part1: 0x52d66b, part2: 0xffe885, part1Dir: -1, part2Dir: -0.4, rough: 0.72, metal: 0.12 },
  { id: 'ice', name: 'FROST CITADEL', sub: 'Frozen Spire of the North',
    bg: 0x071324, fog: 0x0d2138, fogD: 0.024, moon: 0xbdeeff, halo: 0x3596ff, rune: 0x7eeeff,
    hemiTop: 0xc2ebff, hemiBot: 0x16314f, keyCol: 0xe3f6ff, backCol: 0x4ecbff, fire: 0.85,
    part1: 0xe6f8ff, part2: 0x6ce5ff, part1Dir: -1, part2Dir: -0.7, rough: 0.25, metal: 0.55 },
];
let biomeIdx = 0;

const ENV = {
  hemi: null, key: null, back: null, rimB: null, rimR: null,
  floorMat: null, daisMat: null, moonMat: null, haloMat: null, runeMat: null,
  floorTex: {}, biomeGroups: {},
  flames: [], banners: [], foliage: [], brazierLights: [], lavaFlows: [],
  ash: null, embers: null,
  moodTarget: { bg: 0x0c0710, fog: 0x140b16, fogD: 0.025, moon: 0xff5a3c, rune: 0xf5d08a, fire: 1.05 },
};

function buildLights() {
  /* Low sky fill and one strong key light: the shape of every surface reads
     from light and shadow instead of a flat wash of ambient light. */
  ENV.hemi = new THREE.HemisphereLight(0x8bb2e8, 0x2e1518, 0.38);
  scene.add(ENV.hemi);

  ENV.key = new THREE.DirectionalLight(0xffd7b0, 1.7);
  ENV.key.position.set(5, 16, 11);
  ENV.key.castShadow = true;
  ENV.key.shadow.mapSize.set(1024, 1024);
  ENV.key.shadow.camera.left = -14; ENV.key.shadow.camera.right = 14;
  ENV.key.shadow.camera.top = 12;   ENV.key.shadow.camera.bottom = -12;
  ENV.key.shadow.camera.near = 1;   ENV.key.shadow.camera.far = 42;
  scene.add(ENV.key);

  ENV.back = new THREE.DirectionalLight(0xff6b4d, 0.55);
  ENV.back.position.set(0, 8, -16);
  scene.add(ENV.back);

  ENV.rimB = new THREE.PointLight(0x3fa9ff, 1.25, 24);
  ENV.rimB.position.set(-7.5, 3.6, 3.5); scene.add(ENV.rimB);
  ENV.rimR = new THREE.PointLight(0xff5d4a, 1.25, 24);
  ENV.rimR.position.set( 7.5, 3.6, 3.5); scene.add(ENV.rimR);
}

function buildArena() {
  for (const b of BIOMES) {
    ENV.floorTex[b.id] = makeBiomeFloorTexture(b.id);
    const g = new THREE.Group(); g.visible = false;
    scene.add(g);
    ENV.biomeGroups[b.id] = g;
  }

  ENV.floorMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, map: ENV.floorTex.embers,
    normalMap: ENV.floorTex.embers.__nrm || null,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughness: 0.82, metalness: 0.08,
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 40), ENV.floorMat);
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
  scene.add(floor);
  ENV.floorMesh = floor;

  ENV.daisMat = new THREE.MeshStandardMaterial({
    color: 0x6b6169, map: STONE.map,
    normalMap: STONE.normal, normalScale: new THREE.Vector2(1.4, 1.4),
    roughness: 0.9, metalness: 0.05,
  });
  /* A raised stone rim around the duelling ground. Inside the rim the floor is
     the real paving; this ring is only the border, so it no longer covers the
     floor texture with a flat disc. */
  const dais = new THREE.Mesh(new THREE.RingGeometry(9.0, 11.2, 56, 1), ENV.daisMat);
  dais.rotation.x = -Math.PI / 2; dais.position.y = 0.014;
  dais.receiveShadow = true; scene.add(dais);

  ENV.runeMat = new THREE.MeshBasicMaterial({
    map: makeRuneTexture(), color: 0xf5d08a, transparent: true, opacity: 0.44,
    depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const rune = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 11.6), ENV.runeMat);
  rune.rotation.x = -Math.PI / 2; rune.position.y = 0.025; scene.add(rune);

  // 3D Anime Painted Sky Dome (custom GLSL stepped stylized gradient!)
  const skyGeo = new THREE.SphereGeometry(72, 32, 20);
  ENV.skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      uTop: { value: new THREE.Color(0x0b0614) },
      uMid: { value: new THREE.Color(0x281022) },
      uBot: { value: new THREE.Color(0x7a281e) },
      uTime: { value: 0 },
    },
    vertexShader: `varying vec3 vPos; void main(){ vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      uniform vec3 uTop, uMid, uBot; uniform float uTime; varying vec3 vPos;
      void main() {
        float h = clamp(normalize(vPos).y * 1.15 + 0.15, 0.0, 1.0);
        float b1 = smoothstep(0.06, 0.14, h);
        float b2 = smoothstep(0.32, 0.42, h);
        float b3 = smoothstep(0.62, 0.72, h);
        vec3 col = mix(uBot, uMid, b1 * 0.65 + b2 * 0.35);
        col = mix(col, uTop, b3);
        float cloud = sin(vPos.x * 0.11 + uTime * 0.08) * cos(vPos.z * 0.09 - uTime * 0.05);
        float band = smoothstep(0.38, 0.44, cloud) * smoothstep(0.05, 0.25, h) * (1.0 - smoothstep(0.45, 0.72, h));
        col += vec3(0.14, 0.09, 0.10) * band;
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  scene.add(new THREE.Mesh(skyGeo, ENV.skyMat));

  // 3D Anime Volumetric God-Ray Light Shafts
  ENV.rays = [];
  const rayGeo = new THREE.PlaneGeometry(3.4, 24);
  for (let i = 0; i < 4; i++) {
    const rm = new THREE.MeshBasicMaterial({
      color: 0xffc88a, transparent: true, opacity: 0.075,
      side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    });
    const ray = new THREE.Mesh(rayGeo, rm);
    ray.position.set(-7.5 + i * 5.0, 10.2, -16 - (i % 2) * 3);
    ray.rotation.z = -0.34;
    scene.add(ray);
    ENV.rays.push(ray);
  }

  // 3D Anime Speed-Lines Tunnel around Camera (pure WebGL, zero HTML CSS!)
  const slCount = 64, slPos = new Float32Array(slCount * 6);
  for (let i = 0; i < slCount; i++) {
    const a = (i / slCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.08;
    const r = 2.6 + Math.random() * 2.2;
    const z0 = -2.2 - Math.random() * 4.5;
    const z1 = z0 - 2.6 - Math.random() * 2.4;
    slPos[i * 6]     = Math.cos(a) * r;
    slPos[i * 6 + 1] = Math.sin(a) * r;
    slPos[i * 6 + 2] = z0;
    slPos[i * 6 + 3] = Math.cos(a) * r * 1.12;
    slPos[i * 6 + 4] = Math.sin(a) * r * 1.12;
    slPos[i * 6 + 5] = z1;
  }
  const slGeo = new THREE.BufferGeometry();
  slGeo.setAttribute('position', new THREE.BufferAttribute(slPos, 3));
  ENV.speedMat = new THREE.LineBasicMaterial({ color: 0xfff6d6, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false });
  ENV.speedLines = new THREE.LineSegments(slGeo, ENV.speedMat);
  camera.add(ENV.speedLines);
  scene.add(camera);

  // Colossal Sky Moon / Sun Orb shared backdrop
  ENV.moonMat = new THREE.MeshBasicMaterial({ color: 0xff5a3c, transparent: true, opacity: 0.9, fog: false });
  const moon = new THREE.Mesh(new THREE.CircleGeometry(9.6, 48), ENV.moonMat);
  moon.position.set(0, 12.2, -34); scene.add(moon);
  ENV.haloMat = new THREE.MeshBasicMaterial({ color: 0x992318, transparent: true, opacity: 0.24, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const halo = new THREE.Mesh(new THREE.CircleGeometry(15.2, 48), ENV.haloMat);
  halo.position.set(0, 12.2, -34.2); scene.add(halo);

  /* -------- BIOME 0: GATE OF EMBERS -------- */
  const gEmb = ENV.biomeGroups.embers;
  const curbMat = new THREE.MeshStandardMaterial({ color: 0x1b1720, roughness: 0.78, metalness: 0.15 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x1f0c0d, roughness: 0.72, metalness: 0.2 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x4a1d19, roughness: 0.55, metalness: 0.35 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x242026, roughness: 0.48, metalness: 0.78 });

  /* Everything that made the old hand-built backdrop. It is hidden once the
     loaded arena model is in place. */
  const gOld = new THREE.Group();
  gEmb.add(gOld);
  ENV.oldBackdrop = gOld;
  /* the hand-built arena markings also go: the arena model brings its own */
  gOld.add(dais);
  gOld.add(rune);
  for (const r of ENV.rays) gOld.add(r);

  const backCurb = new THREE.Mesh(new THREE.BoxGeometry(ARENA_X * 2 + 2.2, 0.26, 0.55), curbMat);
  backCurb.position.set(0, 0.13, -ARENA_Z - 1.15); gOld.add(backCurb);

  const gateZ = -11.5;
  for (const gx of [-6.8, 6.8]) {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 9.6, 12), woodMat);
    pillar.position.set(gx, 4.8, gateZ); pillar.castShadow = true; gOld.add(pillar);
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.9, 1.4), curbMat);
    base.position.set(gx, 0.45, gateZ); gOld.add(base);
  }
  const topBeam = new THREE.Mesh(new THREE.BoxGeometry(19.2, 0.75, 0.95), woodMat);
  topBeam.position.set(0, 9.5, gateZ); gOld.add(topBeam);
  const cap = new THREE.Mesh(new THREE.BoxGeometry(20.4, 0.28, 1.15), trimMat);
  cap.position.set(0, 9.95, gateZ); gOld.add(cap);
  const midBeam = new THREE.Mesh(new THREE.BoxGeometry(16.0, 0.48, 0.62), trimMat);
  midBeam.position.set(0, 7.6, gateZ); gOld.add(midBeam);
  const plaque = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.75, 0.32), new THREE.MeshStandardMaterial({ color: 0x12090c, emissive: 0x611710, emissiveIntensity: 0.6 }));
  plaque.position.set(0, 8.55, gateZ + 0.38); gOld.add(plaque);

  /* Natural rock outcrops: round, uneven boulders with a real stone surface. */
  const rockMat = new THREE.MeshStandardMaterial({
    color: 0x8d858c, map: STONE.map,
    normalMap: STONE.normal, normalScale: new THREE.Vector2(2.2, 2.2),
    roughness: 0.98, metalness: 0.02, vertexColors: true, envMapIntensity: 0.14,
  });
  /* three weathered boulder shapes, shared by every rock (same triangle budget).
     An icosphere bends into a boulder with real broken planes; a sphere stays
     a smooth ball no matter how far you push it. */
  const rockGeos = [];
  const _rv = new THREE.Vector3();
  for (let v = 0; v < 3; v++) {
    const geo = new THREE.IcosahedronGeometry(1, 2);
    const pos = geo.attributes.position;
    const cols = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      _rv.set(pos.getX(i), pos.getY(i), pos.getZ(i)).normalize();
      /* three sizes of bump: big dents, medium lumps, fine roughness */
      const n = 0.13 * Math.sin(_rv.x * 3.7 + _rv.y * 2.9 + _rv.z * 4.3 + v * 2.1)
              + 0.06 * Math.sin(_rv.x * 9.1 - _rv.y * 6.7 + _rv.z * 8.3 + v * 1.3)
              + 0.025 * Math.sin(_rv.x * 19.0 + _rv.y * 17.0 - _rv.z * 21.0 + v);
      const k = 0.9 + n;
      let py = _rv.y * k * 0.85;
      /* flat base: a boulder rests on the ground, it is not a ball */
      if (py < -0.5) py = -0.5 + (py + 0.5) * 0.3;
      pos.setXYZ(i, _rv.x * k, py, _rv.z * k);
      /* bake the shading every boulder really has: dark soil at the base,
         pale ash dust on the top faces, dark dents in the low spots */
      const up = _rv.y;
      const dirt = Math.max(0, 0.2 - up) * 0.85;
      const dust = Math.max(0, up - 0.15) * 0.38;
      const cv = clamp(0.55 + dust * 0.5 - dirt + n * 1.3, 0.14, 1.05);
      cols[i * 3]     = cv * 1.02;
      cols[i * 3 + 1] = cv * 0.99;
      cols[i * 3 + 2] = cv * 0.98;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    geo.computeVertexNormals();
    rockGeos.push(geo);
  }
  const rockSpots = [[-13.5,-8.5,6.4,2.4], [13.5,-8.5,6.2,2.2], [-15.5,-3,4.2,1.8], [15.5,-3,4.8,1.9], [-11.5,-11.5,8.4,2.9], [11.5,-11.5,8.8,3.0]];
  for (const [rx, rz, h, w] of rockSpots) {
    /* one big boulder per outcrop, three smaller ones resting against it */
    for (let k = 0; k < 4; k++) {
      const s = k === 0 ? w * (0.9 + Math.random() * 0.35) : w * (0.34 + Math.random() * 0.3);
      const rock = new THREE.Mesh(rockGeos[k % rockGeos.length], rockMat);
      const ang = Math.random() * Math.PI * 2;
      const spread = k === 0 ? 0 : s * 1.1 + w * 0.3;
      const ySquash = k === 0 ? 0.85 : 0.75;
      rock.position.set(
        rx + Math.cos(ang) * spread * (k ? 1 : 0.5),
        /* the shape runs about 0.88 of the radius, so this seats it on the ground */
        s * ySquash * 0.9 + h * 0.04,
        rz + Math.sin(ang) * spread * (k ? 1 : 0.5)
      );
      rock.rotation.set(Math.random() * 0.5, Math.random() * 3, Math.random() * 0.5);
      rock.scale.set(1, ySquash + Math.random() * 0.25, 1);
      rock.castShadow = true; rock.receiveShadow = true;
      gOld.add(rock);
    }
  }
  /* Loose stones and scree packed around each outcrop, so a boulder does not
     sit alone on a bare plane. */
  for (const [rx, rz, , w] of rockSpots) {
    for (let k = 0; k < 5; k++) {
      const s = w * (0.10 + Math.random() * 0.13);
      const rock = new THREE.Mesh(rockGeos[k % rockGeos.length], rockMat);
      const ang = Math.random() * Math.PI * 2;
      const d = w * (0.55 + Math.random() * 1.1);
      rock.position.set(rx + Math.cos(ang) * d, s * 0.5, rz + Math.sin(ang) * d);
      rock.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      rock.scale.set(1, 0.5 + Math.random() * 0.35, 1);
      rock.castShadow = true; rock.receiveShadow = true;
      gOld.add(rock);
    }
  }

  /* Distant mountain ridge so the horizon is not empty. */
  const ridgeMat = new THREE.MeshStandardMaterial({ color: 0x4a3340, roughness: 0.95, metalness: 0.05, flatShading: true, envMapIntensity: 0.2 });
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + Math.random() * 0.18;
    const r = 42 + Math.random() * 16;
    const peakH = 9 + Math.random() * 11;
    /* rough, uneven silhouette: a plain cone reads as a paper triangle */
    const geo = new THREE.ConeGeometry(8 + Math.random() * 7, peakH, 10, 4);
    const pos = geo.attributes.position;
    for (let k = 0; k < pos.count; k++) {
      const px = pos.getX(k), py = pos.getY(k), pz = pos.getZ(k);
      const j = 0.84 + 0.26 * Math.sin(px * 0.7 + pz * 0.9 + i * 1.7)
              + 0.10 * Math.sin(py * 1.6 - i * 2.3);
      pos.setXYZ(k, px * j, py, pz * j);
    }
    geo.computeVertexNormals();
    const peak = new THREE.Mesh(geo, ridgeMat);
    peak.position.set(Math.sin(a) * r, peakH / 2 - 6, Math.cos(a) * r - 10);
    peak.rotation.y = Math.random() * 3;
    gOld.add(peak);
  }
  const brazierCoords = [[-ARENA_X + 0.1, -ARENA_Z - 0.3], [ARENA_X - 0.1, -ARENA_Z - 0.3], [-ARENA_X + 0.1, ARENA_Z + 0.2], [ARENA_X - 0.1, ARENA_Z + 0.2]];
  for (let i = 0; i < brazierCoords.length; i++) {
    const [bx, bz] = brazierCoords[i];
    const g = new THREE.Group(); g.position.set(bx, 0, bz);
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.44, 1.55, 8), ironMat); ped.position.y = 0.77; g.add(ped);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.36, 0.42, 8), ironMat); bowl.position.y = 1.66; g.add(bowl);
    const coal = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.12, 8), new THREE.MeshBasicMaterial({ color: 0xff5a1f })); coal.position.y = 1.88; g.add(coal);
    const f1 = new THREE.Mesh(new THREE.ConeGeometry(0.38, 1.15, 7), new THREE.MeshBasicMaterial({ color: 0xff7b22, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })); f1.position.y = 2.38; g.add(f1);
    const f2 = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.78, 6), new THREE.MeshBasicMaterial({ color: 0xffe066, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false })); f2.position.y = 2.26; g.add(f2);
    ENV.flames.push({ f1, f2, phase: i * 1.9 });
    if (bz < 0) {
      const fl = new THREE.PointLight(0xff7d30, 1.25, 14); fl.position.set(bx, 2.75, bz);
      gEmb.add(fl); ENV.brazierLights.push({ light: fl, phase: i * 2.1 });
    }
    gEmb.add(g);
  }
  const azTex = makeBannerTexture('#112d54', '#081226', '#66d9ff');
  const crTex = makeBannerTexture('#5c1614', '#1f0708', '#ffbb5c');
  for (let i = 0; i < 4; i++) {
    const [bx, bz, tex] = [[-6.2,-5.6,azTex],[-9.8,-6.5,azTex],[6.2,-5.6,crTex],[9.8,-6.5,crTex]][i];
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 6.2, 8), ironMat); pole.position.set(bx, 3.1, bz); gOld.add(pole);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.08, 0.08), ironMat); arm.position.set(bx, 5.9, bz); gOld.add(arm);
    const pivot = new THREE.Group(); pivot.position.set(bx, 5.85, bz + 0.08);
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 3.5), new THREE.MeshStandardMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, roughness: 0.9 }));
    cloth.position.y = -1.75; pivot.add(cloth); gOld.add(pivot); ENV.banners.push({ pivot, phase: i * 1.3 });
  }

  /* -------- BIOME 1: MAGMA SANCTUM (LAVA REALM) -------- */
  const gLava = ENV.biomeGroups.lava;
  const basaltMat = new THREE.MeshStandardMaterial({ color: 0x1b1212, roughness: 0.85, metalness: 0.28 });
  const lavaMat = new THREE.MeshBasicMaterial({ color: 0xff4e12, transparent: true, opacity: 0.9 });
  // Glowing lava moat around dais
  const moat = new THREE.Mesh(new THREE.RingGeometry(9.6, 15.5, 36), lavaMat);
  moat.rotation.x = -Math.PI / 2; moat.position.y = 0.015; gLava.add(moat);
  ENV.lavaFlows.push(moat);
  // Jagged volcanic basalt spires
  for (const [vx, vz, h, r] of [[-11,-9,12,2.1],[-6,-14,15,2.8],[0,-16,11,3.2],[7,-13.5,16,2.6],[11.5,-9,13,2.2],[-14,-2,7,1.8],[14,-2,8,1.9]]) {
    const sp = new THREE.Mesh(new THREE.ConeGeometry(r, h, 6), basaltMat);
    sp.position.set(vx, h / 2 - 0.5, vz); sp.rotation.y = vx; gLava.add(sp);
  }
  // Twin vertical lava-falls in the background
  for (const fx of [-4.2, 4.2]) {
    const fall = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 16), new THREE.MeshBasicMaterial({
      color: 0xff621a, transparent: true, opacity: 0.72, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    }));
    fall.position.set(fx, 7.5, -13.2); gLava.add(fall);
    ENV.lavaFlows.push(fall);
    const glow = new THREE.PointLight(0xff4c14, 1.5, 18); glow.position.set(fx, 4, -8); gLava.add(glow);
  }
  // Glowing obsidian anvil shards flanking arena
  for (const [ax, az] of [[-9.2, -3.8], [9.2, -3.8], [-9.4, 2.2], [9.4, 2.2]]) {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 0), basaltMat);
    rock.position.set(ax, 0.7, az); rock.scale.set(1, 1.9, 1); gLava.add(rock);
    const seam = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), lavaMat);
    seam.position.set(ax, 1.85, az); gLava.add(seam);
  }

  /* -------- BIOME 2: EMERALD RUINS (ANCIENT JUNGLE) -------- */
  const gJun = ENV.biomeGroups.jungle;
  const mossStone = new THREE.MeshStandardMaterial({ color: 0x3b4d3e, roughness: 0.9, metalness: 0.08 });
  const trunkMat  = new THREE.MeshStandardMaterial({ color: 0x3a2a1d, roughness: 0.95 });
  const leafMat1  = new THREE.MeshStandardMaterial({ color: 0x1e6b34, roughness: 0.75, side: THREE.DoubleSide });
  const leafMat2  = new THREE.MeshStandardMaterial({ color: 0x359643, roughness: 0.72, side: THREE.DoubleSide });
  // Ancient stepped ziggurat temple in background
  for (let tier = 0; tier < 4; tier++) {
    const s = 14 - tier * 2.8;
    const tBox = new THREE.Mesh(new THREE.BoxGeometry(s, 1.8, 6.5 - tier * 0.8), mossStone);
    tBox.position.set(0, 0.9 + tier * 1.75, -13.5); gJun.add(tBox);
  }
  const idolGlow = new THREE.Mesh(new THREE.OctahedronGeometry(0.75, 0),
    new THREE.MeshBasicMaterial({ color: 0x7eff9a, blending: THREE.AdditiveBlending }));
  idolGlow.position.set(0, 8.6, -13.2); gJun.add(idolGlow);
  // Broken temple columns
  for (const [px, pz, h] of [[-8.6,-5.8,4.6],[-5.2,-6.5,2.9],[5.2,-6.5,3.8],[8.6,-5.8,5.1]]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.56, h, 10), mossStone);
    col.position.set(px, h / 2, pz); col.castShadow = true; gJun.add(col);
  }
  // Lush layered swaying jungle trees
  const treeCoords = [[-12,-7,1.1],[-10.5,-3,0.9],[12,-7,1.15],[10.8,-3,0.88],[-14,-11,1.3],[14,-11,1.25],[-7.5,-10,1.05],[7.5,-10,1.05]];
  for (let i = 0; i < treeCoords.length; i++) {
    const [tx, tz, sc] = treeCoords[i];
    const tr = new THREE.Group(); tr.position.set(tx, 0, tz);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22 * sc, 0.4 * sc, 5.2 * sc, 7), trunkMat);
    trunk.position.y = 2.6 * sc; tr.add(trunk);
    const crown = new THREE.Group(); crown.position.y = 5.0 * sc;
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      const frond = new THREE.Mesh(new THREE.ConeGeometry(1.3 * sc, 3.2 * sc, 5), k % 2 === 0 ? leafMat1 : leafMat2);
      frond.position.set(Math.cos(a) * 1.1 * sc, 0.2, Math.sin(a) * 1.1 * sc);
      frond.rotation.z = Math.cos(a) * 1.1; frond.rotation.x = Math.sin(a) * 1.1;
      crown.add(frond);
    }
    tr.add(crown); gJun.add(tr);
    ENV.foliage.push({ crown, phase: i * 1.4 });
  }

  /* -------- BIOME 3: FROST CITADEL (GLACIAL ICE REALM) -------- */
  const gIce = ENV.biomeGroups.ice;
  const iceMat = new THREE.MeshStandardMaterial({
    color: 0x8ce8ff, emissive: 0x164c7a, emissiveIntensity: 0.45,
    roughness: 0.18, metalness: 0.45, transparent: true, opacity: 0.86,
  });
  const snowStone = new THREE.MeshStandardMaterial({ color: 0xb9d6e8, roughness: 0.65, metalness: 0.15 });
  // Frozen citadel spires & giant ice crystals
  for (const [ix, iz, h, r] of [[-11.5,-8.5,11,1.5],[-7,-12,15,2.1],[-2.2,-14.5,13,1.8],[2.5,-14,14,1.9],[7.2,-12,16,2.2],[11.5,-8.5,10.5,1.4],[-13,-2.5,6.8,1.2],[13,-2.5,7.2,1.2]]) {
    const cr = new THREE.Mesh(new THREE.ConeGeometry(r, h, 5), iceMat);
    cr.position.set(ix, h / 2 - 0.3, iz);
    cr.rotation.z = (ix > 0 ? -1 : 1) * 0.12;
    gIce.add(cr);
  }
  // Ice archways
  for (const ax of [-8.8, 8.8]) {
    const mon = new THREE.Mesh(new THREE.BoxGeometry(1.1, 4.4, 1.1), snowStone);
    mon.position.set(ax, 2.2, -4.5); gIce.add(mon);
    const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0),
      new THREE.MeshBasicMaterial({ color: 0x99f5ff, blending: THREE.AdditiveBlending }));
    shard.position.set(ax, 5.1, -4.5); gIce.add(shard);
  }
  // Subtle Aurora Ribbon across frozen sky
  const aurora = new THREE.Mesh(new THREE.PlaneGeometry(42, 6),
    new THREE.MeshBasicMaterial({ color: 0x39ffd0, transparent: true, opacity: 0.16, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }));
  aurora.position.set(0, 14.5, -24); aurora.rotation.z = 0.08; gIce.add(aurora);

  // Shared dual-layer weather particle clouds (re-colored per biome!)
  const makeParticles = (count, spreadX, spreadY, spreadZ, color, size, opacity) => {
    const pos = new Float32Array(count * 3);
    const vel = [];
    for (let i = 0; i < count; i++) {
      pos[i * 3]     = (Math.random() - 0.5) * spreadX;
      pos[i * 3 + 1] = Math.random() * spreadY;
      pos[i * 3 + 2] = (Math.random() - 0.5) * spreadZ - 1.5;
      vel.push({ vx: 0.4 + Math.random() * 0.9, vy: 1.0 + Math.random() * 1.4, ph: Math.random() * Math.PI * 2 });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ color, size, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending });
    const pts = new THREE.Points(geo, mat); scene.add(pts);
    return { pts, geo, mat, vel, spreadX, spreadY, spreadZ, dir: -1 };
  };
  ENV.ash    = makeParticles(280, 28, 14, 18, 0xd8cfc4, 0.15, 0.46);
  ENV.embers = makeParticles(170, 24, 11, 14, 0xff8c3a, 0.19, 0.88);

  applyBiome(0, true);
}

function applyBiome(idx, silent) {
  biomeIdx = ((idx % BIOMES.length) + BIOMES.length) % BIOMES.length;
  const b = BIOMES[biomeIdx];
  for (const id in ENV.biomeGroups) ENV.biomeGroups[id].visible = (id === b.id);
  /* In the loaded arena the fight happens on the model's own rock, so the
     paving drops away below it and only shows around the island. */
  if (ENV.floorMesh) {
    ENV.floorMesh.position.y = (b.id === 'embers') ? -2.5 : 0;
    ENV.floorMesh.visible = (b.id !== 'embers');   /* on the island the rock is the ground */
  }
  ENV.floorMat.map = ENV.floorTex[b.id];
  ENV.floorMat.normalMap = ENV.floorTex[b.id].__nrm || null;
  ENV.floorMat.roughness = b.rough;
  ENV.floorMat.metalness = b.metal;
  ENV.floorMat.needsUpdate = true;
  ENV.hemi.color.setHex(b.hemiTop);
  ENV.hemi.groundColor.setHex(b.hemiBot);
  ENV.key.color.setHex(b.keyCol);
  ENV.back.color.setHex(b.backCol);
  ENV.haloMat.color.setHex(b.halo);
  ENV.ash.mat.color.setHex(b.part1); ENV.ash.dir = b.part1Dir;
  ENV.embers.mat.color.setHex(b.part2); ENV.embers.dir = b.part2Dir;
  if (ENV.skyMat) {
    if (b.id === 'lava') {
      ENV.skyMat.uniforms.uTop.value.setHex(0x1e0404);
      ENV.skyMat.uniforms.uMid.value.setHex(0x5c1106);
      ENV.skyMat.uniforms.uBot.value.setHex(0xd44512);
    } else if (b.id === 'jungle') {
      ENV.skyMat.uniforms.uTop.value.setHex(0x0c2e24);
      ENV.skyMat.uniforms.uMid.value.setHex(0x1d5438);
      ENV.skyMat.uniforms.uBot.value.setHex(0x6fb86b);
    } else if (b.id === 'ice') {
      ENV.skyMat.uniforms.uTop.value.setHex(0x081633);
      ENV.skyMat.uniforms.uMid.value.setHex(0x184370);
      ENV.skyMat.uniforms.uBot.value.setHex(0x6cc4ff);
    } else {
      ENV.skyMat.uniforms.uTop.value.setHex(0x0a0514);
      ENV.skyMat.uniforms.uMid.value.setHex(0x2c0e1e);
      ENV.skyMat.uniforms.uBot.value.setHex(0x8c2a1e);
    }
  }
  if (ENV.rays) {
    const rayCol = b.id === 'lava' ? 0xff7b22 : b.id === 'jungle' ? 0xc8ffa0 : b.id === 'ice' ? 0x99e8ff : 0xffaa7a;
    for (const r of ENV.rays) r.material.color.setHex(rayCol);
  }
  ENV.moodTarget = { bg: b.bg, fog: b.fog, fogD: b.fogD, moon: b.moon, rune: b.rune, fire: b.fire };

  const tag = document.getElementById('biome-tag');
  if (tag) tag.textContent = b.name;
  if (!silent) {
    screenFlash(0.28, '#ffffff');
    showStamp(b.id === 'lava' ? '熔岩' : b.id === 'jungle' ? '密林' : b.id === 'ice' ? '氷獄' : '灰燼', b.name, 'gold', 1.1);
  }
}

function setMood(kind) {
  const b = BIOMES[biomeIdx];
  if (kind === 'final') {
    ENV.moodTarget = { bg: b.bg, fog: b.fog, fogD: b.fogD, moon: 0xff3020, rune: 0xffa630, fire: b.fire * 1.38 };
  } else if (kind === 'super') {
    ENV.moodTarget = { bg: 0x05030b, fog: 0x0a0414, fogD: 0.036, moon: 0xffc864, rune: 0xffffff, fire: 1.85 };
  } else if (kind === 'victory') {
    ENV.moodTarget = { bg: b.bg, fog: b.fog, fogD: 0.022, moon: 0xffdf99, rune: 0xf5d08a, fire: b.fire * 0.9 };
  } else {
    ENV.moodTarget = { bg: b.bg, fog: b.fog, fogD: b.fogD, moon: b.moon, rune: b.rune, fire: b.fire };
  }
}

const _tmpCol = new THREE.Color();
function updateEnv(dt, t) {
  const mt = ENV.moodTarget;
  const k = Math.min(1, dt * 2.8);
  scene.background.lerp(_tmpCol.setHex(mt.bg), k);
  scene.fog.color.lerp(_tmpCol.setHex(mt.fog), k);
  scene.fog.density += (mt.fogD - scene.fog.density) * k;
  ENV.moonMat.color.lerp(_tmpCol.setHex(mt.moon), k);
  ENV.runeMat.color.lerp(_tmpCol.setHex(mt.rune), k);
  ENV.runeMat.opacity = 0.20 + Math.sin(t * 2.4) * 0.06;
  if (ENV.skyMat) ENV.skyMat.uniforms.uTime.value = t;
  if (ENV.speedLines && ENV.speedMat) {
    ENV.speedLines.rotation.z += dt * 4.5;
    ENV.speedLines.position.z = Math.sin(t * 40) * 0.25;
    const targetOp = speedT > 0 ? 0.85 : 0.0;
    ENV.speedMat.opacity += (targetOp - ENV.speedMat.opacity) * Math.min(1, dt * 16);
  }

  for (const f of ENV.flames) {
    const wob = Math.sin(t * 14 + f.phase) * 0.14 + Math.cos(t * 23 + f.phase) * 0.08;
    f.f1.scale.set(1 + wob * 0.6, mt.fire * (1 + wob), 1 + wob * 0.6);
    f.f2.scale.set(1 - wob * 0.4, mt.fire * (1 + wob * 1.1), 1 - wob * 0.4);
  }
  for (const bl of ENV.brazierLights) {
    bl.light.intensity = (1.15 + Math.sin(t * 13 + bl.phase) * 0.25) * mt.fire;
  }
  for (const b of ENV.banners) {
    b.pivot.rotation.x = 0.10 + Math.sin(t * 2.0 + b.phase) * 0.09 + Math.cos(t * 3.7 + b.phase) * 0.04;
  }
  for (const fl of ENV.foliage) {
    fl.crown.rotation.z = Math.sin(t * 1.6 + fl.phase) * 0.06;
    fl.crown.rotation.x = Math.cos(t * 1.2 + fl.phase) * 0.04;
  }
  for (const lf of ENV.lavaFlows) {
    if (lf.material) lf.material.opacity = 0.68 + Math.sin(t * 4.5) * 0.16;
  }

  const stepCloud = (cloud) => {
    const attr = cloud.geo.attributes.position;
    const arr = attr.array;
    for (let i = 0; i < cloud.vel.length; i++) {
      const v = cloud.vel[i], idx = i * 3;
      arr[idx]     += (v.vx + Math.sin(t * 1.5 + v.ph) * 0.35) * dt;
      arr[idx + 1] += v.vy * cloud.dir * dt;
      if (arr[idx] > cloud.spreadX * 0.5) arr[idx] = -cloud.spreadX * 0.5;
      if (cloud.dir > 0 && arr[idx + 1] > cloud.spreadY) { arr[idx + 1] = 0.1; arr[idx] = (Math.random() - 0.5) * cloud.spreadX; }
      if (cloud.dir < 0 && arr[idx + 1] < 0) { arr[idx + 1] = cloud.spreadY; arr[idx] = (Math.random() - 0.5) * cloud.spreadX; }
    }
    attr.needsUpdate = true;
  };
  stepCloud(ENV.ash); stepCloud(ENV.embers);
}

buildLights();
buildArena();

function toggleFullscreen() {
  /* In the desktop shell the window itself goes full screen (F11 path). */
  const wv = window.chrome && window.chrome.webview;
  if (wv && wv.postMessage) { wv.postMessage('fullscreen'); return; }
  try {
    const el = document.documentElement;
    if (document.fullscreenElement || document.webkitFullscreenElement) {
      const exit = document.exitFullscreen || document.webkitExitFullscreen;
      if (exit) exit.call(document);
    } else {
      /* a phone needs a real tap on a button; the MENU button is that tap */
      const req = el.requestFullscreen || el.webkitRequestFullscreen;
      const p = req && req.call(el);
      if (p && p.catch) p.catch(() => {});
    }
  } catch (e) { /* the browser may not allow full screen */ }
}

function onResize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
addEventListener('resize', onResize);
onResize();

/* ---- Adaptive quality ----------------------------------------------------
   Measure the real frame time and step the render resolution down (then the
   shadow map) only when the machine cannot hold the frame rate. Nothing is
   changed on the system; this only touches this page's own renderer. */
const QUALITY = { dpr: CAPS.dprMax, shadow: 1024, frameMs: 16.7, slowT: 0, fastT: 0 };

function applyPixelRatio(d) {
  QUALITY.dpr = Math.max(0.6, Math.min(CAPS.dprMax, d));
  renderer.setPixelRatio(QUALITY.dpr);
  renderer.setSize(window.innerWidth, window.innerHeight, false);
}

function applyShadowSize(size) {
  if (QUALITY.shadow === size || !ENV.key) return;
  QUALITY.shadow = size;
  const sh = ENV.key.shadow;
  if (sh.map) { sh.map.dispose(); sh.map = null; }
  sh.mapSize.set(size, size);
}

function tickQuality(rawDt) {
  QUALITY.frameMs += (rawDt * 1000 - QUALITY.frameMs) * 0.06;
  const fps = 1000 / Math.max(1, QUALITY.frameMs);
  if (fps < 54) { QUALITY.slowT += rawDt; QUALITY.fastT = 0; }
  else if (fps > 58) { QUALITY.fastT += rawDt; QUALITY.slowT = 0; }
  if (QUALITY.slowT > 0.8) {
    QUALITY.slowT = 0;
    if (QUALITY.dpr > CAPS.dprMax * 0.7 + 0.02) applyPixelRatio(QUALITY.dpr * 0.82);
    else if (QUALITY.shadow > 512) applyShadowSize(512);
  } else if (QUALITY.fastT > 6) {
    QUALITY.fastT = 0;
    if (QUALITY.shadow < 1024) applyShadowSize(1024);
    else if (QUALITY.dpr < CAPS.dprMax - 0.02) applyPixelRatio(QUALITY.dpr + 0.12);
  }
}

/* ============================ 6. FX ============================ */
const parts = [], rings = [], arcs = [], ghosts = [], glows = [];
/* sparks are streaks (thin additive quads), not cubes, and they are pooled so
   a busy exchange never allocates or disposes a material mid-fight */
const partGeo = new THREE.PlaneGeometry(0.22, 0.038);
const ringGeo = new THREE.RingGeometry(0.45, 0.65, 32);
const ghostGeo = new THREE.CylinderGeometry(0.32, 0.38, 1.9, 8);
const partPool = [], glowPool = [];
const _sparkDir = new THREE.Vector3();
const _sparkAxis = new THREE.Vector3(1, 0, 0);
let shake = 0, elapsed = 0, timeScale = 1, flashAlpha = 0, flashColor = '#fff';
let shakePhase = 0, expoBoost = 0;
let frameDt = 1 / 60;

/* soft round glow used by every impact flash */
const GLOW_TEX = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0.0, 'rgba(255,255,255,1)');
  g.addColorStop(0.32, 'rgba(255,255,255,0.55)');
  g.addColorStop(0.68, 'rgba(255,255,255,0.14)');
  g.addColorStop(1.0, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
})();

function spawnGlow(x, y, z, color, size, dur) {
  let g = glowPool.pop();
  if (!g) {
    const mat = new THREE.SpriteMaterial({
      map: GLOW_TEX, transparent: true, depthWrite: false, opacity: 1,
      blending: THREE.AdditiveBlending,
    });
    g = { m: new THREE.Sprite(mat), t: 0, dur: 0.3, base: 1, grow: 2.4 };
    scene.add(g.m);
  }
  g.m.visible = true;
  g.m.material.color.setHex(color);
  g.m.material.opacity = 0.92;
  g.m.position.set(x, y, z);
  g.base = size || 1.2;
  g.grow = 2.2 + Math.random() * 0.8;
  g.m.scale.setScalar(g.base);
  g.t = 0;
  g.dur = dur || 0.26;
  glows.push(g);
}

const elFlash = document.getElementById('flash');
const elStamp = document.getElementById('action-stamp');
const elCutin = document.getElementById('cutin');
const elBlood = document.getElementById('blood-rim');
let stampT = 0, cutinT = 0, speedT = 0, impactT = 0;

function showSpeedlines(dur, crimson) {
  speedT = Math.max(speedT, dur || 0.42);
  if (ENV.speedMat) ENV.speedMat.color.setHex(crimson ? 0xff7040 : 0xeaf8ff);
}
function triggerImpactFrame(dur) {
  impactT = Math.max(impactT, dur || 0.10);
  screenFlash(0.88, '#fff7e0');
}
function showVersus() {
  showSpeedlines(1.8, false);
}

function screenFlash(alpha, color) {
  flashAlpha = Math.max(flashAlpha, alpha);
  flashColor = color || '#ffffff';
  elFlash.style.background = flashColor;
  /* brief exposure pop: the whole frame brightens for the impact beat */
  expoBoost = Math.max(expoBoost, alpha * 0.26);
}
function showStamp(kanji, eng, style, dur) {
  elStamp.className = 'on ' + (style || '');
  elStamp.children[0].textContent = kanji;
  elStamp.children[1].textContent = eng;
  stampT = dur || 0.72;
}
function showCutin(who, move, pid, dur) {
  elCutin.className = 'on ' + (pid === 0 ? 'p1' : 'p2');
  document.getElementById('ci-who').textContent = who;
  document.getElementById('ci-move').textContent = move;
  cutinT = dur || 0.65;
  document.body.classList.add('cutin');
}

function spawnBurst(x, y, z, color, n, spd, size) {
  for (let i = 0; i < n; i++) {
    let p = partPool.pop();
    if (!p) {
      const mat = new THREE.MeshBasicMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      });
      p = { m: new THREE.Mesh(partGeo, mat), sc: 1, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.6 };
      scene.add(p.m);
    }
    const sc = (size || 1) * (0.7 + Math.random() * 0.7);
    p.sc = sc;
    p.m.visible = true;
    p.m.material.color.setHex(color);
    p.m.material.opacity = 1;
    p.m.position.set(x, y, z);
    p.m.scale.set(sc, sc, 1);
    p.vx = (Math.random() * 2 - 1) * spd;
    p.vy = (Math.random() * 1.15 - 0.1) * spd;
    p.vz = (Math.random() * 2 - 1) * spd;
    p.life = 0.28 + Math.random() * 0.34;
    p.maxLife = 0.6;
    parts.push(p);
  }
  /* one soft light pop per burst: this is what makes hits read on screen */
  spawnGlow(x, y, z, color, (size || 1) * (0.8 + n * 0.045), 0.2 + n * 0.006);
}

function spawnRing(x, y, z, color, maxScale, dur, vertical) {
  const mat = new THREE.MeshBasicMaterial({
    color, side: THREE.DoubleSide, transparent: true, opacity: 0.95,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const m = new THREE.Mesh(ringGeo, mat);
  m.position.set(x, y, z);
  if (!vertical) m.rotation.x = -Math.PI / 2;
  scene.add(m);
  rings.push({ m, t: 0, dur: dur || 0.34, maxScale: maxScale || 4.2 });
}

function spawnArc(x, y, z, facing, color, kind) {
  const thetaLen = kind === 'ring' ? Math.PI * 1.9 : (kind === 'wide' || kind === 'super' ? Math.PI * 1.15 : Math.PI * 0.72);
  const geo = new THREE.RingGeometry(kind === 'super' ? 1.15 : 0.85, kind === 'super' ? 2.1 : 1.38, 18, 1, -thetaLen / 2, thetaLen);
  const mat = new THREE.MeshBasicMaterial({
    color, side: THREE.DoubleSide, transparent: true, opacity: 0.88,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x + facing * 0.65, y + (kind === 'low' ? 0.38 : kind === 'up' ? 1.45 : 1.3), z);
  if (kind === 'ring' || kind === 'low') { m.rotation.x = Math.PI / 2; }
  else if (kind === 'up') { m.rotation.z = facing > 0 ? 0.9 : -0.9; m.rotation.y = facing > 0 ? 0 : Math.PI; }
  else if (kind === 'down') { m.rotation.z = facing > 0 ? -0.9 : 0.9; m.rotation.y = facing > 0 ? 0 : Math.PI; }
  else { m.rotation.y = facing > 0 ? 0 : Math.PI; }
  scene.add(m);
  arcs.push({ m, t: 0, dur: kind === 'super' ? 0.36 : 0.16, facing, kind });
}

function spawnGhost(fighter, color) {
  const mat = new THREE.MeshBasicMaterial({
    color, transparent: true, opacity: 0.32,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const m = new THREE.Mesh(ghostGeo, mat);
  m.position.set(fighter.x, fighter.y + 1.0, fighter.z);
  scene.add(m);
  ghosts.push({ m, t: 0, dur: 0.24 });
}

function updateFX(dt) {
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i]; p.life -= dt;
    if (p.life <= 0) { p.m.visible = false; partPool.push(p); parts.splice(i, 1); continue; }
    p.vy -= 17 * dt;
    p.vx *= (1 - 1.1 * dt); p.vz *= (1 - 1.1 * dt);
    p.m.position.x += p.vx * dt;
    p.m.position.y += p.vy * dt;
    p.m.position.z += p.vz * dt;
    if (p.m.position.y < 0.06) { p.m.position.y = 0.06; p.vy *= -0.42; p.vx *= 0.85; }
    /* stretch the streak along its own velocity */
    const sp = Math.hypot(p.vx, p.vy, p.vz);
    if (sp > 0.05) {
      _sparkDir.set(p.vx, p.vy, p.vz).normalize();
      p.m.quaternion.setFromUnitVectors(_sparkAxis, _sparkDir);
    }
    p.m.scale.set(p.sc * (0.9 + sp * 0.16), p.sc * 0.95, 1);
    p.m.material.opacity = Math.min(1, p.life * 3.6);
  }
  for (let i = glows.length - 1; i >= 0; i--) {
    const g = glows[i]; g.t += dt;
    const k = g.t / g.dur;
    if (k >= 1) { g.m.visible = false; glowPool.push(g); glows.splice(i, 1); continue; }
    const ease = 1 - Math.pow(1 - k, 2.2);
    g.m.scale.setScalar(g.base * (0.75 + ease * g.grow));
    g.m.material.opacity = 0.92 * Math.pow(1 - k, 1.6);
  }
  for (let i = rings.length - 1; i >= 0; i--) {
    const r = rings[i]; r.t += dt;
    const k = r.t / r.dur;
    if (k >= 1) { scene.remove(r.m); r.m.material.dispose(); rings.splice(i, 1); continue; }
    const ease = 1 - Math.pow(1 - k, 3);
    r.m.scale.setScalar(0.35 + ease * r.maxScale);
    r.m.material.opacity = (1 - k) * 0.9;
  }
  for (let i = arcs.length - 1; i >= 0; i--) {
    const a = arcs[i]; a.t += dt;
    const k = a.t / a.dur;
    if (k >= 1) { scene.remove(a.m); a.m.geometry.dispose(); a.m.material.dispose(); arcs.splice(i, 1); continue; }
    a.m.scale.setScalar(0.9 + k * 0.55);
    if (a.kind === 'ring') a.m.rotation.z += dt * 16;
    a.m.material.opacity = (1 - k) * 0.88;
  }
  for (let i = ghosts.length - 1; i >= 0; i--) {
    const g = ghosts[i]; g.t += dt;
    const k = g.t / g.dur;
    if (k >= 1) { scene.remove(g.m); g.m.material.dispose(); ghosts.splice(i, 1); continue; }
    g.m.material.opacity = (1 - k) * 0.30;
    g.m.scale.set(1 + k * 0.25, 1, 1 + k * 0.25);
  }

  if (flashAlpha > 0) {
    flashAlpha = Math.max(0, flashAlpha - dt * 3.4);
    elFlash.style.opacity = flashAlpha.toFixed(3);
  }
  if (stampT > 0) {
    stampT -= dt;
    if (stampT <= 0) elStamp.classList.remove('on');
  }
  if (cutinT > 0) {
    cutinT -= dt;
    if (cutinT <= 0) {
      elCutin.classList.remove('on');
      document.body.classList.remove('cutin');
    }
  }
  if (speedT > 0) speedT = Math.max(0, speedT - dt);
  if (impactT > 0) impactT = Math.max(0, impactT - dt);
}

function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
function lerp(a, b, t) { return a + (b - a) * t; }

/* ============================ 7. RIG ============================ */
function buildMecha(pal) {
  const mats = [];
  const M = (c, o) => {
    const m = new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.52, metalness: 0.42 }, o || {}));
    m.userData.baseEmissive = m.emissive.getHex();
    m.userData.baseEmissiveIntensity = m.emissiveIntensity;
    mats.push(m); return m;
  };
  const EM = (c, e, i) => M(c, { emissive: e, emissiveIntensity: i === undefined ? 1 : i });
  const root = new THREE.Group();
  const tilt = new THREE.Group(); root.add(tilt);
  const body = new THREE.Group(); tilt.add(body);
  const box = (w, h, d, material) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    m.castShadow = true; m.receiveShadow = true; return m;
  };
  const hips = box(0.82, 0.42, 0.55, M(pal.dark)); hips.position.y = 1.16; body.add(hips);
  const torso = box(0.92, 0.96, 0.62, M(pal.main)); torso.position.y = 1.74; body.add(torso);
  const chest = box(0.82, 0.5, 0.14, M(pal.light)); chest.position.set(0, 1.94, 0.33); body.add(chest);
  const core = box(0.26, 0.26, 0.1, EM(pal.accent, pal.accent, 1.3)); core.position.set(0, 1.72, 0.62); body.add(core);
  const head = box(0.54, 0.46, 0.54, M(pal.main)); head.position.y = 2.44; body.add(head);
  const visor = box(0.46, 0.11, 0.12, EM(pal.eye, pal.eye, 1.8)); visor.position.set(0, 2.47, 0.29); body.add(visor);
  const makeArm = (side) => {
    const shoulder = new THREE.Group(); shoulder.position.set(side * 0.64, 2.02, 0);
    const upper = box(0.24, 0.54, 0.26, M(pal.main)); upper.position.y = -0.3; shoulder.add(upper);
    const elbow = new THREE.Group(); elbow.position.y = -0.58; shoulder.add(elbow);
    const fore = box(0.22, 0.46, 0.24, M(pal.dark)); fore.position.y = -0.24; elbow.add(fore);
    const fist = box(0.32, 0.32, 0.32, M(pal.metal)); fist.position.y = -0.56; elbow.add(fist);
    body.add(shoulder); return { shoulder, elbow };
  };
  const makeLeg = (side) => {
    const hip = new THREE.Group(); hip.position.set(side * 0.24, 1.1, 0);
    const upper = box(0.32, 0.56, 0.34, M(pal.main)); upper.position.y = -0.3; hip.add(upper);
    const knee = new THREE.Group(); knee.position.y = -0.6; hip.add(knee);
    const shin = box(0.3, 0.5, 0.32, M(pal.dark)); shin.position.y = -0.26; knee.add(shin);
    const foot = box(0.36, 0.2, 0.6, M(pal.metal)); foot.position.set(0, -0.56, 0.12); knee.add(foot);
    body.add(hip); return { hip, knee };
  };
  return { root, tilt, body, mats, armL: makeArm(-1), armR: makeArm(1), legL: makeLeg(-1), legR: makeLeg(1) };
}

const MODEL = { scene: null, height: 2.383, ready: false, error: '' };
/* Second character design ("Center Block.fbx" -> fighter2.model.js) */
const MODEL2 = { scene: null, height: 2.383, ready: false, error: '' };
function b64ToBuffer(b64) {
  const bin = atob(b64); const n = bin.length; const bytes = new Uint8Array(n);
  for (let i = 0; i < n; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}
/* 3-Step Anime Cel-Shading Gradient Map */
function makeToonRamp() {
  const data = new Uint8Array([
    82,  82,  82, 255,
   175, 175, 175, 255,
   255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}
const TOON_RAMP = makeToonRamp();

/* Normalize Mixamo bone names (GLTFLoader strips ':' -> mixamorigLeftArm!) */
function normBone(name) { return String(name || '').replace(/[:\s]/g, '').toLowerCase(); }

function buildBoneRig(root) {
  const bones = [];
  root.traverse((o) => { if (o.isBone) bones.push(o); });
  const rest = {}, restWorld = {}, restDir = {}, restPos = {}, byKey = {}, firstChild = {};
  const UP = new THREE.Vector3(0, 1, 0), idq = new THREE.Quaternion();
  for (const b of bones) {
    const key = normBone(b.name);
    const pk = (b.parent && b.parent.isBone) ? normBone(b.parent.name) : null;
    const q = b.quaternion.clone();
    rest[key] = { q, p: pk, bone: b };
    restPos[key] = b.position.clone();
    const pw = pk ? restWorld[pk] : idq;
    restWorld[key] = pw.clone().multiply(q);
    byKey[key] = b;
    if (pk && !firstChild[pk]) firstChild[pk] = key;
  }
  /* A bone's own axis does not always run along the limb (rigs differ), so the
     aim direction is taken from bone -> first child bone, in rest world space. */
  const wp = {}, inv = new THREE.Quaternion();
  for (const b of bones) {
    const key = normBone(b.name);
    const pk = rest[key].p;
    wp[key] = pk
      ? wp[pk].clone().add(restPos[key].clone().applyQuaternion(restWorld[pk]))
      : restPos[key].clone();
  }
  for (const b of bones) {
    const key = normBone(b.name);
    const ck = firstChild[key];
    let dir = null;
    if (ck && wp[ck]) {
      dir = wp[ck].clone().sub(wp[key]);
      if (dir.lengthSq() > 1e-8) dir.normalize(); else dir = null;
    }
    restDir[key] = dir ? dir : UP.clone().applyQuaternion(restWorld[key]);
    if (dir) {
      const local = dir.clone().applyQuaternion(inv.copy(restWorld[key]).invert());
      const ax = Math.abs(local.x), ay = Math.abs(local.y), az = Math.abs(local.z);
      rest[key].axis = new THREE.Vector3(
        ax >= ay && ax >= az ? Math.sign(local.x) : 0,
        ay > ax && ay >= az ? Math.sign(local.y) : 0,
        az > ax && az > ay ? Math.sign(local.z) : 0
      );
    }
  }
  return { bones, rest, restWorld, restDir, restPos, byKey };
}
const IDENT_Q = new THREE.Quaternion(), _aimQ = new THREE.Quaternion(), _locQ = new THREE.Quaternion();
const _Y_AXIS = new THREE.Vector3(0, 1, 0), _X_AXIS = new THREE.Vector3(1, 0, 0);
function applyAims(rig, aims, smoothK, hipsPosOff, hipsYaw, jawOpen, dt) {
  /* Smoothing is frame-rate independent: the same softness at 30 or 144 fps. */
  /* Realistic motion reads softer than the old snappy cel poses, so every
     transition is eased a little more. */
  const base = clamp((smoothK === undefined ? 0.36 : smoothK) * 0.84, 0.03, 1.0);
  const k = dt ? 1 - Math.pow(1 - base, Math.min(dt, 0.1) * 60) : base;
  const worldQ = {};
  for (const b of rig.bones) {
    const key = normBone(b.name);
    const r = rig.rest[key];
    const parentWorld = r.p ? worldQ[r.p] : IDENT_Q;
    let desiredWorld;
    const dir = aims[key];
    if (key === 'mixamorighips') {
      const yawQ = new THREE.Quaternion().setFromAxisAngle(_Y_AXIS, hipsYaw || 0);
      if (dir) {
        _aimQ.setFromUnitVectors(rig.restDir[key], dir);
        desiredWorld = yawQ.multiply(_aimQ).multiply(rig.restWorld[key]);
      } else {
        desiredWorld = yawQ.multiply(rig.restWorld[key]);
      }
      if (hipsPosOff) {
        const rp = rig.restPos[key];
        b.position.lerp(new THREE.Vector3(rp.x + hipsPosOff.x, rp.y + hipsPosOff.y, rp.z + hipsPosOff.z), k);
      }
    } else if (key === 'mixamorigjaw' && jawOpen) {
      const jawQ = new THREE.Quaternion().setFromAxisAngle(_X_AXIS, jawOpen);
      desiredWorld = parentWorld.clone().multiply(r.q).multiply(jawQ);
    } else if (dir) {
      _aimQ.setFromUnitVectors(rig.restDir[key], dir);
      desiredWorld = _aimQ.clone().multiply(rig.restWorld[key]);
    } else {
      desiredWorld = parentWorld.clone().multiply(r.q);
    }
    _locQ.copy(parentWorld).invert().multiply(desiredWorld);
    b.quaternion.slerp(_locQ, k);
    worldQ[key] = parentWorld.clone().multiply(b.quaternion);
  }
}
function loadGltf(b64, target) {
  return new Promise((resolve) => {
    try {
      if (!b64) { target.error = 'asset missing'; resolve(); return; }
      if (!THREE.GLTFLoader) { target.error = 'GLTFLoader missing'; resolve(); return; }
      new THREE.GLTFLoader().parse(b64ToBuffer(b64), '', (gltf) => {
        try {
          const box = new THREE.Box3().setFromObject(gltf.scene);
          const h = box.max.y - box.min.y;
          target.scene = gltf.scene;
          /* Some FBX-derived models are in centimetres, so allow big heights too. */
          target.height = (h > 0.05 && h < 500) ? h : 2.383;
          target.ready = true;
        } catch (e) { target.error = 'prepare ' + e; }
        resolve();
      }, (e) => { target.error = 'parse ' + (e && e.message ? e.message : e); resolve(); });
    } catch (e) { target.error = 'load ' + e; resolve(); }
  });
}

function loadFighterModel(onReady) {
  Promise.all([
    loadGltf(window.__FIGHTER_GLB, MODEL),
    loadGltf(window.__FIGHTER2_GLB, MODEL2),
  ]).then(() => {
    const ok = MODEL.ready;
    window.__selftest.model = ok ? 'ok' : ('fail: ' + (MODEL.error || 'asset missing'));
    window.__selftest.model2 = MODEL2.ready ? 'ok' : ('fail: ' + (MODEL2.error || 'asset missing'));
    if (!ok) window.__selftest.error = 'model ' + (MODEL.error || 'asset missing');
    onReady();
  });
}

/* ---- Background arena: Krossroads (mortal_kombat.glb) --------------------
   One mesh with 2,883 triangles and the colour map inside the file. It is
   scaled to the width of our courtyard and pushed back, so its front edge
   stops a little behind the fight area. */
const ARENA_BG = { ready: false, error: '', root: null };
function loadArenaBackground() {
  const b64 = window.__ARENA_GLB;
  if (!b64) { ARENA_BG.error = 'asset missing'; return; }
  try {
    new THREE.GLTFLoader().parse(b64ToBuffer(b64), '', (g) => {
      try {
        const root = g.scene;
        /* The model is one low-poly island. Its flat top is the duelling ground:
           measured height 4.5, x -11.53..11.88, z -11.79..-1.04. Scale it so
           that top becomes the arena floor at y = 0, centred on the origin. */
        const S = 0.78;
        const TOP_Y = 4.5, CX = 0.18, CZ = -6.41;
        root.scale.setScalar(S);
        root.position.set(-CX * S, -TOP_Y * S, -CZ * S);
        root.traverse((o) => {
          if (!o.isMesh) return;
          o.castShadow = false; o.receiveShadow = true;
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of mats) {
            if (!m) continue;
            m.roughness = 0.92; m.metalness = 0.05;
            m.envMapIntensity = 0.45;
            m.side = THREE.DoubleSide;
            if (m.map) {
              m.map.anisotropy = 4;
              m.emissive = new THREE.Color(0xffffff);
              m.emissiveMap = m.map;
              m.emissiveIntensity = 0.55;   /* the lava seams read in the dark */
            }
          }
        });
        ENV.biomeGroups.embers.add(root);
        if (ENV.oldBackdrop) ENV.oldBackdrop.visible = false;

        /* A warm fill from the camera side lifts the island rock, so the ground
           is not a black strip under the fighters. No shadows on this one, so
           it costs no extra shadow map. */
        const fill = new THREE.DirectionalLight(0xffd9b8, 1.8);
        fill.position.set(2.5, 7.5, 9.5);
        ENV.biomeGroups.embers.add(fill);
        ENV.arenaFill = fill;

        /* A warm lamp over the middle of the ring. It lights the rock under the
           fighters, so they are not standing in a dark hole. */
        const lamp = new THREE.PointLight(0xffe0c0, 2.4, 16);
        lamp.position.set(0, 4.2, 1.0);
        ENV.biomeGroups.embers.add(lamp);
        ENV.arenaLamp = lamp;

        /* A soft pool of light on the fighting ground. It marks the arena and
           gives the rock a lit centre without hard edges. */
        ENV.arenaPool = new THREE.Mesh(
          new THREE.PlaneGeometry(20, 14),
          new THREE.MeshBasicMaterial({
            map: GLOW_TEX, color: 0xffb27a, transparent: true, opacity: 0.35,
            blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
          })
        );
        ENV.arenaPool.rotation.x = -Math.PI / 2;
        ENV.arenaPool.position.y = 0.03;
        ENV.arenaPool.renderOrder = 2;
        ENV.biomeGroups.embers.add(ENV.arenaPool);

        ARENA_BG.root = root;
        ARENA_BG.ready = true;
        window.__selftest.arena = 'ok';
        if (ARENA_BG.onReady) ARENA_BG.onReady();
      } catch (e) { ARENA_BG.error = 'build ' + e; window.__selftest.arena = 'fail: ' + ARENA_BG.error; }
    }, (e) => { ARENA_BG.error = 'parse ' + (e && e.message ? e.message : e); window.__selftest.arena = 'fail: ' + ARENA_BG.error; });
  } catch (e) { ARENA_BG.error = 'load ' + e; window.__selftest.arena = 'fail: ' + ARENA_BG.error; }
}

/* ============================ 8. FIGHTER ============================ */
class Fighter {
  constructor(def, spawnX) {
    this.def = def;
    this.id = def.id;
    this.code = def.code;
    this.name = def.name;
    this.title = def.title;
    this.pal = def.pal;
    this.bones = null;
    this.rig = buildMecha(this.pal);
    this.group = this.rig.root;
    scene.add(this.group);

    // Ground contact shadow & active aura ring
    this.shadowDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.76, 20),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.45, depthWrite: false })
    );
    this.shadowDisc.rotation.x = -Math.PI / 2;
    this.shadowDisc.position.y = 0.03;
    scene.add(this.shadowDisc);

    this.auraRing = new THREE.Mesh(
      new THREE.RingGeometry(0.66, 0.95, 28),
      new THREE.MeshBasicMaterial({
        color: this.pal.aura, side: THREE.DoubleSide, transparent: true, opacity: 0.0,
        blending: THREE.AdditiveBlending, depthWrite: false,
      })
    );
    this.auraRing.rotation.x = -Math.PI / 2;
    this.auraRing.position.y = 0.04;
    scene.add(this.auraRing);

    // 3D Anime Flame Aura Cone attached directly to fighter!
    this.auraFlame = new THREE.Group();
    this.auraOuter = new THREE.Mesh(
      new THREE.ConeGeometry(1.05, 3.1, 8, 1, true),
      new THREE.MeshBasicMaterial({
        color: this.pal.aura, transparent: true, opacity: 0.0,
        side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false,
      })
    );
    this.auraOuter.position.y = 1.45; this.auraFlame.add(this.auraOuter);
    this.auraInner = new THREE.Mesh(
      new THREE.ConeGeometry(0.68, 2.35, 7, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xffffff, transparent: true, opacity: 0.0,
        side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false,
      })
    );
    this.auraInner.position.y = 1.15; this.auraFlame.add(this.auraInner);
    scene.add(this.auraFlame);

    this.spawnX = spawnX;
    this.runDir = 0;
    this.bobPhase = this.id * 1.9;
    this.cinePose = null;
    this.flexT = 0; this.flexKind = '';
    this.reset();
  }

  attachModel() {
    /* P2 uses the second character design when it loaded, else the shared one. */
    const src = (this.id === 1 && MODEL2.ready) ? MODEL2 : MODEL;
    if (!src.scene) return;
    const root = new THREE.Group();
    const tilt = new THREE.Group();
    const body = new THREE.Group();
    root.add(tilt); tilt.add(body);

    const model = THREE.SkeletonUtils.clone(src.scene);
    model.scale.setScalar(BODY_H / src.height);
    const mats = [];
    const outlinesToAdd = [];
    model.traverse((o) => {
      if (!o.isMesh) return;
      o.frustumCulled = false; o.castShadow = true;
      const oldMat = o.material;
      const hasTex = !!(oldMat && oldMat.map);
      /* Real surfacing instead of cel shading: the texture is lit like skin,
         cloth or metal, and the small sky cube adds a soft reflection. */
      const m = new THREE.MeshStandardMaterial({
        /* three r128 needs this flag, or the skinned mesh stays in its T-pose */
        skinning: true,
        /* a textured model keeps its own colours; a plain one takes the fighter tint */
        color: hasTex ? 0xffffff : this.pal.tint,
        map: hasTex ? oldMat.map : null,
        roughness: hasTex ? 0.68 : 0.42,
        metalness: hasTex ? 0.12 : 0.45,
        envMapIntensity: hasTex ? 0.45 : 0.8,
        emissive: this.pal.glow,
        emissiveIntensity: hasTex ? 0.08 : 0.30,
      });
      m.userData.baseEmissive = this.pal.glow;
      m.userData.baseEmissiveIntensity = hasTex ? 0.08 : 0.30;
      o.material = m; mats.push(m);

    });
    body.add(model);
    scene.remove(this.group);
    this.rig = { root, tilt, body, mats };
    this.group = root; scene.add(root);
    this.bones = buildBoneRig(model);
    this.sync();
  }

  reset(keepMeter) {
    this.x = this.spawnX; this.z = 0; this.y = 0;
    this.runDir = 0;
    this.vx = 0; this.vz = 0; this.vy = 0;
    this.onGround = true;
    this.jumpsLeft = 2;
    this.facing = this.spawnX < 0 ? 1 : -1;
    this.state = 'idle';
    this.animT = 0;
    this.hp = MAX_HP * this.def.hpMul;
    this.hpLag = this.hp;
    this.shield = MAX_SHIELD; this.shieldDelay = 0;
    this.meter = keepMeter ? Math.max(this.meter * 0.5, 25) : 20;
    this.atk = null; this.atkKind = ''; this.phase = ''; this.phaseT = 0; this.atkHasHit = false;
    this.hurtT = 0; this.koT = 0; this.flashT = 0; this.invulnT = 0;
    this.dashT = 0; this.dashCd = 0; this.dashDirX = 1; this.dashDirZ = 0; this.ghostT = 0;
    this.parryT = 0; this.thrownT = 0;
    this.combo = 0; this.comboT = 0;
    this.callout = ''; this.calloutT = 0;
    this.cinePose = null;
    this.hitKind = 'light'; this.hitT = 0; this.hitLen = 0.4;
    this.buffs = { fury: 0, haste: 0, aegis: 0, overdrive: 0 };
    this.rig.tilt.rotation.set(0, 0, 0);
    this.sync();
  }

  speedMul() {
    let m = this.def.spdMul;
    if (this.buffs.haste > 0) m *= 1.35;
    if (this.buffs.overdrive > 0) m *= 1.22;
    return m;
  }
  damageMul() {
    let m = this.def.dmgMul;
    if (this.buffs.fury > 0) m *= 1.45;
    if (this.buffs.overdrive > 0) m *= 1.28;
    return m;
  }
  hasArmor() {
    return this.buffs.aegis > 0 || (this.id === 1 && this.atkKind === 'rush' && this.phase === 'active');
  }

  say(txt, dur) { this.callout = txt; this.calloutT = dur || 1.0; }
  spend(n) { this.meter = Math.max(0, this.meter - n); }

  grantOrb(type) {
    if (type === 'vitality') {
      this.hp = Math.min(MAX_HP * this.def.hpMul, this.hp + 26);
      spawnBurst(this.x, this.y + 1.2, this.z, 0x4dff9a, 18, 4.5);
    } else if (type === 'fury') {
      this.buffs.fury = 8.0;
    } else if (type === 'haste') {
      this.buffs.haste = 8.0;
    } else if (type === 'surge') {
      this.meter = Math.min(MAX_METER, this.meter + 38);
    } else if (type === 'aegis') {
      this.buffs.aegis = 7.0; this.shield = MAX_SHIELD;
    }
    spawnRing(this.x, 0.12, this.z, ORB_TYPES[type].color, 3.6, 0.36);
    this.flexT = 0.48; this.flexKind = 'orb';
    this.say(ORB_TYPES[type].label, 1.4);
    AUDIO.orb();
  }

  activateOverdrive(foe) {
    if (this.meter < COST_OVERDRIVE || this.buffs.overdrive > 0) return false;
    this.spend(COST_OVERDRIVE);
    this.buffs.overdrive = 6.5;
    this.shield = Math.min(MAX_SHIELD, this.shield + 45);
    this.invulnT = Math.max(this.invulnT, 0.35);
    this.flashT = 0.25;
    spawnRing(this.x, this.y + 1.0, this.z, this.pal.aura, 6.2, 0.48, false);
    spawnRing(this.x, this.y + 1.2, this.z, 0xffffff, 4.5, 0.36, true);
    spawnBurst(this.x, this.y + 1.2, this.z, this.pal.aura, 24, 7.2);
    // Burst pushback clears pressure like MK/Guilty Gear
    if (foe && foe.state !== 'ko') {
      const dx = foe.x - this.x, dz = foe.z - this.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 3.6) {
        const s = dx >= 0 ? 1 : -1;
        foe.vx = s * 8.2; foe.vy = 3.2; foe.onGround = false;
        foe.state = 'hurt'; foe.hurtT = 0.26; foe.atk = null; foe.phase = '';
      }
    }
    shake = Math.max(shake, 8);
    this.flexT = 0.62; this.flexKind = 'roar';
    screenFlash(0.32, this.id === 0 ? '#5cf2ff' : '#ffaa52');
    showSpeedlines(0.55, this.id === 1);
    triggerImpactFrame(0.06);
    this.say(this.def.moves.overdrive, 1.35);
    AUDIO.overdrive();
    return true;
  }

  startDash(dirX, dirZ) {
    if (this.dashCd > 0) return false;
    this.state = 'dash';
    this.atk = null; this.phase = '';
    let len = Math.hypot(dirX, dirZ);
    if (len < 0.05) { dirX = this.facing; dirZ = 0; len = 1; }
    this.dashDirX = dirX / len;
    this.dashDirZ = dirZ / len;
    this.dashT = DASH_TIME;
    this.dashCd = DASH_CD;
    this.runDir = Math.sign(this.dashDirX) || 0;   /* keep running while the key is held */
    this.invulnT = Math.max(this.invulnT, DASH_IFRAME);
    const sp = DASH_SPD * this.speedMul();
    this.vx = this.dashDirX * sp;
    this.vz = 0;
    spawnGhost(this, this.pal.accent);
    spawnBurst(this.x, this.y + 0.15, this.z, 0xd8c8b0, 6, 2.2, 0.7);
    AUDIO.dash();
    return true;
  }

  startAttack(kind, ix, iz) {
    const A = ATTACKS[kind];
    this.atk = A; this.atkKind = kind;
    this.phase = 'startup'; this.phaseT = 0; this.atkHasHit = false;
    this.state = 'attack';
    this.vx = ix !== undefined ? ix : this.vx * 0.2;
    this.vz = iz !== undefined ? iz : 0;
    this.runDir = 0;
    if (A.invincible) this.invulnT = Math.max(this.invulnT, A.invincible);
    if (kind === 'upper') { this.vy = 7.4; this.onGround = false; }
    if (kind === 'dive') { this.vx = this.facing * 7.8; this.vy = -5.4; }
    if (kind === 'lunge') { this.vx = this.facing * 5.2; }
    AUDIO.whoosh();
  }

  tryCancel(nextKind, extraCheck) {
    if (!this.atk || !this.atkHasHit || !this.atk.cancel) return false;
    if (this.atk.cancel.indexOf(nextKind) < 0) return false;
    if (extraCheck && !extraCheck()) return false;
    return true;
  }

  doSpecial(input, foe) {
    const toward = this.facing > 0 ? input.right : input.left;
    const away   = this.facing > 0 ? input.left  : input.right;
    if (!this.onGround) {
      if (this.meter >= COST_DIVE) {
        this.spend(COST_DIVE);
        this.startAttack('dive', this.facing * 8.2, 0);
        this.say(this.def.moves.dive);
        spawnArc(this.x, this.y, this.z, this.facing, this.pal.slash, 'down');
        return true;
      }
      return false;
    }
    if (input.block && this.meter >= COST_UPPER) {
      this.spend(COST_UPPER);
      this.startAttack('upper', this.facing * 2.2, 0);
      this.say(this.def.moves.upper);
      spawnArc(this.x, this.y, this.z, this.facing, this.pal.slash, 'up');
      AUDIO.tone(540, 260, 0.14, 'triangle', 0.04);
      return true;
    }
    if (toward && this.meter >= COST_SPIN) {
      this.spend(COST_SPIN);
      this.startAttack('spin', this.facing * 6.4, 0);
      this.say(this.def.moves.spin);
      spawnArc(this.x, this.y, this.z, this.facing, this.pal.slash, 'ring');
      AUDIO.tone(420, 190, 0.16, 'triangle', 0.04);
      return true;
    }
    if (away && this.meter >= COST_WAVE) {
      this.spend(COST_WAVE);
      this.startAttack('wave', -this.facing * 1.1, 0);
      this.say(this.def.moves.wave);
      spawnProjectile(this, foe);
      return true;
    }
    if (this.meter >= COST_RUSH) {
      this.spend(COST_RUSH);
      this.startAttack('rush', this.facing * 8.4, 0);
      this.say(this.def.moves.rush);
      spawnGhost(this, this.pal.slash);
      AUDIO.tone(320, 150, 0.16, 'sawtooth', 0.045);
      return true;
    }
    return false;
  }

  doSuper(foe) {
    if (this.meter < SUPER_COST) return false;
    this.spend(SUPER_COST);
    this.startAttack('super', this.facing * 7.8, 0);
    this.say(this.def.moves.super, 1.5);
    showCutin(this.code + ' · ' + this.name, this.def.moves.super, this.id, 0.62);
    document.body.classList.add('cutin');
    setMood('super');
    G.superMoodT = 0.72;
    G.hitstop = 0.18;
    timeScale = 0.35;
    G.slowMoT = 0.50;
    screenFlash(0.45, this.id === 0 ? '#7ef7ff' : '#ff8a5c');
    showSpeedlines(0.85, this.id === 1);
    triggerImpactFrame(0.11);
    spawnRing(this.x, this.y + 1.2, this.z, this.pal.slash, 7.5, 0.55, true);
    spawnBurst(this.x, this.y + 1.2, this.z, this.pal.slash, 26, 7.0);
    AUDIO.superCast();
    if (this.id === 0) playJojoSfx();   /* JoJo sound on P1's super */
    return true;
  }

  attackProgress() {
    const A = this.atk; if (!A) return 1;
    const total = A.startup + A.active + A.recovery;
    const base = this.phase === 'startup' ? 0 : this.phase === 'active' ? A.startup : A.startup + A.active;
    return clamp((base + this.phaseT) / total, 0, 1);
  }

  updateAttack(dt) {
    const A = this.atk;
    if (!A) { this.state = this.onGround ? 'idle' : 'jump'; return; }
    this.phaseT += dt;
    let guard = 0;
    while (guard++ < 8) {
      const dur = A[this.phase];
      if (this.phaseT < dur) break;
      this.phaseT -= dur;
      if (this.phase === 'startup') {
        this.phase = 'active'; this.atkHasHit = false;
        if (A.arc) spawnArc(this.x, this.y, this.z, this.facing, this.pal.slash, A.arc);
      } else if (this.phase === 'active') {
        this.phase = 'recovery';
      } else {
        this.atk = null; this.phase = ''; this.atkKind = '';
        this.state = this.onGround ? 'idle' : 'jump'; break;
      }
    }
  }

  takeHit(dmg, fromDir, A, att) {
    const scaledDmg = Math.round(dmg * (att ? att.damageMul() : 1));
    this.meter = Math.min(MAX_METER, this.meter + scaledDmg * METER_TAKE);

    if (this.invulnT > 0 && !(A && A.isGrab)) return 'whiff';

    // Sekiro PERFECT PARRY check! (Doesn't beat throws)
    if (this.parryT > 0 && !(A && A.isGrab)) {
      this.meter = Math.min(MAX_METER, this.meter + 18);
      this.shield = Math.min(MAX_SHIELD, this.shield + 20);
      this.flashT = 0.16;
      this.parryT = 0;
      if (att) {
        att.atk = null; att.phase = ''; att.state = 'hurt'; att.hurtT = 0.56;
        att.vx = -fromDir * 3.4;
      }
      return 'parry';
    }

    // Grab / Throw breaks straight through normal guard!
    if (A && A.isGrab) {
      this.hp -= scaledDmg;
      this.flashT = 0.2;
      this.atk = null; this.phase = ''; this.atkHasHit = false;
      this.state = 'hurt';
      this.runDir = 0;
      this.hurtT = A.hitstun || 0.55;
      this.hitKind = 'heavy'; this.hitT = this.hitLen = this.hurtT;
      this.vx = fromDir * A.kb; this.vy = A.lift; this.onGround = false;
      if (this.hp <= 0) { this.hp = 0; this.die(fromDir); return 'ko'; }
      return 'grab';
    }

    // Blocking (with Posture/Shield gauge)
    if (this.state === 'block' && this.shield > 0) {
      this.shield -= scaledDmg * 1.45;
      this.shieldDelay = SHIELD_DELAY;
      if (this.shield <= 0) {
        this.shield = SHIELD_BREAK;
        this.hp -= scaledDmg * 0.9;
        this.state = 'hurt'; this.hurtT = 0.85;
        this.hitKind = 'break'; this.hitT = this.hitLen = 0.85;
        this.atk = null; this.phase = '';
        this.vx = fromDir * A.kb * 0.65; this.vy = 3.4; this.onGround = false;
        this.flashT = 0.2;
        if (this.hp <= 0) { this.hp = 0; this.die(fromDir); return 'ko'; }
        return 'break';
      }
      this.hp -= scaledDmg * 0.14;
      this.x += fromDir * 0.14;
      this.flashT = 0.08;
      if (this.hp <= 0) { this.hp = 0; this.die(fromDir); return 'ko'; }
      return 'block';
    }

    // Armor absorption (Aegis orb or Vexor Hammer Charge)
    if (this.hasArmor() && !(A && A.isSuper)) {
      this.hp -= scaledDmg * 0.48;
      this.flashT = 0.12;
      if (this.hp <= 0) { this.hp = 0; this.die(fromDir); return 'ko'; }
      return 'armor';
    }

    const wasAttacking = this.state === 'attack';
    this.hp -= scaledDmg;
    this.flashT = 0.15;
    this.atk = null; this.phase = ''; this.atkHasHit = false;
    this.state = 'hurt';
    this.hurtT = (A && A.hitstun) || 0.30;
    if (wasAttacking) this.hurtT *= 1.18;
    this.hitKind = (A && A.heavyHit) ? 'heavy' : 'light';
    this.hitT = this.hitLen = this.hurtT;
    this.vx = fromDir * A.kb;
    this.vy = A.lift;
    this.onGround = this.vy <= 0 && this.y <= 0.01;
    if (this.hp <= 0) { this.hp = 0; this.die(fromDir); return 'ko'; }
    return wasAttacking ? 'counter' : 'hit';
  }

  die(dir) {
    this.state = 'ko'; this.koT = 0;
    this.vx = dir * 5.2; this.vz = 0; this.vy = 5.4; this.onGround = false;
    this.atk = null; this.phase = '';
    this.rig.tilt.rotation.x = 0;
  }

  clampArena(allowBounce) {
    if (this.x < -ARENA_X) {
      if (allowBounce && this.state === 'hurt' && this.vx < -4.2) {
        this.x = -ARENA_X; this.vx = Math.abs(this.vx) * 0.58; this.vy = Math.max(this.vy, 3.6);
        spawnRing(this.x - 0.2, this.y + 1.2, this.z, this.pal.accent, 3.2, 0.28, true);
        spawnBurst(this.x, this.y + 1.2, this.z, 0xffd23f, 12, 4.2);
        this.say('WALL BOUNCE', 0.8); shake = Math.max(shake, 5);
      } else { this.x = -ARENA_X; this.vx = Math.max(0, this.vx); }
    }
    if (this.x > ARENA_X) {
      if (allowBounce && this.state === 'hurt' && this.vx > 4.2) {
        this.x = ARENA_X; this.vx = -Math.abs(this.vx) * 0.58; this.vy = Math.max(this.vy, 3.6);
        spawnRing(this.x + 0.2, this.y + 1.2, this.z, this.pal.accent, 3.2, 0.28, true);
        spawnBurst(this.x, this.y + 1.2, this.z, 0xffd23f, 12, 4.2);
        this.say('WALL BOUNCE', 0.8); shake = Math.max(shake, 5);
      } else { this.x = ARENA_X; this.vx = Math.min(0, this.vx); }
    }
    if (this.z < -ARENA_Z) { this.z = -ARENA_Z; this.vz = Math.max(0, this.vz); }
    if (this.z >  ARENA_Z) { this.z =  ARENA_Z; this.vz = Math.min(0, this.vz); }
  }

  update(dt, input, foe) {
    this.dt = dt;
    this.animT += dt;
    if (this.flashT > 0) this.flashT -= dt;
    if (this.flexT > 0) this.flexT = Math.max(0, this.flexT - dt);
    if (this.calloutT > 0) this.calloutT -= dt;
    if (this.invulnT > 0) this.invulnT -= dt;
    if (this.dashCd > 0) this.dashCd -= dt;
    if (this.hitT > 0) this.hitT -= dt;
    if (this.parryT > 0) this.parryT -= dt;
    if (this.comboT > 0) { this.comboT -= dt; if (this.comboT <= 0) this.combo = 0; }
    for (const k in this.buffs) {
      if (this.buffs[k] > 0) this.buffs[k] = Math.max(0, this.buffs[k] - dt);
    }

    // Overdrive/Fury ambient embers
    if ((this.buffs.overdrive > 0 || this.buffs.fury > 0) && Math.random() < dt * 18) {
      spawnBurst(this.x + (Math.random() - 0.5) * 0.7, this.y + 0.5 + Math.random() * 1.4, this.z + (Math.random() - 0.5) * 0.7,
        this.buffs.overdrive > 0 ? this.pal.aura : 0xffad33, 1, 1.4, 0.7);
    }

    this.hpLag += (this.hp - this.hpLag) * Math.min(1, dt * 7);

    // Cinematic override skips normal combat controls
    if (this.state === 'cine') { this.sync(); return; }

    if (G.phase === 'fight' && this.hp > 0) {
      const mGain = METER_PASSIVE * (this.buffs.overdrive > 0 ? 1.65 : 1);
      this.meter = Math.min(MAX_METER, this.meter + mGain * dt);
    }
    if (this.state !== 'block') {
      if (this.shieldDelay > 0) this.shieldDelay -= dt;
      else this.shield = Math.min(MAX_SHIELD, this.shield + SHIELD_REGEN * dt);
    }

    if (this.state === 'ko') {
      this.koT += dt;
      this.vy -= GRAVITY * dt;
      this.x += this.vx * dt; this.z = 0; this.vz = 0; this.y += this.vy * dt;
      if (this.y <= 0) { this.y = 0; this.vy = 0; this.vx *= Math.pow(0.015, dt); this.vz *= Math.pow(0.015, dt); }
      this.clampArena(false);
      this.rig.tilt.rotation.x = -Math.min(Math.PI / 2, this.koT * 3.2);
      this.sync(); return;
    }

    // Auto-face opponent in neutral movement
    if (this.hp > 0 && this.state !== 'attack' && this.state !== 'hurt' && this.state !== 'dash') {
      const d = foe.x - this.x;
      if (Math.abs(d) > 0.08) this.facing = d > 0 ? 1 : -1;
    }

    if (this.state === 'hurt') {
      this.hurtT -= dt;
      if (this.hurtT <= 0 && this.onGround) this.state = 'idle';
    }
    if (this.state === 'dash') {
      this.dashT -= dt;
      this.ghostT -= dt;
      if (this.ghostT <= 0) { this.ghostT = 0.05; spawnGhost(this, this.buffs.haste > 0 ? 0x39ffd0 : this.pal.accent); }
      if (this.dashT <= 0) this.state = this.onGround ? 'idle' : 'jump';
    }
    if (this.state === 'attack') this.updateAttack(dt);

    // Input consumption & combat actions
    const m = input._map;
    const toward = this.facing > 0 ? input.right : input.left;
    const away   = this.facing > 0 ? input.left  : input.right;
    const moveX = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    /* Movement lock: characters move on the forward/backward line only.
       No sideways (depth) or vertical (jump) movement from input. */
    const moveZ = 0;

    if (this.hp > 0 && this.state !== 'hurt' && this.state !== 'ko') {
      // Cancel windows out of hit attacks
      if (this.state === 'attack' && this.atkHasHit) {
        if (input.super && this.tryCancel('super', () => this.meter >= SUPER_COST)) {
          if (m) { consumeBuf(m.light); consumeBuf(m.heavy); consumeBuf(m.superKey); }
          this.doSuper(foe);
        } else if (input.special && (this.tryCancel('rush') || this.tryCancel('spin') || this.tryCancel('upper') || this.tryCancel('wave') || this.tryCancel('dive'))) {
          if (this.doSpecial(input, foe) && m) consumeBuf(m.special);
        } else if (input.heavy) {
          const hk = !this.onGround ? 'airHeavy' : (toward ? 'lunge' : (away ? 'sweep' : 'heavy'));
          if (this.tryCancel(hk)) {
            if (m) consumeBuf(m.heavy);
            this.startAttack(hk);
          }
        } else if (input.light && this.atkKind === 'jab1' && this.tryCancel('jab2')) {
          if (m) consumeBuf(m.light);
          this.startAttack('jab2', this.facing * 2.1, 0);
        } else if (input.light && this.atkKind === 'jab2' && this.tryCancel('jab3')) {
          if (m) consumeBuf(m.light);
          this.startAttack('jab3', this.facing * 2.8, 0);
        } else if (input.light && this.atkKind === 'airLight' && this.tryCancel('airHeavy')) {
          if (m) consumeBuf(m.light);
          this.startAttack('airHeavy');
        }
      }

      // Free neutral / block / air actions
      const free = this.state !== 'attack' && this.state !== 'dash';
      if (free) {
        if (input.overdrive && this.activateOverdrive(foe)) {
          if (m) consumeBuf(m.overdrive);
        } else if (input.super && this.meter >= SUPER_COST && this.onGround) {
          if (m) { consumeBuf(m.light); consumeBuf(m.heavy); consumeBuf(m.superKey); }
          this.doSuper(foe);
        } else if (input.dash) {
          const dx = input.dashDir !== 0 ? input.dashDir : moveX;
          if (this.startDash(dx, moveZ) && m) consumeBuf(m.dash);
          if (this.id === 0) dblDash[0] = 0; else dblDash[1] = 0;
        } else if (input.special) {
          if (this.doSpecial(input, foe) && m) consumeBuf(m.special);
        } else if (input.grab && this.onGround) {
          if (m) consumeBuf(m.grab);
          this.startAttack('grab', this.facing * 2.4, 0);
          this.say(this.def.moves.grab, 0.9);
        } else if (input.block && this.onGround) {
          if (input.blockEdge && this.state !== 'block') this.parryT = PARRY_WINDOW;
          this.state = 'block';
        } else {
          if (this.state === 'block') this.state = this.onGround ? 'idle' : 'jump';
          if (input.jump && input.light && this.onGround) {
            /* Rising uppercut: the only move that leaves the ground. */
            if (m) { consumeBuf(m.light); consumeBuf(m.jump); }
            this.startAttack('upper', this.facing * 2.2, 0);
            this.say(this.def.moves.upper);
            spawnArc(this.x, this.y, this.z, this.facing, this.pal.slash, 'up');
            AUDIO.jump();
            AUDIO.tone(540, 260, 0.14, 'triangle', 0.04);
          } else if (input.light) {
            if (m) consumeBuf(m.light);
            if (!this.onGround) this.startAttack('airLight');
            else this.startAttack('jab1', this.facing * 1.6, 0);
          } else if (input.heavy) {
            if (m) consumeBuf(m.heavy);
            if (!this.onGround) this.startAttack('airHeavy');
            else if (toward) this.startAttack('lunge');
            else if (away) this.startAttack('sweep', this.facing * 1.4, 0);
            else this.startAttack('heavy', this.facing * 1.2, 0);
          }
        }
      }
    }

    // Apply movement
    const spd = this.speedMul();
    if (this.state === 'dash') {
      this.vx *= Math.pow(0.28, dt); this.vz *= Math.pow(0.28, dt);
    } else if (this.state === 'hurt') {
      this.runDir = 0;
      if (this.onGround) { this.vx *= Math.pow(0.025, dt); this.vz = 0; }
    } else if (this.state === 'attack') {
      if (this.atk && this.atk.keepVx) { this.vx *= Math.pow(0.16, dt); this.vz *= Math.pow(0.18, dt); }
      else { this.vx *= Math.pow(0.03, dt); this.vz = 0; }
    } else if (this.state === 'block') {
      this.vx = 0; this.vz = 0; this.runDir = 0;
    } else if (this.onGround) {
      let ax = moveX, az = moveZ;
      const len = Math.hypot(ax, az);
      if (len > 1) { ax /= len; az /= len; }
      const running = this.runDir !== 0 && moveX === this.runDir;
      if (!running) this.runDir = 0;
      this.vx = ax * (running ? RUN_SPD : WALK_SPD) * spd;
      this.vz = az * STRAFE_SPD * spd;
      this.state = len > 0.05 ? 'walk' : 'idle';
      if (this.buffs.haste > 0 && len > 0.1 && Math.random() < dt * 10) spawnGhost(this, 0x39ffd0);
    } else {
      this.vx += moveX * AIR_ACC * spd * dt;
      this.vz += moveZ * AIR_ACC * 0.65 * spd * dt;
      const maxAir = AIR_MAX * spd;
      if (Math.abs(this.vx) > maxAir) this.vx = Math.sign(this.vx) * maxAir;
      this.vz = clamp(this.vz, -STRAFE_SPD, STRAFE_SPD);
    }

    // Physics integrate
    this.vy -= GRAVITY * dt;
    this.x += this.vx * dt;
    this.z = 0;   /* depth locked: stay on the centre line */
    this.vz = 0;
    this.y += this.vy * dt;
    if (this.y <= 0) {
      const hitHard = this.vy < -6;
      this.y = 0; this.vy = 0; this.onGround = true; this.jumpsLeft = 2;
      if (hitHard) spawnBurst(this.x, 0.08, this.z, 0xb8a898, 5, 1.8, 0.6);
      if (this.state === 'jump') this.state = 'idle';
    } else { this.onGround = false; }

    this.clampArena(true);
    this.sync();
  }

  sync() {
    this.group.position.set(this.x, this.y, this.z);
    this.group.rotation.y = this.facing > 0 ? Math.PI / 2 : -Math.PI / 2;
    this.shadowDisc.position.set(this.x, 0.03, this.z);
    const shScale = clamp(1 - this.y * 0.12, 0.42, 1.0);
    this.shadowDisc.scale.setScalar(shScale);

    // Aura indicator for power-ups / overdrive
    let auraOp = 0, auraCol = this.pal.aura;
    if (this.buffs.overdrive > 0) { auraOp = 0.72 + Math.sin(elapsed * 16) * 0.2; auraCol = this.pal.aura; }
    else if (this.buffs.fury > 0) { auraOp = 0.55; auraCol = 0xffa630; }
    else if (this.buffs.haste > 0) { auraOp = 0.5; auraCol = 0x39ffd0; }
    else if (this.buffs.aegis > 0) { auraOp = 0.5; auraCol = 0xa8d8ff; }
    else if (this.meter >= SUPER_COST && G.phase === 'fight') { auraOp = 0.28 + Math.sin(elapsed * 9) * 0.12; auraCol = 0xffd966; }
    this.auraRing.position.set(this.x, 0.045, this.z);
    this.auraRing.material.color.setHex(auraCol);
    this.auraRing.material.opacity = auraOp;
    this.auraRing.scale.setScalar(1 + Math.sin(elapsed * 6 + this.id) * 0.06);

    const showFlame = this.buffs.overdrive > 0 || this.buffs.fury > 0 || this.flexT > 0 ||
                      this.cinePose === 'act_rage_charge' || this.cinePose === 'act_aura_charge';
    if (this.auraFlame) {
      this.auraFlame.position.set(this.x, this.y, this.z);
      this.auraFlame.rotation.y += 0.16;
      const fo = showFlame ? (0.34 + Math.sin(elapsed * 22 + this.id) * 0.14) : 0.0;
      const flScale = this.buffs.overdrive > 0 || this.cinePose === 'act_aura_charge' ? 1.18 : 0.88;
      this.auraOuter.material.color.setHex(this.buffs.fury > 0 ? 0xff9b22 : this.pal.aura);
      this.auraOuter.material.opacity = fo;
      this.auraInner.material.opacity = fo * 0.7;
      this.auraFlame.scale.set(flScale, flScale * (0.95 + Math.sin(elapsed * 26) * 0.12), flScale);
    }

    this.pose();
    this.applyFlash();
  }

  applyFlash() {
    const white = this.flashT > 0;
    const od = this.buffs.overdrive > 0;
    const parry = this.parryT > 0;
    for (const m of this.rig.mats) {
      if (white) { m.emissive.setHex(0xffffff); m.emissiveIntensity = 1.85; }
      else if (parry) { m.emissive.setHex(0xffe066); m.emissiveIntensity = 1.3; }
      else if (od) { m.emissive.setHex(this.pal.aura); m.emissiveIntensity = 0.95 + Math.sin(elapsed * 18) * 0.25; }
      else if (this.buffs.fury > 0) { m.emissive.setHex(0xff7722); m.emissiveIntensity = 0.78; }
      else if (this.buffs.aegis > 0) { m.emissive.setHex(0x88ccff); m.emissiveIntensity = 0.78; }
      else { m.emissive.setHex(m.userData.baseEmissive); m.emissiveIntensity = m.userData.baseEmissiveIntensity; }
    }
  }

  pose() {
    if (this.bones) { this.poseModel(); return; }
    // Minimal fallback blocky pose
    const r = this.rig;
    const s = Math.sin(this.animT * (this.state === 'walk' ? 10 : 2.5));
    r.body.position.y = Math.abs(s) * 0.04;
    r.body.rotation.x = this.state === 'dash' ? 0.35 : this.state === 'hurt' ? -0.3 : 0;
    r.armR.shoulder.rotation.x = this.state === 'attack' ? -1.5 : -0.2;
    r.armL.shoulder.rotation.x = this.state === 'block' ? -1.2 : -0.2;
    r.legL.hip.rotation.x = this.state === 'walk' ? s * 0.6 : 0;
    r.legR.hip.rotation.x = this.state === 'walk' ? -s * 0.6 : 0;
  }

  poseModel() {
    const rig = this.rig;
    const t = this.animT;
    const d = (x, y, z) => new THREE.Vector3(x, y, z).normalize();
    const mix = (a, b, k) => a.clone().lerp(b, k).normalize();

    // Full-body base fighting guard (hips, clavicles, spine, head, limbs, hands, jaw)
    let hipsDir = d(0, 1, 0.04);
    let hipsPos = { x: 0, y: 0, z: 0 };
    let hipsYaw = 0;
    let shldL = d(0.95, 0.25, 0.14), shldR = d(-0.95, 0.25, 0.14);
    let upL = d(0.55, -0.68, 0.48), foreL = d(0.14, 0.46, 0.88);
    let upR = d(-0.55, -0.68, 0.48), foreR = d(-0.14, 0.46, 0.88);
    let thL = d(0.28, -0.96, 0.36), shL = d(0.10, -0.98, -0.18), foL = d(0.02, -0.82, 0.56);
    let thR = d(-0.24, -0.96, -0.12), shR = d(-0.08, -0.95, -0.32), foR = d(0.02, -0.82, 0.56);
    let spine = d(0, 1, 0.16), spine1 = d(0, 1, 0.09), spine2 = d(0, 1, 0.05);
    let neck = d(0, 1, -0.04), head = d(0, 1, -0.06);
    /* wrist targets are optional: null keeps the hand in its parent's rest angle */
    let handL = null, handR = null;
    let lean = 0, bob = 0, yaw = 0, jawOpen = 0, smoothK = 0.34;

    let st = this.flexT > 0 ? (this.flexKind === 'roar' ? 'power_roar' : 'orb_surge')
      : (this.cinePose || (this.state === 'walk' && this.runDir ? 'run' : this.state));
    if (st === 'hurt') st = 'hurt_' + (this.hitKind || 'light');

    switch (st) {
      case 'idle': {
        /* Fighting stance with breathing, weight shift and a slow head settle. */
        const s = Math.sin(t * 2.6 + this.bobPhase);
        const w = Math.cos(t * 1.3 + this.bobPhase);
        const br = Math.sin(t * 1.15 + this.bobPhase);          /* slow breath */
        const micro = Math.sin(t * 0.73 + this.bobPhase * 1.7);  /* slow drift */
        bob = s * 0.028 - 0.02;
        hipsPos = { x: w * 0.035, y: -0.05 + s * 0.02 + br * 0.008, z: 0 };
        hipsYaw = w * 0.10;
        hipsDir = d(w * 0.05, 1, 0.06 + s * 0.02);
        thL = d(0.26, -0.90, 0.40); shL = d(0.06, -0.95, -0.30);
        thR = d(-0.20, -0.92, -0.30); shR = d(-0.05, -0.95, 0.16);
        upL = d(0.28, -0.86 + s * 0.03, 0.30);
        upR = d(-0.28, -0.86 - s * 0.03, 0.30);
        foreL = d(0.10, 0.34 + s * 0.05 + br * 0.03, 0.93);
        foreR = d(-0.10, 0.34 - s * 0.05 + br * 0.03, 0.93);
        handL = d(0.08, 0.52, 0.85 + s * 0.03);
        handR = d(-0.08, 0.52, 0.85 - s * 0.03);
        spine = d(0, 1, 0.14 + s * 0.03 + br * 0.015);
        spine1 = d(0, 1, 0.10 + br * 0.03);
        spine2 = d(0, 1, 0.05 + br * 0.03);
        neck = d(0, 1, -0.02 + br * 0.02);
        head = d(micro * 0.05, 1, 0.08 + s * 0.02 + br * 0.015);
        shldL = d(0.88, 0.30 + s * 0.04 + br * 0.03, 0.18);
        shldR = d(-0.88, 0.30 + s * 0.04 + br * 0.03, 0.18);
        smoothK = 0.18;
        break;
      }
      case 'run': {
        /* Big stride, strong arm swing, body leaning into the run. */
        const s = Math.sin(t * 15.5);
        hipsPos = { x: 0, y: Math.abs(s) * 0.06 - 0.06, z: 0.02 };
        hipsYaw = s * 0.18;
        hipsDir = d(0, 1, 0.10);
        lean = 0.24; bob = Math.abs(s) * 0.05;
        thL = d(0.22, -0.86, 0.52 + s * 0.80); shL = d(0.06, -0.92, -0.30 + s * 0.70);
        thR = d(-0.20, -0.86, -0.10 - s * 0.80); shR = d(-0.06, -0.92, -0.36 - s * 0.70);
        upL = d(0.42, -0.62, 0.10 - s * 0.62); foreL = d(0.10, 0.10, 0.98);
        upR = d(-0.42, -0.62, 0.10 + s * 0.62); foreR = d(-0.10, 0.10, 0.98);
        handL = d(0.10, -0.10 - s * 0.35, 0.94);
        handR = d(-0.10, -0.10 + s * 0.35, 0.94);
        spine = d(0, 1, 0.26); head = d(0, 1, 0.02);
        smoothK = 0.42;
        break;
      }
      case 'act_talk_calm': {
        const s = Math.sin(t * 2.4 + this.bobPhase);
        const g = Math.sin(t * 3.8 + this.bobPhase);
        hipsPos = { x: s * 0.035, y: s * 0.015, z: 0 };
        hipsYaw = s * 0.12;
        hipsDir = d(s * 0.05, 1, 0.03);
        spine = d(s * 0.04, 1, 0.08);
        head = d(s * 0.08, 1, -0.05 + g * 0.06);
        thL = d(0.24, -0.97, 0.12); thR = d(-0.22, -0.97, -0.10);
        shL = d(0.08, -0.99, -0.08); shR = d(-0.08, -0.99, -0.10);
        upL = d(0.46, -0.78, 0.40 + g * 0.16); foreL = d(0.12, 0.10 + g * 0.22, 0.96);
        upR = d(-0.48, -0.84, 0.22); foreR = d(-0.16, -0.18, 0.94);
        jawOpen = Math.max(0, Math.sin(t * 14)) * 0.10;
        smoothK = 0.16;
        break;
      }
      case 'act_talk_point': {
        const g = Math.sin(t * 4.5);
        hipsPos = { x: 0.02, y: -0.05, z: 0.04 };
        hipsYaw = -0.22;
        hipsDir = d(-0.04, 1, 0.12);
        spine = d(0.04, 1, 0.20); spine1 = d(0, 1, 0.14);
        head = d(0.06, 1, 0.02);
        thL = d(0.30, -0.95, 0.38); thR = d(-0.26, -0.95, -0.34);
        upR = d(-0.12, 0.04 + g * 0.08, 0.98); foreR = d(-0.04, 0.06 + g * 0.08, 0.99);
        upL = d(0.56, -0.70, -0.35); foreL = d(0.22, 0.22, 0.92);
        jawOpen = 0.08 + Math.max(0, Math.sin(t * 15)) * 0.10;
        smoothK = 0.20;
        break;
      }
      case 'act_turn_away': {
        const s = Math.sin(t * 2.1);
        hipsYaw = -0.52; hipsPos = { x: -0.03, y: 0, z: 0 };
        spine = d(-0.08, 1, 0.06 + s * 0.02);
        head = d(0.32, 0.98, 0.16);
        upL = d(0.38, -0.82, 0.38); foreL = d(-0.45, 0.05, 0.88);
        upR = d(-0.38, -0.82, 0.38); foreR = d(0.45, 0.05, 0.88);
        thL = d(0.22, -0.98, 0.12); thR = d(-0.24, -0.98, -0.18);
        smoothK = 0.14;
        break;
      }
      case 'act_chest_vow': {
        const s = Math.sin(t * 2.4);
        hipsPos = { x: 0, y: 0.01 * s, z: 0 };
        spine = d(0, 1, 0.06 + s * 0.02);
        head = d(0, 1, -0.08);
        upR = d(-0.48, -0.62, 0.62); foreR = d(0.72, 0.42, 0.54);
        upL = d(0.48, -0.88, -0.08); foreL = d(0.18, -0.42, 0.88);
        thL = d(0.22, -0.98, 0.14); thR = d(-0.22, -0.98, -0.14);
        jawOpen = Math.max(0, Math.sin(t * 11)) * 0.08;
        smoothK = 0.16;
        break;
      }
      case 'act_rage_charge':
      case 'act_aura_charge':
      case 'power_roar': {
        const pulse = Math.sin(t * 18) * 0.06;
        const flare = st === 'power_roar' ? 1.0 : 0.85;
        hipsPos = { x: 0, y: -0.18 + pulse * 0.3, z: -0.04 };
        hipsDir = d(0, 0.96, -0.18);
        spine = d(0, 0.95, -0.22 - pulse * 0.4); spine1 = d(0, 0.96, -0.18);
        neck = d(0, 0.95, -0.26); head = d(0, 0.88, -0.44);
        shldL = d(0.85, 0.45, -0.25); shldR = d(-0.85, 0.45, -0.25);
        upL = d(0.78 * flare, -0.35 + pulse, -0.52); foreL = d(0.32, 0.72, 0.62);
        upR = d(-0.78 * flare, -0.35 - pulse, -0.52); foreR = d(-0.32, 0.72, 0.62);
        thL = d(0.42, -0.84, 0.42); shL = d(0.12, -0.95, -0.36);
        thR = d(-0.42, -0.84, 0.38); shR = d(-0.12, -0.95, -0.38);
        jawOpen = 0.34;
        lean = -0.14; bob = -0.06;
        smoothK = 0.32;
        break;
      }
      case 'orb_surge': {
        const p = Math.sin(this.flexT * 14);
        hipsPos = { x: 0, y: 0.06 + Math.abs(p) * 0.04, z: 0 };
        spine = d(0, 1, -0.14); head = d(0, 1, -0.22);
        upL = d(0.72, 0.25, 0.35); foreL = d(0.28, 0.88, 0.28);
        upR = d(-0.72, 0.25, 0.35); foreR = d(-0.28, 0.88, 0.28);
        jawOpen = 0.16;
        smoothK = 0.45;
        break;
      }
      case 'act_command': {
        const s = Math.sin(t * 2.2);
        hipsYaw = 0.22; hipsPos = { x: 0, y: 0.02, z: 0 };
        spine = d(0, 1, -0.04); head = d(0.08, 0.98, -0.12);
        upR = d(-0.38, 0.76 + s * 0.06, 0.52); foreR = d(-0.10, 0.92, 0.36);
        upL = d(0.55, -0.78, -0.18); foreL = d(0.18, -0.35, 0.90);
        thL = d(0.26, -0.97, 0.22); thR = d(-0.26, -0.97, -0.22);
        jawOpen = 0.12;
        smoothK = 0.18;
        break;
      }
      case 'cine_walk': {
        const s = Math.sin(t * 4.8);
        const c = Math.cos(t * 4.8);
        hipsPos = { x: c * 0.045, y: Math.abs(s) * 0.04 - 0.03, z: 0 };
        hipsYaw = s * 0.22;
        hipsDir = d(c * 0.06, 1, 0.08);
        thL = d(0.18, -0.96, s * 0.56); shL = d(0.06, -0.92, -0.20 + s * 0.48);
        thR = d(-0.18, -0.96, -s * 0.56); shR = d(-0.06, -0.92, -0.20 - s * 0.48);
        upL = d(0.42, -0.88, -0.05 - s * 0.42); foreL = d(0.12, -0.28, 0.94);
        upR = d(-0.42, -0.88, -0.05 + s * 0.42); foreR = d(-0.12, -0.28, 0.94);
        spine = d(-c * 0.05, 1, 0.14); yaw = -s * 0.16;
        bob = Math.abs(s) * 0.03; lean = 0.08;
        smoothK = 0.26;
        break;
      }
      case 'cine_stance': {
        const s = Math.sin(t * 3.1 + this.bobPhase);
        hipsPos = { x: 0, y: -0.10 + s * 0.025, z: 0 };
        hipsYaw = 0.22;
        spine = d(0, 1, 0.24 + s * 0.03); lean = 0.10; bob = -0.05;
        thL = d(0.36, -0.90, 0.58); shL = d(0.10, -0.95, -0.28);
        thR = d(-0.32, -0.90, -0.46); shR = d(-0.08, -0.88, -0.50);
        upL = d(0.44, -0.52, 0.72); foreL = d(0.10, 0.46, 0.88);
        upR = d(-0.46, -0.78, 0.10); foreR = d(-0.18, 0.18, 0.96);
        smoothK = 0.24;
        break;
      }
      case 'cine_clash': {
        hipsPos = { x: 0, y: -0.14, z: 0.08 };
        hipsYaw = 0.48; lean = 0.34; bob = -0.06;
        upR = d(-0.04, -0.06, 1.0); foreR = d(-0.02, 0.04, 1.0);
        upL = d(0.58, -0.52, -0.58); foreL = d(0.28, 0.25, 0.92);
        thL = d(0.34, -0.88, 0.68); shL = d(0.10, -0.95, -0.18);
        thR = d(-0.30, -0.88, -0.62); shR = d(-0.10, -0.92, -0.42);
        spine = d(0, 1, 0.30); yaw = 0.28; jawOpen = 0.22;
        smoothK = 0.42;
        break;
      }
      case 'cine_victory': {
        const s = Math.sin(t * 2.2);
        hipsPos = { x: 0, y: 0.04, z: 0 };
        hipsYaw = -0.18;
        spine = d(0, 1, -0.10); head = d(0, 1, -0.18);
        upR = d(-0.34, 0.72 + s * 0.05, 0.42); foreR = d(-0.08, 0.96, 0.18);
        upL = d(0.48, -0.82, 0.10); foreL = d(0.16, -0.36, 0.92);
        thL = d(0.26, -0.98, 0.18); thR = d(-0.26, -0.98, -0.18);
        jawOpen = 0.10;
        smoothK = 0.18;
        break;
      }
      case 'win_cheer': {
        /* Winner celebration: both arms straight up over the head, chest out,
           small bounce. Shoulders lift too, so the arms do not fold at the top. */
        const s = Math.sin(t * 3.4);
        hipsPos = { x: 0, y: 0.05 + Math.abs(s) * 0.05, z: 0 };
        hipsYaw = 0;
        hipsDir = d(0, 1, 0.02);
        spine = d(0, 1, -0.14 + s * 0.03); spine1 = d(0, 1, -0.10); neck = d(0, 1, -0.20);
        head = d(0, 1, -0.26);
        /* clavicles point up and out, upper arm and forearm point at the sky */
        shldR = d(-0.40, 0.90, 0.05); shldL = d(0.40, 0.90, 0.05);
        upR = d(-0.15, 0.99, 0.04); foreR = d(-0.05, 1.00, 0.02);
        upL = d(0.15, 0.99, 0.04); foreL = d(0.05, 1.00, 0.02);
        handR = d(-0.05, 1.00, 0.02); handL = d(0.05, 1.00, 0.02);
        thL = d(0.20, -0.98, 0.10); thR = d(-0.20, -0.98, -0.10);
        jawOpen = 0.22;
        smoothK = 0.20;
        break;
      }
      case 'cine_defeat': {
        const s = Math.sin(t * 1.8);
        hipsPos = { x: 0, y: -0.42, z: -0.06 };
        lean = 0.32; bob = -0.18 + s * 0.015;
        thL = d(0.28, -0.35, 0.88); shL = d(0.12, -0.92, -0.52);
        thR = d(-0.24, -0.60, -0.68); shR = d(-0.10, -0.12, -0.98);
        upL = d(0.40, -0.92, 0.22); foreL = d(0.22, -0.82, 0.50);
        upR = d(-0.40, -0.92, 0.22); foreR = d(-0.22, -0.82, 0.50);
        spine = d(0, 1, 0.42 + s * 0.04); head = d(0, 0.68, 0.72);
        smoothK = 0.14;
        break;
      }
      case 'walk': {
        /* Full-body walk: hip sway, shoulder counter-rotation, leg stride,
           foot roll, arms swinging with the wrists leading. */
        const s = Math.sin(t * 11.2);
        const c = Math.cos(t * 11.2);
        hipsPos = { x: c * 0.045, y: Math.abs(s) * 0.05 - 0.05, z: 0 };
        hipsYaw = s * 0.26;
        hipsDir = d(c * 0.07, 1, 0.05 + Math.abs(c) * 0.03);
        /* legs: thigh swings, knee folds on the back step, foot rolls heel to toe */
        thL = d(0.20, -0.92, 0.26 + s * 0.62); shL = d(0.06, -0.94, -0.20 + s * 0.56);
        thR = d(-0.18, -0.94, -0.10 - s * 0.62); shR = d(-0.06, -0.94, -0.28 - s * 0.56);
        foL = d(0.05, -0.86, 0.50 - s * 0.20);
        foR = d(0.05, -0.86, 0.50 + s * 0.20);
        /* torso twist and shoulder counter-swing */
        spine = d(-s * 0.07, 1, 0.14); spine1 = d(-s * 0.05, 1, 0.10);
        shldL = d(0.90, 0.30, 0.10 - s * 0.12);
        shldR = d(-0.90, 0.30, 0.10 + s * 0.12);
        upL = d(0.40, -0.80, 0.15 - s * 0.55);
        upR = d(-0.40, -0.80, 0.15 + s * 0.55);
        foreL = d(0.14, -0.18 - s * 0.22, 0.92);
        foreR = d(-0.14, -0.18 + s * 0.22, 0.92);
        handL = d(0.10, -0.24 - s * 0.30, 0.90);
        handR = d(-0.10, -0.24 + s * 0.30, 0.90);
        neck = d(0, 1, -0.02); head = d(s * 0.04, 1, -0.05 - Math.abs(c) * 0.02);
        bob = Math.abs(s) * 0.045; lean = 0.08;
        smoothK = 0.26;
        break;
      }
      case 'dash': {
        hipsPos = { x: 0, y: -0.16, z: 0.10 };
        hipsYaw = 0.18; lean = 0.46; bob = -0.10;
        thL = d(0.22, -0.90, 0.80); shL = d(0.08, -0.92, -0.28);
        thR = d(-0.22, -0.88, -0.72); shR = d(-0.08, -0.82, -0.80);
        upL = d(0.60, -0.58, -0.58); upR = d(-0.60, -0.58, -0.58);
        foreL = d(0.22, -0.20, 0.94); foreR = d(-0.22, -0.20, 0.94);
        smoothK = 0.52;
        break;
      }
      case 'jump':
        hipsPos = { x: 0, y: 0.04, z: 0 };
        thL = d(0.16, -0.88, 0.82); shL = d(0.08, -0.95, 0.12);
        thR = d(-0.16, -0.95, 0.30); shR = d(-0.08, -0.92, -0.28);
        upL = d(0.46, -0.56, 0.36); upR = d(-0.46, -0.56, 0.36);
        foreL = d(0.16, 0.56, 0.80); foreR = d(-0.16, 0.56, 0.80);
        smoothK = 0.38;
        break;
      case 'block':
        hipsPos = { x: 0, y: -0.10, z: -0.04 };
        lean = -0.12; bob = -0.05;
        upL = d(0.24, -0.44, 0.72); upR = d(-0.24, -0.44, 0.72);
        foreL = d(0.34, 0.76, 0.54); foreR = d(-0.34, 0.76, 0.54);
        thL = d(0.32, -0.92, 0.42); thR = d(-0.28, -0.92, -0.34);
        smoothK = 0.55;
        break;
      case 'hurt_light': {
        const snap = clamp(this.hitT / Math.max(0.05, this.hitLen), 0, 1);
        hipsPos = { x: 0, y: -0.06, z: -0.05 * snap };
        lean = -0.20 - 0.10 * snap; jawOpen = 0.16 + 0.10 * snap;
        spine = d(0, 1, -0.18 * snap); spine1 = d(0, 1, -0.12 * snap);
        head = d(0.08 * snap, 1, -0.28 * snap);
        upL = d(0.68, -0.34, -0.34 - 0.18 * snap); foreL = d(0.30, 0.20, 0.90);
        upR = d(-0.64, -0.38, -0.30); foreR = d(-0.30, 0.24, 0.90);
        smoothK = 0.55;
        break;
      }
      case 'hurt_heavy': {
        /* Heavy hit: deep flinch, head snaps back, arms fly back. */
        const snap = clamp(this.hitT / Math.max(0.05, this.hitLen), 0, 1);
        const s2 = snap * snap;
        hipsPos = { x: 0, y: -0.10, z: -0.14 * snap };
        lean = -0.34 - 0.26 * s2; bob = -0.02; jawOpen = 0.34;
        spine = d(0, 1, -0.34 * snap); spine1 = d(0, 1, -0.26 * snap); spine2 = d(0, 1, -0.18 * snap);
        neck = d(0, 1, -0.25 * snap);
        head = d(0.14 * snap, 1, -0.62 * s2);
        upL = d(0.80, -0.14, -0.58); foreL = d(0.42, -0.10, 0.90);
        upR = d(-0.74, -0.22, -0.62); foreR = d(-0.38, -0.06, 0.92);
        thL = d(0.30, -0.90, 0.24); thR = d(-0.26, -0.90, -0.20);
        smoothK = 0.62;
        break;
      }
      case 'hurt_break': {
        /* Guard broken: the arms fly open and the chest is exposed. */
        const snap = clamp(this.hitT / Math.max(0.05, this.hitLen), 0, 1);
        hipsPos = { x: 0, y: -0.16, z: 0.02 };
        lean = -0.30; bob = -0.06; jawOpen = 0.30;
        spine = d(0, 1, -0.22 * snap); head = d(0, 1, -0.45 * snap);
        upL = d(0.92, 0.18 * snap - 0.10, -0.30); foreL = d(0.70, 0.55, 0.44);
        upR = d(-0.92, 0.18 * snap - 0.10, -0.30); foreR = d(-0.70, 0.55, 0.44);
        handL = d(0.30, 0.80, 0.50); handR = d(-0.30, 0.80, 0.50);
        thL = d(0.34, -0.88, 0.30); thR = d(-0.30, -0.88, -0.28);
        smoothK = 0.58;
        break;
      }
      case 'hurt':
        hipsPos = { x: 0, y: -0.06, z: -0.08 };
        lean = -0.36; jawOpen = 0.24;
        upL = d(0.76, -0.22, -0.48); foreL = d(0.36, 0.10, 0.92);
        upR = d(-0.76, -0.22, -0.48); foreR = d(-0.36, 0.10, 0.92);
        spine = d(0, 1, -0.26); spine1 = d(0, 1, -0.18);
        smoothK = 0.65;
        break;
      case 'ko':
        hipsPos = { x: 0, y: -0.1, z: -0.08 };
        upL = d(0.65, -0.70, -0.24); foreL = d(0.30, -0.30, 0.90);
        upR = d(-0.65, -0.70, -0.24); foreR = d(-0.30, -0.30, 0.90);
        thL = d(0.24, -1, 0.24); thR = d(-0.24, -1, -0.20);
        smoothK = 0.35;
        break;
      case 'attack': {
        if (!this.atk) break;
        const e = this.attackProgress();
        const ext = e < 0.40 ? e / 0.40 : Math.max(0, 1 - (e - 0.40) / 0.60);
        const k = this.atkKind;
        smoothK = 0.68;
        if (k === 'jab1' || k === 'airLight') {
          hipsYaw = -0.46 * ext; hipsPos = { x: 0, y: -0.04 * ext, z: 0.06 * ext };
          upL = mix(d(0.45, -0.70, 0.42), d(0.06, -0.16, 1.0), ext);
          foreL = mix(d(0.16, 0.42, 0.89), d(0.02, 0.04, 1.0), ext);
          yaw = -0.30 * ext; lean = 0.12 * ext;
        } else if (k === 'jab2') {
          hipsYaw = 0.50 * ext; hipsPos = { x: 0, y: -0.05 * ext, z: 0.07 * ext };
          upR = mix(d(-0.45, -0.70, 0.42), d(-0.04, -0.14, 1.0), ext);
          foreR = mix(d(-0.16, 0.42, 0.89), d(-0.02, 0.04, 1.0), ext);
          yaw = 0.36 * ext; lean = 0.16 * ext;
        } else if (k === 'jab3' || k === 'lunge') {
          hipsYaw = 0.62 * ext; hipsPos = { x: 0, y: -0.10 * ext, z: 0.14 * ext };
          upR = mix(d(-0.40, -0.68, 0.45), d(-0.04, -0.08, 1.0), ext);
          foreR = mix(d(-0.16, 0.42, 0.89), d(-0.02, 0.02, 1.0), ext);
          upL = d(0.60, -0.58, -0.52);
          yaw = 0.52 * ext; lean = 0.28 * ext; jawOpen = 0.18 * ext;
        } else if (k === 'heavy' || k === 'airHeavy') {
          hipsYaw = -0.54 * ext; hipsPos = { x: 0, y: 0.04 * ext, z: 0.04 * ext };
          thR = mix(d(-0.24, -1, -0.06), d(-0.06, 0.32, 1.0), ext);
          shR = mix(d(-0.10, -1, -0.34), d(-0.04, 0.08, 1.0), ext);
          lean = -0.28 * ext; jawOpen = 0.16 * ext;
        } else if (k === 'sweep') {
          hipsPos = { x: 0, y: -0.38 * ext, z: 0 };
          bob = -0.22 * ext; lean = -0.28 * ext;
          thR = mix(d(-0.24, -1, -0.06), d(-0.24, -0.18, 1.0), ext);
          shR = mix(d(-0.10, -1, -0.34), d(-0.12, -0.16, 1.0), ext);
          hipsYaw = Math.sin(Math.PI * Math.min(1, e)) * 1.1;
          yaw = hipsYaw * 0.5;
        } else if (k === 'rush') {
          hipsYaw = 0.55 * ext; hipsPos = { x: 0, y: -0.14 * ext, z: 0.14 * ext };
          upR = mix(d(-0.40, -0.70, 0.45), d(-0.04, -0.10, 1.0), ext);
          foreR = d(-0.02, 0.02, 1.0);
          upL = d(0.45, -0.50, -0.65); lean = 0.38 * ext; jawOpen = 0.24 * ext;
          thL = d(0.32, -0.92, 0.62); thR = d(-0.22, -0.92, -0.54);
        } else if (k === 'upper') {
          hipsPos = { x: 0, y: -0.16 * (1 - ext) + 0.08 * ext, z: 0.06 * ext };
          hipsYaw = 0.56 * ext;
          upR = mix(d(-0.36, -0.88, 0.40), d(-0.06, 0.90, 0.42), ext);
          foreR = mix(d(-0.16, 0.30, 0.94), d(-0.03, 0.96, 0.22), ext);
          lean = 0.16 * ext; yaw = 0.42 * ext; jawOpen = 0.26 * ext;
        } else if (k === 'spin') {
          hipsYaw = e * Math.PI * 2;
          yaw = 0;
          thR = mix(d(-0.24, -1, -0.06), d(-0.82, 0.12, 0.56), ext);
          shR = mix(d(-0.10, -1, -0.34), d(-0.72, 0.08, 0.68), ext);
          lean = -0.22; jawOpen = 0.20 * ext;
        } else if (k === 'wave' || k === 'grab') {
          hipsPos = { x: 0, y: -0.12 * ext, z: 0.10 * ext };
          upL = mix(d(0.55, -0.72, 0.42), d(0.18, -0.18, 1.0), ext);
          upR = mix(d(-0.55, -0.72, 0.42), d(-0.18, -0.18, 1.0), ext);
          foreL = mix(d(0.16, 0.42, 0.89), d(0.05, 0.04, 1.0), ext);
          foreR = mix(d(-0.16, 0.42, 0.89), d(-0.05, 0.04, 1.0), ext);
          lean = 0.22 * ext; jawOpen = 0.22 * ext;
        } else if (k === 'dive') {
          lean = 0.46; hipsYaw = -0.2;
          thR = d(-0.12, -0.52, 0.86); shR = d(-0.06, -0.52, 0.86);
          upL = d(0.55, 0.25, -0.75); upR = d(-0.55, 0.25, -0.75);
          jawOpen = 0.22;
        } else if (k === 'super') {
          hipsYaw = Math.sin(e * Math.PI * 3) * 0.65;
          hipsPos = { x: 0, y: -0.16 * (1 - ext) + 0.04 * ext, z: 0.14 * ext };
          upL = mix(d(0.68, 0.72, -0.25), d(0.12, -0.32, 1.0), ext);
          upR = mix(d(-0.68, 0.72, -0.25), d(-0.12, -0.32, 1.0), ext);
          foreL = mix(d(0.22, 0.82, 0.28), d(0.04, 0.04, 1.0), ext);
          foreR = mix(d(-0.22, 0.82, 0.28), d(-0.04, 0.04, 1.0), ext);
          lean = 0.28 * ext; jawOpen = 0.36;
        }
        break;
      }
    }

    const wind = Math.sin(elapsed * 4.2 + this.bobPhase) * 0.24 + clamp(-this.vx * 0.10, -0.55, 0.55);
    const clothDir = d(0, -1, -0.22 + wind);

    // Normalized Mixamo keys (NO colons — matches GLTFLoader's sanitized bone names!)
    const aims = {
      mixamorighips: hipsDir,
      mixamorigspine: spine,
      mixamorigspine1: spine1,
      mixamorigspine2: spine2,
      mixamorigneck: neck,
      mixamorighead: head,
      mixamorigleftshoulder: shldL,
      mixamorigrightshoulder: shldR,
      mixamorigleftarm: upL, mixamorigleftforearm: foreL,
      mixamorigrightarm: upR, mixamorigrightforearm: foreR,
      mixamorigleftupleg: thL, mixamorigleftleg: shL, mixamorigleftfoot: foL,
      mixamorigrightupleg: thR, mixamorigrightleg: shR, mixamorigrightfoot: foR,
      mixamoriglefthand: handL, mixamorigrighthand: handR,
      mixamorigfrontcloth1: clothDir,
    };
    applyAims(this.bones, aims, smoothK, hipsPos, hipsYaw, jawOpen, this.dt);
    rig.body.rotation.set(lean, yaw, 0);
    rig.body.position.y = bob;
  }
}

/* ============================ 9. WORLD (PROJECTILES & ORBS) ============================ */
const projectiles = [];
const orbs = [];
const orbGeo = new THREE.OctahedronGeometry(0.42, 0);
const projGeo = new THREE.TorusGeometry(0.46, 0.14, 10, 20);
let orbTimer = 7.0;

function spawnProjectile(owner) {
  const col = owner.pal.slash;
  const g = new THREE.Group();
  const core = new THREE.Mesh(projGeo, new THREE.MeshBasicMaterial({
    color: col, transparent: true, opacity: 0.94, blending: THREE.AdditiveBlending,
  }));
  core.rotation.y = Math.PI / 2; g.add(core);
  const inner = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 12),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95 }));
  g.add(inner);
  g.position.set(owner.x + owner.facing * 1.15, owner.y + 1.32, owner.z);
  scene.add(g);
  projectiles.push({
    owner, mesh: g, facing: owner.facing, color: col,
    vx: owner.facing * 11.4, life: 1.55,
  });
  spawnBurst(g.position.x, g.position.y, g.position.z, col, 10, 3.2);
  AUDIO.wave();
}

function updateProjectiles(dt, p1, p2) {
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const pr = projectiles[i];
    pr.life -= dt;
    pr.mesh.position.x += pr.vx * dt;
    pr.mesh.rotation.x += dt * 12;
    pr.mesh.scale.setScalar(1 + Math.sin(elapsed * 26) * 0.1);
    if (Math.random() < dt * 20) spawnBurst(pr.mesh.position.x, pr.mesh.position.y, pr.mesh.position.z, pr.color, 1, 1.4, 0.7);

    // Check clash with opposing projectile
    let dead = pr.life <= 0 || Math.abs(pr.mesh.position.x) > ARENA_X + 3;
    if (!dead) {
      for (let j = i - 1; j >= 0; j--) {
        const o = projectiles[j];
        if (o.owner === pr.owner) continue;
        if (pr.mesh.position.distanceTo(o.mesh.position) < 1.15) {
          const cx = (pr.mesh.position.x + o.mesh.position.x) / 2;
          const cy = (pr.mesh.position.y + o.mesh.position.y) / 2;
          const cz = (pr.mesh.position.z + o.mesh.position.z) / 2;
          spawnRing(cx, cy, cz, 0xffe066, 4.2, 0.34, true);
          spawnBurst(cx, cy, cz, 0xffffff, 18, 5.2);
          showStamp('拮抗', 'CLASH!', 'gold', 0.55);
          AUDIO.clang(1.1); shake = Math.max(shake, 5);
          scene.remove(o.mesh); projectiles.splice(j, 1); i--;
          dead = true; break;
        }
      }
    }

    // Check hit against opposing fighter (combat only — cutscene projectiles are visual)
    if (!dead && G.phase === 'fight') {
      const def = pr.owner === p1 ? p2 : p1;
      if (def.state !== 'ko' &&
          Math.abs(def.x - pr.mesh.position.x) < 0.92 &&
          Math.abs(def.z - pr.mesh.position.z) < 1.05 &&
          def.y < 2.2) {
        const fakeAtk = { dmg: 11, kb: 4.8, lift: 1.8, hitstun: 0.34, heavyHit: true };
        const res = def.takeHit(fakeAtk.dmg, pr.facing, fakeAtk, pr.owner);
        if (res !== 'whiff') {
          onImpact(pr.owner, def, res, pr.mesh.position.x, pr.mesh.position.y, pr.mesh.position.z);
          dead = true;
        }
      }
    }

    if (dead) {
      scene.remove(pr.mesh);
      projectiles.splice(i, 1);
    }
  }
}

function spawnOrb() {
  if (orbs.length >= 2) return;
  const type = ORB_KEYS[Math.floor(Math.random() * ORB_KEYS.length)];
  const info = ORB_TYPES[type];
  const ox = (Math.random() * 2 - 1) * (ARENA_X - 2.6);
  const oz = (Math.random() * 2 - 1) * (ARENA_Z - 0.9);
  const g = new THREE.Group(); g.position.set(ox, 0, oz);
  const core = new THREE.Mesh(orbGeo, new THREE.MeshBasicMaterial({ color: info.color }));
  core.position.y = 1.1; g.add(core);
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.36, 4.2, 10, 1, true),
    new THREE.MeshBasicMaterial({ color: info.color, transparent: true, opacity: 0.22, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  beam.position.y = 2.1; g.add(beam);
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.55, 0.72, 24),
    new THREE.MeshBasicMaterial({ color: info.color, side: THREE.DoubleSide, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; g.add(ring);
  scene.add(g);
  orbs.push({ type, g, core, ring, x: ox, z: oz, life: 14.0 });
  spawnRing(ox, 0.08, oz, info.color, 2.8, 0.38);
}

function clearWorldFX() {
  for (const pr of projectiles) scene.remove(pr.mesh);
  projectiles.length = 0;
  for (const o of orbs) scene.remove(o.g);
  orbs.length = 0;
  orbTimer = 7.5;
}

function updateOrbs(dt, p1, p2) {
  orbTimer -= dt;
  if (orbTimer <= 0 && G.phase === 'fight') {
    orbTimer = ORB_INTERVAL + Math.random() * 3.5;
    spawnOrb();
  }
  for (let i = orbs.length - 1; i >= 0; i--) {
    const o = orbs[i]; o.life -= dt;
    o.core.rotation.y += dt * 2.6;
    o.core.rotation.x += dt * 1.4;
    o.core.position.y = 1.1 + Math.sin(elapsed * 4.2 + i) * 0.22;
    o.ring.scale.setScalar(1 + Math.sin(elapsed * 6) * 0.12);

    let taken = o.life <= 0;
    for (const f of [p1, p2]) {
      if (f.state !== 'ko' && Math.hypot(f.x - o.x, f.z - o.z) < 1.15 && f.y < 1.8) {
        f.grantOrb(o.type);
        taken = true; break;
      }
    }
    if (taken) { scene.remove(o.g); orbs.splice(i, 1); }
  }
}

/* ============================ 10. COMBAT ============================ */
const p1 = new Fighter(ROSTER[0], -3.2);
const p2 = new Fighter(ROSTER[1],  3.2);

function pushApart(a, b) {
  const dx = b.x - a.x, dz = b.z - a.z;
  const dist = Math.hypot(dx, dz);
  const minD = BODY_R * 1.9;
  if (dist < minD) {
    const pen = minD - dist;
    const nx = dist > 0.01 ? dx / dist : 1;
    const nz = dist > 0.01 ? dz / dist : 0;
    a.x -= nx * pen * 0.5; a.z -= nz * pen * 0.5;
    b.x += nx * pen * 0.5; b.z += nz * pen * 0.5;
    a.clampArena(false); b.clampArena(false);
  }
}

function meleeHit(att, def, A) {
  if (!A || A.projectile) return false;
  const fwd = (def.x - att.x) * att.facing;
  if (fwd < -0.45 || fwd > A.reach + BODY_R) return false;
  if (Math.abs(def.z - att.z) > A.zTol + BODY_R * 0.85) return false;
  const lo = att.y + (A.lim === 'leg' ? 0.0 : 0.85);
  const hi = att.y + (A.isSuper ? 3.2 : 2.55);
  return !(def.y + BODY_H < lo || def.y > hi);
}

function onImpact(att, def, res, cx, cy, cz) {
  if (cx === undefined) {
    cx = (att.x + def.x) / 2;
    cy = def.y + 1.4;
    cz = (att.z + def.z) / 2;
  }
  if (res === 'parry') {
    spawnRing(cx, cy, cz, 0xffe066, 5.2, 0.36, true);
    spawnRing(cx, 0.1, cz, 0xffffff, 4.4, 0.34);
    spawnBurst(cx, cy, cz, 0xfff0a0, 22, 6.2);
    screenFlash(0.32, '#fff5cc');
    showSpeedlines(0.32, false);
    triggerImpactFrame(0.06);
    showStamp('弾き', 'PERFECT PARRY', 'gold', 0.65);
    shake = 7; G.hitstop = HITSTOP_PARRY;
    AUDIO.clang(1.08);
    return;
  }
  if (res === 'block') {
    spawnBurst(cx, cy, cz, 0x8ef2ff, 8, 3.2);
    shake = 3; G.hitstop = HITSTOP_BLOCK;
    AUDIO.block();
    return;
  }
  if (res === 'break') {
    spawnRing(cx, cy, cz, 0xffd23f, 5.4, 0.42, true);
    spawnBurst(cx, cy, cz, 0xffb347, 26, 6.2);
    screenFlash(0.30, '#ffcb6b');
    showStamp('崩し', 'GUARD BREAK!', 'gold', 0.78);
    shake = 8; G.hitstop = HITSTOP_BREAK;
    AUDIO.guardBreak();
    return;
  }
  if (res === 'armor') {
    spawnBurst(cx, cy, cz, 0xa8d8ff, 12, 3.8);
    def.say('ARMOR', 0.45);
    shake = 3; G.hitstop = 0.03;
    AUDIO.block();
    return;
  }

  att.combo++; att.comboT = COMBO_RESET_T;
  /* JoJo sound for P1 on every 5th hit of a combo: a great combo */
  if (att.id === 0 && att.combo % 5 === 0) playJojoSfx();
  const heavy = att.atk && att.atk.heavyHit;
  spawnBurst(cx, cy, cz, att.pal.slash, heavy ? 20 : 12, heavy ? 5.6 : 4.0);
  spawnBurst(cx, cy, cz, 0xffffff, heavy ? 8 : 4, 6.2);
  if (heavy || res === 'ko') spawnRing(cx, cy, cz, att.pal.slash, res === 'ko' ? 6.8 : 3.8, 0.32, true);

  if (res === 'counter') {
    showStamp('反撃', 'COUNTER!', 'cyan', 0.52);
    att.meter = Math.min(MAX_METER, att.meter + 8);
  }
  if (res === 'grab') {
    showStamp('投', 'GUARD BREAK THROW', 'gold', 0.65);
  }
  if (res === 'ko') {
    screenFlash(0.55, '#fff0e6');
    showSpeedlines(0.95, true);
    triggerImpactFrame(0.14);
    showStamp('忍殺', 'DECISIVE BLOW', '', 1.65);
    elBlood.classList.add('deathblow');
    shake = 14; G.hitstop = HITSTOP_KO;
    timeScale = 0.25; G.slowMoT = 0.95;
    AUDIO.ko();
  } else {
    shake = Math.max(shake, heavy ? 7.5 : 4.0);
    G.hitstop = heavy ? HITSTOP_HEAVY : HITSTOP_LIGHT;
    if (heavy) AUDIO.hitHeavy(); else AUDIO.hitLight();
  }
}

function resolveCombat(a, b) {
  // Check blade/gauntlet simultaneous clash!
  if (a.state === 'attack' && b.state === 'attack' && a.phase === 'active' && b.phase === 'active' &&
      !a.atkHasHit && !b.atkHasHit && a.atk && b.atk && !a.atk.projectile && !b.atk.projectile) {
    if (meleeHit(a, b, a.atk) && meleeHit(b, a, b.atk)) {
      a.atkHasHit = b.atkHasHit = true;
      const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2 + 1.35, cz = (a.z + b.z) / 2;
      a.vx = -a.facing * 5.8; b.vx = -b.facing * 5.8;
      a.state = 'hurt'; a.hurtT = 0.20; b.state = 'hurt'; b.hurtT = 0.20;
      spawnRing(cx, cy, cz, 0xfff0a0, 5.8, 0.36, true);
      spawnBurst(cx, cy, cz, 0xffd966, 26, 7.0);
      screenFlash(0.35, '#fff6cc');
      showStamp('激突', 'CLASH!', 'gold', 0.65);
      shake = 9; G.hitstop = 0.14; AUDIO.clash();
      return;
    }
  }

  for (const [att, def] of [[a, b], [b, a]]) {
    if (att.state !== 'attack' || att.phase !== 'active' || att.atkHasHit || !att.atk) continue;
    if (att.atk.projectile || def.state === 'ko') continue;
    if (meleeHit(att, def, att.atk)) {
      att.atkHasHit = true;
      const res = def.takeHit(att.atk.dmg, att.facing, att.atk, att);
      if (res !== 'whiff') {
        att.meter = Math.min(MAX_METER, att.meter + (res === 'block' ? 3 : att.atk.dmg * METER_DEAL));
        onImpact(att, def, res);
      }
    }
  }
}

/* ============================ 11. AI (OPTIONAL P2) ============================ */
const AI = { enabled: false, thinkT: 0, mode: 'approach', strafeDir: 1 };

function buildAIInput(me, foe, dt) {
  const inp = { ...NEUTRAL };
  AI.thinkT -= dt;
  const dx = foe.x - me.x, dz = foe.z - me.z;
  const distX = Math.abs(dx), distZ = Math.abs(dz);
  const towardKey = dx > 0 ? 'right' : 'left';
  const awayKey = dx > 0 ? 'left' : 'right';

  // Opportunistically grab nearby orb
  if (orbs.length > 0 && distX > 2.2) {
    const o = orbs[0];
    if (Math.hypot(o.x - me.x, o.z - me.z) < 4.5) {
      inp[o.x > me.x ? 'right' : 'left'] = true;
      inp[o.z > me.z ? 'down' : 'up'] = true;
      return inp;
    }
  }

  if (AI.thinkT <= 0) {
    AI.thinkT = 0.18 + Math.random() * 0.25;
    AI.strafeDir = Math.random() > 0.5 ? 1 : -1;
    if (foe.state === 'attack' && distX < 2.6 && Math.random() < 0.55) AI.mode = 'defend';
    else if (distX < 2.2) AI.mode = Math.random() < 0.22 ? 'grab' : 'brawl';
    else if (distX > 4.2 && Math.random() < 0.35) AI.mode = 'zone';
    else AI.mode = 'approach';
  }

  // Z alignment
  if (distZ > 0.65) inp[dz > 0 ? 'down' : 'up'] = true;

  if (me.meter >= SUPER_COST && distX < 2.5 && Math.random() < dt * 2.5) { inp.super = true; return inp; }
  if (me.hp < 45 && me.meter >= COST_OVERDRIVE && !me.buffs.overdrive && Math.random() < dt * 1.8) {
    inp.overdrive = true; return inp;
  }

  if (AI.mode === 'defend') {
    inp.block = true;
    inp.blockEdge = Math.random() < 0.2;
  } else if (AI.mode === 'zone' && me.meter >= COST_WAVE) {
    inp[awayKey] = true;
    inp.special = Math.random() < dt * 3.5;
  } else if (AI.mode === 'grab') {
    inp[towardKey] = distX > 1.3;
    if (distX < 1.5) inp.grab = true;
  } else if (AI.mode === 'brawl') {
    if (me.state === 'attack' && me.atkHasHit) {
      if (me.atkKind === 'jab1') inp.light = true;
      else if (me.atkKind === 'jab2') inp.light = Math.random() < 0.7;
      else if (Math.random() < 0.45) inp.heavy = true;
      else inp.special = true;
    } else if (Math.random() < dt * 6.0) {
      if (Math.random() < 0.62) inp.light = true;
      else inp.heavy = true;
    } else {
      inp[towardKey] = distX > 1.6;
    }
  } else {
    inp[towardKey] = true;
    if (distX > 3.6 && me.dashCd <= 0 && Math.random() < dt * 1.8) {
      inp.dash = true; inp.dashDir = dx > 0 ? 1 : -1;
    } else if (distX > 2.4 && Math.random() < dt * 1.1) {
      inp.jump = true;
    }
  }
  return inp;
}

/* ============================ 12. CINEMATICS ============================ */
const G = {
  phase: 'title',   // title | story | round_story | intro | fight | ko | victory | match
  t: 0, cineT: 0, round: 1, wins: [0, 0], lastWinner: -1,
  timer: ROUND_TIME, hitstop: 0, slowMoT: 0, superMoodT: 0, banner: '', winner: -1,
  clashFired: false, storyFlags: {},
};

const STORY_DURATION = 160; // 02:40 full anime prologue cutscene
const STORY_CHAPTERS = [0, 26, 54, 80, 108, 134];
const STORY_CHAPTER_NAMES = [
  'CHAPTER I  ·  THE OATH BEFORE THE FALL',
  'CHAPTER II  ·  THE NIGHT OF FIRE',
  'CHAPTER III  ·  THE FROZEN EXILE',
  'CHAPTER IV  ·  RETURN TO THE GATE',
  'CHAPTER V  ·  AURA AWAKENING',
  'FINAL ACT  ·  THE BROKEN OATH',
];

const elStoryCard = document.getElementById('story-card');
const elSubBox    = document.getElementById('sub-box');
const elSubSpk    = document.getElementById('sub-speaker');
const elSubLine   = document.getElementById('sub-line');
const elCineProg  = document.getElementById('cine-progress');
const elCineAct   = document.getElementById('cine-act');
const elCineTime  = document.getElementById('cine-time');

let cinePaused = false;
let lastBeatPulse = -1;

function fmtTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
}

function setCineUI(active) {
  document.body.classList.toggle('cine', active);
  if (!active) { elStoryCard.classList.remove('on'); elSubBox.classList.remove('on'); cinePaused = false; VOICE.stop(); }
}
function showStoryCard(ch, place, era) {
  document.getElementById('sc-chapter').textContent = ch;
  document.getElementById('sc-place').textContent = place;
  document.getElementById('sc-era').textContent = era;
  elStoryCard.classList.add('on');
}
function hideStoryCard() { elStoryCard.classList.remove('on'); }
function showSub(cls, spk, line, clip) {
  const c = cls || 'narr';
  elSubSpk.className = c;
  elSubSpk.textContent = spk || '';
  elSubLine.textContent = line || '';
  elSubBox.classList.add('on');
  /* One voice for a guy: P1 speaks only Jotaro clips, P2 speaks only DIO
     clips. The narrator keeps his own voice as the only fallback. */
  if (clip) VOICE.clip(clip);
  else if (c !== 'p1' && c !== 'p2') VOICE.speak(c, line);
}
function hideSub() { elSubBox.classList.remove('on'); }

/* Every spoken line drives acting poses for BOTH fighters, and plays a real
   Jotaro / DIO voice clip from the voice pack (v: clip name). */
const STORY_SUB_CUES = [
  { t: 4.4,   c: 'narr', s: 'CAIRO  ·  THE MANSION', l: 'Midnight. The blood moon is high. Two sworn enemies meet in the dark.', v: 'n1', p1: 'act_talk_calm', p2: 'act_talk_calm' },
  { t: 9.0,   c: 'p1',   s: 'JOTARO KUJO  ·  AZURE-01', l: '"Your stand has a lot in common with my Star Platinum. We are not long range fighters, but we have incredible power and precision."', v: 'j07', p1: 'act_talk_point', p2: 'act_talk_calm' },
  { t: 17.0,  c: 'p2',   s: 'DIO BRANDO  ·  CRIMSON-X', l: '"You are next, Jotaro. Time to die!"', v: 'd203', p1: 'act_talk_calm', p2: 'act_command' },
  { t: 22.0,  c: 'p1',   s: 'JOTARO KUJO  ·  AZURE-01', l: '"I have to move closer, if I wanna beat your sorry ass to a pulp."', v: 'j05', p1: 'act_chest_vow', p2: 'act_command' },

  { t: 27.0,  c: 'narr', s: 'CHRONICLE', l: 'The night caught fire. Avdol fell. Kakyoin fell. The old man gave his life for one secret.', v: 'n2', p1: 'cine_stance', p2: 'act_turn_away' },
  { t: 34.5,  c: 'p2',   s: 'DIO BRANDO  ·  CRIMSON-X', l: '"Oh... So you still want to fight? It would appear pigheadedness runs in the family. How ungrateful can you be? You are blatantly ignoring your grandfather’s wishes, even after he gave his life to tell you about the power of The World."', v: 'd204', p1: 'cine_stance', p2: 'act_turn_away' },
  { t: 52.5,  c: 'p1',   s: 'JOTARO KUJO  ·  AZURE-01', l: '"Damn you..."', v: 'j03', p1: 'act_rage_charge', p2: 'cine_stance' },

  { t: 56.0,  c: 'narr', s: 'CHRONICLE', l: 'Winter closes in. He waits in the frozen dark, and the smoke still clings to his armor.', v: 'n3', p1: 'cine_defeat', p2: 'cine_victory' },
  { t: 62.0,  c: 'p1',   s: 'JOTARO KUJO  ·  AZURE-01', l: '"Wait, are you serious? All you did was give me a love tap on the leg. And you ripped my twenty-thousand yen pants."', v: 'j08', p1: 'act_chest_vow', p2: 'cine_victory' },
  { t: 69.5,  c: 'p2',   s: 'DIO BRANDO  ·  CRIMSON-X', l: '"If I am being honest, I have always wanted to see how much stronger The World is compared with Star Platinum. But it seems pointless to compare them now."', v: 'd207', p1: 'cine_stance', p2: 'cine_victory' },

  { t: 81.5,  c: 'narr', s: 'CHRONICLE', l: 'Tonight, under the blood moon, the last duel begins at the Gate of Embers.', v: 'n4', p1: 'cine_walk', p2: 'cine_walk' },
  { t: 87.0,  c: 'p1',   s: 'JOTARO KUJO  ·  AZURE-01', l: '"DIO!"', v: 'j04', p1: 'act_talk_point', p2: 'cine_walk' },
  { t: 89.0,  c: 'p2',   s: 'DIO BRANDO  ·  CRIMSON-X', l: '"For the life of me, I cannot figure out why you Joestars are so stubborn. Fine, I shall accept your cheap provocation. Let our comparison resume."', v: 'd208', p1: 'cine_stance', p2: 'act_turn_away' },
  { t: 100.5, c: 'p2',   s: 'DIO BRANDO  ·  CRIMSON-X', l: '"Really? Okay then, by all means come closer."', v: 'd205', p1: 'act_rage_charge', p2: 'act_turn_away' },
  { t: 105.6, c: 'p1',   s: 'JOTARO KUJO  ·  AZURE-01', l: '"ORA!"', v: 'j06', p1: 'act_rage_charge', p2: 'cine_stance' },

  { t: 110.5, c: 'p2',   s: 'DIO BRANDO  ·  CRIMSON-X', l: '"Comparing our punching speed?"', v: 'd211', p1: 'act_aura_charge', p2: 'act_rage_charge' },
  { t: 115.0, c: 'p1',   s: 'JOTARO KUJO  ·  AZURE-01', l: '"ORA ORA ORA ORA ORA ORA ORA ORA!"', v: 'j11', p1: 'act_aura_charge', p2: 'act_aura_charge' },
  { t: 119.0, c: 'p2',   s: 'DIO BRANDO  ·  CRIMSON-X', l: '"MUDA MUDA MUDA MUDA MUDA MUDA MUDA MUDA MUDA MUDA MUDA MUDA!"', v: 'd212', p1: 'act_aura_charge', p2: 'act_aura_charge' },
  { t: 125.0, c: 'p1',   s: 'JOTARO KUJO  ·  AZURE-01', l: '"ORA ORA ORA ORA ORA ORA ORA ORA ORA ORA ORA ORA ORA ORA ORA!"', v: 'j13', p1: 'act_aura_charge', p2: 'act_aura_charge' },
  { t: 130.5, c: 'narr', s: 'CHRONICLE', l: 'Two fists. One future. One last clash.', v: 'n5', p1: 'cine_stance', p2: 'cine_stance' },
];
const PROLOGUE_CLIP_KEYS = STORY_SUB_CUES.map(c => c.v).filter(Boolean);

/* Victory lines. P1 speaks the Jotaro clips, P2 speaks the DIO clips.
   Each fighter walks his own list in order, so a line is not repeated until
   all the lines of that fighter have been used. d = length in seconds. */
const WIN_LINES = {
  0: [
    { v: 'j10', d: 2.00,  l: '“ORA! ORA!”' },
    { v: 'j06', d: 0.90,  l: '“ORA!”' },
    { v: 'j11', d: 2.73,  l: '“ORA ORA ORA ORA ORA ORA ORA ORA!”' },
    { v: 'j13', d: 4.23,  l: '“ORA ORA ORA ORA ORA ORA ORA ORA ORA ORA ORA ORA ORA ORA ORA ORA ORA ORA ORA ORA ORA ORA ORA ORA ORA ORA ORA!”' },
    { v: 'j04', d: 0.76,  l: '“DIO!”' },
    { v: 'j05', d: 3.45,  l: '“I have to move closer, if I wanna beat your sorry ass to a pulp.”' },
    { v: 'j03', d: 1.20,  l: '“Damn you...”' }
  ],
  1: [
    { v: 'd212', d: 5.20, l: '“MUDA MUDA MUDA MUDA MUDA MUDA MUDA MUDA MUDA MUDA MUDA MUDA MUDA MUDA MUDA!”' },
    { v: 'd211', d: 3.67, l: '“Comparing our punching speed?”' },
    { v: 'd201', d: 3.87, l: '“Come now. Don’t worry. At least he’s joining Kakyoin.”' },
    { v: 'd205', d: 4.66, l: '“Really? Okay then, by all means come closer.”' },
    { v: 'd203', d: 4.19, l: '“You’re next, Jotaro. Time to die!”' },
    { v: 'd202', d: 5.25, l: '“Polnareff must be hiding around here somewhere. Though, I guess it doesn’t matter.”' }
  ]
};
const WIN_CLIP_KEYS = WIN_LINES[0].concat(WIN_LINES[1]).map(w => w.v);
const winLineStep = [0, 0];
function winnerLine(who) {
  const list = WIN_LINES[who];
  if (!list || !list.length) return null;
  const i = winLineStep[who] % list.length;
  winLineStep[who] = i + 1;
  return list[i];
}
const WINNER_SPEAKER = ['JOTARO KUJO  ·  AZURE-01', 'DIO BRANDO  ·  CRIMSON-X'];

const camPos = new THREE.Vector3(0, 3.8, 12.4);
const camLook = new THREE.Vector3(0, 1.5, 0);
let camTargetPos = new THREE.Vector3(0, 3.8, 12.4);
let camTargetLook = new THREE.Vector3(0, 1.5, 0);
let camTargetTilt = 0, camTilt = 0;

function snapCam(px, py, pz, lx, ly, lz, tilt) {
  camPos.set(px, py, pz); camTargetPos.set(px, py, pz);
  camLook.set(lx, ly, lz); camTargetLook.set(lx, ly, lz);
  camTilt = tilt || 0; camTargetTilt = tilt || 0;
}

function playActOneStory() {
  clearWorldFX();
  applyBiome(2, true); // Start Chapter I in Emerald Ruins (peaceful past!)
  p1.reset(false); p2.reset(false);
  p1.state = 'cine'; p2.state = 'cine';
  p1.x = -1.7; p1.z = -0.6; p1.facing = 1;
  p2.x =  1.7; p2.z = -0.6; p2.facing = -1;
  p1.cinePose = 'idle'; p2.cinePose = 'idle';
  G.phase = 'story'; G.cineT = 0; G.clashFired = false; G.storyFlags = {};
  G.round = 1; G.wins = [0, 0]; G.lastWinner = -1;
  cinePaused = false; lastBeatPulse = -1;
  timeScale = 1; elBlood.classList.remove('deathblow');
  document.body.classList.remove('title');
  setMood('story');
  setCineUI(true);
  snapCam(0, 8.6, 15.8, 0, 4.2, -10, 0);
  AUDIO.taiko(0.16);
  AUDIO.gong();
}

function jumpStoryChapter() {
  if (G.phase !== 'story') return;
  const next = STORY_CHAPTERS.find(s => s > G.cineT + 0.5);
  if (next === undefined) { skipCinematic(); return; }
  G.cineT = next;
  hideStoryCard(); hideSub(); VOICE.stop();
  clearWorldFX();
  AUDIO.taiko(0.14);
}

function skipCinematic() {
  hideStoryCard(); hideSub(); setCineUI(false);
  VOICE.stop();
  camTargetTilt = 0; cinePaused = false; speedT = 0;
  clearWorldFX();
  applyBiome(0, true); // Start Round I Duel in Gate of Embers!
  p1.cinePose = null; p2.cinePose = null;
  p1.state = 'idle'; p2.state = 'idle';
  p1.x = -3.2; p2.x = 3.2; p1.z = 0; p2.z = 0;
  p1.facing = 1; p2.facing = -1;
  timeScale = 1;
  startRoundIntro();
}

function startRoundIntro() {
  clearWorldFX();
  p1.reset(G.round > 1); p2.reset(G.round > 1);
  p1.cinePose = null; p2.cinePose = null;
  p1.state = 'idle'; p2.state = 'idle';
  camTargetTilt = 0;
  elBlood.classList.remove('deathblow');
  setMood(G.round >= 3 ? 'final' : 'fight');
  G.timer = ROUND_TIME; G.hitstop = 0; G.winner = -1; G.banner = '';
  G.phase = 'intro'; G.t = 1.9;
  AUDIO.gong();
}

function playRoundStory() {
  /* Short round beat only. Round 2 and later rounds never replay the
     prologue beats: the same Round I style exchange is used. */
  clearWorldFX();
  // Tekken / MK style: rotate to next biome automatically every round!
  applyBiome((biomeIdx + 1) % BIOMES.length, false);
  p1.reset(true); p2.reset(true);
  p1.state = 'cine'; p2.state = 'cine';
  p1.x = -3.4; p2.x = 3.4; p1.facing = 1; p2.facing = -1;
  p1.cinePose = 'cine_stance'; p2.cinePose = 'cine_stance';
  G.phase = 'round_story'; G.cineT = 0; G.storyFlags = {};
  setMood(G.round >= 3 ? 'final' : 'fight');
  setCineUI(true);
  AUDIO.taiko(G.round >= 3 ? 0.22 : 0.14);
}

function updateStoryCinematic(dt) {
  if (cinePaused) { p1.sync(); p2.sync(); return; }
  G.cineT += dt;
  const t = G.cineT;
  const fl = G.storyFlags;

  // Update live anime timeline bar
  let chIdx = 0;
  for (let i = 0; i < STORY_CHAPTERS.length; i++) if (t >= STORY_CHAPTERS[i]) chIdx = i;
  elCineProg.style.width = (clamp(t / STORY_DURATION, 0, 1) * 100).toFixed(2) + '%';
  elCineAct.textContent = STORY_CHAPTER_NAMES[chIdx];
  elCineTime.textContent = fmtTime(t) + ' / ' + fmtTime(STORY_DURATION);

  // Subtle rhythmic taiko tension pulse during dramatic chapters
  const pulseStep = chIdx >= 4 ? 1.0 : chIdx === 1 ? 1.6 : chIdx === 3 ? 2.2 : 0;
  if (pulseStep > 0 && Math.floor(t / pulseStep) !== lastBeatPulse) {
    lastBeatPulse = Math.floor(t / pulseStep);
    AUDIO.taiko(chIdx === 5 ? 0.11 : chIdx === 4 ? 0.08 : 0.055);
  }

  // Trigger timed anime dialogue cues
  for (let i = 0; i < STORY_SUB_CUES.length; i++) {
    const cue = STORY_SUB_CUES[i];
    const key = 'sub' + i;
    if (t >= cue.t && !fl[key]) {
      fl[key] = true;
      hideStoryCard();
      showSub(cue.c, cue.s, cue.l, cue.v);
      if (cue.p1) p1.cinePose = cue.p1;
      if (cue.p2) p2.cinePose = cue.p2;
    }
  }

  if (t < 26) {
    /* ---- CHAPTER I (0:00–0:26): EMERALD RUINS — THE OATH BEFORE THE FALL ---- */
    if (!fl.ch1) {
      fl.ch1 = true;
      applyBiome(2, true); setMood('fight');
      showStoryCard('第一章  ·  THE OATH BEFORE THE FALL', 'EMERALD RUINS', 'Three years before the siege — when brothers shared one vow');
      p1.x = -1.9; p1.z = -0.4; p1.facing = 1; p1.cinePose = 'idle';
      p2.x =  1.9; p2.z = -0.4; p2.facing = -1; p2.cinePose = 'idle';
      snapCam(0, 8.8, 16.5, 0, 4.2, -10, 0);
    }
    if (t < 5.0) {
      const k = t / 5.0;
      camTargetPos.set(Math.sin(k * 0.9) * 3.2, lerp(8.8, 2.8, k), lerp(16.5, 9.6, k));
      camTargetLook.set(0, lerp(4.6, 1.55, k), lerp(-10, -0.4, k));
      camTargetTilt = Math.sin(k * Math.PI) * 0.03;
    } else if (t < 15.5) {
      const k = (t - 5.0) / 10.5;
      const ang = -0.55 + k * 1.1;
      camTargetPos.set(Math.sin(ang) * 7.6, 2.0 + Math.sin(k * Math.PI) * 0.4, Math.cos(ang) * 7.6);
      camTargetLook.set(0, 1.55, -0.4);
      camTargetTilt = Math.sin(ang) * 0.04;
    } else {
      const k = (t - 15.5) / 10.5;
      p1.x = lerp(-1.9, -2.8, k * 0.5);
      p2.x = lerp( 1.9,  2.8, k * 0.5);
      camTargetPos.set(lerp(2.8, -2.4, k), 1.45, 5.2);
      camTargetLook.set(0, 1.62, -0.4);
      camTargetTilt = lerp(0.05, -0.05, k);
      if (t > 24.4 && !fl.ch1out) { fl.ch1out = true; screenFlash(0.6, '#ff6830'); AUDIO.clash(); }
    }
  } else if (t < 54) {
    /* ---- CHAPTER II (0:26–0:54): MAGMA SANCTUM — THE NIGHT OF FIRE ---- */
    const lt = t - 26;
    if (!fl.ch2) {
      fl.ch2 = true;
      applyBiome(1, true); setMood('final');
      showStoryCard('第二章  ·  THE NIGHT OF FIRE', 'MAGMA SANCTUM', 'The night Vexor broke the seal and burned the Northern Gate');
      p1.x = -3.6; p1.z = 0; p1.facing = 1; p1.cinePose = 'cine_stance';
      p2.x =  3.4; p2.z = 0; p2.facing = -1; p2.cinePose = 'cine_walk';
      snapCam(0, 4.6, 13.8, 0, 2.0, -4, 0.05);
      showSpeedlines(0.7, true);
      AUDIO.taiko(0.22);
    }
    if (lt < 5.0) {
      const k = lt / 5.0;
      camTargetPos.set(Math.sin(k * 1.4) * 3.8, lerp(4.6, 2.4, k), lerp(13.8, 8.8, k));
      camTargetLook.set(0, 1.7, -2);
      camTargetTilt = 0.06;
    } else if (lt < 16.5) {
      const k = (lt - 5.0) / 11.5;
      p2.x = lerp(3.4, 2.2, k);
      if (!fl.ch2shot) { fl.ch2shot = true; snapCam(p2.x - 2.6, 1.25, 3.6, p2.x, 1.72, 0, 0.09); }
      camTargetPos.set(p2.x - 2.8, 1.28, 3.9);
      camTargetLook.set(p2.x, 1.72, 0);
      camTargetTilt = 0.08;
      if (Math.random() < dt * 10) spawnBurst(p2.x, 1.1, 0, 0xff7b22, 1, 2.8, 0.8);
    } else if (lt < 21.8) {
      if (!fl.ch2kairo) {
        fl.ch2kairo = true;
        snapCam(p1.x + 2.4, 1.25, 3.5, p1.x, 1.68, 0, -0.09);
        showSpeedlines(0.55, false);
      }
      camTargetPos.set(p1.x + 2.4, 1.25, 3.5);
      camTargetLook.set(p1.x, 1.68, 0);
      camTargetTilt = -0.08;
    } else {
      // Vexor fires Ember Lance; Kairo parries/deflects it in a dramatic spark burst!
      if (!fl.ch2fire) {
        fl.ch2fire = true;
        p2.cinePose = 'cine_clash';
        spawnProjectile(p2);
        showSpeedlines(0.9, true);
        AUDIO.wave();
        snapCam(0, 2.2, 8.2, 0, 1.4, 0, -0.07);
      }
      if (lt > 22.8 && !fl.ch2deflect) {
        fl.ch2deflect = true;
        for (const pr of projectiles) scene.remove(pr.mesh);
        projectiles.length = 0;
        p1.cinePose = 'cine_clash';
        triggerImpactFrame(0.11);
        screenFlash(0.65, '#fff4cc');
        spawnRing(p1.x + 0.8, 1.35, 0, 0xffe066, 6.2, 0.5, true);
        spawnBurst(p1.x + 0.8, 1.35, 0, 0xffffff, 28, 7.2);
        showStamp('弾き', 'BETRAYAL', 'gold', 1.1);
        shake = 10; AUDIO.clash();
      }
      camTargetPos.set(lerp(0, -1.5, (lt - 21.8) / 6.2), 2.1, 7.8);
      camTargetLook.set(0, 1.4, 0);
      camTargetTilt = -0.06;
    }
  } else if (t < 80) {
    /* ---- CHAPTER III (0:54–1:20): FROST CITADEL — THE FROZEN EXILE ---- */
    const lt = t - 54;
    if (!fl.ch3) {
      fl.ch3 = true;
      clearWorldFX();
      applyBiome(3, true); setMood('fight');
      showStoryCard('第三章  ·  THE FROZEN EXILE', 'FROST CITADEL', 'Three winters of silence beneath the pale aurora');
      p1.x = -2.2; p1.z = 0; p1.facing = 1; p1.cinePose = 'cine_defeat';
      p2.x =  5.4; p2.z = -1.6; p2.facing = -1; p2.cinePose = 'cine_victory';
      snapCam(-2.2, 4.2, 10.2, -2.2, 1.3, 0, 0);
      AUDIO.gong();
    }
    if (lt < 11.5) {
      const k = lt / 11.5;
      if (lt > 8.5 && !fl.ch3rise) { fl.ch3rise = true; p1.cinePose = 'cine_stance'; }
      const ang = -0.6 + k * 1.15;
      camTargetPos.set(p1.x + Math.sin(ang) * 5.2, lerp(3.4, 1.5, k), Math.cos(ang) * 5.2);
      camTargetLook.set(p1.x, 1.35, 0);
      camTargetTilt = -0.03;
    } else if (lt < 18.0) {
      const k = (lt - 11.5) / 6.5;
      if (!fl.ch3k) {
        fl.ch3k = true;
        snapCam(p1.x + 2.4, 1.18, 3.2, p1.x, 1.62, 0, -0.07);
      }
      camTargetPos.set(p1.x + 2.4, 1.2 + k * 0.25, 3.1);
      camTargetLook.set(p1.x, 1.62, 0);
      camTargetTilt = -0.06;
    } else {
      const k = (lt - 18.0) / 8.0;
      if (!fl.ch3v) {
        fl.ch3v = true;
        snapCam(p2.x - 3.6, 1.3, 4.4, p2.x, 2.0, -1.6, 0.08);
      }
      camTargetPos.set(p2.x - 3.2, 1.45 + k * 0.6, 4.8);
      camTargetLook.set(p2.x, 1.9, -1.6);
      camTargetTilt = 0.075;
    }
  } else if (t < 108) {
    /* ---- CHAPTER IV (1:20–1:48): GATE OF EMBERS — PRESENT DAY ---- */
    const lt = t - 80;
    if (!fl.ch4) {
      fl.ch4 = true;
      clearWorldFX();
      applyBiome(0, true); setMood('story');
      showStoryCard('第四章  ·  RETURN TO THE GATE', 'THE GATE OF EMBERS', 'Present day — beneath the blood moon');
      p1.x = -6.2; p1.z = 0; p1.facing = 1; p1.cinePose = 'cine_walk';
      p2.x =  6.2; p2.z = 0; p2.facing = -1; p2.cinePose = 'cine_walk';
      snapCam(0, 9.6, 16.4, 0, 5.4, -10, 0);
      AUDIO.taiko(0.20);
    }
    if (lt < 5.4) {
      const k = lt / 5.4;
      camTargetPos.set(Math.sin(k * 0.8) * 3.0, lerp(9.6, 2.8, k), lerp(16.4, 10.6, k));
      camTargetLook.set(0, lerp(5.4, 1.5, k), lerp(-10, 0, k));
      p1.x = lerp(-6.2, -5.0, k); p2.x = lerp(6.2, 5.0, k);
      camTargetTilt = 0;
    } else if (lt < 16.8) {
      const k = (lt - 5.4) / 11.4;
      p1.x = lerp(-5.0, -3.5, k);
      if (!fl.ch4p1) { fl.ch4p1 = true; p1.cinePose = 'cine_walk'; p2.cinePose = 'cine_walk'; snapCam(p1.x + 2.2, 1.15, 3.2, p1.x + 0.1, 1.72, 0, -0.09); showSpeedlines(0.45, false); }
      camTargetPos.set(p1.x + 2.2, 1.18, 3.15);
      camTargetLook.set(p1.x + 0.1, 1.72, 0);
      camTargetTilt = -0.085;
    } else {
      const k = (lt - 16.8) / 11.2;
      p2.x = lerp(5.0, 3.5, k);
      if (!fl.ch4p2) { fl.ch4p2 = true; p1.cinePose = 'cine_stance'; p2.cinePose = 'cine_walk'; snapCam(p2.x - 2.2, 1.15, 3.2, p2.x - 0.1, 1.72, 0, 0.09); showSpeedlines(0.45, true); }
      camTargetPos.set(p2.x - 2.2, 1.18, 3.15);
      camTargetLook.set(p2.x - 0.1, 1.72, 0);
      camTargetTilt = 0.085;
    }
  } else if (t < 134) {
    /* ---- CHAPTER V (1:48–2:14): AURA AWAKENING ---- */
    const lt = t - 108;
    p1.x = -3.5; p2.x = 3.5; p1.z = 0; p2.z = 0;
    if (!fl.ch5) {
      fl.ch5 = true;
      p1.cinePose = 'act_aura_charge'; p2.cinePose = 'act_aura_charge';
      showStoryCard('第五章  ·  AURA AWAKENING', 'SHATTERED SKY', 'Two powers rise beneath the crimson moon');
      snapCam(0, 1.9, 8.8, 0, 1.45, 0, 0);
    }
    if (lt < 5.0) {
      const k = lt / 5.0;
      camTargetPos.set(0, lerp(1.9, 1.65, k), lerp(8.8, 6.2, k));
      camTargetLook.set(0, 1.45, 0);
      camTargetTilt = Math.sin(k * Math.PI) * 0.04;
    } else if (lt < 11.5) {
      if (!fl.ch5vs) {
        fl.ch5vs = true; hideStoryCard();
        showVersus(2.6);
        showSpeedlines(2.8, false);
        AUDIO.clang(1.2);
      }
      if (Math.random() < dt * 16) {
        spawnBurst(p1.x, 0.6 + Math.random() * 1.4, 0, p1.pal.aura, 1, 3.2, 0.8);
        spawnBurst(p2.x, 0.6 + Math.random() * 1.4, 0, p2.pal.aura, 1, 3.2, 0.8);
      }
      camTargetPos.set(0, 1.55, 5.8);
      camTargetLook.set(0, 1.42, 0);
      camTargetTilt = Math.sin(lt * 3) * 0.05;
    } else if (lt < 20.0) {
      if (!fl.ch5aura) {
        fl.ch5aura = true;
        spawnRing(p1.x, 0.12, 0, p1.pal.aura, 5.5, 0.7);
        spawnRing(p2.x, 0.12, 0, p2.pal.aura, 5.5, 0.7);
        screenFlash(0.42, '#fff5d0');
        showSpeedlines(1.5, true);
        AUDIO.overdrive();
      }
      const ang = (lt - 11.5) * 0.72;
      camTargetPos.set(Math.sin(ang) * 8.2, 1.5 + Math.sin(ang * 0.7) * 0.8, Math.cos(ang) * 8.2);
      camTargetLook.set(0, 1.45, 0);
      camTargetTilt = Math.sin(ang) * 0.07;
    } else {
      // Quiet breath-before-the-storm pause
      if (!fl.ch5hush) { fl.ch5hush = true; snapCam(0, 1.4, 6.2, 0, 1.38, 0, 0); }
      camTargetPos.set(0, 1.35, lerp(6.2, 4.9, (lt - 20.0) / 6.0));
      camTargetLook.set(0, 1.38, 0);
      camTargetTilt = 0;
    }
  } else if (t < STORY_DURATION) {
    /* ---- FINAL ACT (2:14–2:40): HYPER-SPEED DASH & MANGA CLASH -> DUEL ---- */
    const lt = t - 134;
    if (!fl.ch6) {
      fl.ch6 = true; hideSub();
      showStoryCard('最終幕  ·  開戦', 'THE BROKEN OATH', 'Settle the war in blood and steel');
      AUDIO.taiko(0.24);
    }
    if (lt < 3.6) {
      camTargetPos.set(0, 1.5, 5.4);
      camTargetLook.set(0, 1.4, 0);
      camTargetTilt = -0.05;
    } else if (lt < 5.2) {
      hideStoryCard();
      const s = (lt - 3.6) / 1.6;
      p1.x = lerp(-3.5, -0.78, s * s); p2.x = lerp(3.5, 0.78, s * s);
      p1.cinePose = 'cine_clash'; p2.cinePose = 'cine_clash';
      if (!fl.ch6dash) { fl.ch6dash = true; showSpeedlines(2.4, true); AUDIO.dash(); }
      camTargetPos.set(0, 1.45, 4.8);
      camTargetLook.set(0, 1.38, 0);
      camTargetTilt = -0.12;
    } else if (lt < 18.0) {
      if (!G.clashFired) {
        G.clashFired = true;
        triggerImpactFrame(0.18);
        showSpeedlines(2.6, true);
        screenFlash(0.8, '#fff9df');
        spawnRing(0, 1.45, 0, 0xfff0a0, 9.2, 0.85, true);
        spawnRing(0, 0.12, 0, 0xffd23f, 8.6, 0.85);
        spawnBurst(0, 1.45, 0, 0xffffff, 44, 10.5);
        spawnBurst(0, 1.45, 0, 0xff8c2b, 32, 8.4);
        showStamp('開戦', 'BROKEN OATH', 'gold', 2.1);
        shake = 16; AUDIO.clash();
      }
      const ang = (lt - 5.2) * 0.55;
      camTargetPos.set(Math.sin(ang) * 5.2, 1.65 + Math.sin(ang * 1.4) * 0.3, Math.cos(ang) * 5.2);
      camTargetLook.set(0, 1.38, 0);
      camTargetTilt = Math.sin(ang) * 0.11;
      if (Math.random() < dt * 16) spawnBurst(0, 1.42, 0, 0xffd966, 2, 5.2, 0.7);
    } else {
      const k = (lt - 18.0) / 8.0;
      p1.x = lerp(-0.78, -3.2, 1 - Math.pow(1 - k, 3));
      p2.x = lerp( 0.78,  3.2, 1 - Math.pow(1 - k, 3));
      p1.cinePose = 'cine_stance'; p2.cinePose = 'cine_stance';
      if (k < 0.35 && Math.random() < dt * 26) {
        spawnBurst(p1.x, 0.08, 0, 0xffc070, 1, 2.2, 0.6);
        spawnBurst(p2.x, 0.08, 0, 0xffc070, 1, 2.2, 0.6);
      }
      camTargetPos.set(0, lerp(1.9, 3.1, k), lerp(6.2, 11.4, k));
      camTargetLook.set(0, 1.42, 0);
      camTargetTilt = lerp(camTargetTilt, 0, k);
    }
  } else {
    skipCinematic();
  }

  p1.sync(); p2.sync();
}

function updateRoundStory(dt) {
  G.cineT += dt;
  const t = G.cineT;
  const fl = G.storyFlags;
  const isFinal = G.round >= 3;

  if (isFinal) {
    const ang = t * 0.65 - 0.7;
    camTargetPos.set(Math.sin(ang) * 7.8, 2.6, Math.cos(ang) * 7.8);
    camTargetLook.set(0, 1.45, 0);
    if (!fl.init) {
      fl.init = true;
      showStoryCard('FINAL DUEL  ·  1 - 1', 'ONE OATH REMAINS', 'The Gate burns brighter under the blood moon');
      spawnRing(p1.x, 0.1, 0, p1.pal.aura, 4.2, 0.6);
      spawnRing(p2.x, 0.1, 0, p2.pal.aura, 4.2, 0.6);
      AUDIO.taiko(0.2);
    }
    if (t > 2.2 && !fl.sub) {
      fl.sub = true; hideStoryCard();
    }
    if (t > 2.4) skipCinematic();
  } else {
    const loser = G.lastWinner === 0 ? p2 : p1;
    const isP1Loser = loser === p1;
    camTargetPos.set(loser.x + (isP1Loser ? 2.4 : -2.4), 1.6, 4.6);
    camTargetLook.set(loser.x, 1.4, 0);
    if (!fl.init) {
      fl.init = true;
      /* no line and no voice: the next round starts at once */
      spawnBurst(loser.x, 1.0, 0, loser.pal.aura, 12, 3.6);
      AUDIO.taiko(0.14);
    }
    if (t > 1.4) skipCinematic();
  }
  p1.sync(); p2.sync();
}

function updateVictoryStory(dt) {
  /* Kept out of the loop: after a win the game goes straight on. */
  G.phase = 'match'; G.matchT = 0;
}

function onMenuKey(code) {
  if (code === 'KeyF') { toggleFullscreen(); return; }
  if (code === 'KeyH') { document.getElementById('movelist').classList.toggle('on'); return; }
  if (code === 'KeyV') { updateUtilBtns(AUDIO.toggleMute()); return; }
  if (code === 'F2')   { AI.enabled = !AI.enabled; updateUtilBtns(); return; }

  if (G.phase === 'story' && code === 'KeyP') {
    cinePaused = !cinePaused;
    VOICE.pause(cinePaused);
          if (cinePaused) elCineAct.textContent = 'PAUSED  ·  [P] OR MENU TO RESUME';
    return;
  }
  if (G.phase === 'story' && code === 'KeyN') {
    jumpStoryChapter(); return;
  }
  if (G.phase === 'title' && (code === 'Enter' || code === 'Space')) {
    playActOneStory(); return;
  }
  if (G.phase === 'story' && (code === 'Enter' || code === 'Space')) {
    skipCinematic(); return;
  }
  /* After the match ends, Enter opens a fresh match at Round I.
     The long prologue is never replayed on its own. */
  if (G.phase === 'match' && (code === 'Enter' || code === 'Space')) {
    G.matchT = 0;
    G.wins = [0, 0]; G.round = 1; G.lastWinner = -1;
    applyBiome(0, true);
    setCineUI(false);
    startRoundIntro(); return;
  }
  if (code === 'KeyR' && G.phase !== 'title') {
    G.wins = [0, 0]; G.round = 1; G.lastWinner = -1;
    /* a restart keeps the current arena; the game changes it by itself */
    setCineUI(false);
    startRoundIntro(); return;
  }
  if (code === 'KeyR' && G.phase === 'title') {
    document.body.classList.remove('title');
    startRoundIntro(); return;
  }
}

function endRound(timeout) {
  G.phase = 'ko'; G.t = 2.6; shake = Math.max(shake, 9);
  if (timeout) {
    G.banner = 'TIME UP';
    G.winner = p1.hp > p2.hp ? 0 : (p2.hp > p1.hp ? 1 : -1);
    AUDIO.gong();
  } else {
    G.banner = 'K.O.';
    G.winner = (p1.hp <= 0 && p2.hp <= 0) ? -1 : (p2.hp <= 0 ? 0 : 1);
    /* the fighter that lost goes down: play the death sound */
    playDeathSfx();
  }
  if (G.winner >= 0) { G.wins[G.winner]++; G.lastWinner = G.winner; }
  /* The winner raises both hands and says a line in his own voice. */
  G.winLine = null; G.winWait = 0;
  if (G.winner >= 0) {
    const w = G.winner === 0 ? p1 : p2;
    w.cinePose = 'win_cheer';
    w.state = 'idle';
    spawnBurst(w.x, 1.45, w.z, w.pal.aura, 12, 3.2);
    const line = winnerLine(G.winner);
    if (line) {
      G.winLine = line;
      G.winWait = 1.15;                  /* let the K.O. banner land first */
      G.t = 1.15 + line.d + 1.0;
    }
  }
}

function nextRound() {
  VOICE.stop();
  hideSub();
  if (G.lastWinner === 0) p1.cinePose = null;
  else if (G.lastWinner === 1) p2.cinePose = null;
  G.winLine = null; G.winWait = 0;
  if (G.wins[0] >= WINS_NEEDED || G.wins[1] >= WINS_NEEDED) {
    /* No winner cinematic and no spoken line: hold the winner banner for a
       moment, then a fresh match starts at Round I. */
    const w = G.wins[0] >= WINS_NEEDED ? p1 : p2;
    G.phase = 'match'; G.matchT = 0;
    G.banner = w.name + ' WINS';
    setMood('victory');
    elBlood.classList.remove('deathblow');
    AUDIO.gong();
    return;
  }
  G.round++;
  /* Rotate biome each round. No midgame story beat. */
  applyBiome((biomeIdx + 1) % BIOMES.length, false);
  startRoundIntro();
}

/* ============================ 13. HUD & LOOP ============================ */
const HUD = {
  lag1: document.getElementById('lag1'), hp1: document.getElementById('hp1'),
  shd1: document.getElementById('shd1'), met1: document.getElementById('met1'),
  lag2: document.getElementById('lag2'), hp2: document.getElementById('hp2'),
  shd2: document.getElementById('shd2'), met2: document.getElementById('met2'),
  pips1: document.getElementById('pips1'), pips2: document.getElementById('pips2'),
  buffs1: document.getElementById('buffs1'), buffs2: document.getElementById('buffs2'),
  timer: document.getElementById('timer'), round: document.getElementById('round'),
  call1: document.getElementById('call1'), call2: document.getElementById('call2'),
  combo1: document.getElementById('combo1'), combo2: document.getElementById('combo2'),
  banner: document.getElementById('banner'),
};

function updateUtilBtns() {
  const aiBtn = document.getElementById('btn-ai');
  aiBtn.textContent = AI.enabled ? '[F2] P2: AI ON' : '[F2] P2: HUMAN';
  aiBtn.classList.toggle('on', AI.enabled);
  const muteBtn = document.getElementById('btn-mute');
  muteBtn.textContent = AUDIO.muted ? '[V] MUTED' : '[V] AUDIO';
  muteBtn.classList.toggle('on', !AUDIO.muted);
}

(function initHud() {
  for (const pip of [HUD.pips1, HUD.pips2]) {
    pip.innerHTML = '';
    for (let i = 0; i < WINS_NEEDED; i++) pip.appendChild(document.createElement('i'));
  }
  document.getElementById('btn-ai').onclick    = () => { AI.enabled = !AI.enabled; updateUtilBtns(); };
  document.getElementById('btn-moves').onclick = () => { document.getElementById('movelist').classList.toggle('on'); };
  document.getElementById('btn-mute').onclick  = () => { AUDIO.toggleMute(); updateUtilBtns(); };
  const fullBtn = document.getElementById('btn-full');
  if (fullBtn) fullBtn.onclick = toggleFullscreen;
  addEventListener('keydown', (e) => {
    /* Keep Escape inside the page so it skips a scene instead of closing the app. */
    if (e.code === 'Escape') e.preventDefault();
  }, true);
  document.getElementById('movelist').onclick  = () => { document.getElementById('movelist').classList.remove('on'); };
  updateUtilBtns();
})();

function setW(el, frac) { el.style.width = (clamp(frac, 0, 1) * 100).toFixed(1) + '%'; }
function renderBuffs(el, buffs) {
  let html = '';
  if (buffs.overdrive > 0) html += `<span class="buff over">OVER ${buffs.overdrive.toFixed(0)}s</span>`;
  if (buffs.fury > 0)      html += `<span class="buff fury">FURY ${buffs.fury.toFixed(0)}s</span>`;
  if (buffs.haste > 0)     html += `<span class="buff haste">HASTE ${buffs.haste.toFixed(0)}s</span>`;
  if (buffs.aegis > 0)     html += `<span class="buff aegis">AEGIS ${buffs.aegis.toFixed(0)}s</span>`;
  el.innerHTML = html;
}

function updateHUD() {
  setW(HUD.lag1, p1.hpLag / MAX_HP); setW(HUD.hp1, p1.hp / MAX_HP);
  setW(HUD.shd1, p1.shield / MAX_SHIELD); setW(HUD.met1, p1.meter / MAX_METER);
  setW(HUD.lag2, p2.hpLag / MAX_HP); setW(HUD.hp2, p2.hp / MAX_HP);
  setW(HUD.shd2, p2.shield / MAX_SHIELD); setW(HUD.met2, p2.meter / MAX_METER);

  HUD.shd1.classList.toggle('low', p1.shield < 30);
  HUD.shd2.classList.toggle('low', p2.shield < 30);
  HUD.met1.classList.toggle('half', p1.meter >= COST_OVERDRIVE && p1.meter < SUPER_COST);
  HUD.met2.classList.toggle('half', p2.meter >= COST_OVERDRIVE && p2.meter < SUPER_COST);
  HUD.met1.classList.toggle('ready', p1.meter >= SUPER_COST);
  HUD.met2.classList.toggle('ready', p2.meter >= SUPER_COST);

  for (let i = 0; i < WINS_NEEDED; i++) {
    HUD.pips1.children[i].classList.toggle('on', G.wins[0] > i);
    HUD.pips2.children[i].classList.toggle('on', G.wins[1] > i);
  }
  renderBuffs(HUD.buffs1, p1.buffs);
  renderBuffs(HUD.buffs2, p2.buffs);

  const t = Math.max(0, Math.ceil(G.timer));
  HUD.timer.textContent = String(t).padStart(2, '0');
  HUD.timer.classList.toggle('low', t <= 12);
  HUD.round.textContent = G.round === 1 ? 'ROUND I' : (G.round === 2 ? 'ROUND II' : 'FINAL DUEL');

  HUD.call1.textContent = p1.callout; HUD.call1.style.opacity = p1.calloutT > 0 ? 1 : 0;
  HUD.call2.textContent = p2.callout; HUD.call2.style.opacity = p2.calloutT > 0 ? 1 : 0;

  HUD.combo1.classList.toggle('on', p1.combo >= 2);
  if (p1.combo >= 2) HUD.combo1.children[0].textContent = p1.combo;
  HUD.combo2.classList.toggle('on', p2.combo >= 2);
  if (p2.combo >= 2) HUD.combo2.children[0].textContent = p2.combo;

  const lowHp = G.phase === 'fight' && (p1.hp < 28 || p2.hp < 28);
  elBlood.classList.toggle('on', lowHp);
}

function updateBanner() {
  const b = HUD.banner;
  if (G.phase === 'title') {
    b.innerHTML =
      '<div class="eyebrow">ACT I &middot; THE BROKEN OATH</div>' +
      '<h1 style="color:#b7e6ff">PIXEL MECHA</h1>' +
      '<h1 class="sub" style="color:#ff7e68">DUEL 3D</h1>' +
      '<div class="divider"></div>' +
      '<h2>Ash &amp; Aether &mdash; Two Brothers at the Gate of Embers</h2>' +
      '<div class="cta">PRESS ENTER TO WATCH STORY (02:40) &rarr; DUELS</div>' +
      '<div class="subcta">[R] Skip to Duel &nbsp;&middot;&nbsp; [B] Change Biome &nbsp;&middot;&nbsp; [F2] Toggle P2 AI &nbsp;&middot;&nbsp; [H] Move List</div>';
  } else if (G.phase === 'intro') {
    const label = G.round >= 3 ? 'FINAL DUEL' : 'ROUND ' + (G.round === 1 ? 'I' : 'II');
    b.innerHTML = G.t > 0.72
      ? `<h1 style="color:#f5d08a">${label}</h1>`
      : '<h1 style="color:#ff7e52; font-size:72px">DUEL!</h1>';
  } else if (G.phase === 'ko') {
    const sub = G.winner >= 0
      ? (G.winner === 0 ? 'KAIRO' : 'VEXOR') + ' CLAIMS THE ROUND'
      : 'MUTUAL DRAW';
    b.innerHTML = `<h1 style="color:#ffd966">${G.banner}</h1><h2>${sub}</h2>`;
  } else if (G.phase === 'match') {
    b.innerHTML =
      `<div class="eyebrow">THE OATH IS DECIDED</div>` +
      `<h1 style="color:#39ffd0">${G.banner}</h1>` +
      `<div class="divider"></div>` +
      `<h2>FINAL ${G.wins[0]} &mdash; ${G.wins[1]}</h2>` +
      `<div class="cta">PRESS R TO REMATCH</div>` +
      `<div class="subcta">[T] Replay Story Intro</div>`;
  } else {
    b.innerHTML = '';
  }
}

function step(rawDt) {
  inputClock += rawDt;
  if (G.slowMoT > 0) {
    G.slowMoT -= rawDt;
    if (G.slowMoT <= 0) timeScale = 1;
  }
  const dt = rawDt * timeScale;
  elapsed += dt;

  if (G.superMoodT > 0) {
    G.superMoodT -= rawDt;
    if (G.superMoodT <= 0 && G.phase === 'fight') setMood(G.round >= 3 ? 'final' : 'fight');
  }

  shake = Math.max(0, shake - rawDt * 48);
  shakePhase += rawDt * 38;
  expoBoost = Math.max(0, expoBoost - rawDt * 2.2);
  updateEnv(rawDt, elapsed);
  updateFX(rawDt);
  let chIdx = 0;
  if (G.phase === 'story') {
    for (let i = 0; i < STORY_CHAPTERS.length; i++) if (G.cineT >= STORY_CHAPTERS[i]) chIdx = i;
  }
  MUSIC.tick(rawDt, G.phase, chIdx);

  const in1 = readInput(P1_KEYS, 0);
  const in2 = AI.enabled && G.phase === 'fight' ? buildAIInput(p2, p1, dt) : readInput(P2_KEYS, 1);
  for (const k in edge) edge[k] = false;

  if (G.hitstop > 0) { G.hitstop -= rawDt; return; }

  switch (G.phase) {
    case 'title': {
      p1.update(dt, NEUTRAL, p2); p2.update(dt, NEUTRAL, p1);
      const ang = Math.sin(elapsed * 0.22) * 0.32;
      camTargetPos.set(Math.sin(ang) * 11.4, 3.2, Math.cos(ang) * 11.4);
      camTargetLook.set(0, 1.55, -1.0);
      break;
    }
    case 'story':
      updateStoryCinematic(rawDt);
      updateProjectiles(rawDt, p1, p2);
      break;
    case 'intro':
      G.t -= rawDt;
      p1.update(dt, NEUTRAL, p2); p2.update(dt, NEUTRAL, p1);
      updateFightCamera();
      if (G.t <= 0) { G.phase = 'fight'; G.t = 0; }
      break;
    case 'fight':
      p1.update(dt, in1, p2);
      p2.update(dt, in2, p1);
      pushApart(p1, p2);
      resolveCombat(p1, p2);
      updateProjectiles(dt, p1, p2);
      updateOrbs(dt, p1, p2);
      updateFightCamera();
      G.timer -= dt;
      if (p1.hp <= 0 || p2.hp <= 0) endRound(false);
      else if (G.timer <= 0) { G.timer = 0; endRound(true); }
      break;
    case 'ko':
      G.t -= rawDt;
      if (G.winWait > 0) {
        G.winWait -= rawDt;
        if (G.winWait <= 0 && G.winLine) {
          const who = G.winner === 0 ? 'p1' : 'p2';
          showSub(who, WINNER_SPEAKER[G.winner], G.winLine.l, G.winLine.v);
          G.winLine = null;
        }
      }
      p1.update(dt, NEUTRAL, p2); p2.update(dt, NEUTRAL, p1);
      pushApart(p1, p2);
      updateProjectiles(dt, p1, p2);
      updateFightCamera(true);
      if (G.t <= 0) nextRound();
      break;
    case 'victory':
      updateVictoryStory(rawDt);
      break;
    case 'match': {
      p1.sync(); p2.sync();
      /* Winner banner holds for a moment, then the next match starts by itself. */
      G.matchT = (G.matchT || 0) + rawDt;
      if (G.matchT > 1.6) {
        G.matchT = 0;
        G.wins = [0, 0]; G.round = 1; G.lastWinner = -1;
        applyBiome(0, true);
        setCineUI(false);
        startRoundIntro();
      }
      break;
    }
  }
}

function updateFightCamera(zoomKO) {
  const cx = (p1.x + p2.x) * 0.5;
  const cz = (p1.z + p2.z) * 0.5;
  const cy = Math.max(p1.y, p2.y) * 0.32;
  const dist = Math.hypot(p1.x - p2.x, p1.z - p2.z);
  const desiredZ = zoomKO ? clamp(dist * 0.7 + 4.8, 5.4, 8.8) : clamp(dist * 0.62 + 7.2, 8.4, 13.6);
  /* a little higher than before, so the ground under the fighters is in view */
  camTargetPos.set(cx, (zoomKO ? 2.1 : 3.35) + cy, cz + desiredZ);
  camTargetLook.set(cx, 1.30 + cy * 0.45, cz);
}

function render() {
  /* Camera easing is timed in seconds, not in frames: the pan looks the same
     at 30 fps and at 60 fps instead of turning rubbery when the frame drops. */
  const rate = G.phase === 'story' ? 9.0 : 6.4;
  camPos.lerp(camTargetPos, 1 - Math.exp(-frameDt * rate));
  camLook.lerp(camTargetLook, 1 - Math.exp(-frameDt * (rate + 2.0)));
  camTilt += (camTargetTilt - camTilt) * (1 - Math.exp(-frameDt * 8.5));
  /* smooth two-wave shake reads as weight, random jitter reads as a bug */
  const amp = shake > 0.2 ? shake : 0;
  const sx = amp ? (Math.sin(shakePhase * 1.9) + 0.55 * Math.sin(shakePhase * 3.7 + 1.3)) * amp * 0.034 : 0;
  const sy = amp ? (Math.cos(shakePhase * 2.3) + 0.5 * Math.sin(shakePhase * 4.9)) * amp * 0.028 : 0;
  camera.position.set(camPos.x + sx, camPos.y + sy, camPos.z);
  camera.lookAt(camLook);
  if (Math.abs(camTilt) > 0.0005) camera.rotation.z += camTilt;

  renderer.toneMappingExposure = EXPOSURE_BASE + expoBoost;
  if ((shadowFrame++ & 1) === 0) renderer.shadowMap.needsUpdate = true;
  renderer.render(scene, camera);
  updateHUD();
  updateBanner();

  if (!window.__selftest.ready) window.__selftest.ready = true;
  window.__selftest.frames++;
}

let last = performance.now();
function frame(now) {
  const rawDt = (now - last) / 1000;
  last = now;
  /* A 20 fps floor keeps the clock true on a slow frame instead of turning
     the match into slow motion. */
  const dt = Math.min(rawDt, 1 / 20);
  frameDt = dt;
  if (rawDt > 0 && rawDt < 1) tickQuality(rawDt);
  step(dt);
  render();
  requestAnimationFrame(frame);
}

loadFighterModel(() => { p1.attachModel(); p2.attachModel(); });
loadArenaBackground();

/* Opening cutscene hand-off (index.html #intro). While the video plays,
   the game loop is not running. When it ends or is skipped, we drop straight
   into the Round I duel intro, which fades in from the cutscene. */
const FROM_INTRO = typeof window.__introHandoff === 'function';

function startDuelFromIntro() {
  clearWorldFX();
  applyBiome(0, true);          // Gate of Embers
  setCineUI(false);
  document.body.classList.remove('title');
  p1.reset(false); p2.reset(false);
  p1.cinePose = null; p2.cinePose = null;
  p1.state = 'idle'; p2.state = 'idle';
  p1.x = -3.2; p2.x = 3.2; p1.z = 0; p2.z = 0;
  p1.facing = 1; p2.facing = -1;
  G.round = 1; G.wins = [0, 0]; G.lastWinner = -1; G.clashFired = false;
  setMood('fight');
  updateFightCamera(false);
  startRoundIntro();
}

let gameStarted = false;
window.__startGame = function () {
  if (gameStarted) return;
  gameStarted = true;
  AUDIO.unlock();
  initDeathSfx();
  initJojoSfx();   /* load the JoJo sound now, so the first super is not late */
  VOICE.preload(PROLOGUE_CLIP_KEYS.concat(WIN_CLIP_KEYS));
  if (FROM_INTRO) startDuelFromIntro();
  else playActOneStory();
  last = performance.now();
  requestAnimationFrame(frame);
};

if (FROM_INTRO) window.__introHandoff();
else window.__startGame();

})();
