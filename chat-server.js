/* АК БАРС 2.6 — ТРИБУНА */
import { rateLimit } from "express-rate-limit";

export function installChat(app, pool) {
  const path = "/api/chat26";
  const sendLimit = rateLimit({
    windowMs: 60 * 1000,
    limit: 20,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: req => String(req.user.id),
    handler: (req, res) => {
      res.status(429).json({
        error: "Слишком много сообщений. Подождите минуту."
      });
    }
  });
  const reportLimit = rateLimit({
    windowMs: 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: req => String(req.user.id),
    handler: (req, res) => {
      res.status(429).json({
        error: "Слишком много жалоб. Попробуйте позже."
      });
    }
  });
  function auth(req, res, next) {
    res.set("Cache-Control", "no-store");
    if (req.user?.id == null) {
      return res.status(401).json({ error: "Войдите в аккаунт" });
    }
    next();
  }
  function checkRequest(req, res, next) {
    if (
      req.get("Sec-Fetch-Site") === "cross-site" ||
      !req.is("application/json")
    ) {
      return res.status(403).json({ error: "Запрос отклонён" });
    }
    next();
  }
  function nickname(req) {
    const name =
      req.user?.nickname ||
      req.user?.nick ||
      req.user?.display_name ||
      req.user?.username ||
      "Игрок";
    const clean = String(name)
      .replace(/[\u0000-\u001f\u007f]/g, "")
      .replace(/[\u202a-\u202e\u2066-\u2069]/g, "")
      .trim();
    if (!clean || clean.includes("@")) return "Игрок";
    return Array.from(clean).slice(0, 30).join("");
  }
  async function touch(db, uid, name) {
    const result = await db.query(`
      INSERT INTO hockey.chat_members (uid, nickname, last_seen)
      VALUES ($1, $2, NOW())
      ON CONFLICT (uid)
      DO UPDATE SET
        last_seen = NOW(),
        nickname = EXCLUDED.nickname
      RETURNING member_no, muted_until
    `, [uid, name]);
    return result.rows[0];
  }
  function fail(res, error) {
    console.error("[CHAT26]", error.message);
    return res.status(500).json({ error: "Чат временно недоступен" });
  }
  app.get(path, auth, async (req, res) => {
    const uid = String(req.user.id);
    try {
      let member;
      if (req.query.heartbeat === "1") {
        member = await touch(pool, uid, nickname(req));
      } else {
        const result = await pool.query(`
          SELECT member_no, muted_until
          FROM hockey.chat_members WHERE uid = $1
        `, [uid]);
        member = result.rows[0];
        if (!member) {
          member = await touch(pool, uid, nickname(req));
        }
      }
      const messages = await pool.query(`
        SELECT
          m.id,
          m.message,
          m.created_at,
          u.nickname,
          u.member_no,
          (m.uid = $1) AS mine,
          EXISTS (
            SELECT 1 FROM hockey.chat_reports r
            WHERE r.message_id = m.id AND r.reporter_uid = $1
          ) AS reported
        FROM hockey.chat_messages m
        JOIN hockey.chat_members u ON u.uid = m.uid
        WHERE m.hidden = FALSE
        ORDER BY m.id DESC LIMIT 60
      `, [uid]);
      const online = await pool.query(`
        SELECT COUNT(*)::int AS count
        FROM hockey.chat_members
        WHERE last_seen > NOW() - INTERVAL '50 seconds'
      `);
      res.json({
        messages: messages.rows.reverse(),
        online: online.rows[0].count,
        memberNo: member.member_no,
        mutedUntil: member.muted_until
      });
    } catch (error) {
      return fail(res, error);
    }
  });
  app.post(path + "/send", auth, checkRequest, sendLimit, async (req, res) => {
    const uid = String(req.user.id);
    if (typeof req.body?.message !== "string") {
      return res.status(400).json({ error: "Введите сообщение" });
    }
    const message = req.body.message
      .replace(/[\u0000-\u001f\u007f]/g, " ")
      .replace(/[\u202a-\u202e\u2066-\u2069]/g, "")
      .replace(/\s+/g, " ")
      .trim();
    if (!message) {
      return res.status(400).json({ error: "Введите сообщение" });
    }
    if (Array.from(message).length > 300) {
      return res.status(400).json({ error: "Максимум 300 символов" });
    }
    if (/(https?:\/\/|www\.|t\.me\/)/i.test(message)) {
      return res.status(400).json({ error: "Ссылки в чате запрещены" });
    }
    let db;
    try {
      db = await pool.connect();
      await db.query("BEGIN");
      await touch(db, uid, nickname(req));
      const member = await db.query(`
        SELECT
          muted_until,
          (muted_until IS NOT NULL AND muted_until > NOW()) AS muted,
          (last_sent IS NOT NULL AND last_sent > NOW() - INTERVAL '3 seconds') AS cooldown
        FROM hockey.chat_members
        WHERE uid = $1 FOR UPDATE
      `, [uid]);
      const state = member.rows[0];
      if (state.muted) {
        await db.query("ROLLBACK");
        return res.status(403).json({ error: "Вам временно запрещено писать в чат" });
      }
      if (state.cooldown) {
        await db.query("ROLLBACK");
        return res.status(429).json({ error: "Подождите 3 секунды" });
      }
      const duplicate = await db.query(`
        SELECT id FROM hockey.chat_messages
        WHERE uid = $1 AND message = $2 AND created_at > NOW() - INTERVAL '30 seconds'
        LIMIT 1
      `, [uid, message]);
      if (duplicate.rowCount > 0) {
        await db.query("ROLLBACK");
        return res.status(429).json({ error: "Не повторяйте одинаковые сообщения" });
      }
      await db.query(`
        INSERT INTO hockey.chat_messages (uid, message) VALUES ($1, $2)
      `, [uid, message]);
      await db.query(`
        UPDATE hockey.chat_members SET last_sent = NOW() WHERE uid = $1
      `, [uid]);
      await db.query("COMMIT");
      return res.json({ ok: true });
    } catch (error) {
      if (db) await db.query("ROLLBACK").catch(() => {});
      return fail(res, error);
    } finally {
      if (db) db.release();
    }
  });
  app.post(path + "/report", auth, checkRequest, reportLimit, async (req, res) => {
    const uid = String(req.user.id);
    const id = String(req.body?.id ?? "");
    if (!/^[1-9]\d{0,17}$/.test(id)) {
      return res.status(400).json({ error: "Некорректное сообщение" });
    }
    try {
      await pool.query(`
        INSERT INTO hockey.chat_reports (message_id, reporter_uid)
        SELECT id, $2 FROM hockey.chat_messages
        WHERE id = $1 AND uid <> $2 AND hidden = FALSE
        ON CONFLICT DO NOTHING
      `, [id, uid]);
      res.json({ ok: true });
    } catch (error) {
      return fail(res, error);
    }
  });
  console.log("✅ АК БАРС 2.6 — Общий чат подключён");
}
