// ==========================================
// АК БАРС АЭРОХОККЕЙ 2.7 — ONLY YOU
// By Arefyev | Пост №20
// ==========================================
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { rateLimit } from "express-rate-limit";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const OWNER_ID = "5";
const AUTHOR_ID = "40";
const GIFT_CODE = "ONLY_YOU_OMSK_2026";
const CARD_CODE = "ZAMALDINOV_GOLD_1_OF_1";
const COINS = 100;

function enabled() {
  return process.env.ONLY_YOU_ENABLED === "true";
}
function findPhoto() {
  const candidates = fs.readdirSync(ROOT, { withFileTypes: true }).filter(file =>
    file.isFile() &&
    (file.name.startsWith("5iNNkPtuo") || /^only-you-zamaldinov\./i.test(file.name)) &&
    /\.(png|jpe?g|webp)$/i.test(file.name)
  );
  if (candidates.length !== 1) return null;
  return path.join(ROOT, candidates[0].name);
}
export function installOnlyYou(app, pool, io) {
  const photo = findPhoto();
  const limit = rateLimit({
    windowMs: 60000,
    limit: 15,
    keyGenerator: req => String(req.user.id),
    message: { error: "Подожди немного." }
  });
  async function giftInfo() {
    const result = await pool.query(`
      SELECT uid, claimed_at FROM hockey.only_you_gifts WHERE gift_code = $1
    `, [GIFT_CODE]);
    return result.rows[0] || null;
  }
  app.get("/api/only-you/view.js", async (req, res) => {
    const uid = String(req.user.id);
    if (uid !== OWNER_ID && uid !== AUTHOR_ID) return res.sendStatus(404);
    if (uid === OWNER_ID && !enabled()) {
      const gift = await giftInfo();
      if (!gift || String(gift.uid) !== OWNER_ID) return res.sendStatus(404);
    }
    res.set("Cache-Control", "private, no-store");
    res.type("application/javascript");
    return res.sendFile(path.join(ROOT, "only-you-view.js"), { cacheControl: false });
  });
  app.get("/api/only-you", async (req, res) => {
    const uid = String(req.user.id);
    if (uid !== OWNER_ID && uid !== AUTHOR_ID) return res.json({ visible: false });
    const gift = await giftInfo();
    const received = gift !== null && String(gift.uid) === OWNER_ID;
    if (uid === AUTHOR_ID) {
      return res.json({
        visible: true,
        author: true,
        preview: true,
        received,
        claimedAt: gift?.claimed_at || null,
        photoReady: Boolean(photo),
        enabled: enabled(),
        sound: Boolean(Number(req.user.sound)),
        volume: Number(req.user.volume)
      });
    }
    if (!received && (!enabled() || !photo)) return res.json({ visible: false });
    return res.json({
      visible: true,
      author: false,
      preview: false,
      received,
      available: !gift && enabled() && Boolean(photo),
      sound: Boolean(Number(req.user.sound)),
      volume: Number(req.user.volume)
    });
  });
  app.get("/api/only-you/photo", async (req, res) => {
    const uid = String(req.user.id);
    if (uid !== OWNER_ID && uid !== AUTHOR_ID) return res.sendStatus(404);
    if (!photo) return res.sendStatus(404);
    if (uid === OWNER_ID) {
      const gift = await giftInfo();
      if (!gift || String(gift.uid) !== OWNER_ID) return res.sendStatus(404);
    }
    res.set("Cache-Control", "private, no-store");
    res.sendFile(photo, { cacheControl: false });
  });
  app.post("/api/only-you/claim", limit, async (req, res) => {
    const uid = String(req.user.id);
    if (uid === AUTHOR_ID) {
      if (!photo) return res.status(503).json({ error: "Фотография не найдена." });
      return res.json({ ok: true, preview: true, coins: COINS, card: CARD_CODE });
    }
    if (uid !== OWNER_ID) return res.sendStatus(404);
    if (!enabled() || !photo) {
      return res.status(503).json({ error: "Подарок пока недоступен." });
    }
    const db = await pool.connect();
    try {
      await db.query("BEGIN");
      const inserted = await db.query(`
        INSERT INTO hockey.only_you_gifts (gift_code, uid, card_code, coins)
        VALUES ($1, $2, $3, $4)
        ON CONFLICT (gift_code) DO NOTHING
        RETURNING claimed_at
      `, [GIFT_CODE, OWNER_ID, CARD_CODE, COINS]);
      if (!inserted.rowCount) {
        await db.query("ROLLBACK");
        return res.json({ ok: true, alreadyReceived: true });
      }
      const wallet = await db.query(`
        UPDATE hockey.card_wallets
        SET coins = coins + $1, version = version + 1
        WHERE uid = $2
        RETURNING coins, version
      `, [COINS, OWNER_ID]);
      if (wallet.rowCount !== 1) throw new Error("ONLY_YOU_NO_WALLET");
      await db.query("COMMIT");
      io.to(`user:${AUTHOR_ID}`).emit("onlyYouReceived", {
        received: true,
        claimedAt: inserted.rows[0].claimed_at
      });
      return res.json({
        ok: true,
        preview: false,
        coins: COINS,
        balance: wallet.rows[0].coins,
        version: String(wallet.rows[0].version),
        card: CARD_CODE
      });
    } catch (error) {
      await db.query("ROLLBACK").catch(() => {});
      console.error("ONLY YOU:", error.code || error.message);
      return res.status(500).json({ error: "Не удалось получить подарок." });
    } finally {
      db.release();
    }
  });
  app.post("/api/only-you/avatar", limit, async (req, res) => {
    const uid = String(req.user.id);
    if (uid !== OWNER_ID && uid !== AUTHOR_ID) return res.sendStatus(403);
    await pool.query(`UPDATE hockey.users SET avatar_id = 99 WHERE id = $1`, [req.user.id]);
    return res.json({ ok: true, avatar_id: 99 });
  });
  app.get("/api/only-you/collection", async (req, res) => {
    if (String(req.user.id) !== OWNER_ID) return res.json({ owned: false });
    const gift = await giftInfo();
    if (!gift || String(gift.uid) !== OWNER_ID) return res.json({ owned: false });
    return res.json({
      owned: true,
      count: 1,
      name: "РАДЕЛЬ ЗАМАЛЬДИНОВ",
      rarity: "ONLY YOU",
      edition: "1/1",
      image: "/api/only-you/photo",
      description: "Эта карточка существует только у тебя",
      receivedAt: gift.claimed_at
    });
  });
  console.log("ONLY YOU 2.7: модуль подключён");
}
