// АК БАРС АЭРОХОККЕЙ | By Arefyev | Пост №20
// Игровой сервер: Node.js + PostgreSQL (Supabase)
import "dotenv/config";
import {
  initBullitsGame,
  getBullitsState,
  handleBullitsInput,
  resetBullitsConnection,
  stepBullitsGame,
  forfeitBullitsGame
} from "./bullits-server.js";
import { installCards } from "./cards-server.js";
import { installProgression } from "./progression-server.js";
import { cosmeticsServer } from "./cosmetics-server.js";
import { installPredictionsSoon } from "./predictions-soon-server.js";
import { installChat } from "./chat-server.js";
import { installOnlyYou } from "./only-you-server.js";
import express from "express";
import { createServer } from "node:http";
import { Server } from "socket.io";
import pg from "pg";
import fs from "node:fs";
import { promisify } from "node:util";
import { rateLimit } from "express-rate-limit";
import {
  randomBytes,
  randomUUID,
  randomInt,
  createHash,
  scrypt,
  timingSafeEqual
} from "node:crypto";
const app = express();
const http = createServer(app);
const derive = promisify(scrypt);
const PORT = Number(process.env.PORT || 3000);
const ORIGIN = process.env.PUBLIC_ORIGIN || "";
const io = new Server(http, {
  maxHttpBufferSize: 16384,
  allowRequest(req, done) {
    const origin = req.headers.origin;
    if (!origin) return done(null, true);
    try {
      const allowed = ORIGIN
        ? origin === ORIGIN
        : new URL(origin).host === req.headers.host;
      done(null, allowed);
    } catch {
      done(null, false);
    }
  }
});
let caCert;
try {
  caCert = fs.readFileSync(
    new URL("./prod-ca-2021.crt", import.meta.url)
  );
} catch {}
const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL || undefined,
  host: process.env.PGHOST || undefined,
  port: process.env.PGPORT
    ? Number(process.env.PGPORT)
    : undefined,
  database: process.env.PGDATABASE || undefined,
  user: process.env.PGUSER || undefined,
  password: process.env.PGPASSWORD || undefined,
  max: 8,
  ssl: caCert
    ? { ca: caCert }
    : { rejectUnauthorized: true }
});
async function one(sql, params = []) {
  const result = await pool.query(sql, params);
  return result.rows[0] || null;
}
async function all(sql, params = []) {
  const result = await pool.query(sql, params);
  return result.rows;
}
async function run(sql, params = []) {
  const result = await pool.query(sql, params);
  return {
    changes: result.rowCount,
    id: result.rows[0]?.id
  };
}
async function transaction(work) {
  const client = await pool.connect();
  const db = {
    one: async (sql, params = []) =>
      (await client.query(sql, params)).rows[0] || null,
    run: async (sql, params = []) => {
      const r = await client.query(sql, params);
      return {
        changes: r.rowCount,
        id: r.rows[0]?.id
      };
    }
  };
  try {
    await client.query("BEGIN");
    const result = await work(db);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}
const random = size =>
  randomBytes(size).toString("hex");
const hash = value =>
  createHash("sha256").update(value).digest("hex");
const clamp = (value, min, max) =>
  Math.max(min, Math.min(max, value));
async function passwordHash(password) {
  const salt = random(16);
  const key = await derive(password, salt, 64, {
    N: 32768,
    r: 8,
    p: 3,
    maxmem: 67108864
  });
  return `${salt}:${key.toString("hex")}`;
}
async function passwordCheck(password, saved) {
  const [salt, key] = saved.split(":");
  const actual = await derive(password, salt, 64, {
    N: 32768,
    r: 8,
    p: 3,
    maxmem: 67108864
  });
  return timingSafeEqual(
    actual,
    Buffer.from(key, "hex")
  );
}
function cookieToken(req) {
  return (
    req.headers.cookie?.match(
      /(?:^|;\s*)akbars=([a-f0-9]{64})/
    )?.[1] || ""
  );
}
async function getUser(req) {
  const token = cookieToken(req);
  if (!token) return null;
  return one(`
    SELECT u.id, u.nick, u.ref, u.sound, u.volume
    FROM hockey.sessions s
    JOIN hockey.users u ON u.id = s.uid
    WHERE s.token = $1 AND s.expires > $2
  `, [hash(token), Date.now()]);
}
async function createSession(res, uid) {
  const token = random(32);
  const maxAge = 30 * 86400000;
  await run(`
    INSERT INTO hockey.sessions(token, uid, expires)
    VALUES ($1, $2, $3)
  `, [hash(token), uid, Date.now() + maxAge]);
  res.cookie("akbars", token, {
    httpOnly: true,
    secure: ORIGIN.startsWith("https://"),
    sameSite: "lax",
    maxAge,
    path: "/"
  });
}
app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use(express.json({ limit: "8kb" }));
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "same-origin");
  if (req.method === "POST") {
    if (!req.is("application/json")) {
      return res.sendStatus(415);
    }
    const origin = req.headers.origin;
    if (origin) {
      try {
        const valid = ORIGIN
          ? origin === ORIGIN
          : new URL(origin).host === req.headers.host;
        if (!valid) return res.sendStatus(403);
      } catch {
        return res.sendStatus(403);
      }
    }
  }
  next();
});
app.use(express.static("public"));
const authLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  message: {
    error: "Слишком много попыток. Попробуйте позже."
  }
});
app.post("/api/register", authLimit, async (req, res) => {
  const nick = String(req.body?.nick || "")
    .normalize("NFKC")
    .trim();
  const password = String(req.body?.password || "");
  const ref = String(req.body?.ref || "");
  if (!/^[a-zA-Zа-яА-ЯёЁ0-9_]{3,20}$/.test(nick)) {
    return res.status(400).json({
      error: "Никнейм: 3–20 букв, цифр или символов _"
    });
  }
  if (password.length < 8 || password.length > 128) {
    return res.status(400).json({
      error: "Пароль должен содержать от 8 до 128 символов."
    });
  }
  const key = nick.toLowerCase();
  const recovery = random(16);
  const pass = await passwordHash(password);
  try {
    const uid = await transaction(async db => {
      const inserted = await db.run(`
        INSERT INTO hockey.users
        (nick, nick_key, password, recovery, ref, created)
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING id
      `, [nick, key, pass, hash(recovery), random(10), Date.now()]);
      const id = Number(inserted.id);
      await db.run(
        "INSERT INTO hockey.player_stats(uid) VALUES ($1)",
        [id]
      );
      const inviter = await db.one(
        "SELECT id FROM hockey.users WHERE ref = $1",
        [ref]
      );
      if (inviter && inviter.id !== id) {
        await db.run(`
          INSERT INTO hockey.referrals(friend, inviter, created)
          VALUES ($1, $2, $3)
        `, [id, inviter.id, Date.now()]);
      }
      return id;
    });
    await createSession(res, uid);
    io.emit("ratingChanged");
    res.json({ ok: true, recovery });
  } catch (error) {
    if (
      error.code === "23505" &&
      String(error.constraint || "").includes("nick_key")
    ) {
      return res.status(409).json({
        error: "Этот никнейм уже занят."
      });
    }
    throw error;
  }
});
app.post("/api/login", authLimit, async (req, res) => {
  const nick = String(req.body?.nick || "")
    .normalize("NFKC")
    .trim()
    .toLowerCase();
  const password = String(req.body?.password || "");
  const user = await one(
    "SELECT * FROM hockey.users WHERE nick_key = $1",
    [nick]
  );
  let valid = false;
  if (
    user &&
    password.length >= 8 &&
    password.length <= 128
  ) {
    try {
      valid = await passwordCheck(password, user.password);
    } catch {}
  }
  if (!valid) {
    return res.status(401).json({
      error: "Неверный никнейм или пароль."
    });
  }
  await createSession(res, user.id);
  res.json({ ok: true });
});
app.post("/api/recover", authLimit, async (req, res) => {
  const recovery = String(req.body?.recovery || "").trim();
  const password = String(req.body?.password || "");
  if (password.length < 8 || password.length > 128) {
    return res.status(400).json({
      error: "Новый пароль: от 8 до 128 символов."
    });
  }
  const user = await one(
    "SELECT id FROM hockey.users WHERE recovery = $1",
    [hash(recovery)]
  );
  if (!user) {
    return res.status(400).json({
      error: "Неверный код восстановления."
    });
  }
  const nextCode = random(16);
  const pass = await passwordHash(password);
  const changed = await transaction(async db => {
    const result = await db.run(`
      UPDATE hockey.users
      SET password = $1, recovery = $2
      WHERE id = $3 AND recovery = $4
    `, [pass, hash(nextCode), user.id, hash(recovery)]);
    if (!result.changes) return false;
    await db.run(
      "DELETE FROM hockey.sessions WHERE uid = $1",
      [user.id]
    );
    return true;
  });
  if (!changed) {
    return res.status(409).json({
      error: "Этот код уже использован."
    });
  }
  io.in(`user:${user.id}`).disconnectSockets(true);
  await createSession(res, user.id);
  res.json({ ok: true, recovery: nextCode });
});
app.use("/api", async (req, res, next) => {
  req.user = await getUser(req).catch(() => null);
  if (!req.user) {
    return res.status(401).json({
      error: "Необходимо войти в аккаунт."
    });
  }
  res.setHeader("Cache-Control", "no-store");
  next();
});
app.post("/api/logout", async (req, res) => {
  const token = hash(cookieToken(req));
  await run(
    "DELETE FROM hockey.sessions WHERE token = $1",
    [token]
  );
  io.in(`session:${token}`).disconnectSockets(true);
  res.clearCookie("akbars", { path: "/" });
  res.json({ ok: true });
});
app.get("/api/me", async (req, res) => {
  const id = req.user.id;
  const profile = await one(`
 SELECT r.*, u.created, u.ref, u.sound, u.volume,
       u.avatar_id, u.favorite_club
    FROM hockey.player_rating r
    JOIN hockey.users u ON u.id = r.id
    WHERE r.id = $1
  `, [id]);
  profile.achievements = await all(`
    SELECT code, created
    FROM hockey.achievements
    WHERE uid = $1
    ORDER BY created DESC
  `, [id]);
  profile.friends = await all(`
    SELECT u.nick, r.created
    FROM hockey.referrals r
    JOIN hockey.users u ON u.id = r.friend
    WHERE r.inviter = $1
    ORDER BY r.created DESC
  `, [id]);
  profile.modes = await all(`
    SELECT mode,
      COUNT(*) AS games,
      COUNT(*) FILTER (WHERE scored > missed) AS wins,
      SUM(scored) AS goals,
      SUM(missed) AS conceded,
      SUM(points) AS points
    FROM hockey.matches
    WHERE uid = $1
    GROUP BY mode
  `, [id]);
  res.json(profile);
});
app.get("/api/rating", async (req, res) => {
  res.json(await all(`
    SELECT * FROM hockey.player_rating
    ORDER BY points DESC, wins DESC, id ASC
  `));
});
app.get("/api/history", async (req, res) => {
  const mode = req.query.mode;
  const id = req.user.id;
  if (mode === "air" || mode === "shoot") {
    return res.json(await all(`
      SELECT * FROM hockey.matches
      WHERE uid = $1 AND mode = $2
      ORDER BY created DESC
    `, [id, mode]));
  }
  res.json(await all(`
    SELECT * FROM hockey.matches
    WHERE uid = $1
    ORDER BY created DESC
  `, [id]));
});
app.post("/api/settings", async (req, res) => {
  const volume = Number(req.body?.volume);
  if (
    !Number.isFinite(volume) ||
    volume < 0 ||
    volume > 1 ||
    typeof req.body?.sound !== "boolean"
  ) {
    return res.status(400).json({
      error: "Неверные настройки."
    });
  }
  await run(`
    UPDATE hockey.users
    SET sound = $1, volume = $2
    WHERE id = $3
  `, [Number(req.body.sound), volume, req.user.id]);
  res.json({ ok: true });
});
// ============================================
// АК БАРС АЭРОХОККЕЙ — ОБНОВЛЕНИЕ 2.2
// ============================================
const PROFILE_AVATAR_COUNT = 40;
const PROFILE_CLUBS = new Set([
  "",
  "akbars",
  "avangard",
  "avtomobilist",
  "admiral",
  "amur",
  "barys",
  "dynamo_moscow",
  "dynamo_minsk",
  "lokomotiv",
  "lada",
  "metallurg",
  "neftekhimik",
  "salavat",
  "severstal",
  "sibir",
  "ska",
  "spartak",
  "sochi",
  "torpedo",
  "traktor",
  "cska",
  "shanghai"
]);
const profileLimit = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  keyGenerator: req => String(req.user.id),
  message: {
    error: "Слишком много изменений. Подождите минуту."
  }
});
app.get("/api/profile", async (req, res) => {
  const profile = await one(`
    SELECT
      id,
      nick,
      avatar_id,
      favorite_club
    FROM hockey.users
    WHERE id = $1
  `, [req.user.id]);
  if (!profile) {
    return res.status(404).json({
      error: "Профиль не найден."
    });
  }
  res.json(profile);
});
app.post(
  "/api/profile/avatar",
  profileLimit,
  async (req, res) => {
    const avatar = req.body?.avatar_id;
    if (
      !Number.isInteger(avatar) ||
      avatar < 1 ||
      avatar > PROFILE_AVATAR_COUNT
    ) {
      return res.status(400).json({
        error: "Такой аватарки не существует."
      });
    }
    const profile = await one(`
      UPDATE hockey.users
      SET avatar_id = $1
      WHERE id = $2
      RETURNING avatar_id, favorite_club
    `, [
      avatar,
      req.user.id
    ]);
    if (!profile) {
      return res.status(404).json({
        error: "Профиль не найден."
      });
    }
    res.json({
      ok: true,
      avatar_id: profile.avatar_id,
      favorite_club: profile.favorite_club,
      message: "Аватарка успешно изменена!"
    });
  }
);
app.post(
  "/api/profile/club",
  profileLimit,
  async (req, res) => {
    const club = req.body?.favorite_club;
    if (
      typeof club !== "string" ||
      !PROFILE_CLUBS.has(club)
    ) {
      return res.status(400).json({
        error: "Такого клуба нет в списке."
      });
    }
    const profile = await one(`
      UPDATE hockey.users
      SET favorite_club = $1
      WHERE id = $2
      RETURNING avatar_id, favorite_club
    `, [
      club,
      req.user.id
    ]);
    if (!profile) {
      return res.status(404).json({
        error: "Профиль не найден."
      });
    }
    res.json({
      ok: true,
      avatar_id: profile.avatar_id,
      favorite_club: profile.favorite_club,
      message: club
        ? "Любимый клуб успешно выбран!"
        : "Любимый клуб убран."
    });
  }
);
installCards(app, pool);
installProgression(app, pool);
installPredictionsSoon(app, pool);
installChat(app, pool);
installOnlyYou(app, pool, io);
function cosmeticsRoute(handler) {
  return async (req, res) => {
    try {
      const uid = req.user?.id;
      if (uid == null) {
        return res.status(401).json({
          error: "Необходима авторизация"
        });
      }
      if (process.env.COSMETICS_ENABLED !== "true") {
        return res.status(503).json({
          error: "Магазин временно недоступен"
        });
      }
      if (req.method === "POST" && !req.is("application/json")) {
        return res.status(415).json({
          error: "Неверный формат запроса"
        });
      }
      const result = await handler(uid, req.body ?? {});
      res.set("Cache-Control", "no-store");
      res.json(result);
    } catch (error) {
      const message = error.message || "";
      const allowed = [
        "Предмет не найден",
        "Кошелёк пока не создан",
        "Недостаточно монет",
        "Неизвестная категория",
        "Предмет не подходит",
        "Сначала приобретите предмет"
      ];
      if (
        allowed.includes(message) ||
        /^Не хватает \d+ монет$/.test(message)
      ) {
        return res.status(400).json({
          error: message
        });
      }
      console.error("Cosmetics 2.4:", error.code || "internal");
      res.status(500).json({
        error: "Ошибка магазина"
      });
    }
  };
}
app.get(
  "/api/cosmetics",
  cosmeticsRoute(uid =>
    cosmeticsServer.state(pool, uid)
  )
);
app.post(
  "/api/cosmetics/buy",
  cosmeticsRoute((uid, body) =>
    cosmeticsServer.buy(pool, uid, body.itemId)
  )
);
app.post(
  "/api/cosmetics/equip",
  cosmeticsRoute((uid, body) =>
    cosmeticsServer.equip(
      pool,
      uid,
      body.slot,
      body.itemId
    )
  )
);
app.post(
  "/api/cosmetics/reset",
  cosmeticsRoute(uid =>
    cosmeticsServer.reset(pool, uid)
  )
);
const online = new Map();
const games = new Map();
function emit(uid, event, data) {
  io.to(`user:${uid}`).emit(event, data);
}
function updateOnline() {
  io.emit("online", online.size);
}
async function achievement(uid, code) {
  try {
    const inserted = await run(`
      INSERT INTO hockey.achievements(uid, code, created)
      VALUES ($1, $2, $3)
      ON CONFLICT (uid, code) DO NOTHING
    `, [uid, code, Date.now()]);
    if (inserted.changes) {
      emit(uid, "achievement", code);
    }
  } catch (error) {
    console.error(error);
  }
}
async function finish(g) {
  if (g.finished) return;
  g.finished = true;
  games.delete(g.uid);
  try {
    const result = await transaction(async db => {
      const stats = await db.one(
        "SELECT * FROM hockey.player_stats WHERE uid = $1",
        [g.uid]
      );
      const win = g.a > g.b;
      let points = clamp(g.a - g.b, -3, 3);
      if (!win && stats.wins === 0) {
        points = 0;
      }
      const inserted = await db.run(`
        INSERT INTO hockey.matches
        (id, uid, mode, scored, missed, points, created)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        ON CONFLICT (id) DO NOTHING
      `, [g.id, g.uid, g.mode, g.a, g.b, points, Date.now()]);
      if (!inserted.changes) return null;
      await db.run(`
        UPDATE hockey.player_stats
        SET wins = wins + $1,
            losses = losses + $2,
            shoot = shoot + $3,
            air = air + $4
        WHERE uid = $5
      `, [
        Number(win),
        Number(!win),
        g.mode === "shoot" ? points : 0,
        g.mode === "air" ? points : 0,
        g.uid
      ]);
      let clean = false;
      if (win && g.b === 0) {
        const saved = await db.run(`
          INSERT INTO hockey.achievements(uid, code, created)
          VALUES ($1, 'clean', $2)
          ON CONFLICT (uid, code) DO NOTHING
        `, [g.uid, Date.now()]);
        clean = saved.changes > 0;
      }
      return {
        matchId: g.id,
        win,
        points,
        a: g.a,
        b: g.b,
        mode: g.mode,
        clean
      };
    });
    if (result) {
      if (result.clean) {
        emit(g.uid, "achievement", "clean");
      }
      emit(g.uid, "result", result);
      io.emit("ratingChanged");
    }
  } catch (error) {
    console.error(error);
  }
}
function start(uid, mode) {
  if (games.has(uid)) return;
  const g = {
    uid,
    mode,
    id: randomUUID(),
    a: 0,
    b: 0,
    created: Date.now(),
    finished: false,
    phase: "ready",
    until: Date.now() + 1300
  };
  if (mode === "air") {
    g.player = { x: 200, y: 555 };
    g.bot = { x: 200, y: 85 };
    g.target = { x: 200, y: 555 };
    resetPuck(g);
  } else {
   initBullitsGame(g);
  }
  games.set(uid, g);
  emit(uid, "started", mode);
}
function resetPuck(g) {
  g.puck = {
    x: 200,
    y: 320,
    vx: randomInt(-100, 101),
    vy: randomInt(2) ? 175 : -175
  };
  g.player = { x: 200, y: 555 };
  g.bot = { x: 200, y: 85 };
  g.target = { x: 200, y: 555 };
  g.phase = "ready";
  g.until = Date.now() + 1100;
}
function movePaddle(p, target, speed, dt) {
  const dx = target.x - p.x;
  const dy = target.y - p.y;
  const distance = Math.hypot(dx, dy);
  const scale =
    distance > 0
      ? Math.min(1, speed * dt / distance)
      : 0;
  const oldX = p.x;
  const oldY = p.y;
  p.x += dx * scale;
  p.y += dy * scale;
  p.vx = (p.x - oldX) / dt;
  p.vy = (p.y - oldY) / dt;
}
function collide(g, paddle) {
  const puck = g.puck;
  const dx = puck.x - paddle.x;
  const dy = puck.y - paddle.y;
  const distance = Math.hypot(dx, dy);
  if (distance >= 35) return;
  const nx = distance ? dx / distance : 0;
  const ny = distance ? dy / distance : 1;
  puck.x = paddle.x + nx * 35;
  puck.y = paddle.y + ny * 35;
  const relative =
    (puck.vx - paddle.vx) * nx +
    (puck.vy - paddle.vy) * ny;
  if (relative >= 0) return;
  puck.vx -= 1.86 * relative * nx;
  puck.vy -= 1.86 * relative * ny;
  const speed = Math.hypot(puck.vx, puck.vy);
  if (speed > 830) {
    puck.vx *= 830 / speed;
    puck.vy *= 830 / speed;
  }
  emit(g.uid, "effect", "hit");
}
function airStep(g, dt, now) {
  if (g.phase === "ready") {
    if (now < g.until) return;
    g.phase = "play";
  }
  const p = g.puck;
  movePaddle(g.player, g.target, 930, dt);
  const watch = g.puckGuard;
  if (!watch || watch.puck !== p ||
      Math.hypot(p.x - watch.x, p.y - watch.y) > 20) {
    g.puckGuard = {
      puck: p,
      x: p.x,
      y: p.y,
      time: 0
    };
  } else {
    watch.time += dt;
    if (watch.time >= 1.2) {
      resetPuck(g);
      return;
    }
  }
  const nearBoard =
    p.y < 65 && (p.x <= 133 || p.x >= 267);
  if (nearBoard) {
    g.retreatUntil = now + 450;
  }
  const botTarget = now < (g.retreatUntil || 0)
    ? { x: 200, y: 100 }
    : {
    x: clamp(p.x + Math.sin(now / 260) * 12, 24, 376),
    y: p.y < 320
      ? clamp(p.y - 14, 35, 290)
      : 95
  };
  movePaddle(g.bot, botTarget, 315, dt);
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  const friction = Math.pow(0.996, dt * 60);
  p.vx *= friction;
  p.vy *= friction;
  collide(g, g.player);
  collide(g, g.bot);
  if (p.x < 11) {
    p.x = 11;
    p.vx = Math.abs(p.vx);
  }
  if (p.x > 389) {
    p.x = 389;
    p.vx = -Math.abs(p.vx);
  }
  const goalOpening = p.x > 133 && p.x < 267;
  if (goalOpening && (p.y < 0 || p.y > 640)) {
    const scored = p.y < 0;
    if (scored) {
      g.a++;
      achievement(g.uid, "air");
    } else {
      g.b++;
    }
    emit(g.uid, "goal", scored);
    if (g.a >= 3 || g.b >= 3) {
      finish(g);
    } else {
      resetPuck(g);
    }
    return;
  }
  if (!goalOpening && p.y < 11) {
    p.y = 11;
    p.vy = Math.abs(p.vy);
  }
  if (!goalOpening && p.y > 629) {
    p.y = 629;
    p.vy = -Math.abs(p.vy);
  }
  if (Math.hypot(p.vx, p.vy) < 65) {
    p.vy += p.y > 320 ? -1.4 : 1.4;
  }
}
function state(g, now) {
    if (g.mode === "shoot" && g.bullits) {
    return getBullitsState(g);
  }
  const common = {
    mode: g.mode,
    a: g.a,
    b: g.b,
    phase: g.phase,
    remaining: Math.max(0, g.until - now)
  };
  if (g.mode === "air") {
    return {
      ...common,
      player: g.player,
      bot: g.bot,
      puck: g.puck
    };
  }
  const s = {
    ...common,
    turn: g.turn,
    playerShots: g.playerShots,
    botShots: g.botShots,
    message: g.message || "",
    choice: g.choice
  };
  if (g.phase === "flight" ||
      (g.phase === "outcome" && g.turn === "attack")) {
    s.target = g.shotTarget;
    s.keeper = g.keeper;
  }
  if (g.phase === "defend" ||
      (g.phase === "outcome" && g.turn === "defense")) {
    s.direction = g.direction;
  }
  return s;
}
io.use(async (socket, next) => {
  try {
    const user = await getUser(socket.request);
    if (!user) return next(new Error("AUTH"));
    socket.uid = user.id;
    socket.sessionHash = hash(cookieToken(socket.request));
    next();
  } catch (error) {
    next(error);
  }
});
io.on("connection", socket => {
  const uid = socket.uid;
  socket.join(`user:${uid}`);
  socket.join(`session:${socket.sessionHash}`);
  online.set(uid, (online.get(uid) || 0) + 1);
  updateOnline();
  const existing = games.get(uid);
  if (existing) {
    const gap = existing.offlineAt
      ? Date.now() - existing.offlineAt
      : 0;
    existing.until += gap;
    existing.offlineAt = null;
    socket.emit("started", existing.mode);
    socket.emit("state", state(existing, Date.now()));
  }
  let period = Date.now();
  let messages = 0;
  socket.use((packet, next) => {
    if (Date.now() - period > 1000) {
      period = Date.now();
      messages = 0;
    }
    if (++messages > 130) return;
    next();
  });
  socket.on("start", mode => {
    if (mode === "air" || mode === "shoot") {
      start(uid, mode);
    }
  });
  socket.on("move", data => {
    const g = games.get(uid);
    if (!g || g.mode !== "air") return;
    if (
      !Number.isFinite(data?.x) ||
      !Number.isFinite(data?.y)
    ) return;
    g.target = {
      x: clamp(data.x, 24, 376),
      y: clamp(data.y, 345, 616)
    };
  });
  socket.on("bullitsInput", data => {
    const g = games.get(uid);
    if (!g || g.mode !== "shoot") return;
    handleBullitsInput(g, data, socket.id);
  });
  socket.on("bullitsLeave", () => {
    const g = games.get(uid);
    if (!g || g.mode !== "shoot") return;
    if (
      g.bullitsController &&
      g.bullitsController !== socket.id
    ) {
      return;
    }
    forfeitBullitsGame(g, finish);
  });
  socket.on("disconnect", () => {
    const bullitsGame = games.get(uid);
    if (bullitsGame?.mode === "shoot") {
      resetBullitsConnection(
        bullitsGame,
        socket.id
      );
    }
    const count = (online.get(uid) || 1) - 1;
    if (count > 0) {
      online.set(uid, count);
    } else {
      online.delete(uid);
      const g = games.get(uid);
      if (g) {
        g.offlineAt = Date.now();
      }
    }
    updateOnline();
  });
});
let previous = Date.now();
let lastBroadcast = 0;
setInterval(() => {
  const now = Date.now();
  const elapsed = Math.min(
    0.06,
    (now - previous) / 1000
  );
  previous = now;
  const broadcast = now - lastBroadcast >= 30;
  if (broadcast) {
    lastBroadcast = now;
  }
  for (const g of games.values()) {
    if (g.offlineAt) {
      if (now - g.offlineAt > 300000) {
        games.delete(g.uid);
      }
      continue;
    }
    if (g.mode === "air") {
      const steps = Math.max(
        1,
        Math.ceil(elapsed * 180)
      );
      for (
        let i = 0;
        i < steps && !g.finished;
        i++
      ) {
        airStep(g, elapsed / steps, now);
      }
    } else if (g.mode === "shoot") {
      stepBullitsGame(g, elapsed, now, {
        emit,
        achievement,
        finish
      });
    }
    if (!g.finished && broadcast) {
      emit(
        g.uid,
        "state",
        state(g, now)
      );
    }
  }
}, 1000 / 60);
setInterval(async () => {
  try {
    await run(
      "DELETE FROM hockey.sessions WHERE expires < $1",
      [Date.now()]
    );
    for (const s of io.sockets.sockets.values()) {
      if (!await getUser(s.request)) {
        s.disconnect(true);
      }
    }
  } catch (error) {
    console.error(error);
  }
}, 60000);
app.use((error, req, res, next) => {
  console.error(error);
  res.status(500).json({
    error: "Ошибка сервера. Повторите попытку."
  });
});
http.listen(PORT, () => {
  console.log(`
    АК БАРС АЭРОХОККЕЙ
    ОБНОВЛЕНИЕ 3.0 — БУЛЛИТЫ 2.0
    By Arefyev | Пост №20
    http://localhost:${PORT}
  `);
});
