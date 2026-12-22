/* АК БАРС 2.4 — сервер персонализации */
"use strict";

import catalog from "./public/cosmetics-catalog.js";
const PRICE = 120;

const SLOTS = [
  "paddle",
  "botPaddle",
  "puck",
  "trail",
  "goal",
  "glow"
];

function getItem(id) {
  const item = catalog.getItem(id);
  if (!item) throw new Error("Предмет не найден");
  return item;
}

async function getState(db, uid) {
  const wallet = await db.query(`
    SELECT coins FROM hockey.card_wallets WHERE uid = $1
  `, [uid]);

  const owned = await db.query(`
    SELECT item_id FROM hockey.cosmetic_items WHERE uid = $1
  `, [uid]);

  const equipped = await db.query(`
    SELECT slot, item_id FROM hockey.cosmetic_equipped WHERE uid = $1
  `, [uid]);

  const inventory = new Set(owned.rows.map(row => row.item_id));

  for (const item of catalog.getFreeItems()) {
    inventory.add(item.id);
  }

  const selected = { ...catalog.defaults };

  for (const row of equipped.rows) {
    if (
      SLOTS.includes(row.slot) &&
      inventory.has(row.item_id) &&
      catalog.isValidSelection(row.slot, row.item_id)
    ) {
      selected[row.slot] = row.item_id;
    }
  }

  return {
    coins: Number(wallet.rows[0]?.coins ?? 0),
    owned: [...inventory],
    equipped: selected,
    price: PRICE
  };
}

async function buy(db, uid, itemId) {
  const item = getItem(itemId);
  if (item.free) return getState(db, uid);

  const wallet = await db.query(`
    SELECT coins FROM hockey.card_wallets WHERE uid = $1 FOR UPDATE
  `, [uid]);

  if (!wallet.rows.length) throw new Error("Кошелёк пока не создан");

  const existing = await db.query(`
    SELECT item_id FROM hockey.cosmetic_items WHERE uid = $1 AND item_id = $2
  `, [uid, item.id]);

  if (existing.rows.length) return getState(db, uid);

  const balance = Number(wallet.rows[0].coins);
  if (balance < PRICE) {
    throw new Error(`Не хватает ${PRICE - balance} монет`);
  }

  const purchase = await db.query(`
    INSERT INTO hockey.cosmetic_items (uid, item_id, price)
    VALUES ($1, $2, $3)
    ON CONFLICT (uid, item_id) DO NOTHING
    RETURNING item_id
  `, [uid, item.id, PRICE]);

  if (!purchase.rows.length) return getState(db, uid);

  const payment = await db.query(`
    UPDATE hockey.card_wallets
    SET coins = coins - $2
    WHERE uid = $1 AND coins >= $2
    RETURNING coins
  `, [uid, PRICE]);

  if (!payment.rows.length) throw new Error("Недостаточно монет");

  return getState(db, uid);
}

async function equip(db, uid, slot, itemId) {
  if (!SLOTS.includes(slot)) throw new Error("Неизвестная категория");
  const item = getItem(itemId);
  if (!catalog.isValidSelection(slot, item.id)) throw new Error("Предмет не подходит");

  if (!item.free) {
    const result = await db.query(`
      SELECT item_id FROM hockey.cosmetic_items WHERE uid = $1 AND item_id = $2
    `, [uid, item.id]);
    if (!result.rows.length) throw new Error("Сначала приобретите предмет");
  }

  await db.query(`
    INSERT INTO hockey.cosmetic_equipped (uid, slot, item_id)
    VALUES ($1, $2, $3)
    ON CONFLICT (uid, slot)
    DO UPDATE SET item_id = EXCLUDED.item_id
  `, [uid, slot, item.id]);

  return getState(db, uid);
}

async function reset(db, uid) {
  for (const slot of SLOTS) {
    await db.query(`
      INSERT INTO hockey.cosmetic_equipped (uid, slot, item_id)
      VALUES ($1, $2, $3)
      ON CONFLICT (uid, slot)
      DO UPDATE SET item_id = EXCLUDED.item_id
    `, [uid, slot, catalog.defaults[slot]]);
  }
  return getState(db, uid);
}

async function transaction(pool, handler) {
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    const result = await handler(db);
    await db.query("COMMIT");
    return result;
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  } finally {
    db.release();
  }
}

export const cosmeticsServer = {
  state: (pool, uid) => transaction(pool, db => getState(db, uid)),
  buy: (pool, uid, itemId) => transaction(pool, db => buy(db, uid, itemId)),
  equip: (pool, uid, slot, itemId) => transaction(pool, db => equip(db, uid, slot, itemId)),
  reset: (pool, uid) => transaction(pool, db => reset(db, uid))
};
