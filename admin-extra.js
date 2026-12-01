// Admin qo‘shimchalari: ilovaga kirganlarni kuzatish, statistika, xabar yuborish.
module.exports = function ({ app, pool, bot, ADMIN_ID, APP_URL }) {
  const isOwner = req => Number(req.tgUser && req.tgUser.id) === ADMIN_ID;\n  const isAdmin = async req => { if (!req.tgUser) return false; const r = await pool.query("SELECT 1 FROM admin_users WHERE user_id=$1", [Number(req.tgUser.id)]); return r.rowCount > 0; };

  // Adminlar ro‘yxati va boshqaruvi. Faqat asosiy egasi admin qo‘sha/o‘chira oladi.\n  app.get("/api/admin/admins", async (req,res) => {\n    if (!isOwner(req)) return res.status(403).json({error:"Faqat asosiy admin boshqaradi."});\n    const r = await pool.query("SELECT user_id, added_at FROM admin_users ORDER BY added_at ASC");\n    res.json({admins:r.rows, ownerId:ADMIN_ID});\n  });\n  app.post("/api/admin/admins", async (req,res) => {\n    if (!isOwner(req)) return res.status(403).json({error:"Faqat asosiy admin admin qo‘sha oladi."});\n    const id=String(req.body.userId||"").trim();\n    if (!/^\\d{5,20}$/.test(id) || Number(id)===ADMIN_ID) return res.status(400).json({error:"Telegram ID noto‘g‘ri yoki bu asosiy admin."});\n    try { const r=await pool.query("INSERT INTO admin_users(user_id) VALUES($1) ON CONFLICT(user_id) DO NOTHING RETURNING user_id",[id]); res.json({ok:true,added:r.rowCount>0,message:r.rowCount?"Admin qo‘shildi.":"Bu ID allaqachon admin."}); } catch(e) { res.status(500).json({error:"Admin qo‘shilmadi."}); }\n  });\n  app.delete("/api/admin/admins/:id", async (req,res) => {\n    if (!isOwner(req)) return res.status(403).json({error:"Faqat asosiy admin adminni o‘chira oladi."});\n    const id=String(req.params.id||""); if(!/^\\d{5,20}$/.test(id)||Number(id)===ADMIN_ID) return res.status(400).json({error:"Asosiy adminni o‘chirib bo‘lmaydi."});\n    const r=await pool.query("DELETE FROM admin_users WHERE user_id=$1 RETURNING user_id",[id]); res.json({ok:true,message:r.rowCount?"Admin o‘chirildi.":"Admin topilmadi."});\n  });\n\n  // Foydalanuvchi mini ilovaga (API orqali) birinchi marta kirganda belgilab qo‘yamiz.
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
    if (!(await isAdmin(req))) return res.status(403).json({ error: "Ruxsat yo‘q." });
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
    if (!(await isAdmin(req))) return res.status(403).json({ error: "Ruxsat yo‘q." });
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
      await pool.query("CREATE TABLE IF NOT EXISTS admin_users(user_id BIGINT PRIMARY KEY, added_at TIMESTAMPTZ NOT NULL DEFAULT NOW())");\n      await pool.query("INSERT INTO admin_users(user_id) VALUES($1) ON CONFLICT DO NOTHING",[ADMIN_ID]);\n      await pool.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS app_opened_at TIMESTAMPTZ");
      // Avval ilovadan foydalangan (test yechgan, pul yechgan, taklif qilgan) odamlarni "kirgan" deb belgilaymiz.
      await pool.query(
        "UPDATE users SET app_opened_at=created_at WHERE app_opened_at IS NULL AND (id IN (SELECT user_id FROM test_results) OR id IN (SELECT user_id FROM withdrawals) OR id IN (SELECT inviter_id FROM referrals))"
      );
    }
  };
};
