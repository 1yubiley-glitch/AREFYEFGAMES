// ==================================================
// АК БАРС АЭРОХОККЕЙ 2.3 — ПУТЬ ЧЕМПИОНА
// By Arefyev | Пост №20
// ==================================================
import { randomInt } from "node:crypto";
import rateLimit from "express-rate-limit";

const TITLES = [
  { min: 1, name: "Новичок", icon: "⚪", color: "#ffffff" },
  { min: 5, name: "Юниор", icon: "🟢", color: "#64ef85" },
  { min: 10, name: "Любитель", icon: "🔵", color: "#65d9ff" },
  { min: 15, name: "Перспективный игрок", icon: "🔵", color: "#548aff" },
  { min: 20, name: "Профессионал", icon: "🟣", color: "#cb83ff" },
  { min: 30, name: "Мастер хоккея", icon: "🟠", color: "#ff9f43" },
  { min: 40, name: "Звезда КХЛ", icon: "🟡", color: "#ffdc54" },
  { min: 50, name: "Суперзвезда", icon: "🔴", color: "#ff606c" },
  { min: 60, name: "Чемпион", icon: "💎", color: "#8afaff" },
  { min: 75, name: "Легенда хоккея", icon: "🔥", color: "#ff7939" },
  { min: 90, name: "Легенда Ак Барса", icon: "🟢", color: "#00ff9a" },
  { min: 100, name: "Бессмертный №20", icon: "👑", color: "#ffd700" }
];
function titleFor(level) {
  return [...TITLES].reverse().find(item => level >= item.min);
}
function neededXP(level) {
  if (level >= 100) return 0;
  if (level >= 90) return 600;
  if (level >= 80) return 500;
  if (level >= 70) return 450;
  if (level >= 60) return 400;
  if (level >= 50) return 350;
  if (level >= 40) return 300;
  if (level >= 30) return 250;
  if (level >= 20) return 200;
  if (level >= 10) return 150;
  return 100;
}
const LEVEL_STARTS = [0, 0];
for (let level = 2; level <= 100; level++) {
  LEVEL_STARTS[level] = LEVEL_STARTS[level - 1] + neededXP(level - 1);
}
const MAX_XP = LEVEL_STARTS[100];
function calculateLevel(totalXP) {
  const earned = Math.max(0, Number(totalXP));
  let level = 1;
  while (level < 100 && earned >= LEVEL_STARTS[level + 1]) {
    level++;
  }
  const required = neededXP(level);
  const current = level === 100 ? 0 : earned - LEVEL_STARTS[level];
  return {
    level,
    title: titleFor(level),
    totalXP: earned,
    currentXP: current,
    requiredXP: required,
    remainingXP: level === 100 ? 0 : required - current,
    percent: level === 100 ? 100 : Math.floor((current / required) * 100),
    maxXP: MAX_XP,
    maxLevel: level === 100
  };
}
const SPECIAL_REWARDS = {
  5: { coins: 100 },
  10: { packs: 1 },
  15: { coins: 150 },
  20: { cards: ["rare"] },
  25: { coins: 200 },
  30: { packs: 2 },
  35: { coins: 250 },
  40: { cards: ["epic"] },
  45: { coins: 300 },
  50: { cards: ["legendary"] },
  55: { coins: 350 },
  60: { packs: 3 },
  65: { coins: 400 },
  70: { cards: ["epic", "epic"] },
  75: { coins: 500 },
  80: { cards: ["legendary"] },
  85: { coins: 600 },
  90: { cards: ["exclusive"] },
  95: { coins: 750 },
  100: { coins: 1000, cards: ["exclusive", "exclusive"] }
};
function levelReward(level) {
  if (level === 1) return null;
  return SPECIAL_REWARDS[level] || { coins: 25 };
}
const DAILY_REWARDS = [
  null,
  { coins: 25 },
  { coins: 50 },
  { packs: 1 },
  { coins: 75 },
  { coins: 100 },
  { packs: 1 },
  { premiumCard: true }
];
const PACK_CHANCES = [
  ["common", 55],
  ["rare", 25],
  ["epic", 12],
  ["legendary", 6],
  ["exclusive", 2]
];
const DAY_SEVEN_CHANCES = [
  ["epic", 75],
  ["legendary", 20],
  ["exclusive", 5]
];
function fail(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  throw error;
}
async function one(db, sql, params = []) {
  const result = await db.query(sql, params);
  return result.rows[0] || null;
}
async function all(db, sql, params = []) {
  const result = await db.query(sql, params);
  return result.rows;
}
async function readProgress(db, uid) {
  const row = await one(db, `
    SELECT
      COUNT(*) AS games,
      COUNT(*) FILTER (WHERE scored > missed) AS wins,
      COUNT(*) FILTER (WHERE scored < missed) AS losses,
      COUNT(*) FILTER (WHERE scored > missed AND missed = 0) AS clean_wins,
      COUNT(DISTINCT (
        to_timestamp(created / 1000.0) AT TIME ZONE 'Europe/Moscow'
      )::date) FILTER (WHERE scored > missed) AS first_wins
    FROM hockey.matches
    WHERE uid = $1 AND mode IN ('air', 'shoot')
  `, [uid]);
  const wins = Number(row.wins);
  const losses = Number(row.losses);
  const cleanWins = Number(row.clean_wins);
  const firstWins = Number(row.first_wins);
  const xp = wins * 30 + losses * 10 + cleanWins * 15 + firstWins * 50;
  return {
    ...calculateLevel(xp),
    breakdown: {
      wins,
      losses,
      cleanWins,
      firstWins,
      winXP: wins * 30,
      lossXP: losses * 10,
      cleanXP: cleanWins * 15,
      firstWinXP: firstWins * 50
    }
  };
}
async function readMatchXP(db, uid, matchId) {
  const row = await one(db, `
    WITH history AS (
      SELECT
        id,
        created,
        scored,
        missed,
        (to_timestamp(created / 1000.0) AT TIME ZONE 'Europe/Moscow')::date AS game_day
      FROM hockey.matches
      WHERE uid = $1 AND mode IN ('air', 'shoot')
    ),
    numbered AS (
      SELECT
        *,
        COUNT(*) FILTER (WHERE scored > missed) OVER (
          PARTITION BY game_day ORDER BY created, id
          ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
        ) AS win_number
      FROM history
    ),
    calculated AS (
      SELECT
        *,
        CASE WHEN scored > missed THEN 30 ELSE 10 END AS base_xp,
        CASE WHEN scored > missed AND missed = 0 THEN 15 ELSE 0 END AS clean_xp,
        CASE WHEN scored > missed AND win_number = 1 THEN 50 ELSE 0 END AS first_xp
      FROM numbered
    ),
    totals AS (
      SELECT
        *,
        SUM(base_xp + clean_xp + first_xp) OVER (
          ORDER BY created, id ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
        ) AS total_xp
      FROM calculated
    )
    SELECT * FROM totals WHERE id = $2
  `, [uid, matchId]);
  if (!row) fail("Матч не найден", 404);
  const baseXP = Number(row.base_xp);
  const cleanXP = Number(row.clean_xp);
  const firstXP = Number(row.first_xp);
  const gainedXP = baseXP + cleanXP + firstXP;
  const totalXP = Number(row.total_xp);
  const before = calculateLevel(totalXP - gainedXP);
  const after = calculateLevel(totalXP);
  const newLevels = [];
  for (let level = before.level + 1; level <= after.level; level++) {
    newLevels.push({
      level,
      title: titleFor(level),
      reward: levelReward(level)
    });
  }
  return { baseXP, cleanXP, firstXP, gainedXP, before, after, newLevels };
}
async function readDaily(db, uid) {
  const time = await one(db, `
    WITH clock AS (SELECT clock_timestamp() AS moment)
    SELECT
      (moment AT TIME ZONE 'Europe/Moscow')::date::text AS today,
      ((moment AT TIME ZONE 'Europe/Moscow')::date - 1)::text AS yesterday,
      FLOOR(EXTRACT(EPOCH FROM moment) * 1000) AS server_time,
      FLOOR(EXTRACT(EPOCH FROM (((moment AT TIME ZONE 'Europe/Moscow')::date + 1)::timestamp AT TIME ZONE 'Europe/Moscow')) * 1000) AS next_reset
    FROM clock
  `);
  const last = await one(db, `
    SELECT reward_date::text AS reward_date, day_number
    FROM hockey.daily_rewards
    WHERE uid = $1 ORDER BY reward_date DESC LIMIT 1
  `, [uid]);
  const claimed = last?.reward_date === time.today;
  let day = 1;
  if (claimed) {
    day = Number(last.day_number);
  } else if (last?.reward_date === time.yesterday) {
    day = (Number(last.day_number) % 7) + 1;
  }
  const calendar = [];
  for (let i = 1; i <= 7; i++) {
    let status = "locked";
    if (i < day || (i === day && claimed)) {
      status = "claimed";
    } else if (i === day && !claimed) {
      status = "available";
    }
    calendar.push({ day: i, reward: DAILY_REWARDS[i], status });
  }
  return {
    today: time.today,
    day,
    claimed,
    available: !claimed,
    serverTime: Number(time.server_time),
    nextReset: Number(time.next_reset),
    streak: claimed ? day : day - 1,
    calendar
  };
}
function chooseRarity(chances) {
  let value = randomInt(100);
  for (const [rarity, weight] of chances) {
    if (value < weight) return rarity;
    value -= weight;
  }
  throw new Error("Invalid reward weights");
}
function chooseCard(cards, rarity) {
  const available = cards.filter(card => card.rarity === rarity);
  if (!available.length) {
    fail("Карточки этой редкости временно недоступны", 503);
  }
  return available[randomInt(available.length)];
}
async function addCard(db, uid, card) {
  const now = Date.now();
  const saved = await one(db, `
    INSERT INTO hockey.card_inventory (uid, card_id, quantity, first_received, last_received)
    VALUES ($1, $2, 1, $3, $3)
    ON CONFLICT (uid, card_id)
    DO UPDATE SET
      quantity = hockey.card_inventory.quantity + 1,
      last_received = EXCLUDED.last_received
    RETURNING quantity, first_received
  `, [uid, card.id, now]);
  const quantity = Number(saved.quantity);
  return {
    id: card.id,
    name: card.player_name,
    image: card.image_path,
    club: card.club,
    league: card.league,
    rarity: card.rarity,
    quantity,
    duplicates: quantity - 1,
    isNew: quantity === 1,
    firstReceived: Number(saved.first_received)
  };
}
async function lockWallet(db, uid) {
  const config = await one(db, `
    SELECT * FROM hockey.card_config WHERE id = 1 FOR SHARE
  `);
  if (!config || !config.enabled || !config.season_started) {
    fail("Система наград временно недоступна", 503);
  }
  await db.query(`
    INSERT INTO hockey.card_wallets (uid, coins)
    VALUES ($1, $2) ON CONFLICT (uid) DO NOTHING
  `, [uid, config.starter_coins]);
  const wallet = await one(db, `
    SELECT uid, coins, version FROM hockey.card_wallets WHERE uid = $1 FOR UPDATE
  `, [uid]);
  if (!wallet) fail("Кошелёк не найден", 503);
  return wallet;
}
async function issueReward(db, uid, reward) {
  const coins = reward.coins || 0;
  const packs = reward.packs || 0;
  const received = [];
  const guaranteed = reward.cards || [];
  if (packs || guaranteed.length || reward.premiumCard) {
    const cards = await all(db, `
      SELECT id, player_name, rarity, image_path, club, league
      FROM hockey.card_catalog WHERE active = true ORDER BY id
    `);
    for (let i = 0; i < packs; i++) {
      const rarity = chooseRarity(PACK_CHANCES);
      const card = chooseCard(cards, rarity);
      received.push(await addCard(db, uid, card));
    }
    for (const rarity of guaranteed) {
      const card = chooseCard(cards, rarity);
      received.push(await addCard(db, uid, card));
    }
    if (reward.premiumCard) {
      const rarity = chooseRarity(DAY_SEVEN_CHANCES);
      const card = chooseCard(cards, rarity);
      received.push(await addCard(db, uid, card));
    }
  }
  const wallet = await one(db, `
    UPDATE hockey.card_wallets
    SET
      coins = coins + $2,
      packs_opened = packs_opened + $3,
      cards_received = cards_received + $4,
      version = version + 1
    WHERE uid = $1
    RETURNING coins, version
  `, [uid, coins, packs, received.length]);
  return {
    coins,
    packs,
    cards: received,
    balance: Number(wallet.coins),
    version: String(wallet.version)
  };
}
async function showcaseState(db, uid) {
  const rows = await all(db, `
    SELECT
      c.id,
      c.player_name AS name,
      c.image_path AS image,
      c.club,
      c.league,
      c.rarity,
      i.quantity,
      i.first_received,
      i.last_received,
      s.slot
    FROM hockey.card_inventory i
    JOIN hockey.card_catalog c ON c.id = i.card_id
    LEFT JOIN hockey.card_showcase s ON s.uid = i.uid AND s.card_id = i.card_id
    WHERE i.uid = $1 AND i.quantity >= 1
    ORDER BY c.id
  `, [uid]);
  const cards = rows.map(card => ({
    ...card,
    quantity: Number(card.quantity),
    duplicates: Number(card.quantity) - 1
  }));
  const slots = [null, null, null];
  for (const card of cards) {
    if (card.slot) {
      slots[Number(card.slot) - 1] = card;
    }
  }
  return {
    cards,
    slots,
    count: slots.filter(Boolean).length
  };
}
export function installProgression(app, pool) {
  const limiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 45,
    keyGenerator: req => String(req.user.id),
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => {
      res.status(429).json({
        error: "Слишком много действий. Подожди немного."
      });
    }
  });
  async function transaction(work) {
    const db = await pool.connect();
    try {
      await db.query("BEGIN");
      const result = await work(db);
      await db.query("COMMIT");
      return result;
    } catch (error) {
      await db.query("ROLLBACK").catch(() => {});
      throw error;
    } finally {
      db.release();
    }
  }
  function route(handler) {
    return async (req, res) => {
      try {
        if (!req.user?.id) {
          return res.status(401).json({
            error: "Необходимо войти в аккаунт"
          });
        }
        res.set("Cache-Control", "no-store");
        const result = await handler(req);
        res.json(result);
      } catch (error) {
        if (!error.status) {
          console.error("[PROGRESSION 2.3]", error);
        }
        res.status(error.status || 500).json({
          error: error.status
            ? error.message
            : "Не удалось загрузить систему наград"
        });
      }
    };
  }
  app.get(
    "/api/progression",
    route(async req => {
      const uid = req.user.id;
      const progress = await readProgress(pool, uid);
      const claimed = await all(pool, `
        SELECT level FROM hockey.level_rewards WHERE uid = $1 ORDER BY level
      `, [uid]);
      const claimedLevels = new Set(claimed.map(row => Number(row.level)));
      const levels = [];
      for (let level = 1; level <= 100; level++) {
        let status = "locked";
        if (level === 1) {
          status = "start";
        } else if (claimedLevels.has(level)) {
          status = "claimed";
        } else if (level <= progress.level) {
          status = "available";
        }
        levels.push({
          level,
          title: titleFor(level),
          totalXP: LEVEL_STARTS[level],
          requiredXP: neededXP(level),
          reward: levelReward(level),
          special: Boolean(SPECIAL_REWARDS[level]),
          status
        });
      }
      const daily = await readDaily(pool, uid);
      return {
        progress,
        levels,
        daily,
        availableRewards: levels.filter(item => item.status === "available").length
      };
    })
  );
  app.get(
    "/api/progression/match/:id",
    route(async req => {
      const matchId = String(req.params.id);
      if (!matchId || matchId.length > 128) {
        fail("Некорректный матч");
      }
      return readMatchXP(pool, req.user.id, matchId);
    })
  );
  app.post(
    "/api/progression/level",
    limiter,
    route(async req => {
      const uid = req.user.id;
      const level = req.body?.level;
      if (!Number.isInteger(level) || level < 2 || level > 100) {
        fail("Некорректный уровень");
      }
      return transaction(async db => {
        await lockWallet(db, uid);
        const existing = await one(db, `
          SELECT reward FROM hockey.level_rewards WHERE uid = $1 AND level = $2
        `, [uid, level]);
        if (existing) {
          return {
            alreadyClaimed: true,
            level,
            reward: existing.reward
          };
        }
        const progress = await readProgress(db, uid);
        if (progress.level < level) {
          fail("Этот уровень ещё не достигнут");
        }
        const reward = await issueReward(db, uid, levelReward(level));
        await db.query(`
          INSERT INTO hockey.level_rewards (uid, level, reward, created)
          VALUES ($1, $2, $3::jsonb, $4)
        `, [uid, level, JSON.stringify(reward), Date.now()]);
        return {
          alreadyClaimed: false,
          level,
          reward
        };
      });
    })
  );
  app.post(
    "/api/progression/daily",
    limiter,
    route(async req => {
      const uid = req.user.id;
      const requestedDate = req.body?.date;
      if (
        typeof requestedDate !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(requestedDate)
      ) {
        fail("Некорректная дата награды");
      }
      return transaction(async db => {
        await lockWallet(db, uid);
        const daily = await readDaily(db, uid);
        if (requestedDate !== daily.today) {
          fail("Наступил новый игровой день. Обнови календарь.", 409);
        }
        if (daily.claimed) {
          const existing = await one(db, `
            SELECT reward, day_number FROM hockey.daily_rewards
            WHERE uid = $1 AND reward_date = $2::date
          `, [uid, daily.today]);
          return {
            alreadyClaimed: true,
            day: Number(existing.day_number),
            reward: existing.reward
          };
        }
        const reward = await issueReward(db, uid, DAILY_REWARDS[daily.day]);
        await db.query(`
          INSERT INTO hockey.daily_rewards (uid, reward_date, day_number, reward, created)
          VALUES ($1, $2::date, $3, $4::jsonb, $5)
        `, [uid, daily.today, daily.day, JSON.stringify(reward), Date.now()]);
        return {
          alreadyClaimed: false,
          day: daily.day,
          reward
        };
      });
    })
  );
  app.get(
    "/api/progression/showcase",
    route(async req => showcaseState(pool, req.user.id))
  );
  app.post(
    "/api/progression/showcase",
    limiter,
    route(async req => {
      const uid = req.user.id;
      const slots = req.body?.slots;
      if (!Array.isArray(slots) || slots.length !== 3) {
        fail("В витрине должно быть три слота");
      }
      const ids = slots.filter(id => id !== null);
      if (
        ids.some(
          id => !Number.isSafeInteger(id) || id <= 0 || id > 2147483647
        )
      ) {
        fail("Некорректная карточка");
      }
      if (new Set(ids).size !== ids.length) {
        fail("Нельзя поставить одну карточку дважды");
      }
      return transaction(async db => {
        await db.query(`
          SELECT pg_advisory_xact_lock(23003, $1::integer)
        `, [uid]);
        if (ids.length) {
          const owned = await all(db, `
            SELECT card_id FROM hockey.card_inventory
            WHERE uid = $1 AND card_id = ANY($2::integer[]) AND quantity >= 1
            ORDER BY card_id FOR SHARE
          `, [uid, ids]);
          if (owned.length !== ids.length) {
            fail("Можно выбрать только свои карточки");
          }
        }
        await db.query(`DELETE FROM hockey.card_showcase WHERE uid = $1`, [uid]);
        for (let i = 0; i < 3; i++) {
          if (slots[i] === null) continue;
          await db.query(`
            INSERT INTO hockey.card_showcase (uid, slot, card_id, updated)
            VALUES ($1, $2, $3, $4)
          `, [uid, i + 1, slots[i], Date.now()]);
        }
        return showcaseState(db, uid);
      });
    })
  );
}
