// ==========================================
// АК БАРС АЭРОХОККЕЙ 2.0
// КОЛЛЕКЦИОННЫЕ КАРТОЧКИ КХЛ
// By Arefyev | Пост №20
// ==========================================
import { randomInt } from "node:crypto";
import { rateLimit } from "express-rate-limit";

const RARITIES = [
  { id: "common", weight: 55 },
  { id: "rare", weight: 25 },
  { id: "epic", weight: 12 },
  { id: "legendary", weight: 6 },
  { id: "exclusive", weight: 2 }
];
const QUESTS = {
  air: 5,
  shoot: 6
};
class CardsError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
function drawCard(cards) {
  const groups = RARITIES.map(r => ({
    ...r,
    cards: cards.filter(c => c.rarity === r.id)
  })).filter(r => r.cards.length > 0);
  const total = groups.reduce((sum, group) => sum + group.weight, 0);
  if (!total) {
    throw new CardsError("Нет доступных карточек.", 503);
  }
  let roll = randomInt(total);
  for (const group of groups) {
    if (roll < group.weight) {
      return group.cards[randomInt(group.cards.length)];
    }
    roll -= group.weight;
  }
  throw new Error("Ошибка выбора карточки.");
}
function questProgress(wins, claimed, goal) {
  const remaining = wins - claimed * goal;
  return {
    wins,
    claimed,
    goal,
    progress: Math.min(remaining, goal),
    available: Math.floor(remaining / goal),
    nextProgress: remaining % goal
  };
}
export function installCards(app, pool) {
  const limit = rateLimit({
    windowMs: 60000,
    limit: 45,
    keyGenerator: req => String(req.user.id),
    message: {
      error: "Слишком много действий. Подождите минуту."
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
  async function one(db, sql, params = []) {
    const result = await db.query(sql, params);
    return result.rows[0] || null;
  }
  async function all(db, sql, params = []) {
    const result = await db.query(sql, params);
    return result.rows;
  }
  async function config(db) {
    const settings = await one(db, `
      SELECT *
      FROM hockey.card_config
      WHERE id = 1
      FOR SHARE
    `);
    if (!settings || !settings.enabled || !settings.season_started) {
      throw new CardsError("Карточки КХЛ скоро появятся в игре.", 503);
    }
    return settings;
  }
  async function prepare(db, uid, settings) {
    await db.query(`
      INSERT INTO hockey.card_wallets
      (uid, coins)
      VALUES ($1, $2)
      ON CONFLICT (uid) DO NOTHING
    `, [uid, settings.starter_coins]);
    await one(db, `
      SELECT uid
      FROM hockey.card_wallets
      WHERE uid = $1
      FOR UPDATE
    `, [uid]);
    await db.query(`
      INSERT INTO hockey.card_quests(uid)
      VALUES ($1)
      ON CONFLICT (uid) DO NOTHING
    `, [uid]);
  }
  async function syncWins(db, uid, settings) {
    const added = await one(db, `
      WITH rewarded AS (
        INSERT INTO hockey.card_match_rewards
        (match_id, uid, mode, coins, created)
        SELECT
          m.id,
          m.uid,
          m.mode,
          $3,
          m.created
        FROM hockey.matches m
        WHERE m.uid = $1
          AND m.scored > m.missed
          AND m.created >= $2
          AND m.mode IN ('air', 'shoot')
          AND NOT EXISTS (
            SELECT 1
            FROM hockey.card_match_rewards r
            WHERE r.match_id = m.id
          )
        ON CONFLICT (match_id) DO NOTHING
        RETURNING mode, coins
      )
      SELECT
        COUNT(*) FILTER (WHERE mode = 'air')::INTEGER AS air,
        COUNT(*) FILTER (WHERE mode = 'shoot')::INTEGER AS shoot,
        COALESCE(SUM(coins), 0)::INTEGER AS coins
      FROM rewarded
    `, [uid, settings.season_started, settings.win_coins]);
    if (added.air || added.shoot) {
      await db.query(`
        UPDATE hockey.card_wallets
        SET coins = coins + $1
        WHERE uid = $2
      `, [added.coins, uid]);
      await db.query(`
        UPDATE hockey.card_quests
        SET
          air_wins = air_wins + $1,
          shoot_wins = shoot_wins + $2
        WHERE uid = $3
      `, [added.air, added.shoot, uid]);
    }
    return added;
  }
  async function inventory(db, uid) {
    return all(db, `
      SELECT
        c.id,
        c.player_name AS name,
        c.rarity,
        c.image_path AS image,
        c.club,
        c.league,
        COALESCE(i.quantity, 0) AS quantity,
        GREATEST(COALESCE(i.quantity, 0) - 1, 0) AS duplicates,
        i.first_received,
        i.last_received
      FROM hockey.card_catalog c
      LEFT JOIN hockey.card_inventory i
        ON i.card_id = c.id
        AND i.uid = $1
      WHERE c.active = TRUE
      ORDER BY c.id
    `, [uid]);
  }
  async function getState(db, uid, settings) {
    const wallet = await one(db, `
      SELECT *
      FROM hockey.card_wallets
      WHERE uid = $1
    `, [uid]);
    const quests = await one(db, `
      SELECT *
      FROM hockey.card_quests
      WHERE uid = $1
    `, [uid]);
    const cards = await inventory(db, uid);
    const owned = cards.filter(card => card.quantity > 0);
    const total = cards.reduce((sum, card) => sum + card.quantity, 0);
    const breakdown = RARITIES.map(r => ({
      rarity: r.id,
      chance: r.weight,
      collected: owned.filter(c => c.rarity === r.id).length,
      total: cards.filter(c => c.rarity === r.id).length,
      copies: cards
        .filter(c => c.rarity === r.id)
        .reduce((sum, c) => sum + c.quantity, 0)
    }));
    return {
      coins: wallet.coins,
      version: String(wallet.version),
      packPrice: settings.pack_price,
      winCoins: settings.win_coins,
      packsOpened: wallet.packs_opened,
      cardsReceived: wallet.cards_received,
      exchanges: wallet.exchanges,
      collected: owned.length,
      totalCards: cards.length,
      totalCopies: total,
      duplicates: total - owned.length,
      cards,
      breakdown,
      quests: {
        air: questProgress(quests.air_wins, quests.air_claimed, QUESTS.air),
        shoot: questProgress(quests.shoot_wins, quests.shoot_claimed, QUESTS.shoot)
      }
    };
  }
  async function giveCard(db, uid, card) {
    const now = Date.now();
    const saved = await one(db, `
      INSERT INTO hockey.card_inventory
      (uid, card_id, quantity, first_received, last_received)
      VALUES ($1, $2, 1, $3, $3)
      ON CONFLICT (uid, card_id)
      DO UPDATE SET
        quantity = hockey.card_inventory.quantity + 1,
        last_received = EXCLUDED.last_received
      RETURNING quantity, first_received
    `, [uid, card.id, now]);
    return {
      id: card.id,
      name: card.name,
      rarity: card.rarity,
      image: card.image,
      club: card.club,
      league: card.league,
      quantity: saved.quantity,
      duplicates: saved.quantity - 1,
      isNew: saved.quantity === 1,
      firstReceived: Number(saved.first_received)
    };
  }
  function route(handler) {
    return async (req, res, next) => {
      try {
        const result = await handler(req);
        res.json(result);
      } catch (error) {
        if (error instanceof CardsError) {
          return res.status(error.status).json({ error: error.message });
        }
        next(error);
      }
    };
  }
  app.get(
    "/api/cards",
    limit,
    route(async req => {
      const uid = req.user.id;
      return transaction(async db => {
        const settings = await config(db);
        await prepare(db, uid, settings);
        const earned = await syncWins(db, uid, settings);
        const state = await getState(db, uid, settings);
        return { ...state, earned };
      });
    })
  );
  app.post(
    "/api/cards/action",
    limit,
    route(async req => {
      const uid = req.user.id;
      const { requestId, action, cardId, version } = req.body || {};
      const validId =
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
      if (typeof requestId !== "string" || !validId.test(requestId)) {
        throw new CardsError("Неверный номер операции.");
      }
      if (!["pack", "exchange", "quest_air", "quest_shoot"].includes(action)) {
        throw new CardsError("Неизвестное действие.");
      }
      if (
        action === "exchange" &&
        (!Number.isSafeInteger(cardId) || cardId < 1 || cardId > 2147483647)
      ) {
        throw new CardsError("Неверный номер карточки.");
      }
      return transaction(async db => {
        const settings = await config(db);
        await prepare(db, uid, settings);
        const previous = await one(db, `
          SELECT operation, exchanged_card_id, response
          FROM hockey.card_operations
          WHERE uid = $1 AND request_id = $2
        `, [uid, requestId]);
        if (previous) {
          if (
            previous.operation !== action ||
            (action === "exchange" && previous.exchanged_card_id !== cardId)
          ) {
            throw new CardsError("Этот номер операции уже использован.", 409);
          }
          return {
            ...previous.response,
            replayed: true,
            state: await getState(db, uid, settings)
          };
        }
        await syncWins(db, uid, settings);
        const wallet = await one(db, `
          SELECT coins, version
          FROM hockey.card_wallets
          WHERE uid = $1
        `, [uid]);
        if (typeof version !== "string" || version !== String(wallet.version)) {
          throw new CardsError("Коллекция обновилась. Обновите данные.", 409);
        }
        const cards = await inventory(db, uid);
        if (!RARITIES.every(r => cards.some(c => c.rarity === r.id))) {
          throw new CardsError("Каталог карточек временно недоступен.", 503);
        }
        let candidates = cards;
        let coinsChange = 0;
        let exchangedCardId = null;
        if (action === "pack") {
          if (wallet.coins < settings.pack_price) {
            throw new CardsError("Недостаточно Барс-коинов.");
          }
          coinsChange = -settings.pack_price;
        }
        if (action === "exchange") {
          const selected = cards.find(c => c.id === cardId);
          if (!selected || selected.quantity < 4) {
            throw new CardsError("Для обмена нужны 3 одинаковые повторки.");
          }
          const removed = await db.query(`
            UPDATE hockey.card_inventory
            SET quantity = quantity - 3
            WHERE uid = $1 AND card_id = $2 AND quantity >= 4
          `, [uid, cardId]);
          if (removed.rowCount !== 1) {
            throw new CardsError("Недостаточно повторок.");
          }
          exchangedCardId = cardId;
          const missing = cards.filter(c => c.quantity === 0);
          if (missing.length) candidates = missing;
        }
        if (action === "quest_air") {
          const claimed = await db.query(`
            UPDATE hockey.card_quests
            SET air_claimed = air_claimed + 1
            WHERE uid = $1 AND air_wins >= (air_claimed + 1) * 5
          `, [uid]);
          if (claimed.rowCount !== 1) {
            throw new CardsError("Нужно выиграть 5 матчей в аэрохоккей.");
          }
        }
        if (action === "quest_shoot") {
          const claimed = await db.query(`
            UPDATE hockey.card_quests
            SET shoot_claimed = shoot_claimed + 1
            WHERE uid = $1 AND shoot_wins >= (shoot_claimed + 1) * 6
          `, [uid]);
          if (claimed.rowCount !== 1) {
            throw new CardsError("Нужно выиграть 6 матчей по буллитам.");
          }
        }
        const selected = drawCard(candidates);
        const reward = await giveCard(db, uid, selected);
        await db.query(`
          UPDATE hockey.card_wallets
          SET
            coins = coins + $1,
            packs_opened = packs_opened + $2,
            cards_received = cards_received + 1,
            exchanges = exchanges + $3,
            version = version + 1
          WHERE uid = $4
        `, [
          coinsChange,
          Number(action === "pack"),
          Number(action === "exchange"),
          uid
        ]);
        const response = {
          ok: true,
          requestId,
          action,
          reward,
          coinsChange
        };
        await db.query(`
          INSERT INTO hockey.card_operations
          (uid, request_id, operation, card_id, exchanged_card_id, coins_change, response, created)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        `, [
          uid,
          requestId,
          action,
          reward.id,
          exchangedCardId,
          coinsChange,
          JSON.stringify(response),
          Date.now()
        ]);
        return {
          ...response,
          replayed: false,
          state: await getState(db, uid, settings)
        };
      });
    })
  );
}
