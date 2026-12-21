/* =====================================================================
   This or That: Couple Night — v3.1
   2-Action Turn Gameplay (Picker 10s -> Hidden Handoff -> Guesser 15s -> Reveal)
   + 2 Random Mini-games (Guaranteed at most after 4 turns, No Timer):
     1) Lucky Wheel (4 equal 25% slices)
     2) Physical Deck Draw (Ask deck name & size before play + Shuffle animation)
   Vanilla JS, Offline 100%, localStorage persistence, Web Audio API
   ===================================================================== */

(() => {
  'use strict';

  /* ---------------- Constants ---------------- */
  const STORAGE_KEY = 'couple_night_state_v3';
  const LEGACY_STORAGE_KEYS = ['couple_night_state_v2', 'couple_night_state_v1'];

  const PICK_TIMER_MS = 10000;
  const GUESS_TIMER_MS = 15000;
  const WHEEL_SPIN_MS = 4200;
  const SHUFFLE_DURATION_MS = 2400;
  const RING_CIRCUMFERENCE = 2 * Math.PI * 52; // r=52 -> 326.7256
  const AUTO_TARGETS = { 1: 15, 2: 15, 3: 20 };
  const DECK_SIZE_MIN = 5;
  const DECK_SIZE_MAX = 200;

  const WHEEL_SLICES = [
    {
      index: 0,
      label: 'Uống 1 ly',
      desc: 'Nhâm nhi 1 ly cho không khí thêm mềm và tự nhiên hơn nhé!',
      color: '#d97706'
    },
    {
      index: 1,
      label: 'Uống 2 ly',
      desc: 'Ô thử thách đậm vị đây rồi! 2 ly hoặc chia đôi cùng người thương nếu muốn dịu lại.',
      color: '#be123c'
    },
    {
      index: 2,
      label: 'Hôn má',
      desc: 'Trao ngay một nụ hôn thật kêu vào má đối phương nào!',
      color: '#e11d48'
    },
    {
      index: 3,
      label: 'Không bị gì cả',
      desc: 'Thoát nạn ngoạn mục! Lượt này bình an vô sự nhé.',
      color: '#0d9488'
    }
  ];

  const LEVEL_META = {
    1: {
      title: 'Mức độ 1: Phá băng & Khởi động nhẹ nhàng',
      shortTitle: 'Mức độ 1 · Phá băng',
      purpose: 'Mở màn bằng những lựa chọn thú vị, dễ chia sẻ và gần gũi để hai bạn cười nhiều hơn trước khi tăng nhịp cảm xúc.'
    },
    2: {
      title: 'Mức độ 2: Trêu ghẹo & Khám phá gu yêu',
      shortTitle: 'Mức độ 2 · Trêu ghẹo',
      purpose: 'Chạm sâu hơn vào thói quen lãng mạn, những tín hiệu khiến cả hai rung động và cách bắt sóng nhau khi gần gũi.'
    },
    3: {
      title: 'Mức độ 3: Táo bạo, Thật lòng & Nóng máy (18+)',
      shortTitle: 'Mức độ 3 · Táo bạo 18+',
      purpose: 'Đẩy nhiệt cảm xúc lên cao nhất với những câu hỏi thẳng thắn để cả hai hiểu rõ mong muốn của nhau trước khi đêm thực sự bắt đầu.'
    }
  };

  if (window.COUPLE_GAME_DATA && Array.isArray(window.COUPLE_GAME_DATA.levels)) {
    window.COUPLE_GAME_DATA.levels.forEach((lvl) => {
      if (!lvl || !LEVEL_META[lvl.id]) return;
      if (lvl.title) LEVEL_META[lvl.id].title = lvl.title;
      if (lvl.tag) LEVEL_META[lvl.id].shortTitle = `Mức độ ${lvl.id} · ${lvl.tag}`;
      if (lvl.purpose) LEVEL_META[lvl.id].purpose = lvl.purpose;
    });
  }

  /* ---------------- Crypto-safe RNG helpers ---------------- */
  function cryptoRandomInt(min, maxInclusive) {
    const lo = Math.ceil(min);
    const hi = Math.floor(maxInclusive);
    const range = hi - lo + 1;
    if (range <= 1) return lo;

    const cryptoObj = window.crypto || window.msCrypto;
    if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
      const maxUint = 0x100000000;
      const limit = Math.floor(maxUint / range) * range;
      const buf = new Uint32Array(1);
      let val = 0;
      do {
        cryptoObj.getRandomValues(buf);
        val = buf[0];
      } while (val >= limit);
      return lo + (val % range);
    }
    return lo + Math.floor(Math.random() * range);
  }

  function rollNextMiniGap() {
    // Uniform 1..4 -> completely random, guaranteed at most after 4 completed turns
    return cryptoRandomInt(1, 4);
  }

  function rollMiniGameType() {
    // Pure 50/50 random choice between Lucky Wheel and Physical Card Draw
    return cryptoRandomInt(0, 1) === 0 ? 'wheel' : 'card';
  }

  function generateCardInstruction(deckSizeRaw) {
    const deckSize = clampDeckSize(deckSizeRaw) || 52;
    const maxX = Math.max(1, Math.min(5, deckSize));
    const kind = cryptoRandomInt(0, 2); // 1/3 top, 1/3 bottom, 1/3 indexed

    if (kind === 0) {
      return {
        kind: 'top',
        x: 1,
        y: 'phía trên cùng',
        text: 'Hãy rút 1 lá bài ở phía trên cùng của bộ',
        note: `Lấy lá trên cùng của bộ bài hiện có (${deckSize} lá).`
      };
    }
    if (kind === 1) {
      return {
        kind: 'bottom',
        x: 1,
        y: 'phía dưới cùng',
        text: 'Hãy rút 1 lá ở cuối cùng',
        note: `Lật nhẹ xuống đáy và rút lá cuối cùng của bộ bài (${deckSize} lá).`
      };
    }
    const x = cryptoRandomInt(1, maxX);
    const y = cryptoRandomInt(0, 1) === 0 ? 'phía trên cùng' : 'phía dưới cùng';
    return {
      kind: 'indexed',
      x,
      y,
      text: `Hãy rút lá số ${x} tính từ ${y}`,
      note: `Đếm từ ${y} vào đúng vị trí thứ ${x} rồi rút lá đó ra.`
    };
  }

  /* ---------------- Question Pool ---------------- */
  const GAME_DATA = window.COUPLE_GAME_DATA || {};
  const RAW_QUESTIONS = Array.isArray(GAME_DATA.questions)
    ? GAME_DATA.questions
    : Array.isArray(window.QUESTIONS)
      ? window.QUESTIONS
      : [];
  const QUESTION_MAP = new Map();
  const QUESTIONS_BY_LEVEL = { 1: [], 2: [], 3: [] };

  RAW_QUESTIONS.forEach((q) => {
    QUESTION_MAP.set(q.id, q);
    if (QUESTIONS_BY_LEVEL[q.level]) {
      QUESTIONS_BY_LEVEL[q.level].push(q);
    }
  });

  function splitThisOrThat(text) {
    const raw = String(text || '').trim();
    const parts = raw.split(/\s+hay\s+/i);
    if (parts.length !== 2) return null;
    const clean = (s) => s.trim().replace(/[?.!…\s]+$/g, '').trim();
    const a = clean(parts[0]);
    const b = clean(parts[1]);
    if (!a || !b) return null;
    const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
    return { a: cap(a), b: cap(b) };
  }

  /* ---------------- Default State ---------------- */
  function createDefaultState() {
    return {
      players: ['Ellex', 'TKim'],
      starterIndex: 0,
      mode: 'auto', // 'auto' | 'free'
      soundEnabled: true,
      miniGamesEnabled: true,

      // Physical deck setup for Mini-game 2
      deckName: '',
      deckSize: 52,
      deckConfirmed: false,

      currentScreen: 'setup', // 'setup' | 'play' | 'transition' | 'mini-wheel' | 'mini-card' | 'end'
      hasSession: false,

      currentLevel: 1,
      autoCounts: { 1: 0, 2: 0, 3: 0 }, // completed rounds in auto mode
      usedIds: { 1: [], 2: [], 3: [] },
      playedByPlayer: [0, 0], // times player acted as Picker (turn starter)
      winsByPlayer: [0, 0], // times player guessed correctly as Guesser
      matchCount: 0,
      mismatchCount: 0,

      // Active turn state (2 actions: pick -> handoff -> guess -> reveal)
      currentQuestionId: null,
      currentTurnIndex: 0, // Picker player index (Guesser = 1 - currentTurnIndex)
      turnPhase: 'pick', // 'pick' | 'handoff' | 'guess' | 'reveal'
      pickerChoice: null, // 'A' | 'B' | null
      guesserChoice: null, // 'A' | 'B' | null

      timerRemainingMs: PICK_TIMER_MS,
      timerTotalMs: PICK_TIMER_MS,
      timerPaused: false,
      timerTimedOut: false,
      pendingLevel: null,

      // Independent snapshots per level in Free Play mode
      freeCurrentId: { 1: null, 2: null, 3: null },
      freeTurnIndex: { 1: 0, 2: 0, 3: 0 },
      freeTurnPhase: { 1: 'pick', 2: 'pick', 3: 'pick' },
      freePickerChoice: { 1: null, 2: null, 3: null },
      freeGuesserChoice: { 1: null, 2: null, 3: null },
      freeRemainingMs: { 1: PICK_TIMER_MS, 2: PICK_TIMER_MS, 3: PICK_TIMER_MS },
      freeCompleted: { 1: false, 2: false, 3: false },

      // Mini-game scheduling (guaranteed at most after 4 completed rounds)
      turnsSinceMini: 0,
      nextMiniGap: rollNextMiniGap(),
      activeMiniGame: null,
      miniGamesPlayed: { wheel: 0, card: 0 }
    };
  }

  function sanitizeName(val, fallback) {
    const cleaned = String(val || '').replace(/\s+/g, ' ').trim().slice(0, 20);
    return cleaned || fallback;
  }

  function sanitizeDeckName(val) {
    return String(val || '').replace(/\s+/g, ' ').trim().slice(0, 32);
  }

  function clampDeckSize(val) {
    const n = parseInt(val, 10);
    if (!Number.isFinite(n)) return null;
    if (n < DECK_SIZE_MIN || n > DECK_SIZE_MAX) return null;
    return n;
  }

  function normalizeState(raw) {
    const def = createDefaultState();
    if (!raw || typeof raw !== 'object') return def;

    const merged = { ...def, ...raw };
    merged.players = [
      sanitizeName(raw.players && raw.players[0], 'Ellex'),
      sanitizeName(raw.players && raw.players[1], 'TKim')
    ];
    merged.starterIndex = raw.starterIndex === 1 ? 1 : 0;
    merged.mode = raw.mode === 'free' ? 'free' : 'auto';
    merged.soundEnabled = raw.soundEnabled !== false;
    merged.miniGamesEnabled = raw.miniGamesEnabled !== false;

    merged.deckName = sanitizeDeckName(raw.deckName);
    const parsedSize = clampDeckSize(raw.deckSize);
    merged.deckSize = parsedSize || 52;
    merged.deckConfirmed = Boolean(raw.deckConfirmed && merged.deckName && parsedSize);

    const validScreens = ['setup', 'play', 'transition', 'mini-wheel', 'mini-card', 'end'];
    merged.currentScreen = validScreens.includes(raw.currentScreen) ? raw.currentScreen : 'setup';
    merged.hasSession = Boolean(raw.hasSession);
    merged.currentLevel = [1, 2, 3].includes(raw.currentLevel) ? raw.currentLevel : 1;

    merged.autoCounts = {
      1: Number(raw.autoCounts && raw.autoCounts[1]) || 0,
      2: Number(raw.autoCounts && raw.autoCounts[2]) || 0,
      3: Number(raw.autoCounts && raw.autoCounts[3]) || 0
    };
    merged.usedIds = {
      1: Array.isArray(raw.usedIds && raw.usedIds[1]) ? raw.usedIds[1].filter((id) => QUESTION_MAP.has(id)) : [],
      2: Array.isArray(raw.usedIds && raw.usedIds[2]) ? raw.usedIds[2].filter((id) => QUESTION_MAP.has(id)) : [],
      3: Array.isArray(raw.usedIds && raw.usedIds[3]) ? raw.usedIds[3].filter((id) => QUESTION_MAP.has(id)) : []
    };
    merged.playedByPlayer = [
      Number(raw.playedByPlayer && raw.playedByPlayer[0]) || 0,
      Number(raw.playedByPlayer && raw.playedByPlayer[1]) || 0
    ];
    merged.winsByPlayer = [
      Number(raw.winsByPlayer && raw.winsByPlayer[0]) || 0,
      Number(raw.winsByPlayer && raw.winsByPlayer[1]) || 0
    ];
    merged.matchCount = Number(raw.matchCount) || 0;
    merged.mismatchCount = Number(raw.mismatchCount) || 0;

    merged.currentQuestionId = QUESTION_MAP.has(raw.currentQuestionId) ? raw.currentQuestionId : null;
    merged.currentTurnIndex = raw.currentTurnIndex === 1 ? 1 : 0;

    const validPhases = ['pick', 'handoff', 'guess', 'reveal'];
    merged.turnPhase = validPhases.includes(raw.turnPhase) ? raw.turnPhase : 'pick';
    merged.pickerChoice = raw.pickerChoice === 'A' || raw.pickerChoice === 'B' ? raw.pickerChoice : null;
    merged.guesserChoice = raw.guesserChoice === 'A' || raw.guesserChoice === 'B' ? raw.guesserChoice : null;

    // Safeguard invalid phase states
    if (merged.turnPhase === 'handoff' && !merged.pickerChoice) merged.turnPhase = 'pick';
    if (merged.turnPhase === 'guess' && !merged.pickerChoice) merged.turnPhase = 'pick';
    if (merged.turnPhase === 'reveal' && (!merged.pickerChoice || !merged.guesserChoice)) {
      merged.turnPhase = merged.pickerChoice ? 'guess' : 'pick';
    }

    const phaseDuration = merged.turnPhase === 'guess' ? GUESS_TIMER_MS : PICK_TIMER_MS;
    merged.timerTotalMs = phaseDuration;
    merged.timerRemainingMs =
      typeof raw.timerRemainingMs === 'number' && Number.isFinite(raw.timerRemainingMs)
        ? Math.max(0, Math.min(phaseDuration, raw.timerRemainingMs))
        : phaseDuration;
    merged.timerPaused = Boolean(raw.timerPaused);
    merged.timerTimedOut = Boolean(raw.timerTimedOut) || merged.timerRemainingMs === 0;
    merged.pendingLevel = [2, 3].includes(raw.pendingLevel) ? raw.pendingLevel : null;

    const normChoice = (c) => (c === 'A' || c === 'B' ? c : null);
    const normPhase = (p) => (validPhases.includes(p) ? p : 'pick');
    merged.freeCurrentId = {
      1: raw.freeCurrentId && QUESTION_MAP.has(raw.freeCurrentId[1]) ? raw.freeCurrentId[1] : null,
      2: raw.freeCurrentId && QUESTION_MAP.has(raw.freeCurrentId[2]) ? raw.freeCurrentId[2] : null,
      3: raw.freeCurrentId && QUESTION_MAP.has(raw.freeCurrentId[3]) ? raw.freeCurrentId[3] : null
    };
    merged.freeTurnIndex = {
      1: raw.freeTurnIndex && raw.freeTurnIndex[1] === 1 ? 1 : 0,
      2: raw.freeTurnIndex && raw.freeTurnIndex[2] === 1 ? 1 : 0,
      3: raw.freeTurnIndex && raw.freeTurnIndex[3] === 1 ? 1 : 0
    };
    merged.freeTurnPhase = {
      1: normPhase(raw.freeTurnPhase && raw.freeTurnPhase[1]),
      2: normPhase(raw.freeTurnPhase && raw.freeTurnPhase[2]),
      3: normPhase(raw.freeTurnPhase && raw.freeTurnPhase[3])
    };
    merged.freePickerChoice = {
      1: normChoice(raw.freePickerChoice && raw.freePickerChoice[1]),
      2: normChoice(raw.freePickerChoice && raw.freePickerChoice[2]),
      3: normChoice(raw.freePickerChoice && raw.freePickerChoice[3])
    };
    merged.freeGuesserChoice = {
      1: normChoice(raw.freeGuesserChoice && raw.freeGuesserChoice[1]),
      2: normChoice(raw.freeGuesserChoice && raw.freeGuesserChoice[2]),
      3: normChoice(raw.freeGuesserChoice && raw.freeGuesserChoice[3])
    };
    merged.freeRemainingMs = {
      1: Number.isFinite(raw.freeRemainingMs && raw.freeRemainingMs[1]) ? Math.max(0, Math.min(GUESS_TIMER_MS, raw.freeRemainingMs[1])) : PICK_TIMER_MS,
      2: Number.isFinite(raw.freeRemainingMs && raw.freeRemainingMs[2]) ? Math.max(0, Math.min(GUESS_TIMER_MS, raw.freeRemainingMs[2])) : PICK_TIMER_MS,
      3: Number.isFinite(raw.freeRemainingMs && raw.freeRemainingMs[3]) ? Math.max(0, Math.min(GUESS_TIMER_MS, raw.freeRemainingMs[3])) : PICK_TIMER_MS
    };
    merged.freeCompleted = {
      1: Boolean(raw.freeCompleted && raw.freeCompleted[1]),
      2: Boolean(raw.freeCompleted && raw.freeCompleted[2]),
      3: Boolean(raw.freeCompleted && raw.freeCompleted[3])
    };

    merged.turnsSinceMini = Math.max(0, Number(raw.turnsSinceMini) || 0);
    merged.nextMiniGap =
      [1, 2, 3, 4].includes(Number(raw.nextMiniGap)) ? Number(raw.nextMiniGap) : rollNextMiniGap();
    merged.miniGamesPlayed = {
      wheel: Number(raw.miniGamesPlayed && raw.miniGamesPlayed.wheel) || 0,
      card: Number(raw.miniGamesPlayed && raw.miniGamesPlayed.card) || 0
    };
    merged.activeMiniGame = raw.activeMiniGame && typeof raw.activeMiniGame === 'object' ? raw.activeMiniGame : null;

    if ((merged.currentScreen === 'mini-wheel' || merged.currentScreen === 'mini-card') && !merged.activeMiniGame) {
      merged.currentScreen = merged.hasSession ? 'play' : 'setup';
    }

    return merged;
  }

  function loadState() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return normalizeState(JSON.parse(saved));

      // Gentle migration of player names & sound preference from v1/v2
      const def = createDefaultState();
      for (const oldKey of LEGACY_STORAGE_KEYS) {
        const legacyRaw = localStorage.getItem(oldKey);
        if (!legacyRaw) continue;
        const legacy = JSON.parse(legacyRaw);
        if (legacy && typeof legacy === 'object') {
          if (Array.isArray(legacy.players)) {
            def.players = [
              sanitizeName(legacy.players[0], 'Ellex'),
              sanitizeName(legacy.players[1], 'TKim')
            ];
          }
          if (typeof legacy.soundEnabled === 'boolean') def.soundEnabled = legacy.soundEnabled;
          if (legacy.starterIndex === 1 || legacy.starterIndex === 0) def.starterIndex = legacy.starterIndex;
        }
        break;
      }
      return def;
    } catch {
      return createDefaultState();
    }
  }

  let state = loadState();

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors
    }
  }

  /* ---------------- Web Audio API Sound Engine ---------------- */
  class SoundEngine {
    constructor() {
      this.ctx = null;
    }

    ensureContext() {
      if (!state.soundEnabled) return null;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      if (!this.ctx) this.ctx = new AudioCtx();
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return this.ctx;
    }

    unlock() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      try {
        const buffer = ctx.createBuffer(1, 1, 22050);
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);
        source.start(0);
      } catch {}
    }

    playTone({ freq = 660, freqEnd = null, duration = 0.08, type = 'sine', gainPeak = 0.14, delay = 0 }) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      try {
        const now = ctx.currentTime + delay;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now);
        if (freqEnd !== null) {
          osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
        }
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(gainPeak, now + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + duration + 0.02);
      } catch {}
    }

    playTick(isUrgent = false) {
      this.playTone({ freq: isUrgent ? 1120 : 880, freqEnd: isUrgent ? 900 : 720, duration: 0.055, type: 'triangle', gainPeak: isUrgent ? 0.16 : 0.1 });
    }

    playSelect() {
      this.playTone({ freq: 520, freqEnd: 680, duration: 0.075, type: 'sine', gainPeak: 0.11 });
    }

    playLock() {
      this.playTone({ freq: 440, duration: 0.06, type: 'triangle', gainPeak: 0.11, delay: 0 });
      this.playTone({ freq: 620, duration: 0.08, type: 'triangle', gainPeak: 0.12, delay: 0.065 });
    }

    playTimeout() {
      this.playTone({ freq: 340, freqEnd: 240, duration: 0.22, type: 'sawtooth', gainPeak: 0.11, delay: 0 });
      this.playTone({ freq: 270, freqEnd: 170, duration: 0.34, type: 'sawtooth', gainPeak: 0.12, delay: 0.25 });
    }

    playMatch() {
      this.playTone({ freq: 523.25, duration: 0.12, type: 'sine', gainPeak: 0.14, delay: 0 });
      this.playTone({ freq: 659.25, duration: 0.12, type: 'sine', gainPeak: 0.14, delay: 0.09 });
      this.playTone({ freq: 783.99, duration: 0.14, type: 'sine', gainPeak: 0.15, delay: 0.18 });
      this.playTone({ freq: 1046.5, duration: 0.32, type: 'sine', gainPeak: 0.16, delay: 0.27 });
    }

    playMismatch() {
      this.playTone({ freq: 340, freqEnd: 290, duration: 0.16, type: 'triangle', gainPeak: 0.13, delay: 0 });
      this.playTone({ freq: 265, freqEnd: 210, duration: 0.24, type: 'triangle', gainPeak: 0.12, delay: 0.15 });
    }

    playWheelTick() {
      this.playTone({ freq: 980, freqEnd: 620, duration: 0.032, type: 'square', gainPeak: 0.05 });
    }

    playWheelWin() {
      this.playTone({ freq: 587.33, duration: 0.12, type: 'triangle', gainPeak: 0.13, delay: 0 });
      this.playTone({ freq: 783.99, duration: 0.14, type: 'triangle', gainPeak: 0.13, delay: 0.1 });
      this.playTone({ freq: 987.77, duration: 0.28, type: 'triangle', gainPeak: 0.14, delay: 0.21 });
    }

    playShuffleTick() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      try {
        const bufferSize = Math.floor(ctx.sampleRate * 0.035);
        const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i += 1) {
          data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
        }
        const noise = ctx.createBufferSource();
        noise.buffer = buffer;

        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = 1400 + Math.random() * 700;
        filter.Q.value = 2.0;

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.09, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.035);

        noise.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        noise.start();
      } catch {}
    }

    playLevelUp() {
      this.playTone({ freq: 440, duration: 0.14, type: 'sine', gainPeak: 0.12, delay: 0 });
      this.playTone({ freq: 554.37, duration: 0.14, type: 'sine', gainPeak: 0.12, delay: 0.11 });
      this.playTone({ freq: 659.25, duration: 0.18, type: 'sine', gainPeak: 0.13, delay: 0.22 });
      this.playTone({ freq: 880, duration: 0.34, type: 'sine', gainPeak: 0.14, delay: 0.34 });
    }
  }

  const sound = new SoundEngine();

  function safeVibrate(pattern) {
    try {
      if (navigator && typeof navigator.vibrate === 'function') navigator.vibrate(pattern);
    } catch {}
  }

  /* ---------------- Wake Lock Manager ---------------- */
  class WakeLockManager {
    constructor() {
      this.sentinel = null;
    }

    async request() {
      if (!('wakeLock' in navigator)) return;
      if (document.visibilityState !== 'visible') return;
      if (this.sentinel) return;
      try {
        this.sentinel = await navigator.wakeLock.request('screen');
        this.sentinel.addEventListener('release', () => {
          this.sentinel = null;
        });
      } catch {}
    }

    async release() {
      if (!this.sentinel) return;
      try {
        await this.sentinel.release();
      } catch {} finally {
        this.sentinel = null;
      }
    }
  }

  const wakeLock = new WakeLockManager();

  /* ---------------- DOM References ---------------- */
  const $ = (id) => document.getElementById(id);

  const el = {
    body: document.body,
    screens: {
      setup: $('screen-setup'),
      play: $('screen-play'),
      transition: $('screen-transition'),
      'mini-wheel': $('screen-mini-wheel'),
      'mini-card': $('screen-mini-card'),
      end: $('screen-end')
    },

    // Setup
    resumeCard: $('resume-card'),
    resumeSummary: $('resume-summary'),
    btnResume: $('btn-resume'),
    btnNewFromResume: $('btn-new-from-resume'),
    inputP1: $('input-p1'),
    inputP2: $('input-p2'),
    btnSwapStarter: $('btn-swap-starter'),
    firstTurnHint: $('first-turn-hint'),
    modeOptions: Array.from(document.querySelectorAll('.mode-option')),
    btnSetupMinigames: $('btn-setup-minigames'),
    setupMinigamesText: $('setup-minigames-text'),
    setupDeckSection: $('setup-deck-section'),
    inputDeckName: $('input-deck-name'),
    inputDeckSize: $('input-deck-size'),
    setupDeckError: $('setup-deck-error'),
    presetChips: Array.from(document.querySelectorAll('#setup-deck-section .preset-chip')),
    btnStart: $('btn-start'),

    // Play Topbar
    autoProgressBadge: $('auto-progress-badge'),
    autoProgressText: $('auto-progress-text'),
    autoProgressTrack: $('auto-progress-track'),
    autoProgressFill: $('auto-progress-fill'),
    freeModeLabel: $('free-mode-label'),
    freeTabs: $('free-tabs'),
    freeTabButtons: Array.from(document.querySelectorAll('.free-tab')),
    tabCount1: $('tab-count-1'),
    tabCount2: $('tab-count-2'),
    tabCount3: $('tab-count-3'),
    scoreWinCount: $('score-win-count'),
    scoreLossCount: $('score-loss-count'),
    btnSoundTop: $('btn-sound-top'),
    btnMenu: $('btn-menu'),

    // Turn badge
    turnBadge: $('turn-badge'),
    turnAvatar: $('turn-avatar'),
    turnCaption: $('turn-caption'),
    turnPlayerName: $('turn-player-name'),
    turnPhasePill: $('turn-phase-pill'),

    // Play Stage Cards
    questionStage: $('question-stage'),
    questionCard: $('question-card'),
    questionLevelTitle: $('question-level-title'),
    questionIdPill: $('question-id-pill'),
    phaseInstruction: $('phase-instruction'),
    questionChoices: $('question-choices'),
    questionText: $('question-text'),
    cardPromptHint: $('card-prompt-hint'),

    // Handoff curtain
    handoffCard: $('handoff-card'),
    handoffTitle: $('handoff-title'),
    handoffPickerName: $('handoff-picker-name'),
    handoffGuesserName: $('handoff-guesser-name'),

    // Reveal comparison
    revealCard: $('reveal-card'),
    revealStatusBanner: $('reveal-status-banner'),
    revealStatusIcon: $('reveal-status-icon'),
    revealStatusTitle: $('reveal-status-title'),
    revealStatusSub: $('reveal-status-sub'),
    revealQuestionEcho: $('reveal-question-echo'),
    revealPickerBox: $('reveal-picker-box'),
    revealPickerRole: $('reveal-picker-role'),
    revealPickerBadge: $('reveal-picker-badge'),
    revealPickerText: $('reveal-picker-text'),
    revealGuesserBox: $('reveal-guesser-box'),
    revealGuesserRole: $('reveal-guesser-role'),
    revealGuesserBadge: $('reveal-guesser-badge'),
    revealGuesserText: $('reveal-guesser-text'),

    // Free complete
    freeCompleteCard: $('free-complete-card'),
    freeCompleteTitle: $('free-complete-title'),
    freeCompleteDesc: $('free-complete-desc'),
    btnFreeResetLevel: $('btn-free-reset-level'),
    btnFreeNextLevel: $('btn-free-next-level'),

    // Timer
    timerSection: $('timer-section'),
    timerRingWrap: $('timer-ring-wrap'),
    timerProgress: $('timer-progress'),
    timerNumber: $('timer-number'),
    timerLabel: $('timer-label'),
    btnTimerToggle: $('btn-timer-toggle'),
    timerToggleText: $('timer-toggle-text'),
    btnTimerReset: $('btn-timer-reset'),
    btnSoundInline: $('btn-sound-inline'),
    soundInlineText: $('sound-inline-text'),

    // Play Footer
    playFooter: $('play-footer'),
    timeoutReminder: $('timeout-reminder'),
    btnPlayAction: $('btn-play-action'),
    btnPlayActionText: $('btn-play-action-text'),

    // Transition
    transitionCompletedBadge: $('transition-completed-badge'),
    transitionLevelNum: $('transition-level-num'),
    transitionTitle: $('transition-title'),
    transitionPurpose: $('transition-purpose'),
    transitionStarterCard: $('transition-starter-card'),
    transitionStarterName: $('transition-starter-name'),
    btnStartNextLevel: $('btn-start-next-level'),

    // Mini-game 1: Lucky Wheel
    wheelPreviewBadge: $('wheel-preview-badge'),
    wheelSubtitle: $('wheel-subtitle'),
    wheelRotor: $('wheel-svg'),
    wheelResultCard: $('wheel-result-card'),
    wheelResultTitle: $('wheel-result-title'),
    wheelResultDesc: $('wheel-result-desc'),
    btnWheelSpin: $('btn-wheel-spin'),
    btnWheelDone: $('btn-wheel-done'),

    // Mini-game 2: Physical Card Draw
    btnEditDeckIngame: $('btn-edit-deck-ingame'),
    cardMiniSubtitle: $('card-mini-subtitle'),
    cardDeckNameDisplay: $('card-deck-name-display'),
    cardDeckSizeDisplay: $('card-deck-size-display'),
    shuffleStage: $('shuffle-stage'),
    shuffleDeck: $('shuffle-deck'),
    cardBackDeckLabel: $('card-back-deck-label'),
    cardBackCountLabel: $('card-back-count-label'),
    shuffleStatusText: $('shuffle-status-text'),
    cardInstructionPanel: $('card-instruction-panel'),
    cardInstructionText: $('card-instruction-text'),
    cardStackVisual: $('card-stack-visual'),
    cardInstructionNote: $('card-instruction-note'),
    btnCardReplayShuffle: $('btn-card-replay-shuffle'),
    btnCardDone: $('btn-card-done'),

    // End Screen
    statMatches: $('stat-matches'),
    statMismatches: $('stat-mismatches'),
    statLvl1: $('stat-lvl-1'),
    statLvl2: $('stat-lvl-2'),
    statLvl3: $('stat-lvl-3'),
    statP1Name: $('stat-p1-name'),
    statP1Count: $('stat-p1-count'),
    statP2Name: $('stat-p2-name'),
    statP2Count: $('stat-p2-count'),
    statMinigamesSummary: $('stat-minigames-summary'),
    btnPlayAgain: $('btn-play-again'),
    btnBackHome: $('btn-back-home'),

    // Deck Modal
    modalDeck: $('modal-deck'),
    modalInputDeckName: $('modal-input-deck-name'),
    modalInputDeckSize: $('modal-input-deck-size'),
    modalPresetChips: Array.from(document.querySelectorAll('.modal-preset-chip')),
    modalDeckError: $('modal-deck-error'),
    btnDeckModalCancel: $('btn-deck-modal-cancel'),
    btnDeckModalSave: $('btn-deck-modal-save'),

    // Confirm Modal
    modalConfirm: $('modal-confirm'),
    confirmPill: $('confirm-pill'),
    confirmTitle: $('confirm-title'),
    confirmMessage: $('confirm-message'),
    btnConfirmCancel: $('btn-confirm-cancel'),
    btnConfirmOk: $('btn-confirm-ok'),

    // Menu Modal
    modalMenu: $('modal-menu'),
    btnMenuClose: $('btn-menu-close'),
    menuModeLabel: $('menu-mode-label'),
    menuMatches: $('menu-matches'),
    menuMismatches: $('menu-mismatches'),
    menuStat1: $('menu-stat-1'),
    menuStat2: $('menu-stat-2'),
    menuStat3: $('menu-stat-3'),
    menuP1Name: $('menu-p1-name'),
    menuP1Count: $('menu-p1-count'),
    menuP2Name: $('menu-p2-name'),
    menuP2Count: $('menu-p2-count'),
    menuMiniStatus: $('menu-mini-status'),
    btnMenuSound: $('btn-menu-sound'),
    menuSoundState: $('menu-sound-state'),
    btnMenuMinigames: $('btn-menu-minigames'),
    menuMinigamesState: $('menu-minigames-state'),
    btnMenuEditDeck: $('btn-menu-edit-deck'),
    menuDeckLabel: $('menu-deck-label'),
    btnMenuTestWheel: $('btn-menu-test-wheel'),
    btnMenuTestCard: $('btn-menu-test-card'),
    btnMenuSwitchMode: $('btn-menu-switch-mode'),
    menuSwitchModeText: $('menu-switch-mode-text'),
    btnMenuHome: $('btn-menu-home'),
    btnMenuReset: $('btn-menu-reset'),

    // Toast
    toast: $('toast')
  };

  el.timerProgress.style.strokeDasharray = `${RING_CIRCUMFERENCE}`;
  el.timerProgress.style.strokeDashoffset = '0';

  /* ---------------- Runtime Timers & Handles ---------------- */
  let rafId = null;
  let timerRunning = false;
  let timerEndTs = 0;
  let lastBeepSec = null;
  let confirmCallback = null;
  let deckModalCallback = null;
  let toastTimeout = null;
  let wheelRotation = 0;
  let wheelSpinning = false;
  let wheelFinishTimeout = null;
  let wheelTickInterval = null;
  let shuffleTimeout = null;
  let shuffleAudioInterval = null;

  /* ---------------- Utility Helpers ---------------- */
  function getPickerName() {
    return state.players[state.currentTurnIndex] || state.players[0];
  }

  function getGuesserIndex() {
    return state.currentTurnIndex === 0 ? 1 : 0;
  }

  function getGuesserName() {
    return state.players[getGuesserIndex()] || state.players[1];
  }

  function isScreenActive(name) {
    return state.currentScreen === name;
  }

  function shouldTimerBeActiveForCurrentPhase() {
    if (!isScreenActive('play')) return false;
    if (state.mode === 'free' && state.freeCompleted[state.currentLevel]) return false;
    if (!state.currentQuestionId) return false;
    return state.turnPhase === 'pick' || state.turnPhase === 'guess';
  }

  function getPhaseDurationMs(phase) {
    return phase === 'guess' ? GUESS_TIMER_MS : PICK_TIMER_MS;
  }

  function getCurrentChoiceForActivePhase() {
    return state.turnPhase === 'guess' ? state.guesserChoice : state.pickerChoice;
  }

  function showToast(msg, duration = 2200) {
    if (!el.toast) return;
    el.toast.textContent = msg;
    el.toast.classList.add('is-visible');
    if (toastTimeout) clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => {
      el.toast.classList.remove('is-visible');
    }, duration);
  }

  function applyTheme(level) {
    const safeLvl = [1, 2, 3].includes(level) ? level : 1;
    el.body.setAttribute('data-level', String(safeLvl));
  }

  function showScreen(name) {
    state.currentScreen = name;
    Object.entries(el.screens).forEach(([key, node]) => {
      if (!node) return;
      node.classList.toggle('active', key === name);
    });

    if (name === 'play' || name === 'transition' || name === 'mini-wheel' || name === 'mini-card') {
      wakeLock.request();
    } else {
      wakeLock.release();
    }

    if (name !== 'play') {
      stopTimerLoop();
    }
    if (name !== 'mini-wheel') {
      clearWheelTimers();
    }
    if (name !== 'mini-card') {
      clearShuffleTimers();
    }
  }

  /* ---------------- Sound UI Sync ---------------- */
  function syncSoundUI() {
    const on = state.soundEnabled;
    document.querySelectorAll('.icon-sound-on').forEach((node) => node.classList.toggle('hidden', !on));
    document.querySelectorAll('.icon-sound-off').forEach((node) => node.classList.toggle('hidden', on));
    el.soundInlineText.textContent = on ? 'Âm: Bật' : 'Âm: Tắt';
    el.menuSoundState.textContent = on ? 'Bật' : 'Tắt';
    el.menuSoundState.classList.toggle('is-off', !on);
  }

  function toggleSound() {
    state.soundEnabled = !state.soundEnabled;
    if (state.soundEnabled) sound.unlock();
    syncSoundUI();
    saveState();
    showToast(state.soundEnabled ? 'Đã bật âm thanh' : 'Đã tắt âm thanh');
  }

  /* ---------------- Mini-game & Deck UI Sync ---------------- */
  function syncMiniGameUI() {
    const enabled = state.miniGamesEnabled;
    el.btnSetupMinigames.classList.toggle('is-on', enabled);
    el.btnSetupMinigames.setAttribute('aria-checked', String(enabled));
    el.setupMinigamesText.textContent = enabled ? 'Bật' : 'Tắt';
    el.setupDeckSection.classList.toggle('hidden', !enabled);

    el.menuMinigamesState.textContent = enabled ? 'Bật' : 'Tắt';
    el.menuMinigamesState.classList.toggle('is-off', !enabled);

    if (state.deckConfirmed && state.deckName) {
      el.menuDeckLabel.textContent = `Bộ bài: ${state.deckName} (${state.deckSize} lá)`;
    } else {
      el.menuDeckLabel.textContent = 'Bộ bài: Chưa đặt';
    }
  }

  function syncDeckInputsFromState() {
    el.inputDeckName.value = state.deckName || '';
    el.inputDeckSize.value = state.deckSize ? String(state.deckSize) : '';
  }

  function validateDeckInputs(nameVal, sizeVal) {
    const cleanName = sanitizeDeckName(nameVal);
    if (!cleanName) {
      return { ok: false, error: 'Vui lòng nhập tên bộ bài ngoài đời của bạn (VD: Bài Tây, UNO, Dạo Đầu 2.0...).' };
    }
    const cleanSize = clampDeckSize(sizeVal);
    if (!cleanSize) {
      return { ok: false, error: `Số lượng lá bài cần nằm trong khoảng ${DECK_SIZE_MIN} đến ${DECK_SIZE_MAX}.` };
    }
    return { ok: true, name: cleanName, size: cleanSize };
  }

  function openDeckModal(onSaved) {
    deckModalCallback = typeof onSaved === 'function' ? onSaved : null;
    el.modalInputDeckName.value = state.deckName || '';
    el.modalInputDeckSize.value = state.deckConfirmed ? String(state.deckSize) : (state.deckSize ? String(state.deckSize) : '52');
    el.modalDeckError.classList.add('hidden');
    el.modalDeckError.textContent = '';
    el.modalDeck.classList.remove('hidden');
    setTimeout(() => {
      if (!el.modalInputDeckName.value.trim()) el.modalInputDeckName.focus();
      else el.modalInputDeckSize.focus();
    }, 80);
  }

  function closeDeckModal() {
    el.modalDeck.classList.add('hidden');
    deckModalCallback = null;
  }

  function saveDeckFromModal() {
    const res = validateDeckInputs(el.modalInputDeckName.value, el.modalInputDeckSize.value);
    if (!res.ok) {
      el.modalDeckError.textContent = res.error;
      el.modalDeckError.classList.remove('hidden');
      return;
    }
    state.deckName = res.name;
    state.deckSize = res.size;
    state.deckConfirmed = true;
    syncDeckInputsFromState();
    syncMiniGameUI();
    saveState();

    // If inside Mini-game 2 right now, refresh displayed deck name/count
    if (isScreenActive('mini-card')) {
      renderCardDeckLabels();
      if (state.activeMiniGame && state.activeMiniGame.cardInstruction) {
        const ci = state.activeMiniGame.cardInstruction;
        if (ci.kind === 'indexed' && ci.x > state.deckSize) {
          state.activeMiniGame.cardInstruction = generateCardInstruction(state.deckSize);
          renderCardInstructionPanel(state.activeMiniGame.cardInstruction);
          saveState();
        } else {
          renderCardInstructionPanel(ci);
        }
      }
    }

    const cb = deckModalCallback;
    closeDeckModal();
    if (cb) cb();
    else showToast(`Đã lưu bộ bài: ${res.name} (${res.size} lá)`);
  }

  /* ---------------- Confirm & Menu Modals ---------------- */
  function openConfirm({ pill = '', title = 'Xác nhận', message = '', okText = 'Xác nhận', cancelText = 'Chưa, ở lại', danger = false, onConfirm }) {
    el.confirmPill.textContent = pill;
    el.confirmPill.classList.toggle('hidden', !pill);
    el.confirmTitle.textContent = title;
    el.confirmMessage.textContent = message;
    el.btnConfirmOk.textContent = okText;
    el.btnConfirmCancel.textContent = cancelText;
    el.btnConfirmOk.classList.toggle('btn-danger', danger);
    el.btnConfirmOk.classList.toggle('btn-primary', !danger);
    confirmCallback = typeof onConfirm === 'function' ? onConfirm : null;
    el.modalConfirm.classList.remove('hidden');
  }

  function closeConfirm() {
    el.modalConfirm.classList.add('hidden');
    confirmCallback = null;
  }

  function openMenu() {
    pauseTimerInternal();
    el.menuModeLabel.textContent = state.mode === 'auto' ? 'Tiến trình tự động' : 'Tự do chọn cấp độ';
    el.menuMatches.textContent = String(state.matchCount);
    el.menuMismatches.textContent = String(state.mismatchCount);

    if (state.mode === 'auto') {
      el.menuStat1.textContent = `${state.autoCounts[1]}/${AUTO_TARGETS[1]}`;
      el.menuStat2.textContent = `${state.autoCounts[2]}/${AUTO_TARGETS[2]}`;
      el.menuStat3.textContent = `${state.autoCounts[3]}/${AUTO_TARGETS[3]}`;
      el.menuSwitchModeText.textContent = 'Đổi sang Tự do chọn cấp độ';
    } else {
      el.menuStat1.textContent = `${state.usedIds[1].length}/20`;
      el.menuStat2.textContent = `${state.usedIds[2].length}/20`;
      el.menuStat3.textContent = `${state.usedIds[3].length}/20`;
      el.menuSwitchModeText.textContent = 'Đổi sang Tiến trình tự động';
    }

    el.menuP1Name.textContent = state.players[0];
    el.menuP1Count.textContent = `${state.playedByPlayer[0]} lượt · ${state.winsByPlayer[0]} đúng`;
    el.menuP2Name.textContent = state.players[1];
    el.menuP2Count.textContent = `${state.playedByPlayer[1]} lượt · ${state.winsByPlayer[1]} đúng`;

    const miniNote = state.miniGamesEnabled
      ? `Mini-game: Bật · Đã qua ${state.turnsSinceMini}/4 lượt chờ`
      : 'Mini-game: Đang tắt';
    el.menuMiniStatus.textContent = miniNote;

    syncSoundUI();
    syncMiniGameUI();
    el.modalMenu.classList.remove('hidden');
  }

  function closeMenu({ resumeTimer = true } = {}) {
    el.modalMenu.classList.add('hidden');
    if (resumeTimer && shouldTimerBeActiveForCurrentPhase() && !state.timerPaused && !state.timerTimedOut && !getCurrentChoiceForActivePhase()) {
      resumeTimerInternal();
    }
  }

  /* ---------------- Timer Logic ---------------- */
  function stopTimerLoop() {
    timerRunning = false;
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function getCurrentRemainingMs() {
    if (timerRunning) {
      return Math.max(0, timerEndTs - performance.now());
    }
    return Math.max(0, state.timerRemainingMs);
  }

  function updateTimerUI(remainingMs) {
    const totalMs = state.timerTotalMs || getPhaseDurationMs(state.turnPhase);
    const clamped = Math.max(0, Math.min(totalMs, remainingMs));
    const secLeft = Math.ceil(clamped / 1000);
    const ratio = totalMs > 0 ? clamped / totalMs : 0;
    const offset = RING_CIRCUMFERENCE * (1 - ratio);

    el.timerProgress.style.strokeDashoffset = `${offset}`;
    el.timerNumber.textContent = String(secLeft).padStart(2, '0');

    const isWarning = clamped > 0 && secLeft <= 3;
    const isTimeout = clamped <= 0;

    el.timerRingWrap.classList.toggle('is-warning', isWarning);
    el.timerRingWrap.classList.toggle('is-timeout', isTimeout);
    el.timerRingWrap.classList.toggle('is-paused', !isTimeout && state.timerPaused);

    if (isTimeout) {
      el.timerLabel.textContent = 'hết giờ';
    } else if (state.timerPaused) {
      el.timerLabel.textContent = getCurrentChoiceForActivePhase() ? 'đã chọn' : 'tạm dừng';
    } else {
      el.timerLabel.textContent = 'giây';
    }

    el.timeoutReminder.classList.toggle('is-visible', isTimeout && !getCurrentChoiceForActivePhase());
    el.timeoutReminder.textContent =
      state.turnPhase === 'guess'
        ? `Hết 15s rồi! ${getGuesserName()} chọn nhanh A hoặc B để mở kết quả nhé.`
        : `Hết 10s rồi! ${getPickerName()} chọn nhanh A hoặc B để khóa nhé.`;

    const showResumeIcon = state.timerPaused || isTimeout;
    el.btnTimerToggle.querySelector('.icon-pause').classList.toggle('hidden', showResumeIcon);
    el.btnTimerToggle.querySelector('.icon-play').classList.toggle('hidden', !showResumeIcon);
    el.timerToggleText.textContent = isTimeout ? 'Đếm lại' : state.timerPaused ? 'Tiếp tục' : 'Tạm dừng';
  }

  function timerTickFrame() {
    if (!timerRunning) return;
    const remaining = Math.max(0, timerEndTs - performance.now());
    state.timerRemainingMs = remaining;
    const secLeft = Math.ceil(remaining / 1000);

    if (remaining > 0 && secLeft <= 3 && secLeft !== lastBeepSec) {
      lastBeepSec = secLeft;
      sound.playTick(secLeft === 1);
      safeVibrate(32);
    }

    updateTimerUI(remaining);

    if (remaining <= 0) {
      stopTimerLoop();
      state.timerRemainingMs = 0;
      state.timerTimedOut = true;
      state.timerPaused = false;
      sound.playTimeout();
      safeVibrate([160, 80, 220]);
      saveState();
      updateTimerUI(0);
      return;
    }

    rafId = requestAnimationFrame(timerTickFrame);
  }

  function startTimerFresh(durationMs = null) {
    stopTimerLoop();
    const target = durationMs || getPhaseDurationMs(state.turnPhase);
    state.timerTotalMs = target;
    state.timerRemainingMs = target;
    state.timerPaused = false;
    state.timerTimedOut = false;
    lastBeepSec = null;
    if (shouldTimerBeActiveForCurrentPhase()) {
      timerEndTs = performance.now() + target;
      timerRunning = true;
      updateTimerUI(target);
      rafId = requestAnimationFrame(timerTickFrame);
    } else {
      updateTimerUI(target);
    }
  }

  function resumeTimerInternal() {
    if (!shouldTimerBeActiveForCurrentPhase()) return;
    if (state.timerRemainingMs <= 0) {
      startTimerFresh();
      return;
    }
    stopTimerLoop();
    state.timerPaused = false;
    state.timerTimedOut = false;
    timerEndTs = performance.now() + state.timerRemainingMs;
    timerRunning = true;
    const secNow = Math.ceil(state.timerRemainingMs / 1000);
    lastBeepSec = secNow <= 3 ? secNow : null;
    updateTimerUI(state.timerRemainingMs);
    rafId = requestAnimationFrame(timerTickFrame);
  }

  function pauseTimerInternal() {
    if (timerRunning) {
      state.timerRemainingMs = Math.max(0, timerEndTs - performance.now());
      stopTimerLoop();
    }
    if (shouldTimerBeActiveForCurrentPhase() && state.timerRemainingMs > 0 && !state.timerTimedOut) {
      state.timerPaused = true;
    }
    updateTimerUI(state.timerRemainingMs);
  }

  /* ---------------- Question Drawing ---------------- */
  function drawRandomQuestion(level) {
    const pool = QUESTIONS_BY_LEVEL[level] || [];
    const used = new Set(state.usedIds[level] || []);
    const remaining = pool.filter((q) => !used.has(q.id));
    if (remaining.length === 0) return null;
    return remaining[cryptoRandomInt(0, remaining.length - 1)];
  }

  /* ---------------- Setup Screen Render ---------------- */
  function renderSetupScreen() {
    applyTheme(1);
    el.inputP1.value = state.players[0];
    el.inputP2.value = state.players[1];
    syncFirstTurnHint();

    el.modeOptions.forEach((btn) => {
      const selected = btn.dataset.mode === state.mode;
      btn.classList.toggle('selected', selected);
      btn.setAttribute('aria-checked', String(selected));
    });

    syncMiniGameUI();
    syncDeckInputsFromState();
    el.setupDeckError.classList.add('hidden');
    el.setupDeckError.textContent = '';

    if (state.hasSession) {
      const modeText = state.mode === 'auto' ? 'Tiến trình tự động' : 'Tự do chọn cấp độ';
      const detail =
        state.mode === 'auto'
          ? `Cấp ${state.currentLevel} • Lượt ${Math.min(state.autoCounts[state.currentLevel] + 1, AUTO_TARGETS[state.currentLevel])}/${AUTO_TARGETS[state.currentLevel]}`
          : `Đang ở Cấp ${state.currentLevel} • ${state.usedIds[state.currentLevel].length}/20 câu`;
      el.resumeSummary.textContent = `${state.players[0]} & ${state.players[1]} · ${modeText} · ${detail} · ✓${state.matchCount} ✗${state.mismatchCount}`;
      el.resumeCard.classList.remove('hidden');
    } else {
      el.resumeCard.classList.add('hidden');
    }
  }

  function syncFirstTurnHint() {
    const p1 = sanitizeName(el.inputP1.value, 'Ellex');
    const p2 = sanitizeName(el.inputP2.value, 'TKim');
    el.firstTurnHint.textContent = `Đi trước: ${state.starterIndex === 0 ? p1 : p2}`;
  }

  function captureSetupNames() {
    state.players = [
      sanitizeName(el.inputP1.value, 'Ellex'),
      sanitizeName(el.inputP2.value, 'TKim')
    ];
    el.inputP1.value = state.players[0];
    el.inputP2.value = state.players[1];
  }

  /* ---------------- Free Mode Snapshots ---------------- */
  function saveCurrentFreeSnapshot() {
    if (state.mode !== 'free') return;
    const lvl = state.currentLevel;
    state.freeCurrentId[lvl] = state.currentQuestionId;
    state.freeTurnIndex[lvl] = state.currentTurnIndex;
    state.freeTurnPhase[lvl] = state.turnPhase;
    state.freePickerChoice[lvl] = state.pickerChoice;
    state.freeGuesserChoice[lvl] = state.guesserChoice;
    state.freeRemainingMs[lvl] = getCurrentRemainingMs();
  }

  function loadFreeSnapshot(lvl) {
    state.currentLevel = lvl;
    if (state.freeCompleted[lvl]) {
      state.currentQuestionId = null;
      state.turnPhase = 'pick';
      state.pickerChoice = null;
      state.guesserChoice = null;
      stopTimerLoop();
      return;
    }

    let qId = state.freeCurrentId[lvl];
    if (!qId || !QUESTION_MAP.has(qId)) {
      const q = drawRandomQuestion(lvl);
      if (!q) {
        state.freeCompleted[lvl] = true;
        state.freeCurrentId[lvl] = null;
        state.currentQuestionId = null;
        return;
      }
      qId = q.id;
      state.usedIds[lvl].push(q.id);
      state.freeCurrentId[lvl] = q.id;
      state.freeTurnIndex[lvl] = state.currentTurnIndex;
      state.freeTurnPhase[lvl] = 'pick';
      state.freePickerChoice[lvl] = null;
      state.freeGuesserChoice[lvl] = null;
      state.freeRemainingMs[lvl] = PICK_TIMER_MS;
    }

    state.currentQuestionId = qId;
    state.currentTurnIndex = state.freeTurnIndex[lvl] === 1 ? 1 : 0;
    state.turnPhase = state.freeTurnPhase[lvl] || 'pick';
    state.pickerChoice = state.freePickerChoice[lvl] || null;
    state.guesserChoice = state.freeGuesserChoice[lvl] || null;
    if (state.turnPhase === 'handoff' && !state.pickerChoice) state.turnPhase = 'pick';
    if (state.turnPhase === 'guess' && !state.pickerChoice) state.turnPhase = 'pick';
    if (state.turnPhase === 'reveal' && (!state.pickerChoice || !state.guesserChoice)) {
      state.turnPhase = state.pickerChoice ? 'guess' : 'pick';
    }
    state.timerTotalMs = getPhaseDurationMs(state.turnPhase);
    state.timerRemainingMs = Math.min(state.timerTotalMs, Math.max(0, state.freeRemainingMs[lvl] ?? state.timerTotalMs));
    state.timerPaused = false;
    state.timerTimedOut = state.timerRemainingMs === 0;
  }

  /* ---------------- Choice Rendering ---------------- */
  function createChoiceButton(choiceKey, labelText) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'choice-btn';
    btn.dataset.choice = choiceKey;
    btn.setAttribute('role', 'radio');
    btn.setAttribute('aria-checked', 'false');

    const badge = document.createElement('span');
    badge.className = 'choice-badge';
    badge.textContent = choiceKey;

    const label = document.createElement('span');
    label.className = 'choice-label';
    label.textContent = labelText;

    const check = document.createElement('span');
    check.className = 'choice-check';
    check.setAttribute('aria-hidden', 'true');
    check.textContent = '✓';

    btn.append(badge, label, check);
    return btn;
  }

  function renderQuestionBody(q) {
    const parsed = splitThisOrThat(q && q.text);
    el.questionChoices.innerHTML = '';

    if (parsed) {
      el.questionChoices.classList.remove('hidden');
      el.questionText.classList.add('hidden');
      el.questionChoices.append(
        createChoiceButton('A', parsed.a),
        createChoiceButton('B', parsed.b)
      );
      syncChoiceSelectionUI();
    } else {
      el.questionChoices.classList.add('hidden');
      el.questionText.classList.remove('hidden');
      el.questionText.textContent = q ? q.text : '';
    }
  }

  function syncChoiceSelectionUI() {
    const activeChoice = getCurrentChoiceForActivePhase();
    const btns = Array.from(el.questionChoices.querySelectorAll('.choice-btn'));
    btns.forEach((btn) => {
      const key = btn.dataset.choice;
      const isSelected = activeChoice === key;
      const isDimmed = Boolean(activeChoice && activeChoice !== key);
      btn.classList.toggle('is-selected', isSelected);
      btn.classList.toggle('is-dimmed', isDimmed);
      btn.setAttribute('aria-checked', String(isSelected));
    });

    if (state.turnPhase === 'pick') {
      if (activeChoice) {
        el.cardPromptHint.textContent = `Đã chọn ${activeChoice} · Chạm nút dưới để ẩn lựa chọn & chuyển máy`;
        el.cardPromptHint.classList.add('is-selected');
      } else {
        el.cardPromptHint.textContent = `${getPickerName()} chọn A hoặc B (chưa chốt vẫn đổi được)`;
        el.cardPromptHint.classList.remove('is-selected');
      }
    } else if (state.turnPhase === 'guess') {
      if (activeChoice) {
        el.cardPromptHint.textContent = `Bạn chọn ${activeChoice} · Chạm nút dưới để xem kết quả thắng/thua!`;
        el.cardPromptHint.classList.add('is-selected');
      } else {
        el.cardPromptHint.textContent = `Cả hai đáp án A & B hiển thị bình thường — lựa chọn của ${getPickerName()} chỉ mở khi kết thúc lượt`;
        el.cardPromptHint.classList.remove('is-selected');
      }
    }

    syncPlayFooterButton();
  }

  function syncPlayFooterButton() {
    const isComplete = state.mode === 'free' && state.freeCompleted[state.currentLevel];
    el.playFooter.classList.toggle('hidden', isComplete);
    if (isComplete) return;

    const choice = getCurrentChoiceForActivePhase();
    if (state.turnPhase === 'pick') {
      if (choice) {
        el.btnPlayAction.disabled = false;
        el.btnPlayActionText.textContent = `Ẩn lựa chọn & Chuyển cho ${getGuesserName()}`;
      } else {
        el.btnPlayAction.disabled = true;
        el.btnPlayActionText.textContent = `${getPickerName()} chọn A hoặc B trước`;
      }
      el.timeoutReminder.classList.toggle('is-visible', state.timerTimedOut && !choice);
    } else if (state.turnPhase === 'handoff') {
      el.btnPlayAction.disabled = false;
      el.btnPlayActionText.textContent = `Tôi là ${getGuesserName()} — Xem A/B & Đoán (15s)`;
      el.timeoutReminder.classList.remove('is-visible');
    } else if (state.turnPhase === 'guess') {
      if (choice) {
        el.btnPlayAction.disabled = false;
        el.btnPlayActionText.textContent = `Chốt ${choice} & Xem kết quả thắng/thua`;
      } else {
        el.btnPlayAction.disabled = true;
        el.btnPlayActionText.textContent = `${getGuesserName()} đoán A hoặc B trước`;
      }
      el.timeoutReminder.classList.toggle('is-visible', state.timerTimedOut && !choice);
    } else if (state.turnPhase === 'reveal') {
      el.btnPlayAction.disabled = false;
      el.btnPlayActionText.textContent = getNextRevealButtonLabel();
      el.timeoutReminder.classList.remove('is-visible');
    }
  }

  function getNextRevealButtonLabel() {
    if (state.mode === 'auto') {
      const done = state.autoCounts[state.currentLevel] + 1;
      if (done >= AUTO_TARGETS[state.currentLevel]) {
        if (state.currentLevel >= 3) return 'Hoàn thành đêm nay';
        if (willTriggerMiniGameAfterCurrentRound()) return 'Xong lượt · Mở bất ngờ!';
        return `Xong Cấp ${state.currentLevel} · Lên Cấp ${state.currentLevel + 1}`;
      }
    } else if (state.usedIds[state.currentLevel].length >= 20) {
      if (willTriggerMiniGameAfterCurrentRound()) return 'Xong lượt · Mở bất ngờ!';
      return `Hoàn tất Cấp ${state.currentLevel}`;
    }

    if (willTriggerMiniGameAfterCurrentRound()) {
      return 'Xong lượt · Mở bất ngờ!';
    }
    return 'Xong lượt / Câu tiếp theo';
  }

  function willTriggerMiniGameAfterCurrentRound() {
    if (!state.miniGamesEnabled) return false;
    if (state.mode === 'auto' && state.currentLevel === 3 && state.autoCounts[3] + 1 >= AUTO_TARGETS[3]) {
      return false; // Don't block final End Game screen
    }
    return state.turnsSinceMini + 1 >= state.nextMiniGap;
  }

  /* ---------------- Play Screen Render ---------------- */
  function renderPlayScreen({ animateCard = false } = {}) {
    applyTheme(state.currentLevel);
    syncSoundUI();

    el.scoreWinCount.textContent = `✓ ${state.matchCount}`;
    el.scoreLossCount.textContent = `✗ ${state.mismatchCount}`;

    const isAuto = state.mode === 'auto';
    el.autoProgressBadge.classList.toggle('hidden', !isAuto);
    el.autoProgressTrack.classList.toggle('hidden', !isAuto);
    el.freeModeLabel.classList.toggle('hidden', isAuto);
    el.freeTabs.classList.toggle('hidden', isAuto);

    if (isAuto) {
      const target = AUTO_TARGETS[state.currentLevel];
      const currentNum = Math.min(state.autoCounts[state.currentLevel] + 1, target);
      el.autoProgressText.textContent = `Mức độ ${state.currentLevel} • Lượt ${currentNum}/${target}`;
      const totalDone = state.autoCounts[1] + state.autoCounts[2] + state.autoCounts[3];
      el.autoProgressFill.style.width = `${Math.min(100, (totalDone / 50) * 100)}%`;
    } else {
      el.tabCount1.textContent = `${Math.min(state.usedIds[1].length, 20)}/20`;
      el.tabCount2.textContent = `${Math.min(state.usedIds[2].length, 20)}/20`;
      el.tabCount3.textContent = `${Math.min(state.usedIds[3].length, 20)}/20`;
      el.freeTabButtons.forEach((btn) => {
        btn.classList.toggle('active', Number(btn.dataset.levelTab) === state.currentLevel);
      });
    }

    // Free level completed?
    if (!isAuto && state.freeCompleted[state.currentLevel]) {
      stopTimerLoop();
      el.questionStage.classList.add('hidden');
      el.freeCompleteCard.classList.remove('hidden');
      el.playFooter.classList.add('hidden');
      el.freeCompleteTitle.textContent = `Đã xong Mức độ ${state.currentLevel}!`;
      el.freeCompleteDesc.textContent = `Hai bạn đã mở hết 20/20 lượt của cấp độ này. Hãy reset riêng cấp này hoặc chọn cấp khác phía trên nhé.`;
      const nextLvl = state.currentLevel < 3 ? state.currentLevel + 1 : 1;
      el.btnFreeNextLevel.textContent = `Chuyển sang Cấp độ ${nextLvl}`;
      el.turnCaption.textContent = 'Đã hoàn thành';
      el.turnPlayerName.textContent = `Cấp độ ${state.currentLevel}`;
      el.turnPhasePill.textContent = '20/20';
      return;
    }

    el.questionStage.classList.remove('hidden');
    el.freeCompleteCard.classList.add('hidden');

    let q = QUESTION_MAP.get(state.currentQuestionId);
    if (!q) {
      const recovered = drawRandomQuestion(state.currentLevel);
      if (!recovered) return;
      state.usedIds[state.currentLevel].push(recovered.id);
      state.currentQuestionId = recovered.id;
      state.turnPhase = 'pick';
      state.pickerChoice = null;
      state.guesserChoice = null;
      state.timerTotalMs = PICK_TIMER_MS;
      state.timerRemainingMs = PICK_TIMER_MS;
      state.timerPaused = false;
      state.timerTimedOut = false;
      if (state.mode === 'free') {
        state.freeCurrentId[state.currentLevel] = recovered.id;
        state.freeTurnIndex[state.currentLevel] = state.currentTurnIndex;
        state.freeTurnPhase[state.currentLevel] = 'pick';
        state.freePickerChoice[state.currentLevel] = null;
        state.freeGuesserChoice[state.currentLevel] = null;
        state.freeRemainingMs[state.currentLevel] = PICK_TIMER_MS;
      }
      q = recovered;
      saveState();
    }

    const pickerIdx = state.currentTurnIndex;
    const guesserIdx = getGuesserIndex();
    const activePlayerIdx = state.turnPhase === 'guess' || state.turnPhase === 'handoff' ? guesserIdx : pickerIdx;
    const activePlayerName = state.players[activePlayerIdx];

    el.turnBadge.classList.toggle('is-p1', activePlayerIdx === 0);
    el.turnBadge.classList.toggle('is-p2', activePlayerIdx === 1);
    el.turnAvatar.textContent = activePlayerIdx === 0 ? 'P1' : 'P2';
    el.turnPlayerName.textContent = activePlayerName;

    // Toggle visible phase card
    const showQuestion = state.turnPhase === 'pick' || state.turnPhase === 'guess';
    const showHandoff = state.turnPhase === 'handoff';
    const showReveal = state.turnPhase === 'reveal';

    el.questionCard.classList.toggle('hidden', !showQuestion);
    el.timerSection.classList.toggle('hidden', !showQuestion);
    el.handoffCard.classList.toggle('hidden', !showHandoff);
    el.revealCard.classList.toggle('hidden', !showReveal);

    if (showQuestion) {
      el.questionLevelTitle.textContent = LEVEL_META[state.currentLevel].shortTitle;
      el.questionIdPill.textContent = `#${String(q.id).padStart(2, '0')}`;

      if (state.turnPhase === 'pick') {
        el.turnCaption.textContent = 'Hành động 1/2 · Chọn bí mật';
        el.turnPhasePill.textContent = 'Chọn · 10s';
        el.phaseInstruction.textContent = `${getPickerName()} chọn A hoặc B — lựa chọn của bạn sẽ được ẩn khỏi ${getGuesserName()}!`;
      } else {
        el.turnCaption.textContent = `Hành động 2/2 · Đoán ý ${getPickerName()}`;
        el.turnPhasePill.textContent = 'Đoán · 15s';
        el.phaseInstruction.textContent = `${getGuesserName()}, chọn A hoặc B để đoán ý ${getPickerName()} (lựa chọn đang ẩn bí mật)!`;
      }

      renderQuestionBody(q);
      if (animateCard) {
        el.questionCard.classList.remove('card-enter');
        void el.questionCard.offsetWidth;
        el.questionCard.classList.add('card-enter');
      }
      updateTimerUI(state.timerRemainingMs);
    } else if (showHandoff) {
      stopTimerLoop();
      el.questionChoices.innerHTML = '';
      el.turnCaption.textContent = 'Chuyển máy bí mật';
      el.turnPhasePill.textContent = 'Đã ẩn';
      el.handoffTitle.textContent = `Đưa máy cho ${getGuesserName()}`;
      el.handoffPickerName.textContent = getPickerName();
      el.handoffGuesserName.textContent = getGuesserName();
    } else if (showReveal) {
      stopTimerLoop();
      const isMatch = state.pickerChoice && state.pickerChoice === state.guesserChoice;
      el.turnBadge.classList.toggle('is-p1', !isMatch && guesserIdx === 0);
      el.turnBadge.classList.toggle('is-p2', !isMatch && guesserIdx === 1);
      el.turnAvatar.textContent = isMatch ? '✓' : '✗';
      el.turnCaption.textContent = 'Kết quả lượt chơi';
      el.turnPlayerName.textContent = isMatch ? 'Trùng nhau!' : 'Khác nhau!';
      el.turnPhasePill.textContent = isMatch ? 'Thắng lượt' : 'Thua lượt';

      el.revealStatusBanner.classList.toggle('is-match', isMatch);
      el.revealStatusBanner.classList.toggle('is-mismatch', !isMatch);
      el.revealStatusIcon.textContent = isMatch ? '🎉' : '🙈';
      el.revealStatusTitle.textContent = isMatch ? 'TRÙNG NHAU! THẮNG LƯỢT' : 'KHÁC NHAU! THUA LƯỢT';
      el.revealStatusSub.textContent = isMatch
        ? `${getGuesserName()} đọc vị ${getPickerName()} chuẩn không cần chỉnh!`
        : `${getGuesserName()} đoán lệch rồi — cẩn thận mini-game phạt nhé!`;

      const parsed = splitThisOrThat(q.text);
      el.revealQuestionEcho.textContent = parsed ? `${parsed.a} hay ${parsed.b}?` : q.text;

      el.revealPickerBox.classList.toggle('is-p1', pickerIdx === 0);
      el.revealPickerBox.classList.toggle('is-p2', pickerIdx === 1);
      el.revealPickerRole.textContent = `${getPickerName()} chọn`;
      el.revealPickerBadge.textContent = state.pickerChoice || '?';
      el.revealPickerText.textContent = parsed
        ? (state.pickerChoice === 'A' ? parsed.a : parsed.b)
        : (state.pickerChoice || '');

      el.revealGuesserBox.classList.toggle('is-p1', guesserIdx === 0);
      el.revealGuesserBox.classList.toggle('is-p2', guesserIdx === 1);
      el.revealGuesserRole.textContent = `${getGuesserName()} đoán`;
      el.revealGuesserBadge.textContent = state.guesserChoice || '?';
      el.revealGuesserText.textContent = parsed
        ? (state.guesserChoice === 'A' ? parsed.a : parsed.b)
        : (state.guesserChoice || '');
    }

    syncPlayFooterButton();
  }

  /* ---------------- Selection & Phase Transitions ---------------- */
  function selectAnswerChoice(choice) {
    if (choice !== 'A' && choice !== 'B') return;
    if (!isScreenActive('play')) return;
    if (state.mode === 'free' && state.freeCompleted[state.currentLevel]) return;
    if (!state.currentQuestionId) return;
    if (state.turnPhase !== 'pick' && state.turnPhase !== 'guess') return;

    sound.unlock();
    const isPick = state.turnPhase === 'pick';
    const currentVal = isPick ? state.pickerChoice : state.guesserChoice;
    const nextVal = currentVal === choice ? null : choice;

    if (isPick) {
      state.pickerChoice = nextVal;
      if (state.mode === 'free') state.freePickerChoice[state.currentLevel] = nextVal;
    } else {
      state.guesserChoice = nextVal;
      if (state.mode === 'free') state.freeGuesserChoice[state.currentLevel] = nextVal;
    }

    // Pause timer smoothly when locked on a choice so user can tap the confirm button comfortably;
    // resume if they unselect back to null.
    if (nextVal) {
      pauseTimerInternal();
    } else if (!state.timerTimedOut) {
      resumeTimerInternal();
    }

    syncChoiceSelectionUI();
    sound.playSelect();
    safeVibrate(22);
    saveState();
  }

  function handlePlayPrimaryAction() {
    sound.unlock();
    if (!isScreenActive('play')) return;

    if (state.turnPhase === 'pick') {
      if (!state.pickerChoice) return;
      stopTimerLoop();
      state.turnPhase = 'handoff';
      state.guesserChoice = null;
      if (state.mode === 'free') {
        state.freeTurnPhase[state.currentLevel] = 'handoff';
        state.freeGuesserChoice[state.currentLevel] = null;
      }
      sound.playLock();
      safeVibrate(35);
      renderPlayScreen();
      saveState();
      return;
    }

    if (state.turnPhase === 'handoff') {
      state.turnPhase = 'guess';
      state.guesserChoice = null;
      if (state.mode === 'free') {
        state.freeTurnPhase[state.currentLevel] = 'guess';
        state.freeGuesserChoice[state.currentLevel] = null;
        state.freeRemainingMs[state.currentLevel] = GUESS_TIMER_MS;
      }
      renderPlayScreen({ animateCard: true });
      startTimerFresh(GUESS_TIMER_MS);
      saveState();
      return;
    }

    if (state.turnPhase === 'guess') {
      if (!state.guesserChoice) return;
      stopTimerLoop();
      state.turnPhase = 'reveal';

      // Score this round ONCE upon entering reveal!
      const isMatch = state.pickerChoice === state.guesserChoice;
      state.playedByPlayer[state.currentTurnIndex] += 1;
      if (isMatch) {
        state.matchCount += 1;
        state.winsByPlayer[getGuesserIndex()] += 1;
        sound.playMatch();
        safeVibrate([60, 40, 110]);
      } else {
        state.mismatchCount += 1;
        sound.playMismatch();
        safeVibrate([130, 60, 130]);
      }

      if (state.mode === 'free') {
        state.freeTurnPhase[state.currentLevel] = 'reveal';
      }
      renderPlayScreen();
      saveState();
      return;
    }

    if (state.turnPhase === 'reveal') {
      promptConfirmAfterReveal();
    }
  }

  function promptConfirmAfterReveal() {
    const isMatch = state.pickerChoice === state.guesserChoice;
    const resultLabel = isMatch ? 'Trùng ý (Thắng)' : 'Khác nhau (Thua)';
    const nextPickerIdx = getGuesserIndex();
    const nextPickerName = state.players[nextPickerIdx];
    const nextGuesserName = state.players[state.currentTurnIndex];

    const willMini = willTriggerMiniGameAfterCurrentRound();

    if (state.mode === 'auto') {
      const doneAfterThis = state.autoCounts[state.currentLevel] + 1;
      if (doneAfterThis >= AUTO_TARGETS[state.currentLevel]) {
        if (state.currentLevel >= 3) {
          openConfirm({
            pill: 'Kết thúc 50/50 lượt',
            title: 'Hoàn thành đêm nay?',
            message: `Lượt cuối vừa rồi: ${resultLabel}. Xác nhận để xem tổng kết cả 3 cấp độ nhé!`,
            okText: 'Xem tổng kết',
            cancelText: 'Chưa, ở lại',
            onConfirm: completeRoundAndAdvance
          });
          return;
        }
        if (willMini) {
          openConfirm({
            pill: 'Bất ngờ trước khi lên cấp!',
            title: 'Sẵn sàng mở Mini-game?',
            message: `Hai bạn đã xong Cấp ${state.currentLevel}! Trước khi sang Cấp ${state.currentLevel + 1}, có 1 mini-game ngẫu nhiên không tính giờ đang chờ.`,
            okText: 'Mở Mini-game',
            cancelText: 'Chưa, ở lại',
            onConfirm: completeRoundAndAdvance
          });
          return;
        }
        openConfirm({
          pill: `Xong Mức độ ${state.currentLevel}`,
          title: `Chuyển sang Mức độ ${state.currentLevel + 1}?`,
          message: `Hai bạn đã hoàn thành đủ ${AUTO_TARGETS[state.currentLevel]} lượt của Mức độ ${state.currentLevel}. Sang cấp tiếp theo nào!`,
          okText: `Sang Cấp ${state.currentLevel + 1}`,
          cancelText: 'Chưa, ở lại',
          onConfirm: completeRoundAndAdvance
        });
        return;
      }
    } else if (state.usedIds[state.currentLevel].length >= 20 && !willMini) {
      openConfirm({
        pill: `Hết câu Cấp ${state.currentLevel}`,
        title: `Hoàn tất Cấp độ ${state.currentLevel}?`,
        message: `Đây là câu thứ 20/20 của Mức độ ${state.currentLevel}.`,
        okText: 'Hoàn tất cấp này',
        cancelText: 'Chưa, ở lại',
        onConfirm: completeRoundAndAdvance
      });
      return;
    }

    if (willMini) {
      openConfirm({
        pill: 'Bất ngờ ngẫu nhiên!',
        title: 'Mini-game xuất hiện!',
        message: `Trước khi sang lượt của ${nextPickerName}, hãy chơi 1 mini-game ngẫu nhiên (không tính thời gian) đã nhé!`,
        okText: 'Chơi Mini-game',
        cancelText: 'Chưa, ở lại',
        onConfirm: completeRoundAndAdvance
      });
      return;
    }

    openConfirm({
      pill: `Kết quả: ${resultLabel}`,
      title: 'Chuyển sang lượt tiếp theo?',
      message: `Tiếp theo: ${nextPickerName} chọn bí mật (10s) → ${nextGuesserName} đoán (15s).`,
      okText: 'Bắt đầu lượt mới',
      cancelText: 'Chưa, ở lại',
      onConfirm: completeRoundAndAdvance
    });
  }

  function completeRoundAndAdvance() {
    const actorIndex = getGuesserIndex(); // Who guessed in the round that just ended
    const lastResult = state.pickerChoice === state.guesserChoice ? 'match' : 'mismatch';

    // Determine what the next destination after this round (and optional mini-game) is
    let nextAction = 'next';
    if (state.mode === 'auto') {
      state.autoCounts[state.currentLevel] += 1;
      if (state.autoCounts[state.currentLevel] >= AUTO_TARGETS[state.currentLevel]) {
        if (state.currentLevel < 3) {
          nextAction = 'transition';
          state.pendingLevel = state.currentLevel + 1;
        } else {
          // Final end screen — finish cleanly
          state.currentQuestionId = null;
          state.pickerChoice = null;
          state.guesserChoice = null;
          state.turnPhase = 'pick';
          state.hasSession = false;
          sound.playLevelUp();
          showScreen('end');
          renderEndScreen();
          saveState();
          return;
        }
      }
    } else if (state.usedIds[state.currentLevel].length >= 20) {
      nextAction = 'freeComplete';
    }

    // Alternate roles for next question!
    state.currentTurnIndex = actorIndex;

    // Check mini-game trigger (guaranteed at most after 4 completed rounds)
    if (state.miniGamesEnabled) {
      state.turnsSinceMini += 1;
      if (state.turnsSinceMini >= state.nextMiniGap) {
        state.turnsSinceMini = 0;
        state.nextMiniGap = rollNextMiniGap();
        const miniType = rollMiniGameType();
        startMiniGame(miniType, {
          isPreview: false,
          pendingAction: nextAction,
          actorIndex,
          lastResult
        });
        return;
      }
    }

    executePendingNextAction(nextAction);
  }

  function executePendingNextAction(action) {
    if (action === 'transition') {
      state.currentQuestionId = null;
      state.pickerChoice = null;
      state.guesserChoice = null;
      state.turnPhase = 'pick';
      pauseTimerInternal();
      sound.playLevelUp();
      showScreen('transition');
      renderTransitionScreen();
      saveState();
      return;
    }

    if (action === 'freeComplete') {
      state.freeCompleted[state.currentLevel] = true;
      state.freeCurrentId[state.currentLevel] = null;
      state.freePickerChoice[state.currentLevel] = null;
      state.freeGuesserChoice[state.currentLevel] = null;
      state.freeTurnPhase[state.currentLevel] = 'pick';
      state.currentQuestionId = null;
      state.pickerChoice = null;
      state.guesserChoice = null;
      state.turnPhase = 'pick';
      pauseTimerInternal();
      showScreen('play');
      renderPlayScreen();
      saveState();
      return;
    }

    // Draw next question
    const nextQ = drawRandomQuestion(state.currentLevel);
    if (!nextQ) {
      if (state.mode === 'free') {
        executePendingNextAction('freeComplete');
      } else {
        executePendingNextAction('transition');
      }
      return;
    }

    state.usedIds[state.currentLevel].push(nextQ.id);
    state.currentQuestionId = nextQ.id;
    state.turnPhase = 'pick';
    state.pickerChoice = null;
    state.guesserChoice = null;
    if (state.mode === 'free') {
      state.freeCurrentId[state.currentLevel] = nextQ.id;
      state.freeTurnIndex[state.currentLevel] = state.currentTurnIndex;
      state.freeTurnPhase[state.currentLevel] = 'pick';
      state.freePickerChoice[state.currentLevel] = null;
      state.freeGuesserChoice[state.currentLevel] = null;
      state.freeRemainingMs[state.currentLevel] = PICK_TIMER_MS;
    }

    showScreen('play');
    renderPlayScreen({ animateCard: true });
    startTimerFresh(PICK_TIMER_MS);
    saveState();
  }

  /* ---------------- MINI-GAME LAUNCH & RETURN ---------------- */
  function startMiniGame(type, { isPreview = false, pendingAction = null, actorIndex = 0, lastResult = null } = {}) {
    if (type === 'card' && (!state.deckConfirmed || !state.deckName)) {
      openDeckModal(() => {
        startMiniGame('card', { isPreview, pendingAction, actorIndex, lastResult });
      });
      return;
    }

    state.activeMiniGame = {
      type,
      isPreview: Boolean(isPreview),
      pendingAction,
      actorIndex: actorIndex === 1 ? 1 : 0,
      lastResult,
      wheelResultIndex: null,
      wheelSpun: false,
      cardInstruction: null
    };

    if (!isPreview) {
      state.miniGamesPlayed[type] = (state.miniGamesPlayed[type] || 0) + 1;
    }

    if (type === 'wheel') {
      showScreen('mini-wheel');
      renderWheelMiniGame();
    } else {
      state.activeMiniGame.cardInstruction = generateCardInstruction(state.deckSize);
      showScreen('mini-card');
      renderCardMiniGame({ runShuffle: true });
    }
    saveState();
  }

  function finishMiniGame() {
    sound.unlock();
    const mg = state.activeMiniGame;
    state.activeMiniGame = null;
    clearWheelTimers();
    clearShuffleTimers();

    if (!mg || mg.isPreview) {
      showScreen('play');
      renderPlayScreen();
      if (shouldTimerBeActiveForCurrentPhase() && !state.timerPaused && !state.timerTimedOut && !getCurrentChoiceForActivePhase()) {
        resumeTimerInternal();
      }
      saveState();
      return;
    }

    executePendingNextAction(mg.pendingAction || 'next');
  }

  /* ---------------- MINI-GAME 1: LUCKY WHEEL ---------------- */
  function clearWheelTimers() {
    wheelSpinning = false;
    if (wheelFinishTimeout) {
      clearTimeout(wheelFinishTimeout);
      wheelFinishTimeout = null;
    }
    if (wheelTickInterval) {
      clearInterval(wheelTickInterval);
      wheelTickInterval = null;
    }
  }

  function renderWheelMiniGame() {
    const mg = state.activeMiniGame || {};
    el.wheelPreviewBadge.classList.toggle('hidden', !mg.isPreview);

    if (mg.isPreview) {
      el.wheelSubtitle.textContent = '4 ô chia đều 25% — đang chạy chế độ xem thử.';
    } else if (mg.lastResult === 'mismatch') {
      el.wheelSubtitle.textContent = `Đoán lệch rồi! Gợi ý ${state.players[mg.actorIndex]} quay nhé (1 lần thôi!).`;
    } else {
      el.wheelSubtitle.textContent = `Hai bạn tự chọn ai quay hoặc để ${state.players[mg.actorIndex]} quay nhé!`;
    }

    el.btnWheelSpin.disabled = Boolean(mg.wheelSpun);
    el.btnWheelSpin.classList.toggle('hidden', Boolean(mg.wheelSpun));
    el.btnWheelDone.classList.toggle('hidden', !mg.wheelSpun);

    if (mg.wheelSpun && mg.wheelResultIndex !== null && WHEEL_SLICES[mg.wheelResultIndex]) {
      const slice = WHEEL_SLICES[mg.wheelResultIndex];
      const targetAngle = (360 - (slice.index * 90 + 45)) % 360;
      el.wheelRotor.style.transition = 'none';
      el.wheelRotor.style.transform = `rotate(${targetAngle}deg)`;
      wheelRotation = targetAngle;

      el.wheelResultTitle.textContent = slice.label;
      el.wheelResultDesc.textContent = slice.desc;
      el.wheelResultCard.classList.remove('hidden');
    } else {
      el.wheelResultCard.classList.add('hidden');
      el.wheelRotor.style.transition = 'none';
      el.wheelRotor.style.transform = `rotate(${wheelRotation}deg)`;
      void el.wheelRotor.offsetWidth;
      el.wheelRotor.style.transition = `transform ${WHEEL_SPIN_MS}ms cubic-bezier(0.14, 0.86, 0.22, 1)`;
    }
  }

  function spinLuckyWheel() {
    if (wheelSpinning) return;
    if (!state.activeMiniGame || state.activeMiniGame.type !== 'wheel') return;
    if (state.activeMiniGame.wheelSpun) return;

    sound.unlock();
    wheelSpinning = true;
    el.btnWheelSpin.disabled = true;
    el.wheelResultCard.classList.add('hidden');

    // Exact uniform 25% pick using crypto-safe RNG
    const winnerIndex = cryptoRandomInt(0, 3);
    const jitter = cryptoRandomInt(-30, 30); // keep safely away from slice borders
    const sliceAngle = winnerIndex * 90 + 45 + jitter;
    const desiredMod = ((360 - (sliceAngle % 360)) + 360) % 360;
    const currentMod = ((wheelRotation % 360) + 360) % 360;
    const delta = (desiredMod - currentMod + 360) % 360;
    const extraSpins = cryptoRandomInt(6, 8) * 360;
    wheelRotation += extraSpins + delta;

    state.activeMiniGame.wheelResultIndex = winnerIndex;

    // Trigger smooth CSS rotation
    el.wheelRotor.style.transition = `transform ${WHEEL_SPIN_MS}ms cubic-bezier(0.14, 0.86, 0.22, 1)`;
    requestAnimationFrame(() => {
      el.wheelRotor.style.transform = `rotate(${wheelRotation}deg)`;
    });

    // Subtle ticks slowing down along the spin
    let tickCount = 0;
    wheelTickInterval = setInterval(() => {
      tickCount += 1;
      if (tickCount <= 18) sound.playWheelTick();
      if (tickCount >= 18 && wheelTickInterval) {
        clearInterval(wheelTickInterval);
        wheelTickInterval = null;
      }
    }, 170);

    const finalizeSpin = () => {
      if (!wheelSpinning) return;
      clearWheelTimers();
      if (!state.activeMiniGame || state.activeMiniGame.type !== 'wheel') return;
      state.activeMiniGame.wheelSpun = true;
      const winner = WHEEL_SLICES[winnerIndex];
      el.wheelResultTitle.textContent = winner.label;
      el.wheelResultDesc.textContent = winner.desc;
      el.wheelResultCard.classList.remove('hidden');
      el.btnWheelSpin.classList.add('hidden');
      el.btnWheelDone.classList.remove('hidden');
      sound.playWheelWin();
      safeVibrate([70, 45, 90]);
      saveState();
    };

    wheelFinishTimeout = setTimeout(finalizeSpin, WHEEL_SPIN_MS + 120);
  }

  /* ---------------- MINI-GAME 2: PHYSICAL DECK DRAW ---------------- */
  function clearShuffleTimers() {
    if (shuffleTimeout) {
      clearTimeout(shuffleTimeout);
      shuffleTimeout = null;
    }
    if (shuffleAudioInterval) {
      clearInterval(shuffleAudioInterval);
      shuffleAudioInterval = null;
    }
  }

  function renderCardDeckLabels() {
    const name = state.deckName || 'Bộ bài của bạn';
    const size = state.deckSize || 52;
    el.cardDeckNameDisplay.textContent = name;
    el.cardDeckSizeDisplay.textContent = `${size} lá`;
    el.cardBackDeckLabel.textContent = name;
    el.cardBackCountLabel.textContent = `${size} lá`;
  }

  function renderCardStackDiagram(ci) {
    el.cardStackVisual.innerHTML = '';
    const mkSlot = (label, isTarget, badge = '') => {
      const div = document.createElement('div');
      div.className = `stack-slot${isTarget ? ' is-target' : ''}`;
      const left = document.createElement('span');
      left.textContent = label;
      const right = document.createElement('span');
      right.textContent = badge;
      div.append(left, right);
      return div;
    };
    const mkEllipsis = () => {
      const d = document.createElement('div');
      d.className = 'stack-ellipsis';
      d.textContent = '• • •';
      return d;
    };

    if (ci.kind === 'top') {
      el.cardStackVisual.append(
        mkSlot('Lá trên cùng', true, '← RÚT'),
        mkSlot('Lá #2', false),
        mkEllipsis(),
        mkSlot('Lá cuối cùng', false)
      );
      return;
    }

    if (ci.kind === 'bottom') {
      el.cardStackVisual.append(
        mkSlot('Lá trên cùng', false),
        mkEllipsis(),
        mkSlot('Lá kế cuối', false),
        mkSlot('Lá cuối cùng', true, '← RÚT')
      );
      return;
    }

    if (ci.y === 'phía trên cùng') {
      const showCount = Math.min(5, Math.max(ci.x, 3));
      for (let i = 1; i <= showCount; i += 1) {
        const isHit = i === ci.x;
        el.cardStackVisual.append(mkSlot(`#${i} từ trên`, isHit, isHit ? '← RÚT' : ''));
      }
      el.cardStackVisual.append(mkEllipsis(), mkSlot('Lá cuối cùng', false));
    } else {
      el.cardStackVisual.append(mkSlot('Lá trên cùng', false), mkEllipsis());
      const showCount = Math.min(5, Math.max(ci.x, 3));
      for (let i = showCount; i >= 1; i -= 1) {
        const isHit = i === ci.x;
        el.cardStackVisual.append(mkSlot(`#${i} từ dưới`, isHit, isHit ? '← RÚT' : ''));
      }
    }
  }

  function renderCardInstructionPanel(ci) {
    el.cardInstructionText.textContent = ci.text;
    el.cardInstructionNote.textContent = ci.note;
    renderCardStackDiagram(ci);
  }

  function renderCardMiniGame({ runShuffle = false } = {}) {
    clearShuffleTimers();
    renderCardDeckLabels();
    const mg = state.activeMiniGame;
    if (!mg || !mg.cardInstruction) return;

    if (mg.isPreview) {
      el.cardMiniSubtitle.textContent = 'Đang chạy chế độ xem thử hiệu ứng xáo bài & yêu cầu rút.';
    } else if (mg.lastResult === 'mismatch') {
      el.cardMiniSubtitle.textContent = `Gợi ý ${state.players[mg.actorIndex]} rút 1 lá từ bộ bài ngoài đời nhé!`;
    } else {
      el.cardMiniSubtitle.textContent = `Hai bạn cùng xáo đều bộ bài ngoài đời rồi rút theo yêu cầu!`;
    }

    if (!runShuffle) {
      el.shuffleStage.classList.add('hidden');
      el.shuffleDeck.classList.remove('is-shuffling');
      el.cardInstructionPanel.classList.remove('hidden');
      renderCardInstructionPanel(mg.cardInstruction);
      el.btnCardReplayShuffle.classList.remove('hidden');
      el.btnCardDone.disabled = false;
      el.btnCardDone.textContent = 'Đã rút xong — Tiếp tục ván chơi';
      return;
    }

    el.cardInstructionPanel.classList.add('hidden');
    el.shuffleStage.classList.remove('hidden');
    el.shuffleDeck.classList.add('is-shuffling');
    el.shuffleStatusText.textContent = `Đang xáo ${state.deckSize} lá của bộ "${state.deckName}"...`;
    el.btnCardReplayShuffle.classList.add('hidden');
    el.btnCardDone.disabled = true;
    el.btnCardDone.textContent = 'Đang xáo bài...';

    // Web Audio shuffle riffle ticks
    let burst = 0;
    sound.playShuffleTick();
    safeVibrate(20);
    shuffleAudioInterval = setInterval(() => {
      burst += 1;
      sound.playShuffleTick();
      if (burst % 4 === 0) safeVibrate(16);
      if (burst >= 16 && shuffleAudioInterval) {
        clearInterval(shuffleAudioInterval);
        shuffleAudioInterval = null;
      }
    }, 140);

    shuffleTimeout = setTimeout(() => {
      clearShuffleTimers();
      el.shuffleDeck.classList.remove('is-shuffling');
      el.shuffleStage.classList.add('hidden');
      el.cardInstructionPanel.classList.remove('hidden');
      renderCardInstructionPanel(mg.cardInstruction);
      el.btnCardReplayShuffle.classList.remove('hidden');
      el.btnCardDone.disabled = false;
      el.btnCardDone.textContent = 'Đã rút xong — Tiếp tục ván chơi';
      sound.playLock();
      safeVibrate([35, 30, 35]);
    }, SHUFFLE_DURATION_MS);
  }

  /* ---------------- Transition & End Screens ---------------- */
  function renderTransitionScreen() {
    const nextLvl = state.pendingLevel || Math.min(3, state.currentLevel + 1);
    const doneLvl = nextLvl - 1;
    applyTheme(nextLvl);

    el.transitionCompletedBadge.textContent = `Đã hoàn thành Mức độ ${doneLvl}`;
    el.transitionLevelNum.textContent = String(nextLvl);
    el.transitionTitle.textContent = LEVEL_META[nextLvl].title;
    el.transitionPurpose.textContent = LEVEL_META[nextLvl].purpose;
    el.transitionStarterName.textContent = state.players[state.currentTurnIndex];
    el.transitionStarterCard.classList.toggle('is-p1', state.currentTurnIndex === 0);
    el.transitionStarterCard.classList.toggle('is-p2', state.currentTurnIndex === 1);
    el.btnStartNextLevel.textContent = `Sẵn sàng - Bắt đầu Mức độ ${nextLvl}`;
  }

  function renderEndScreen() {
    applyTheme(3);
    el.statMatches.textContent = String(state.matchCount);
    el.statMismatches.textContent = String(state.mismatchCount);
    el.statLvl1.textContent = String(state.autoCounts[1]);
    el.statLvl2.textContent = String(state.autoCounts[2]);
    el.statLvl3.textContent = String(state.autoCounts[3]);
    el.statP1Name.textContent = state.players[0];
    el.statP1Count.textContent = `${state.playedByPlayer[0]} lượt · ${state.winsByPlayer[0]} đúng`;
    el.statP2Name.textContent = state.players[1];
    el.statP2Count.textContent = `${state.playedByPlayer[1]} lượt · ${state.winsByPlayer[1]} đúng`;
    el.statMinigamesSummary.textContent =
      `Mini-game đã chơi: ${state.miniGamesPlayed.wheel} Vòng quay · ${state.miniGamesPlayed.card} Rút bài`;
  }

  /* ---------------- Game Lifecycle ---------------- */
  function startNewSession({ forceSkipDeckPrompt = false } = {}) {
    sound.unlock();
    captureSetupNames();

    // If mini-games enabled, validate physical deck name & count before starting!
    if (state.miniGamesEnabled && !forceSkipDeckPrompt) {
      const check = validateDeckInputs(el.inputDeckName.value, el.inputDeckSize.value);
      if (!check.ok) {
        el.setupDeckError.textContent = check.error;
        el.setupDeckError.classList.remove('hidden');
        openDeckModal(() => {
          startNewSession({ forceSkipDeckPrompt: true });
        });
        return;
      }
      state.deckName = check.name;
      state.deckSize = check.size;
      state.deckConfirmed = true;
      el.setupDeckError.classList.add('hidden');
    }

    const keepPlayers = [...state.players];
    const keepStarter = state.starterIndex;
    const keepMode = state.mode;
    const keepSound = state.soundEnabled;
    const keepMini = state.miniGamesEnabled;
    const keepDeckName = state.deckName;
    const keepDeckSize = state.deckSize;
    const keepDeckConfirmed = state.deckConfirmed;

    state = createDefaultState();
    state.players = keepPlayers;
    state.starterIndex = keepStarter;
    state.mode = keepMode;
    state.soundEnabled = keepSound;
    state.miniGamesEnabled = keepMini;
    state.deckName = keepDeckName;
    state.deckSize = keepDeckSize;
    state.deckConfirmed = keepDeckConfirmed;
    state.hasSession = true;
    state.currentLevel = 1;
    state.currentTurnIndex = keepStarter;
    state.turnPhase = 'pick';

    const firstQ = drawRandomQuestion(1);
    if (firstQ) {
      state.usedIds[1].push(firstQ.id);
      state.currentQuestionId = firstQ.id;
      if (state.mode === 'free') {
        state.freeCurrentId[1] = firstQ.id;
        state.freeTurnIndex[1] = keepStarter;
        state.freeTurnPhase[1] = 'pick';
        state.freeRemainingMs[1] = PICK_TIMER_MS;
      }
    }

    showScreen('play');
    renderPlayScreen({ animateCard: true });
    startTimerFresh(PICK_TIMER_MS);
    saveState();
  }

  function resumeSavedSession() {
    sound.unlock();
    if (!state.hasSession) {
      startNewSession();
      return;
    }

    if (state.currentScreen === 'transition' && state.pendingLevel) {
      showScreen('transition');
      renderTransitionScreen();
      return;
    }
    if (state.currentScreen === 'mini-wheel' && state.activeMiniGame) {
      showScreen('mini-wheel');
      renderWheelMiniGame();
      return;
    }
    if (state.currentScreen === 'mini-card' && state.activeMiniGame) {
      showScreen('mini-card');
      renderCardMiniGame({ runShuffle: false });
      return;
    }

    if ((!state.currentQuestionId || !QUESTION_MAP.has(state.currentQuestionId)) && !(state.mode === 'free' && state.freeCompleted[state.currentLevel])) {
      const q = drawRandomQuestion(state.currentLevel);
      if (q) {
        state.usedIds[state.currentLevel].push(q.id);
        state.currentQuestionId = q.id;
        state.turnPhase = 'pick';
        state.pickerChoice = null;
        state.guesserChoice = null;
        state.timerRemainingMs = PICK_TIMER_MS;
        state.timerTotalMs = PICK_TIMER_MS;
        state.timerPaused = false;
        state.timerTimedOut = false;
        if (state.mode === 'free') {
          state.freeCurrentId[state.currentLevel] = q.id;
          state.freeTurnIndex[state.currentLevel] = state.currentTurnIndex;
          state.freeTurnPhase[state.currentLevel] = 'pick';
          state.freePickerChoice[state.currentLevel] = null;
          state.freeGuesserChoice[state.currentLevel] = null;
          state.freeRemainingMs[state.currentLevel] = PICK_TIMER_MS;
        }
        saveState();
      }
    }

    showScreen('play');
    renderPlayScreen({ animateCard: true });
    if (shouldTimerBeActiveForCurrentPhase() && !state.timerPaused && !state.timerTimedOut && !getCurrentChoiceForActivePhase()) {
      resumeTimerInternal();
    }
  }

  function startPendingNextLevel() {
    sound.unlock();
    const nextLvl = state.pendingLevel || Math.min(3, state.currentLevel + 1);
    state.currentLevel = nextLvl;
    state.pendingLevel = null;

    const q = drawRandomQuestion(nextLvl);
    if (q) {
      state.usedIds[nextLvl].push(q.id);
      state.currentQuestionId = q.id;
    }
    state.turnPhase = 'pick';
    state.pickerChoice = null;
    state.guesserChoice = null;

    showScreen('play');
    renderPlayScreen({ animateCard: true });
    startTimerFresh(PICK_TIMER_MS);
    saveState();
  }

  function switchFreeLevelTab(targetLvl) {
    if (state.mode !== 'free') return;
    if (targetLvl === state.currentLevel) return;
    sound.unlock();
    saveCurrentFreeSnapshot();
    stopTimerLoop();
    loadFreeSnapshot(targetLvl);
    renderPlayScreen({ animateCard: true });
    if (shouldTimerBeActiveForCurrentPhase() && !state.timerPaused && !state.timerTimedOut && !getCurrentChoiceForActivePhase()) {
      resumeTimerInternal();
    }
    saveState();
  }

  function resetCurrentFreeLevel() {
    const lvl = state.currentLevel;
    state.usedIds[lvl] = [];
    state.freeCompleted[lvl] = false;
    state.freeCurrentId[lvl] = null;
    state.freePickerChoice[lvl] = null;
    state.freeGuesserChoice[lvl] = null;
    state.freeTurnPhase[lvl] = 'pick';
    state.freeRemainingMs[lvl] = PICK_TIMER_MS;

    const q = drawRandomQuestion(lvl);
    if (q) {
      state.usedIds[lvl].push(q.id);
      state.currentQuestionId = q.id;
      state.freeCurrentId[lvl] = q.id;
      state.freeTurnIndex[lvl] = state.currentTurnIndex;
      state.turnPhase = 'pick';
      state.pickerChoice = null;
      state.guesserChoice = null;
    }

    renderPlayScreen({ animateCard: true });
    startTimerFresh(PICK_TIMER_MS);
    saveState();
    showToast(`Đã reset Mức độ ${lvl}`);
  }

  function handleMenuSwitchMode() {
    const isToFree = state.mode === 'auto';
    openConfirm({
      pill: 'Đổi chế độ',
      title: isToFree ? 'Chuyển sang Tự do chọn cấp độ?' : 'Chuyển sang Tiến trình tự động?',
      message: isToFree
        ? 'Bạn có thể chuyển nhanh qua lại giữa Cấp 1, 2 và 3 bất kỳ lúc nào mà vẫn giữ các câu đã dùng.'
        : 'Trò chơi sẽ tiếp tục từ cấp độ hiện tại theo mốc 15/15/20 lượt.',
      okText: 'Đổi chế độ',
      cancelText: 'Hủy',
      onConfirm: () => {
        closeMenu({ resumeTimer: false });
        if (isToFree) {
          state.mode = 'free';
          saveCurrentFreeSnapshot();
          renderPlayScreen();
          if (shouldTimerBeActiveForCurrentPhase() && !state.timerPaused && !state.timerTimedOut && !getCurrentChoiceForActivePhase()) {
            resumeTimerInternal();
          }
          saveState();
          showToast('Đã chuyển sang Tự do chọn cấp độ');
        } else {
          saveCurrentFreeSnapshot();
          state.mode = 'auto';
          [1, 2, 3].forEach((lvl) => {
            state.autoCounts[lvl] = Math.min(state.usedIds[lvl].length, AUTO_TARGETS[lvl]);
          });
          if (!state.currentQuestionId) {
            const q = drawRandomQuestion(state.currentLevel);
            if (q) {
              state.usedIds[state.currentLevel].push(q.id);
              state.currentQuestionId = q.id;
              state.turnPhase = 'pick';
              state.pickerChoice = null;
              state.guesserChoice = null;
            }
          }
          renderPlayScreen();
          if (shouldTimerBeActiveForCurrentPhase() && !state.timerPaused && !state.timerTimedOut && !getCurrentChoiceForActivePhase()) {
            resumeTimerInternal();
          }
          saveState();
          showToast('Đã chuyển sang Tiến trình tự động');
        }
      }
    });
  }

  function resetEntireGame() {
    const keepPlayers = [...state.players];
    const keepStarter = state.starterIndex;
    const keepMode = state.mode;
    const keepSound = state.soundEnabled;
    const keepMini = state.miniGamesEnabled;
    const keepDeckName = state.deckName;
    const keepDeckSize = state.deckSize;
    const keepDeckConfirmed = state.deckConfirmed;

    stopTimerLoop();
    clearWheelTimers();
    clearShuffleTimers();
    state = createDefaultState();
    state.players = keepPlayers;
    state.starterIndex = keepStarter;
    state.mode = keepMode;
    state.soundEnabled = keepSound;
    state.miniGamesEnabled = keepMini;
    state.deckName = keepDeckName;
    state.deckSize = keepDeckSize;
    state.deckConfirmed = keepDeckConfirmed;
    saveState();
    showScreen('setup');
    renderSetupScreen();
    showToast('Đã reset ván chơi');
  }

  /* ---------------- Event Bindings ---------------- */
  function bindEvents() {
    // Setup inputs
    el.inputP1.addEventListener('input', syncFirstTurnHint);
    el.inputP2.addEventListener('input', syncFirstTurnHint);
    el.inputP1.addEventListener('blur', () => {
      captureSetupNames();
      saveState();
    });
    el.inputP2.addEventListener('blur', () => {
      captureSetupNames();
      saveState();
    });

    el.btnSwapStarter.addEventListener('click', () => {
      sound.unlock();
      captureSetupNames();
      state.starterIndex = state.starterIndex === 0 ? 1 : 0;
      syncFirstTurnHint();
      sound.playSelect();
      saveState();
    });

    el.modeOptions.forEach((btn) => {
      btn.addEventListener('click', () => {
        sound.unlock();
        state.mode = btn.dataset.mode === 'free' ? 'free' : 'auto';
        el.modeOptions.forEach((opt) => {
          const sel = opt === btn;
          opt.classList.toggle('selected', sel);
          opt.setAttribute('aria-checked', String(sel));
        });
        sound.playSelect();
        saveState();
      });
    });

    el.btnSetupMinigames.addEventListener('click', () => {
      sound.unlock();
      state.miniGamesEnabled = !state.miniGamesEnabled;
      syncMiniGameUI();
      sound.playSelect();
      saveState();
    });

    el.presetChips.forEach((chip) => {
      chip.addEventListener('click', () => {
        sound.unlock();
        el.inputDeckName.value = chip.dataset.deckName || '';
        if (chip.dataset.deckSize) {
          el.inputDeckSize.value = chip.dataset.deckSize;
          state.deckName = chip.dataset.deckName || '';
          state.deckSize = Number(chip.dataset.deckSize);
          state.deckConfirmed = true;
        } else {
          el.inputDeckSize.value = '';
          el.inputDeckSize.focus();
          state.deckName = chip.dataset.deckName || '';
          state.deckConfirmed = false;
        }
        el.setupDeckError.classList.add('hidden');
        saveState();
      });
    });

    el.inputDeckName.addEventListener('input', () => {
      el.setupDeckError.classList.add('hidden');
      state.deckName = sanitizeDeckName(el.inputDeckName.value);
      state.deckConfirmed = Boolean(state.deckName && clampDeckSize(el.inputDeckSize.value));
      saveState();
    });

    el.inputDeckSize.addEventListener('input', () => {
      el.setupDeckError.classList.add('hidden');
      const size = clampDeckSize(el.inputDeckSize.value);
      if (size) state.deckSize = size;
      state.deckConfirmed = Boolean(sanitizeDeckName(el.inputDeckName.value) && size);
      saveState();
    });

    el.btnStart.addEventListener('click', () => {
      if (state.hasSession) {
        openConfirm({
          pill: 'Có ván đang lưu',
          title: 'Bắt đầu ván mới từ đầu?',
          message: 'Tiến độ ván chơi trước đó sẽ bị xóa để tạo phiên mới.',
          okText: 'Bắt đầu mới',
          cancelText: 'Tiếp tục ván cũ',
          danger: true,
          onConfirm: () => startNewSession()
        });
      } else {
        startNewSession();
      }
    });

    el.btnResume.addEventListener('click', resumeSavedSession);
    el.btnNewFromResume.addEventListener('click', () => {
      openConfirm({
        pill: 'Chơi mới',
        title: 'Xóa ván cũ và chơi từ đầu?',
        message: 'Mọi câu đã dùng và điểm số của phiên trước sẽ được đặt lại.',
        okText: 'Chơi mới',
        cancelText: 'Giữ lại',
        danger: true,
        onConfirm: () => startNewSession()
      });
    });

    // Deck Modal
    el.modalPresetChips.forEach((chip) => {
      chip.addEventListener('click', () => {
        el.modalInputDeckName.value = chip.dataset.deckName || '';
        if (chip.dataset.deckSize) {
          el.modalInputDeckSize.value = chip.dataset.deckSize;
        } else {
          el.modalInputDeckSize.value = '';
          el.modalInputDeckSize.focus();
        }
        el.modalDeckError.classList.add('hidden');
      });
    });
    el.btnDeckModalSave.addEventListener('click', saveDeckFromModal);
    el.btnDeckModalCancel.addEventListener('click', closeDeckModal);
    el.modalDeck.addEventListener('click', (e) => {
      if (e.target === el.modalDeck) closeDeckModal();
    });

    // Answer choice delegation
    el.questionChoices.addEventListener('click', (e) => {
      const target = e.target instanceof Element ? e.target : null;
      const btn = target ? target.closest('.choice-btn') : null;
      if (!btn || !el.questionChoices.contains(btn)) return;
      selectAnswerChoice(btn.dataset.choice);
    });

    // Main play action button (Lock & Handoff / Start Guess / Reveal / Next Round)
    el.btnPlayAction.addEventListener('click', handlePlayPrimaryAction);

    // Timer controls
    el.btnTimerToggle.addEventListener('click', () => {
      sound.unlock();
      if (!shouldTimerBeActiveForCurrentPhase()) return;
      if (state.timerTimedOut || state.timerRemainingMs <= 0) {
        startTimerFresh();
        saveState();
        return;
      }
      if (state.timerPaused) {
        resumeTimerInternal();
      } else {
        pauseTimerInternal();
      }
      saveState();
    });

    el.btnTimerReset.addEventListener('click', () => {
      sound.unlock();
      if (!shouldTimerBeActiveForCurrentPhase()) return;
      startTimerFresh();
      saveState();
    });

    // Sound buttons
    el.btnSoundTop.addEventListener('click', toggleSound);
    el.btnSoundInline.addEventListener('click', toggleSound);
    el.btnMenuSound.addEventListener('click', toggleSound);

    // Free tabs & complete card
    el.freeTabButtons.forEach((btn) => {
      btn.addEventListener('click', () => switchFreeLevelTab(Number(btn.dataset.levelTab)));
    });
    el.btnFreeResetLevel.addEventListener('click', () => {
      openConfirm({
        pill: `Mức độ ${state.currentLevel}`,
        title: `Reset riêng Mức độ ${state.currentLevel}?`,
        message: 'Chỉ đặt lại 20 câu của cấp độ này. Tiến độ hai cấp còn lại được giữ nguyên.',
        okText: 'Reset cấp này',
        cancelText: 'Hủy',
        onConfirm: resetCurrentFreeLevel
      });
    });
    el.btnFreeNextLevel.addEventListener('click', () => {
      switchFreeLevelTab(state.currentLevel < 3 ? state.currentLevel + 1 : 1);
    });

    // Transition screen
    el.btnStartNextLevel.addEventListener('click', startPendingNextLevel);

    // Mini-game 1: Wheel
    el.btnWheelSpin.addEventListener('click', spinLuckyWheel);
    el.btnWheelDone.addEventListener('click', finishMiniGame);

    // Mini-game 2: Physical Card
    el.btnEditDeckIngame.addEventListener('click', () => openDeckModal());
    el.btnCardReplayShuffle.addEventListener('click', () => {
      sound.unlock();
      renderCardMiniGame({ runShuffle: true });
    });
    el.btnCardDone.addEventListener('click', finishMiniGame);

    // End screen
    el.btnPlayAgain.addEventListener('click', () => startNewSession());
    el.btnBackHome.addEventListener('click', () => {
      showScreen('setup');
      renderSetupScreen();
      saveState();
    });

    // Menu modal
    el.btnMenu.addEventListener('click', openMenu);
    el.btnMenuClose.addEventListener('click', () => closeMenu({ resumeTimer: true }));
    el.modalMenu.addEventListener('click', (e) => {
      if (e.target === el.modalMenu) closeMenu({ resumeTimer: true });
    });

    el.btnMenuMinigames.addEventListener('click', () => {
      state.miniGamesEnabled = !state.miniGamesEnabled;
      syncMiniGameUI();
      el.menuMiniStatus.textContent = state.miniGamesEnabled
        ? `Mini-game: Bật · Đã qua ${state.turnsSinceMini}/4 lượt chờ`
        : 'Mini-game: Đang tắt';
      saveState();
      showToast(state.miniGamesEnabled ? 'Đã bật Mini-game xen kẽ' : 'Đã tắt Mini-game xen kẽ');
    });

    el.btnMenuEditDeck.addEventListener('click', () => {
      closeMenu({ resumeTimer: false });
      openDeckModal(() => {
        if (shouldTimerBeActiveForCurrentPhase() && !state.timerPaused && !state.timerTimedOut && !getCurrentChoiceForActivePhase()) {
          resumeTimerInternal();
        }
      });
    });

    el.btnMenuTestWheel.addEventListener('click', () => {
      closeMenu({ resumeTimer: false });
      startMiniGame('wheel', { isPreview: true });
    });

    el.btnMenuTestCard.addEventListener('click', () => {
      closeMenu({ resumeTimer: false });
      startMiniGame('card', { isPreview: true });
    });

    el.btnMenuSwitchMode.addEventListener('click', handleMenuSwitchMode);

    el.btnMenuHome.addEventListener('click', () => {
      closeMenu({ resumeTimer: false });
      saveCurrentFreeSnapshot();
      pauseTimerInternal();
      showScreen('setup');
      renderSetupScreen();
      saveState();
    });

    el.btnMenuReset.addEventListener('click', () => {
      closeMenu({ resumeTimer: false });
      openConfirm({
        pill: 'Reset',
        title: 'Xóa tiến độ và chơi lại?',
        message: 'Toàn bộ lượt đã chơi, điểm trùng ý và thống kê sẽ về 0 (giữ nguyên tên 2 người chơi và bộ bài).',
        okText: 'Reset ngay',
        cancelText: 'Hủy',
        danger: true,
        onConfirm: resetEntireGame
      });
    });

    // Confirm Modal
    el.btnConfirmCancel.addEventListener('click', closeConfirm);
    el.btnConfirmOk.addEventListener('click', () => {
      const cb = confirmCallback;
      closeConfirm();
      if (cb) cb();
    });
    el.modalConfirm.addEventListener('click', (e) => {
      if (e.target === el.modalConfirm) closeConfirm();
    });

    // Visibility handling
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        pauseTimerInternal();
        saveState();
      } else if (isScreenActive('play') || isScreenActive('transition') || isScreenActive('mini-wheel') || isScreenActive('mini-card')) {
        wakeLock.request();
      }
    });
  }

  /* ---------------- Service Worker Registration ---------------- */
  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    const hadController = Boolean(navigator.serviceWorker.controller);
    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || refreshing) return;
      refreshing = true;
      window.location.reload();
    });
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
        .then((reg) => reg.update().catch(() => {}))
        .catch(() => {});
    });
  }

  /* ---------------- Bootstrap ---------------- */
  function init() {
    bindEvents();
    syncSoundUI();
    syncMiniGameUI();
    renderSetupScreen();

    // Always land cleanly on Setup screen so users can see "Tiếp tục ván chơi" or edit deck/names before jumping in
    showScreen('setup');
    registerServiceWorker();
  }

  init();
})();
