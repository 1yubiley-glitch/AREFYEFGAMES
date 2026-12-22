/* АК БАРС 2.5 — ПРОГНОЗЫ КХЛ
   Общая система лайков */
export function installPredictionsSoon(app, pool) {
  const route = "/api/predictions-soon/likes";
  function getUid(req) {
    const id = req.user?.id;
    if (id === null || id === undefined) return null;
    const uid = String(id);
    return uid.length > 0 ? uid : null;
  }
  async function readState(db, uid) {
    const result = await db.query(`
      SELECT
        COUNT(*)::int AS total,
        COALESCE(BOOL_OR(uid = $1), false) AS liked
      FROM hockey.coming_soon_likes
    `, [uid]);
    return {
      total: result.rows[0].total,
      liked: result.rows[0].liked
    };
  }
  app.get(route, async (req, res) => {
    res.set("Cache-Control", "no-store");
    const uid = getUid(req);
    if (!uid) {
      return res.status(401).json({ error: "Необходимо войти в аккаунт" });
    }
    try {
      const state = await readState(pool, uid);
      return res.json(state);
    } catch (error) {
      console.error("[AB25] Ошибка получения лайков:", error.message);
      return res.status(500).json({ error: "Не удалось загрузить лайки" });
    }
  });
  app.put(route, async (req, res) => {
    res.set("Cache-Control", "no-store");
    const uid = getUid(req);
    if (!uid) {
      return res.status(401).json({ error: "Необходимо войти в аккаунт" });
    }
    if (
      req.get("Sec-Fetch-Site") === "cross-site" ||
      !req.is("application/json")
    ) {
      return res.status(403).json({ error: "Запрос отклонён" });
    }
    if (typeof req.body?.liked !== "boolean") {
      return res.status(400).json({ error: "Некорректный запрос" });
    }
    const liked = req.body.liked;
    let db;
    try {
      db = await pool.connect();
      await db.query("BEGIN");
      if (liked) {
        await db.query(`
          INSERT INTO hockey.coming_soon_likes (uid)
          VALUES ($1) ON CONFLICT (uid) DO NOTHING
        `, [uid]);
      } else {
        await db.query(`
          DELETE FROM hockey.coming_soon_likes WHERE uid = $1
        `, [uid]);
      }
      const state = await readState(db, uid);
      await db.query("COMMIT");
      return res.json(state);
    } catch (error) {
      if (db) await db.query("ROLLBACK").catch(() => {});
      console.error("[AB25] Ошибка изменения лайка:", error.message);
      return res.status(500).json({ error: "Не удалось сохранить лайк" });
    } finally {
      if (db) db.release();
    }
  });
  console.log("✅ АК БАРС 2.5 — система лайков подключена");
}
