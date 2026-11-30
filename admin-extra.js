// Admin qo‘shimchalari: ilovaga kirganlarni kuzatish, statistika, xabar yuborish.
module.exports = function ({ app, pool, bot, ADMIN_ID, APP_URL }) {
  const isAdmin = req => Number(req.tgUser && req.tgUser.id) === ADMIN_ID;

  // Foydalanuvchi mini ilovaga (API orqali) birinchi marta kirganda belgilab qo‘yamiz.
  app.use("/api", (req, res, next) => {
    if (req.tgUser) {
      pool
        .query("UPDATE users SET app_opened_at=NOW() WHERE id=$1 AND app_opened_at IS NULL", [Number(req.tgUser.id)])
        .catch(() => {});
    }
    next();
  });

  // Statistika: nechta odam start bergan, nechtasi ilovaga kirgan / kirmagan.
  app.get("/api/admin/app-status", async (req, res) => {
    if (!isAdmin(req)) return res.status(403).json({ error: "Ruxsat yo‘q." });
    try {
      const r = await pool.query("SELECT id,(app_opened_at IS NOT NULL) AS opened FROM users");
      const openedIds = r.rows.filter(x => x.opened).map(x => String(x.id));
      res.json({
        started: r.rowCount,
        opened: openedIds.length,
        notOpened: r.rowCount - openedIds.length,
        openedIds
      });
    } catch (e) {
      console.error("App status error", e);
      res.status(500).json({ error: "Statistikani olib bo‘lmadi." });
    }
  });

  // Bitta mijozga xabar yuborish (ixtiyoriy "Ilovani ochish" tugmasi bilan).
  app.post("/api/admin/send", async (req, res) => {
    if (!isAdmin(req)) return res.status(403).json({ error: "Ruxsat yo‘q." });
    const uid = String(req.body.userId || "").trim();
    const message = String(req.body.message || "").trim();
    if (!/^\d+$/.test(uid) || !message || message.length > 3500) {
      return res.status(400).json({ error: "Mijozni tanlang va xabar matnini yozing." });
    }
    const extra = req.body.button === true
      ? { reply_markup: { inline_keyboard: [[{ text: "🚀 Ilovani ochish", web_app: { url: APP_URL } }]] } }
      : {};
    try {
      await bot.telegram.sendMessage(uid, message, extra);
      res.json({ ok: true, message: "Xabar yuborildi." });
    } catch (e) {
      res.status(400).json({ error: "Xabar yuborilmadi. Mijoz botni bloklagan bo‘lishi mumkin." });
    }
  });

  return {
    async init() {
      await pool.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS app_opened_at TIMESTAMPTZ");
      // Avval ilovadan foydalangan (test yechgan, pul yechgan, taklif qilgan) odamlarni "kirgan" deb belgilaymiz.
      await pool.query(
        "UPDATE users SET app_opened_at=created_at WHERE app_opened_at IS NULL AND (id IN (SELECT user_id FROM test_results) OR id IN (SELECT user_id FROM withdrawals) OR id IN (SELECT inviter_id FROM referrals))"
      );
    }
  };
};
