// Admin qo‘shimchalari: ilovaga kirganlarni kuzatish, statistika, xabar yuborish va adminlar.
module.exports = function ({ app, pool, bot, ADMIN_ID, APP_URL }) {
  const ownerId = Number(ADMIN_ID);
  const isOwner = req => Number(req.tgUser && req.tgUser.id) === ownerId;

  const isAdmin = async req => {
    if (!req.tgUser) return false;
    if (Number(req.tgUser.id) === ownerId) return true;
    const result = await pool.query(
      "SELECT 1 FROM admin_users WHERE user_id=$1",
      [Number(req.tgUser.id)]
    );
    return result.rowCount > 0;
  };

  // Adminlar ro‘yxati va boshqaruvi faqat asosiy egasiga ochiq.
  app.get("/api/admin/admins", async (req, res) => {
    if (!isOwner(req)) return res.status(403).json({ error: "Faqat asosiy admin boshqaradi." });
    try {
      const result = await pool.query("SELECT user_id, added_at FROM admin_users ORDER BY added_at ASC");
      res.json({ admins: result.rows, ownerId });
    } catch (error) {
      console.error("Admin list error", error);
      res.status(500).json({ error: "Adminlar ro‘yxatini olib bo‘lmadi." });
    }
  });

  app.post("/api/admin/admins", async (req, res) => {
    if (!isOwner(req)) return res.status(403).json({ error: "Faqat asosiy admin admin qo‘sha oladi." });
    const id = String(req.body.userId || "").trim();
    if (!/^\d{5,20}$/.test(id) || Number(id) === ownerId) {
      return res.status(400).json({ error: "Telegram ID noto‘g‘ri yoki bu asosiy admin." });
    }
    try {
      const result = await pool.query(
        "INSERT INTO admin_users(user_id) VALUES($1) ON CONFLICT(user_id) DO NOTHING RETURNING user_id",
        [id]
      );
      res.json({
        ok: true,
        added: result.rowCount > 0,
        message: result.rowCount ? "Admin qo‘shildi." : "Bu ID allaqachon admin."
      });
    } catch (error) {
      console.error("Add admin error", error);
      res.status(500).json({ error: "Admin qo‘shilmadi." });
    }
  });

  app.delete("/api/admin/admins/:id", async (req, res) => {
    if (!isOwner(req)) return res.status(403).json({ error: "Faqat asosiy admin adminni o‘chira oladi." });
    const id = String(req.params.id || "");
    if (!/^\d{5,20}$/.test(id) || Number(id) === ownerId) {
      return res.status(400).json({ error: "Asosiy adminni o‘chirib bo‘lmaydi." });
    }
    try {
      const result = await pool.query("DELETE FROM admin_users WHERE user_id=$1 RETURNING user_id", [id]);
      res.json({ ok: true, message: result.rowCount ? "Admin o‘chirildi." : "Admin topilmadi." });
    } catch (error) {
      console.error("Delete admin error", error);
      res.status(500).json({ error: "Adminni o‘chirib bo‘lmadi." });
    }
  });

  // Mini ilovaga birinchi marta kirgan foydalanuvchini belgilash.
  app.use("/api", (req, res, next) => {
    if (req.tgUser) {
      pool.query(
        "UPDATE users SET app_opened_at=NOW() WHERE id=$1 AND app_opened_at IS NULL",
        [Number(req.tgUser.id)]
      ).catch(() => {});
    }
    next();
  });

  app.get("/api/admin/app-status", async (req, res) => {
    if (!(await isAdmin(req))) return res.status(403).json({ error: "Ruxsat yo‘q." });
    try {
      const result = await pool.query("SELECT id,(app_opened_at IS NOT NULL) AS opened FROM users");
      const openedIds = result.rows.filter(row => row.opened).map(row => String(row.id));
      res.json({
        started: result.rowCount,
        opened: openedIds.length,
        notOpened: result.rowCount - openedIds.length,
        openedIds
      });
    } catch (error) {
      console.error("App status error", error);
      res.status(500).json({ error: "Statistikani olib bo‘lmadi." });
    }
  });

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
    } catch (error) {
      res.status(400).json({ error: "Xabar yuborilmadi. Mijoz botni bloklagan bo‘lishi mumkin." });
    }
  });


  // Giftol API proxy: secret key remains on the server.
  async function giftolRequest(method,path,body){
    const key=String(process.env.GIFTOL_API_KEY||"").trim();
    if(!key)throw new Error("GIFTOL_API_KEY Render Environment’da sozlanmagan.");
    const response=await fetch("https://giftol.uz/api/v1"+path,{method,headers:{Authorization:"Bearer "+key,Accept:"application/json",...(body?{"Content-Type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{})});
    const raw=await response.text();let data;try{data=raw?JSON.parse(raw):{};}catch{data={raw:raw.slice(0,1000)};}
    if(!response.ok||data.ok===false){const e=new Error(String(data.error||data.message||data.code||("Giftol HTTP "+response.status)).slice(0,400));e.status=response.status;e.data=data;throw e;}return data;
  }
  app.get("/api/admin/giftol/balance",async(req,res)=>{if(!(await isAdmin(req)))return res.status(403).json({error:"Ruxsat yo‘q."});try{res.json(await giftolRequest("GET","/balance"));}catch(e){console.error("Giftol balance:",e.message);res.status(e.status||502).json({error:e.message});}});
  app.get("/api/admin/giftol/services",async(req,res)=>{if(!(await isAdmin(req)))return res.status(403).json({error:"Ruxsat yo‘q."});try{res.json(await giftolRequest("GET","/services"));}catch(e){console.error("Giftol services:",e.message);res.status(e.status||502).json({error:e.message});}});
  app.get("/api/admin/giftol/price",async(req,res)=>{if(!(await isAdmin(req)))return res.status(403).json({error:"Ruxsat yo‘q."});const type=String(req.query.type||"").trim().slice(0,40),quantity=String(req.query.quantity||"").trim();if(!type||!/^\d+$/.test(quantity))return res.status(400).json({error:"Xizmat turi va miqdorni kiriting."});try{res.json(await giftolRequest("GET","/price?type="+encodeURIComponent(type)+"&quantity="+encodeURIComponent(quantity)));}catch(e){console.error("Giftol price:",e.message);res.status(e.status||502).json({error:e.message,details:e.data||null});}});
  app.post("/api/admin/giftol/order",async(req,res)=>{if(!(await isAdmin(req)))return res.status(403).json({error:"Ruxsat yo‘q."});const type=String(req.body.type||"").trim().slice(0,40),username=String(req.body.username||"").trim().replace(/^@+/,"").slice(0,100),quantity=Number(req.body.quantity);if(!/^[a-zA-Z0-9_-]{2,40}$/.test(type)||!/^[a-zA-Z0-9_.]{3,100}$/.test(username)||!Number.isSafeInteger(quantity)||quantity<1||quantity>1000000)return res.status(400).json({error:"Xizmat turi, username yoki miqdor noto‘g‘ri."});try{res.json(await giftolRequest("POST","/order",{type,username,quantity}));}catch(e){console.error("Giftol order:",e.message);res.status(e.status||502).json({error:e.message,details:e.data||null});}});
  app.get("/api/admin/giftol/order",async(req,res)=>{if(!(await isAdmin(req)))return res.status(403).json({error:"Ruxsat yo‘q."});const id=String(req.query.id||"").trim().slice(0,100);if(!id)return res.status(400).json({error:"Buyurtma ID kiriting."});try{res.json(await giftolRequest("GET","/order?id="+encodeURIComponent(id)));}catch(e){console.error("Giftol order status:",e.message);res.status(e.status||502).json({error:e.message,details:e.data||null});}});
  app.get("/api/admin/giftol/orders",async(req,res)=>{if(!(await isAdmin(req)))return res.status(403).json({error:"Ruxsat yo‘q."});try{res.json(await giftolRequest("GET","/orders"));}catch(e){console.error("Giftol orders:",e.message);res.status(e.status||502).json({error:e.message,details:e.data||null});}});

  return {
    isAdmin,
    async init() {
      await pool.query(
        "CREATE TABLE IF NOT EXISTS admin_users(user_id BIGINT PRIMARY KEY, added_at TIMESTAMPTZ NOT NULL DEFAULT NOW())"
      );
      await pool.query(
        "INSERT INTO admin_users(user_id) VALUES($1) ON CONFLICT(user_id) DO NOTHING",
        [ownerId]
      );
      await pool.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS app_opened_at TIMESTAMPTZ");
      await pool.query(
        "UPDATE users SET app_opened_at=created_at WHERE app_opened_at IS NULL AND (id IN (SELECT user_id FROM test_results) OR id IN (SELECT user_id FROM withdrawals) OR id IN (SELECT inviter_id FROM referrals))"
      );
    }
  };
};
