// ============================================================
// АК БАРС АЭРОХОККЕЙ — ОБНОВЛЕНИЕ 3.0
// БУЛЛИТЫ 2.0 — SERVER
// By Arefyev | Пост №20
// ============================================================
import { BullitsEngine } from "./public/bullits/engine.js";

const MODE = "shoot";
const VERSION = 3;
const INPUT_WINDOW_MS = 1000;
const MAX_INPUTS_PER_WINDOW = 120;
const INPUT_TIMEOUT_MS = 750;
const MAX_STEP_SECONDS = 0.1;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}
function readNumber(value, min, max, fallback = 0) {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return clamp(value, min, max);
}
function readScore(value) {
  if (!Number.isSafeInteger(value) || value < 0) return 0;
  return value;
}
function neutralInput() {
  return {
    x: 0,
    z: 0,
    yaw: 0,
    pitch: 0.045,
    charge: false,
    shoot: false,
    save: false,
    rush: false,
    stick: 0
  };
}
function validGame(game) {
  return Boolean(
    game &&
    typeof game === "object" &&
    game.mode === MODE &&
    game.bullits instanceof BullitsEngine
  );
}
function sanitizeInput(data) {
  return {
    x: readNumber(data.x, -1, 1),
    z: readNumber(data.z, -1, 1),
    yaw: readNumber(data.yaw, -1.35, 1.35),
    pitch: readNumber(data.pitch, -0.2, 0.5, 0.045),
    charge: data.charge === true,
    shoot: data.shoot === true,
    save: data.save === true,
    rush: data.rush === true,
    stick: readNumber(data.stick, -1, 1)
  };
}
function clearEngineInput(engine) {
  if (!engine || engine.finished) return;
  engine.input = neutralInput();
  engine.wasCharging = false;
  engine.charge = 0;
  engine.lastSave = false;
}
function syncScore(game) {
  const engine = game.bullits;
  game.a = readScore(engine.score.player);
  game.b = readScore(engine.score.bot);
}
function allowInput(game, now) {
  if (
    !Number.isFinite(game.bullitsInputWindow) ||
    game.bullitsInputWindow <= 0 ||
    now < game.bullitsInputWindow ||
    now - game.bullitsInputWindow >= INPUT_WINDOW_MS
  ) {
    game.bullitsInputWindow = now;
    game.bullitsInputCount = 0;
  }
  if (game.bullitsInputCount >= MAX_INPUTS_PER_WINDOW) return false;
  game.bullitsInputCount++;
  return true;
}
function awardBullitsGoal(game, callbacks) {
  if (!validGame(game) || typeof callbacks?.achievement !== "function") return;
  try {
    const result = callbacks.achievement(game.uid, "shoot");
    Promise.resolve(result).catch(error => {
      console.error("[BULLITS 3.0] Ошибка достижения shoot:", error);
    });
  } catch (error) {
    console.error("[BULLITS 3.0] Ошибка вызова achievement:", error);
  }
}
function dispatchEvents(game, callbacks) {
  const engine = game.bullits;
  const events = engine.takeEvents();
  if (!events.length) return;
  for (const event of events) {
    if (!event || typeof event.type !== "string") continue;
    if (event.type === "goal" && event.value?.player === true) {
      awardBullitsGoal(game, callbacks);
    }
    if (event.type === "finished") continue;
    if (typeof callbacks?.emit !== "function") continue;
    const payload = {
      mode: MODE,
      version: VERSION,
      matchId: game.id,
      attemptId: engine.attemptId,
      type: event.type,
      value: event.value ?? null
    };
    try {
      callbacks.emit(game.uid, "bullitsEvent", payload);
    } catch (error) {
      console.error("[BULLITS 3.0] Ошибка отправки события:", error);
    }
  }
}
function finishOnce(game, finish) {
  if (!validGame(game)) return false;
  if (game.finished || game.bullitsFinishStarted) return false;
  if (typeof finish !== "function") return false;
  game.bullitsFinishStarted = true;
  game.bullitsController = null;
  game.bullitsLastSeq = -1;
  game.bullitsLastInputAt = 0;
  try {
    const result = finish(game);
    if (result && typeof result.then === "function") {
      Promise.resolve(result).catch(error => {
        game.bullitsFinishError = true;
        console.error("[BULLITS 3.0] Ошибка завершения матча:", error);
      });
    }
    return true;
  } catch (error) {
    game.bullitsFinishError = true;
    console.error("[BULLITS 3.0] Ошибка вызова finish:", error);
    return false;
  }
}
export function initBullitsGame(game) {
  if (!game || typeof game !== "object") {
    throw new TypeError("initBullitsGame: отсутствует объект матча");
  }
  if (game.mode !== MODE) {
    throw new Error("initBullitsGame: неверный игровой режим");
  }
  if (game.bullits instanceof BullitsEngine) {
    return getBullitsState(game);
  }
  if (game.finished) return null;
  const now = Date.now();
  game.bullits = new BullitsEngine();
  game.bullitsVersion = VERSION;
  game.a = 0;
  game.b = 0;
  game.bullitsController = null;
  game.bullitsLastSeq = -1;
  game.bullitsInputWindow = 0;
  game.bullitsInputCount = 0;
  game.bullitsLastInputAt = 0;
  game.bullitsStartedAt = now;
  game.bullitsLastStepAt = now;
  game.bullitsFinishStarted = false;
  game.bullitsFinishError = false;
  game.bullitsForfeit = false;
  game.bullitsAttemptId = game.bullits.attemptId;
  return getBullitsState(game);
}
export function getBullitsState(game) {
  if (!validGame(game)) return null;
  const engine = game.bullits;
  const snapshot = engine.snapshot();
  return {
    ...snapshot,
    mode: MODE,
    version: VERSION,
    matchId: game.id,
    a: readScore(snapshot.score.player),
    b: readScore(snapshot.score.bot),
    lastSeq: game.bullitsLastSeq,
    serverTime: Date.now(),
    finished: Boolean(
      game.finished ||
      engine.finished ||
      game.bullitsFinishStarted
    ),
    forfeit: Boolean(game.bullitsForfeit)
  };
}
export function handleBullitsInput(game, data, socketId) {
  if (!validGame(game)) return false;
  if (game.finished || game.bullitsFinishStarted || game.bullits.finished) return false;
  if (!data || typeof data !== "object" || Array.isArray(data)) return false;
  if (typeof socketId !== "string" || !socketId.length) return false;
  const engine = game.bullits;
  if (!Number.isSafeInteger(data.attemptId) || data.attemptId !== engine.attemptId) return false;
  if (game.bullitsController !== null && game.bullitsController !== socketId) return false;
  if (!Number.isSafeInteger(data.seq) || data.seq < 0 || data.seq <= game.bullitsLastSeq) return false;
  const now = Date.now();
  if (!allowInput(game, now)) return false;
  if (game.bullitsController === null) {
    game.bullitsController = socketId;
  }
  game.bullitsLastSeq = data.seq;
  game.bullitsLastInputAt = now;
  const input = sanitizeInput(data);
  engine.setInput(input);
  return true;
}
export function resetBullitsConnection(game, socketId) {
  if (!validGame(game)) return false;
  if (typeof socketId !== "string" || !socketId.length) return false;
  if (game.bullitsController !== socketId) return false;
  game.bullitsController = null;
  game.bullitsLastSeq = -1;
  game.bullitsInputWindow = 0;
  game.bullitsInputCount = 0;
  game.bullitsLastInputAt = 0;
  clearEngineInput(game.bullits);
  return true;
}
export function stepBullitsGame(game, elapsed, now, callbacks = {}) {
  if (!validGame(game)) return false;
  if (game.finished || game.bullitsFinishStarted) return false;
  const engine = game.bullits;
  const currentTime = Number.isFinite(now) ? now : Date.now();
  game.bullitsLastStepAt = currentTime;
  if (
    !engine.finished &&
    game.bullitsLastInputAt > 0 &&
    currentTime - game.bullitsLastInputAt > INPUT_TIMEOUT_MS
  ) {
    clearEngineInput(engine);
    game.bullitsLastInputAt = 0;
  }
  const previousAttemptId = engine.attemptId;
  if (!engine.finished && Number.isFinite(elapsed) && elapsed > 0) {
    engine.update(Math.min(elapsed, MAX_STEP_SECONDS));
  }
  if (engine.attemptId !== previousAttemptId) {
    game.bullitsAttemptId = engine.attemptId;
    game.bullitsLastSeq = -1;
    game.bullitsLastInputAt = 0;
  }
  syncScore(game);
  dispatchEvents(game, callbacks);
  if (engine.finished) {
    return finishOnce(game, callbacks.finish);
  }
  return true;
}
export function forfeitBullitsGame(game, finish) {
  if (!validGame(game)) return false;
  if (game.finished || game.bullitsFinishStarted) return false;
  if (typeof finish !== "function") return false;
  const engine = game.bullits;
  if (engine.finished) {
    syncScore(game);
    return finishOnce(game, finish);
  }
  clearEngineInput(engine);
  const playerScore = readScore(engine.score.player);
  const botScore = readScore(engine.score.bot);
  const finalBotScore = Math.max(botScore, playerScore + 1);
  engine.score.player = playerScore;
  engine.score.bot = finalBotScore;
  engine.finished = true;
  engine.phase = "finished";
  engine.timer = 0;
  engine.message = "ТЕХНИЧЕСКОЕ ПОРАЖЕНИЕ";
  game.bullitsForfeit = true;
  game.bullitsController = null;
  game.bullitsLastInputAt = 0;
  syncScore(game);
  engine.takeEvents();
  return finishOnce(game, finish);
}
