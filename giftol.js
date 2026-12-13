"use strict";
const crypto = require("crypto");

module.exports = function registerGiftol({ app, pool }) {
  const BASE = "https://giftol.uz/api/v1";
  async function giftol(method, path, body) {
    const key = String(process.env.GIFTOL_API_KEY || "").trim();
    if (!key) { const e = new Error("GiftOl API kaliti sozlanmagan."); e.status = 503; throw e; }
    const response = await fetch(BASE + path, {
      method,
      headers: { Authorization: "Bearer " + key, Accept: "application/json",
        ...(body ? { "Content-Type": "application/json" } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(15000)
    });
    const raw = await response.text();
    let data;
    try { data = raw ? JSON.parse(raw) : {}; } catch { data = { raw: raw.slice(0, 1200) }; }
    if (!response.ok || data.ok === false) {
      const e = new Error(String(data.error || data.message || data.code || ("GiftOl HTTP " + response.status)).slice(0, 350));
      e.status = response.status || 502; e.provider = data; throw e;
    }
    return data;
  }
  function cleanParams(input) {
    const allowed = ["type","username","quantity","months","gift_id","text","slug","service","link","uc","player_id","nick","offer_id"];
    const out = {};
    for (const k of allowed) {
      if (input[k] !== undefined && input[k] !== null && String(input[k]).trim() !== "") out[k] = typeof input[k] === "string" ? input[k].trim().slice(0, 500) : input[k];
    }
    const types = ["stars","premium","gift","nft","smm","pubg","ff"];
    if (!types.includes(String(out.type || ""))) throw Object.assign(new Error("Xizmat turini tanlang."), { status: 400 });
    if (out.username) out.username = String(out.username).replace(/^@+/, "");
    if (out.quantity !== undefined && (!/^\d+$/.test(String(out.quantity)) || Number(out.quantity) < 1 || Number(out.quantity) > 1000000)) throw Object.assign(new Error("Miqdor noto‘g‘ri."), { status: 400 });
    if (out.months !== undefined && ![3,6,12].includes(Number(out.months))) throw Object.assign(new Error("Premium muddati 3, 6 yoki 12 oy bo‘lishi kerak."), { status: 400 });
    return out;
  }
  function priceNumber(data) {
    const keys = ["price","total","amount","cost","sum","uzs","total_price"];
    const walk = (v, depth=0) => {
      if (!v || typeof v !== "object" || depth > 4) return null;
      for (const k of keys) if (v[k] !== undefined && v[k] !== null && Number.isFinite(Number(v[k]))) return Number(v[k]);
      for (const v2 of Object.values(v)) { const n = walk(v2, depth+1); if (n !== null) return n; }
      return null;
    };
    return walk(data);
  }
  app.get("/api/giftol/services", async (req,res) => {
    try { res.json(await giftol("GET","/services")); }
    catch(e) { console.error("GiftOl services:",e.message); res.status(e.status||502).json({error:e.message}); }
  });
  app.get("/api/giftol/nfts", async (req,res) => {
    try { res.json(await giftol("GET","/nfts")); }
    catch(e) { console.error("GiftOl NFTs:",e.message); res.status(e.status||502).json({error:e.message}); }
  });
  app.get("/api/giftol/price", async (req,res) => {
    try {
      const params = cleanParams(req.query);
      const qs = new URLSearchParams(params).toString();
      const data = await giftol("GET","/price?"+qs);
      const amount = priceNumber(data);
      res.json({ ...data, customerPrice: amount });
    } catch(e) { console.error("GiftOl price:",e.message); res.status(e.status||502).json({error:e.message,details:e.provider||null}); }
  });
  app.post("/api/giftol/order", async (req,res) => {
    const userId = Number(req.tgUser.id);
    let params;
    try { params = cleanParams(req.body || {}); }
    catch(e) { return res.status(e.status||400).json({error:e.message}); }
    const clientRef = String(req.body.ref || "").trim();
    const ref = /^[A-Za-z0-9_-]{8,64}$/.test(clientRef) ? clientRef : crypto.randomUUID().replace(/-/g,"");
    const c = await pool.connect();
    let amount = null;
    try {
      const priceQuery = new URLSearchParams(params).toString();
      const priced = await giftol("GET","/price?"+priceQuery);
      amount = priceNumber(priced);
      if (!Number.isSafeInteger(amount) || amount <= 0) return res.status(422).json({error:"GiftOl narx javobidan aniq summa olinmadi. Mablag‘ yechilmadi.",price:priced});
      await c.query("BEGIN");
      const old = await c.query("SELECT id,status,provider_order_id,amount FROM giftol_orders WHERE ref=$1 AND user_id=$2 FOR UPDATE",[ref,userId]);
      if (old.rowCount) { await c.query("ROLLBACK"); return res.json({ok:true,duplicate:true,order:old.rows[0]}); }
      const wallet = await c.query("SELECT balance FROM users WHERE id=$1 FOR UPDATE",[userId]);
      if (!wallet.rowCount || Number(wallet.rows[0].balance) < amount) {
        await c.query("ROLLBACK");
        return res.status(400).json({error:"Hamyonda mablag‘ yetarli emas.",required:amount,balance:Number(wallet.rows[0]?.balance||0)});
      }
      await c.query("UPDATE users SET balance=balance-$1 WHERE id=$2",[amount,userId]);
      const saved = await c.query("INSERT INTO giftol_orders(user_id,ref,service_type,request_data,amount,status) VALUES($1,$2,$3,$4,$5,'processing') RETURNING id",[userId,ref,params.type,params,amount]);
      await c.query("COMMIT");
      try {
        const provider = await giftol("POST","/order",{...params,ref});
        const order = provider.order || provider.data?.order || provider;
        const providerId = order.id ?? order.order_id ?? null;
        const status = String(order.status || "processing");
        await pool.query("UPDATE giftol_orders SET provider_order_id=$1,status=$2,provider_response=$3,updated_at=NOW() WHERE id=$4",
          [providerId===null?null:String(providerId),status,provider,saved.rows[0].id]);
        return res.json({ok:true,ref,amount,provider,status});
      } catch(e) {
        if (e.status && e.status < 500) {
          await pool.query("BEGIN");
          await pool.query("UPDATE users SET balance=balance+$1 WHERE id=$2",[amount,userId]);
          await pool.query("UPDATE giftol_orders SET status='refunded',error_text=$1,updated_at=NOW() WHERE id=$2",[e.message,saved.rows[0].id]);
          await pool.query("COMMIT");
          return res.status(e.status).json({error:"GiftOl buyurtmani qabul qilmadi. Pul hamyonga qaytarildi.",details:e.message,ref});
        }
        await pool.query("UPDATE giftol_orders SET status='unknown',error_text=$1,updated_at=NOW() WHERE id=$2",[e.message,saved.rows[0].id]);
        return res.status(202).json({ok:false,pending:true,ref,message:"GiftOl javobi vaqtida kelmadi. Mablag‘ qayta yechilmaydi; buyurtma holatini tekshiring."});
      }
    } catch(e) {
      await c.query("ROLLBACK").catch(()=>{});
      console.error("GiftOl order error:",e);
      return res.status(e.status||502).json({error:e.message||"GiftOl buyurtmasi bajarilmadi."});
    } finally { c.release(); }
  });
  app.get("/api/giftol/orders", async(req,res) => {
    try {
      const r=await pool.query("SELECT id,ref,service_type,amount,status,provider_order_id,created_at,updated_at FROM giftol_orders WHERE user_id=$1 ORDER BY id DESC LIMIT 50",[Number(req.tgUser.id)]);
      res.json({orders:r.rows});
    } catch(e) { console.error("GiftOl order history:",e); res.status(500).json({error:"Buyurtmalarni yuklab bo‘lmadi."}); }
  });
  app.get("/api/giftol/order/:ref", async(req,res) => {
    const ref=String(req.params.ref||"").slice(0,64);
    try {
      const q=await pool.query("SELECT * FROM giftol_orders WHERE user_id=$1 AND ref=$2",[Number(req.tgUser.id),ref]);
      if(!q.rowCount)return res.status(404).json({error:"Buyurtma topilmadi."});
      const local=q.rows[0];
      if(local.provider_order_id || local.status==="unknown") {
        try {
          const qs=new URLSearchParams({ref}).toString();
          const provider=await giftol("GET","/order?"+qs);
          const order=provider.order||provider.data?.order||provider;
          const status=String(order.status||local.status);
          await pool.query("UPDATE giftol_orders SET status=$1,provider_response=$2,updated_at=NOW() WHERE id=$3",[status,provider,local.id]);
          return res.json({order:{...local,status,provider}});
        } catch(e) { if(local.status!=="unknown") throw e; }
      }
      res.json({order:local});
    } catch(e) { res.status(e.status||502).json({error:e.message||"Holatni tekshirib bo‘lmadi."}); }
  });
  app.get("/api/giftol/balance", async(req,res) => {
    try { res.json(await giftol("GET","/balance")); }
    catch(e) { res.status(e.status||502).json({error:e.message}); }
  });
  app.post("/api/giftol/admin/reconcile", async(req,res) => {
    if(Number(req.tgUser.id)!==Number(process.env.ADMIN_ID))return res.status(403).json({error:"Ruxsat yo‘q."});
    const ref=String(req.body.ref||"").slice(0,64);
    try {
      const provider=await giftol("GET","/order?"+new URLSearchParams({ref}));
      const order=provider.order||provider.data?.order||provider;
      const status=String(order.status||"processing");
      await pool.query("UPDATE giftol_orders SET status=$1,provider_response=$2,updated_at=NOW() WHERE ref=$3",[status,provider,ref]);
      res.json({ok:true,status,provider});
    } catch(e) { res.status(e.status||502).json({error:e.message}); }
  });
  async function init() {
    await pool.query(`CREATE TABLE IF NOT EXISTS giftol_orders(
      id BIGSERIAL PRIMARY KEY,
      user_id BIGINT NOT NULL,
      ref TEXT NOT NULL UNIQUE,
      service_type TEXT NOT NULL,
      request_data JSONB NOT NULL,
      amount BIGINT NOT NULL,
      status TEXT NOT NULL DEFAULT 'processing',
      provider_order_id TEXT,
      provider_response JSONB,
      error_text TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`);
  }
  return { init };
};
