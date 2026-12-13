require("dotenv").config();
const express = require("express");
const { Pool } = require("pg");
const { Telegraf, Markup, Input } = require("telegraf");
const crypto = require("crypto");
const multer = require("multer");
const pdfParse = require("pdf-parse");
const mammoth = require("mammoth");
const upload = multer({storage:multer.memoryStorage(),limits:{fileSize:15*1024*1024}});
const required = ["BOT_TOKEN", "ADMIN_ID", "DATABASE_URL", "APP_URL"];
for (const key of required) if (!process.env[key]) { console.error(`Missing environment variable: ${key}`); process.exit(1); }
const app = express(); app.use(express.json({limit:"100kb"})); app.use(express.static("public"));
const pool = new Pool({connectionString:process.env.DATABASE_URL,ssl:process.env.DATABASE_URL.includes("localhost")?false:{rejectUnauthorized:false}});
const bot = new Telegraf(process.env.BOT_TOKEN), ADMIN_ID=Number(process.env.ADMIN_ID);
const REWARD=Number(process.env.REWARD_SOM||30000), MIN_WITHDRAWAL=Number(process.env.MIN_WITHDRAWAL_SOM||30000), APP_URL=process.env.APP_URL.replace(/\/$/,"");
async function initDb(){
 await pool.query(`CREATE TABLE IF NOT EXISTS users(id BIGINT PRIMARY KEY,username TEXT,first_name TEXT,balance BIGINT NOT NULL DEFAULT 0,referred_by BIGINT,phone TEXT,created_at TIMESTAMPTZ DEFAULT NOW());
 CREATE TABLE IF NOT EXISTS referrals(id BIGSERIAL PRIMARY KEY,inviter_id BIGINT NOT NULL,invited_id BIGINT UNIQUE NOT NULL,reward BIGINT NOT NULL,created_at TIMESTAMPTZ DEFAULT NOW());
 CREATE TABLE IF NOT EXISTS withdrawals(id BIGSERIAL PRIMARY KEY,user_id BIGINT NOT NULL,amount BIGINT NOT NULL,payout_method TEXT NOT NULL,payout_detail TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'pending',created_at TIMESTAMPTZ DEFAULT NOW());
 CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS ai_message_logs(id BIGSERIAL PRIMARY KEY,chat_id BIGINT NOT NULL,chat_type TEXT NOT NULL,username TEXT,first_name TEXT,message TEXT NOT NULL,reply TEXT NOT NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT NOW());
 CREATE INDEX IF NOT EXISTS idx_ai_message_logs_created ON ai_message_logs(created_at DESC);
 CREATE TABLE IF NOT EXISTS required_channels(channel TEXT PRIMARY KEY, added_at TIMESTAMPTZ DEFAULT NOW());
 CREATE TABLE IF NOT EXISTS withdrawal_reminders(user_id BIGINT NOT NULL,reminder_date DATE NOT NULL,sent_count INTEGER NOT NULL DEFAULT 0,last_sent_at TIMESTAMPTZ,PRIMARY KEY(user_id,reminder_date));
 CREATE TABLE IF NOT EXISTS test_results(id BIGSERIAL PRIMARY KEY,user_id BIGINT NOT NULL,score INTEGER NOT NULL,total INTEGER NOT NULL,created_at TIMESTAMPTZ DEFAULT NOW());
 CREATE TABLE IF NOT EXISTS test_reward_claims(id BIGSERIAL PRIMARY KEY,user_id BIGINT NOT NULL,test_key TEXT NOT NULL,difficulty TEXT NOT NULL,reward BIGINT NOT NULL,created_at TIMESTAMPTZ DEFAULT NOW(),UNIQUE(user_id,test_key));
 CREATE TABLE IF NOT EXISTS test_questions(id BIGSERIAL PRIMARY KEY,question TEXT NOT NULL,options JSONB NOT NULL,correct_index INTEGER NOT NULL,source_file TEXT,created_at TIMESTAMPTZ DEFAULT NOW());
 CREATE TABLE IF NOT EXISTS pro_subscriptions(user_id BIGINT PRIMARY KEY,expires_at TIMESTAMPTZ NOT NULL,updated_at TIMESTAMPTZ DEFAULT NOW());
 CREATE TABLE IF NOT EXISTS pro_payments(id BIGSERIAL PRIMARY KEY,user_id BIGINT NOT NULL,charge_id TEXT UNIQUE NOT NULL,stars INTEGER NOT NULL,payload TEXT NOT NULL,created_at TIMESTAMPTZ DEFAULT NOW());
 CREATE TABLE IF NOT EXISTS wheel_daily(user_id BIGINT NOT NULL,spin_date DATE NOT NULL,spins_used INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(user_id,spin_date));
 CREATE TABLE IF NOT EXISTS wheel_history(id BIGSERIAL PRIMARY KEY,user_id BIGINT NOT NULL,spin_date DATE NOT NULL,spin_number INTEGER NOT NULL,prize_type TEXT NOT NULL,prize_amount BIGINT NOT NULL DEFAULT 0,created_at TIMESTAMPTZ DEFAULT NOW(),UNIQUE(user_id,spin_date,spin_number));
 CREATE TABLE IF NOT EXISTS story_bonus_claims(id BIGSERIAL PRIMARY KEY,user_id BIGINT NOT NULL UNIQUE,status TEXT NOT NULL DEFAULT 'pending',created_at TIMESTAMPTZ DEFAULT NOW(),reviewed_at TIMESTAMPTZ);
 CREATE TABLE IF NOT EXISTS daily_bonus_claims(user_id BIGINT NOT NULL,bonus_date DATE NOT NULL,amount BIGINT NOT NULL,created_at TIMESTAMPTZ DEFAULT NOW(),PRIMARY KEY(user_id,bonus_date));\n CREATE TABLE IF NOT EXISTS wallet_broadcasts(id BIGSERIAL PRIMARY KEY,admin_id BIGINT NOT NULL,amount BIGINT NOT NULL,recipient_count INTEGER NOT NULL,created_at TIMESTAMPTZ DEFAULT NOW());`);
 await pool.query(`
 CREATE TABLE IF NOT EXISTS growth_daily(user_id BIGINT NOT NULL,day DATE NOT NULL,streak INTEGER NOT NULL DEFAULT 1,points INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(user_id,day));
 CREATE TABLE IF NOT EXISTS growth_weekly_payouts(week_start DATE PRIMARY KEY,total_amount BIGINT NOT NULL,paid_users INTEGER NOT NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT NOW());
 `); 
 await pool.query("ALTER TABLE withdrawals ADD COLUMN IF NOT EXISTS consent_at TIMESTAMPTZ");
 await pool.query("ALTER TABLE users ADD COLUMN IF NOT EXISTS phone TEXT");
 await pool.query("CREATE INDEX IF NOT EXISTS idx_referrals_inviter ON referrals(inviter_id)");
 await pool.query("CREATE INDEX IF NOT EXISTS idx_withdrawals_user ON withdrawals(user_id)");
 await pool.query("CREATE INDEX IF NOT EXISTS idx_withdrawals_status ON withdrawals(status)");
 await pool.query("INSERT INTO settings(key,value) VALUES('required_channel','') ON CONFLICT DO NOTHING");
 await pool.query("INSERT INTO settings(key,value) VALUES('davlatjon_ai_profile',$1) ON CONFLICT(key) DO NOTHING", ["FOYDALANUVCHI PROFILI — oldingi suhbatlardan yig‘ilgan; ayrim ma’lumotlar eskirgan bo‘lishi mumkin.\nTil va muloqot: O‘zbek tilida, Farg‘ona shevasiga yaqin sodda va samimiy uslubda yozadi. Javoblar qisqa, aniq va amaliy bo‘lsin; avval yechimni ayt, ortiqcha izoh bermagin. Ko‘pincha “qara”, “qiber”, “hop” kabi norasmiy iboralarni ishlatadi. Ruscha va inglizcha tarjimalar ham so‘raydi.\nJoylashuv konteksti: Farg‘ona viloyati, Farg‘ona shahri va Qo‘shtepa tumani bilan bog‘liq. Aniq uy/manzilni bilaman deb da’vo qilma; faqat tasdiqlangan manzilni ber.\nTelefon savdosi va brendlar: Zetmobile/Zetmarket nomlari bilan telefon savdosi va Instagram/Telegram marketingi bilan shug‘ullangan. Asosan iPhone va Samsung telefonlari; maishiy texnika sotadi deb aytma. Zetmarket Instagram sahifasi bir paytlar 9 ming obunachiga yetgan, maqsad 10 ming bo‘lgan — bu eski ko‘rsatkich, hozirgi deb ko‘rsatma.\nMuddatli to‘lov: Mandarin Nasiya va Mandarin Tech nomlari tilga olingan. Oldin Anor, Uzum, Alif, TBC, Fortuna va Wingo hamkorlari, 3–24 oylik muddatlar va 12 viloyatga bepul yetkazish haqida gaplashilgan. Bular tarixiy ma’lumot; amaldagi hamkorlik, narx, limit, muddat va yetkazishni tasdiqlamasdan va’da qilma.\nTelegram va raqamli loyihalar: Referal Hamyon mini-ilovasi/boti — referal takliflar, elektron hamyon, bonuslar, pul yechish so‘rovlari, reyting, aylantirma/bonus va avtomaktab nazariy testlari bilan bog‘liq. Borot MFY boti alohida loyiha. Telegram Business AI javob beruvchisini sozlashni xohlagan.\nBoshqa biznes va media loyihalar: “ENDI FARG‘ONADA” media Instagram sahifasi, Mir Noutbook nomli noutbuk savdosi g‘oyasi va HAQQ mobile ombor/savdo tizimi haqida ishlagan. Bu nomlar hozir ham faol deb taxmin qilma.\nGame club: Qo‘shtepa tomonda kompyuter klub ochish va qonuniylashtirish haqida gaplashgan; avval 8 ta kompyuter, 1 ta PlayStation, taxminan 30 kv.m joy va soatbay xizmatni aytgan. Bu ma’lumotlar eskirgan bo‘lishi mumkin; amaldagi holatni so‘rab aniqlashtir.\nTexnik ko‘nikma va ish uslubi: Node.js, Express, Telegram botlar, PostgreSQL, GitHub va Render deploy bilan ishlaydi. Instagram/Meta reklama, avtomatlashtirish, admin panellar va mini-ilovalar bilan qiziqadi. Kod so‘rasa to‘liq, ishlatishga tayyor nusxa ber; o‘zgarishlarni bosqichma-bosqich, copy-paste qilishga qulay yoz. Deployni tekshirmasdan ishlayapti deb aytma.\nKontent va dizayn: Instagram post/reels, reklama matni, banner, A4 poster, taklifnoma va Telegram kanal/bot dizaynlari so‘raydi. Natija amaliy, sodda va tayyor ishlatishga mos bo‘lsin.\nRejalar: Oldin Janubiy Koreyaga ko‘chish va u yerda biznes aloqalarini kengaytirish niyatini aytgan. Bu eski reja bo‘lishi mumkin; dolzarb deb taxmin qilma.\nXavfsizlik va maxfiylik: Tug‘ilgan sana, uyqu odati, shaxsiy moliyaviy holat, hisob raqamlari, mijozlarning pasport/karta ma’lumotlari, parollar, SMS-kodlar, bot tokenlari va API kalitlarini profilga kiritma yoki suhbatdoshlarga oshkor qilma. Oila a’zolari haqida ma’lumotni ular ruxsat bermagan bo‘lsa ulashma. AI o‘zini Davlatjon deb ko‘rsatmasin; kerak bo‘lsa AI yordamchi ekanini ochiq aytsin.\nJavob berish qoidasi: Narx, aksiya, ombor, limit, manzil, huquqiy talab yoki hisob holati kabi o‘zgaruvchan narsalarni taxmin qilma. Ma’lumot bo‘lmasa “aniqlashtirib beraman” de. Davlatjon nomidan shaxsiy va’da yoki to‘lov majburiyatini olma."]);
}
async function upsertUser(ctx,refId=null){
 const u=ctx.from,id=Number(u.id),c=await pool.connect();
 try{await c.query("BEGIN");const exists=await c.query("SELECT id FROM users WHERE id=$1",[id]);
 await c.query("INSERT INTO users(id,username,first_name) VALUES($1,$2,$3) ON CONFLICT(id) DO UPDATE SET username=EXCLUDED.username,first_name=EXCLUDED.first_name",[id,u.username||null,u.first_name||""]);
 if(!exists.rowCount&&refId&&refId!==id){const inv=await c.query("SELECT id FROM users WHERE id=$1",[refId]);if(inv.rowCount){const ins=await c.query("INSERT INTO referrals(inviter_id,invited_id,reward) VALUES($1,$2,$3) ON CONFLICT(invited_id) DO NOTHING RETURNING id",[refId,id,REWARD]);if(ins.rowCount)await c.query("UPDATE users SET balance=balance+$1 WHERE id=$2",[REWARD,refId]);}}
 await c.query("COMMIT");}catch(e){await c.query("ROLLBACK");throw e;}finally{c.release();}
}
async function getChannel(){const r=await pool.query("SELECT value FROM settings WHERE key='required_channel'");return r.rows[0]?.value||"";}
async function getStartVoice(){const r=await pool.query("SELECT value FROM settings WHERE key='start_voice'");return r.rows[0]?.value||"";}
async function isMember(uid){const channel=await getChannel();if(!channel)return{ok:false,reason:"Kanal hali sozlanmagan."};try{const m=await bot.telegram.getChatMember(channel,uid);return{ok:["creator","administrator","member"].includes(m.status)||(m.status==="restricted"&&m.is_member),reason:"A'zolik tekshirildi."};}catch{return{ok:false,reason:"Kanalni tekshirib bo‘lmadi. Botni kanalga administrator qiling."};}}
bot.start(async ctx=>{const arg=ctx.message.text.split(" ")[1]||"",ref=arg&&/^ref\d+$/.test(arg)?Number(arg.slice(3)):null;await upsertUser(ctx,ref);if(arg==="support"){supportWaiting.add(ctx.from.id);return ctx.reply("🛠 TEXNIK YORDAM\n\nMuammoingizni shu chatga yozing. Xabaringiz adminlarga yuboriladi.");}try{const vid=await getStartVoice();if(vid)await ctx.replyWithVoice(vid);}catch(e){console.error("Start voice error",e.message);}await ctx.reply("🚘 AVTO TESTGA XUSH KELIBSIZ!\n\n📝 1. Test yeching — yo‘l qoidalarini sinang.\n👥 2. Do‘stlaringizni taklif qiling — har bir yangi taklif uchun 30 000 so‘m mukofot oling.\n👛 3. Hamyon — balansingizni kuzating va pul yechish so‘rovi yuboring.\n🔔 4. Yangiliklar — e’lonlarni kuzatib boring.\n\nQuyidagi tugma orqali boshlang:",Markup.inlineKeyboard([[Markup.button.webApp("🚀 Ilovani ochish",APP_URL)]]));});
bot.command("id",ctx=>ctx.reply(`Telegram ID: ${ctx.from.id}`));
bot.on("voice",async(ctx,next)=>{if(ctx.from.id!==ADMIN_ID)return next();try{await pool.query("INSERT INTO settings(key,value) VALUES('start_voice',$1) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value",[ctx.message.voice.file_id]);await ctx.reply("✅ Golos saqlandi. Endi /start bosganda shu golos yuboriladi.");}catch(e){console.error("Save voice error",e);await ctx.reply("Golosni saqlashda xatolik.");}});
const supportWaiting = new Set();
async function hasActivePro(userId){const r=await pool.query("SELECT expires_at>NOW() AS active,expires_at FROM pro_subscriptions WHERE user_id=$1",[Number(userId)]);return r.rows[0]||{active:false,expires_at:null};}
bot.on("pre_checkout_query",async ctx=>{const q=ctx.update.pre_checkout_query;const match=String(q.invoice_payload||"").match(/^avtopro:(\d+):([a-f0-9]{16})$/);const valid=!!match&&Number(match[1])===Number(q.from.id)&&q.currency==="XTR"&&q.total_amount===10;if(!valid)return ctx.answerPreCheckoutQuery(false,"To‘lov ma’lumotlari noto‘g‘ri. PRO bo‘limidan qayta urinib ko‘ring.");return ctx.answerPreCheckoutQuery(true);});
bot.on("successful_payment",async ctx=>{const p=ctx.message.successful_payment;const match=String(p.invoice_payload||"").match(/^avtopro:(\d+):([a-f0-9]{16})$/);if(!match||Number(match[1])!==Number(ctx.from.id)||p.currency!=="XTR"||p.total_amount!==10)return;const c=await pool.connect();try{await c.query("BEGIN");const ins=await c.query("INSERT INTO pro_payments(user_id,charge_id,stars,payload) VALUES($1,$2,$3,$4) ON CONFLICT(charge_id) DO NOTHING RETURNING id",[Number(ctx.from.id),p.telegram_payment_charge_id,p.total_amount,p.invoice_payload]);if(ins.rowCount){await c.query("INSERT INTO pro_subscriptions(user_id,expires_at) VALUES($1,NOW()+INTERVAL '30 days') ON CONFLICT(user_id) DO UPDATE SET expires_at=GREATEST(pro_subscriptions.expires_at,NOW())+INTERVAL '30 days',updated_at=NOW()",[Number(ctx.from.id)]);}await c.query("COMMIT");await ctx.reply("🎉 PRO faollashtirildi! 30 kun davomida PRO testlardan foydalanishingiz mumkin.");}catch(e){await c.query("ROLLBACK");console.error("PRO payment fulfilment error",e);}finally{c.release();}});
bot.command("support",async ctx=>{supportWaiting.add(ctx.from.id);await ctx.reply("🛠 Texnik yordam\n\nMuammoingizni shu chatga yozing. Xabaringiz adminlarga yuboriladi.");});
bot.on("text",async(ctx,next)=>{if(!supportWaiting.has(ctx.from.id)||ctx.message.text.startsWith("/"))return next();supportWaiting.delete(ctx.from.id);const u=ctx.from;try{await bot.telegram.sendMessage(ADMIN_ID,`🛠 TEXNIK YORDAM\nFoydalanuvchi: ${u.first_name||""} ${u.username?"@"+u.username:""}\nID: ${u.id}\n\n${ctx.message.text}`);await ctx.reply("✅ Xabaringiz texnik yordamga yuborildi. Javobni shu bot orqali olasiz.");}catch(e){console.error("Support forward error",e);await ctx.reply("Xabar yuborilmadi. Keyinroq urinib ko‘ring.");}});
bot.command("admin",async ctx=>{if(ctx.from.id!==ADMIN_ID)return ctx.reply("Ruxsat yo‘q.");await ctx.reply("🔐 Admin panel",Markup.inlineKeyboard([[Markup.button.webApp("📊 Admin panelni ochish",`${APP_URL}/admin.html`)]]));});
bot.command("ai_logs",async ctx=>{if(ctx.from.id!==ADMIN_ID)return ctx.reply("Ruxsat yo‘q.");try{const q=await pool.query("SELECT chat_type,first_name,username,message,reply,created_at FROM ai_message_logs ORDER BY created_at DESC LIMIT 10");if(!q.rowCount)return ctx.reply("AI suhbatlari hali yo‘q.");for(const x of q.rows){const who=[x.first_name,x.username?"@"+x.username:""].filter(Boolean).join(" ");await ctx.reply("🧠 AI SUHBATI\\n"+who+" | "+x.chat_type+"\\nSavol: "+x.message.slice(0,700)+"\\nJavob: "+x.reply.slice(0,700)+"\\n"+new Date(x.created_at).toLocaleString("uz-UZ"));}}catch(e){console.error("AI logs command error",e);await ctx.reply("AI tarixini olib bo‘lmadi.");}});
bot.command("pending",async ctx=>{if(ctx.from.id!==ADMIN_ID)return;const r=await pool.query("SELECT * FROM withdrawals WHERE status='pending' ORDER BY id LIMIT 20");if(!r.rowCount)return ctx.reply("Kutilayotgan so‘rov yo‘q.");for(const w of r.rows)await ctx.reply(`#${w.id} | user ${w.user_id} | ${w.amount} so‘m\n${w.payout_method}: ${w.payout_detail}`,Markup.inlineKeyboard([[Markup.button.callback("Tasdiqlash",`wd_ok_${w.id}`),Markup.button.callback("Rad etish",`wd_no_${w.id}`)]]));});
bot.action(/^wd_(ok|no)_(\d+)$/,async ctx=>{if(ctx.from.id!==ADMIN_ID)return ctx.answerCbQuery("Ruxsat yo‘q.");const id=Number(ctx.match[2]),ok=ctx.match[1]==="ok",c=await pool.connect();try{await c.query("BEGIN");const q=await c.query("SELECT * FROM withdrawals WHERE id=$1 FOR UPDATE",[id]);if(!q.rowCount||q.rows[0].status!=="pending"){await c.query("ROLLBACK");return ctx.answerCbQuery("Avval ko‘rib chiqilgan.");}const w=q.rows[0];if(ok)await c.query("UPDATE withdrawals SET status='paid' WHERE id=$1",[id]);else{await c.query("UPDATE withdrawals SET status='rejected' WHERE id=$1",[id]);await c.query("UPDATE users SET balance=balance+$1 WHERE id=$2",[w.amount,w.user_id]);}await c.query("COMMIT");await ctx.editMessageText(`So‘rov #${id}: ${ok?"to‘landi deb belgilandi":"rad etildi, balans qaytarildi"}.`);try{await bot.telegram.sendMessage(w.user_id,ok?"Pul so‘rovingiz to‘landi deb belgilandi.":"So‘rov rad etildi. Mablag‘ hamyoningizga qaytarildi.");}catch{}await ctx.answerCbQuery("Bajarildi");}catch(e){await c.query("ROLLBACK");await ctx.answerCbQuery("Xatolik");}finally{c.release();}});
bot.action(/^story_(ok|no)_(\d+)$/,async ctx=>{
 if(ctx.from.id!==ADMIN_ID)return ctx.answerCbQuery("Faqat asosiy admin tasdiqlay oladi.");
 const claimId=Number(ctx.match[2]),approve=ctx.match[1]==="ok",c=await pool.connect();let userId=null,done=false;
 try{
  await c.query("BEGIN");
  const q=await c.query("SELECT id,user_id,status FROM story_bonus_claims WHERE id=$1 FOR UPDATE",[claimId]);
  if(!q.rowCount||q.rows[0].status!=="pending"){await c.query("ROLLBACK");return ctx.answerCbQuery("Bu ariza avval ko‘rib chiqilgan.");}
  userId=Number(q.rows[0].user_id);
  if(approve){await c.query("UPDATE users SET balance=balance+100000 WHERE id=$1",[userId]);await c.query("UPDATE story_bonus_claims SET status='approved',reviewed_at=NOW() WHERE id=$1",[claimId]);}
  else await c.query("UPDATE story_bonus_claims SET status='rejected',reviewed_at=NOW() WHERE id=$1",[claimId]);
  await c.query("COMMIT");done=true;
  await ctx.editMessageCaption((ctx.callbackQuery.message.caption||"Instagram Story arizasi")+(approve?"\n\n✅ TASDIQLANDI — 100 000 so‘m hamyonga qo‘shildi.":"\n\n❌ RAD ETILDI."),{reply_markup:{inline_keyboard:[]}});
  try{await bot.telegram.sendMessage(userId,approve?"🎉 Instagram Story tasdiqlandi! 100 000 so‘m hamyoningizga qo‘shildi.":"❌ Instagram Story arizangiz rad etildi. To‘g‘ri skrinshot bilan qayta yuborishingiz mumkin.");}catch{}
  await ctx.answerCbQuery(approve?"100 000 so‘m qo‘shildi":"Ariza rad etildi");
 }catch(e){if(!done)await c.query("ROLLBACK").catch(()=>{});console.error("Story bonus review error",e);await ctx.answerCbQuery("Xatolik yuz berdi.");}
 finally{c.release();}
});

const webhookSecret = crypto.createHash("sha256").update(process.env.BOT_TOKEN).digest("hex");
const webhookPath = `/telegram/${webhookSecret}`;
let dbReady = false;
app.use(bot.webhookCallback(webhookPath, { secretToken: webhookSecret }));
app.get("/health",(_,res)=>res.status(dbReady?200:503).json({ok:dbReady}));
setInterval(async()=>{try{const q=await pool.query(`SELECT u.id,u.balance FROM users u LEFT JOIN referrals r ON r.inviter_id=u.id WHERE u.balance >= $1 GROUP BY u.id,u.balance HAVING COUNT(r.id)>=5 AND NOT EXISTS(SELECT 1 FROM withdrawals w WHERE w.user_id=u.id AND w.status='pending') LIMIT 100`,[MIN_WITHDRAWAL]);for(const u of q.rows){const d=await pool.query("INSERT INTO withdrawal_reminders(user_id,reminder_date,sent_count,last_sent_at) VALUES($1,(NOW() AT TIME ZONE 'Asia/Tashkent')::date,0,NULL) ON CONFLICT(user_id,reminder_date) DO UPDATE SET user_id=EXCLUDED.user_id RETURNING sent_count,last_sent_at",[u.id]);const x=d.rows[0];if(Number(x.sent_count)>=3||(x.last_sent_at&&Date.now()-new Date(x.last_sent_at).getTime()<600000))continue;try{await bot.telegram.sendMessage(Number(u.id),`💰 Hamyoningizda ${Number(u.balance).toLocaleString("uz-UZ")} so‘m bor. Pulni yechib olish uchun ilovadagi Hamyon bo‘limiga kiring.`,Markup.inlineKeyboard([[Markup.button.webApp("👛 Hamyonni ochish",APP_URL)]]));await pool.query("UPDATE withdrawal_reminders SET sent_count=sent_count+1,last_sent_at=NOW() WHERE user_id=$1 AND reminder_date=(NOW() AT TIME ZONE 'Asia/Tashkent')::date",[u.id]);}catch(e){console.error("Withdrawal reminder failed",u.id,e.message);}}}catch(e){console.error("Withdrawal reminder scheduler error",e);}},600000).unref();
const hits=new Map();
function rateLimit(max,windowMs){return(req,res,next)=>{const k=(req.tgUser?.id||req.ip)+":"+req.path,now=Date.now(),a=(hits.get(k)||[]).filter(t=>now-t<windowMs);if(a.length>=max)return res.status(429).json({error:"Juda ko‘p so‘rov. Birozdan keyin urinib ko‘ring."});a.push(now);hits.set(k,a);next();};}
setInterval(()=>{const now=Date.now();for(const[k,a]of hits){if(!a.some(t=>now-t<600000))hits.delete(k);}},300000).unref();
function luhn(n){let sum=0,alt=false;for(let i=n.length-1;i>=0;i--){let d=Number(n[i]);if(alt){d*=2;if(d>9)d-=9;}sum+=d;alt=!alt;}return sum%10===0;}
const maskedWallet=id=>"8600 **** **** "+String(id).slice(-4).padStart(4,"0");
async function auth(req,res,next){try{const raw=req.headers["x-telegram-init-data"];if(!raw)return res.status(401).json({error:"Telegram orqali oching."});const user=require("./telegram-auth").validate(raw,process.env.BOT_TOKEN);if(!user)return res.status(401).json({error:"Telegram sessiyasi yaroqsiz."});req.tgUser=user;await upsertUser({from:user});next();}catch(e){console.error("API auth error",e);return res.status(401).json({error:"Avtorizatsiya xatosi."});}}
app.get("/referral-poster.jpg",async(req,res)=>{try{const sharp=(await import("sharp")).default;const fs=require("fs");const svg=fs.readFileSync(require("path").join(__dirname,"public","referral-poster.svg"));const photo=await sharp(svg).jpeg({quality:90}).toBuffer();res.set("Content-Type","image/jpeg");res.set("Cache-Control","public, max-age=3600");res.send(photo);}catch(e){console.error("Public referral image error",e);res.sendStatus(500);}});
app.use("/api",auth);
// Majburiy obuna: Mini App API'laridan foydalanishdan oldin barcha kanallar tekshiriladi.
app.use("/api",async(req,res,next)=>{try{if(Number(req.tgUser?.id)===ADMIN_ID)return next();const admins=await pool.query("SELECT 1 FROM admin_users WHERE user_id=$1",[Number(req.tgUser?.id)]);if(admins.rowCount)return next();const q=await pool.query("SELECT channel FROM required_channels ORDER BY added_at");const missing=[];for(const row of q.rows){try{const m=await bot.telegram.getChatMember(row.channel,Number(req.tgUser.id));if(!["creator","administrator","member"].includes(m.status)&&!(m.status==="restricted"&&m.is_member))missing.push(row.channel);}catch{missing.push(row.channel);}}if(missing.length)return res.status(403).json({error:"Ilovani ochish uchun barcha kanallarga obuna bo‘ling.",requiredChannels:missing});next();}catch(e){console.error("Required channel check error",e);res.status(503).json({error:"Obunani tekshirish vaqtincha ishlamayapti."});}});
app.use("/api",rateLimit(120,60000));
app.use("/api/withdraw",rateLimit(5,600000));
app.use("/api/referral/prepare-share",rateLimit(10,60000));
app.use("/api/referral/send-poster",rateLimit(5,60000));
const adminExtra=require("./admin-extra")({app,pool,bot,ADMIN_ID,APP_URL});
// GiftOl mijozlar API integratsiyasi
const giftolIntegration=require("./giftol")({app,pool});


app.get("/api/wheel/status",async(req,res)=>{try{const r=await pool.query("SELECT spins_used FROM wheel_daily WHERE user_id=$1 AND spin_date=(NOW() AT TIME ZONE 'Asia/Tashkent')::date",[Number(req.tgUser.id)]);const used=Number(r.rows[0]?.spins_used||0);res.json({used,remaining:Math.max(0,3-used),dailyLimit:3});}catch(e){console.error("Wheel status error",e);res.status(500).json({error:"Baraban holatini yuklab bo‘lmadi."});}});
app.post("/api/wheel/spin",async(req,res)=>{const userId=Number(req.tgUser.id),c=await pool.connect();try{await c.query("BEGIN");await c.query("INSERT INTO wheel_daily(user_id,spin_date,spins_used) VALUES($1,(NOW() AT TIME ZONE 'Asia/Tashkent')::date,0) ON CONFLICT(user_id,spin_date) DO NOTHING",[userId]);const d=await c.query("SELECT spins_used FROM wheel_daily WHERE user_id=$1 AND spin_date=(NOW() AT TIME ZONE 'Asia/Tashkent')::date FOR UPDATE",[userId]);const used=Number(d.rows[0].spins_used||0);if(used>=3){await c.query("ROLLBACK");return res.status(429).json({error:"Bugungi 3 ta urinish tugadi.",remaining:0});}const spinNumber=used+1;let type="zero",amount=0,prize="0 so‘m";if(spinNumber===3){const n=crypto.randomInt(100);amount=n<40?5000:n<70?10000:n<88?20000:n<97?50000:100000;type="cash";prize=amount.toLocaleString("uz-UZ")+" so‘m";await c.query("UPDATE users SET balance=balance+$1 WHERE id=$2",[amount,userId]);}else if(crypto.randomInt(100)<15){type="pro";prize="30 kunlik bepul PRO";await c.query("INSERT INTO pro_subscriptions(user_id,expires_at) VALUES($1,NOW()+INTERVAL '30 days') ON CONFLICT(user_id) DO UPDATE SET expires_at=GREATEST(pro_subscriptions.expires_at,NOW())+INTERVAL '30 days',updated_at=NOW()",[userId]);}await c.query("UPDATE wheel_daily SET spins_used=$1 WHERE user_id=$2 AND spin_date=(NOW() AT TIME ZONE 'Asia/Tashkent')::date",[spinNumber,userId]);await c.query("INSERT INTO wheel_history(user_id,spin_date,spin_number,prize_type,prize_amount) VALUES($1,(NOW() AT TIME ZONE 'Asia/Tashkent')::date,$2,$3,$4)",[userId,spinNumber,type,amount]);await c.query("COMMIT");res.json({ok:true,spinNumber,prizeType:type,prize,amount,remaining:3-spinNumber});}catch(e){await c.query("ROLLBACK").catch(()=>{});console.error("Wheel spin error",e);res.status(500).json({error:"Barabanni aylantirishda xatolik."});}finally{c.release();}});

app.get("/api/pro/status",async(req,res)=>{const p=await hasActivePro(req.tgUser.id);res.json({active:!!p.active,expiresAt:p.expires_at||null,price:10,days:30});});
app.post("/api/pro/invoice",async(req,res)=>{try{const userId=Number(req.tgUser.id),payload="avtopro:"+userId+":"+crypto.randomBytes(8).toString("hex");const link=await bot.telegram.callApi("createInvoiceLink",{title:"AVTO MAKTAB PRO",description:"30 kunlik PRO testlar obunasi",payload,currency:"XTR",prices:[{label:"30 kunlik PRO",amount:10}]});res.json({url:link});}catch(e){console.error("PRO invoice error",e);res.status(500).json({error:"To‘lov oynasini yaratib bo‘lmadi. Qayta urinib ko‘ring."});}});
app.get("/api/daily/status",async(req,res)=>{try{const q=await pool.query("SELECT 1 FROM daily_bonus_claims WHERE user_id=$1 AND bonus_date=(NOW() AT TIME ZONE 'Asia/Tashkent')::date",[Number(req.tgUser.id)]);res.json({claimed:q.rowCount>0,amount:5000});}catch(e){console.error("Daily bonus status error",e);res.status(500).json({error:"Kunlik bonus holatini yuklab bo‘lmadi."});}});
app.post("/api/daily/claim",async(req,res)=>{const uid=Number(req.tgUser.id),c=await pool.connect();try{await c.query("BEGIN");const q=await c.query("INSERT INTO daily_bonus_claims(user_id,bonus_date,amount) VALUES($1,(NOW() AT TIME ZONE 'Asia/Tashkent')::date,5000) ON CONFLICT(user_id,bonus_date) DO NOTHING RETURNING amount",[uid]);if(!q.rowCount){await c.query("ROLLBACK");return res.status(409).json({error:"Bugungi bonusni oldingiz.",claimed:true});}await c.query("UPDATE users SET balance=balance+5000 WHERE id=$1",[uid]);await c.query("COMMIT");res.json({ok:true,amount:5000});}catch(e){await c.query("ROLLBACK").catch(()=>{});console.error("Daily bonus claim error",e);res.status(500).json({error:"Bonusni olishda xatolik."});}finally{c.release();}});
app.post("/api/admin/growth/payout",async(req,res)=>{if(!(await adminExtra.isAdmin(req)))return res.status(403).json({error:"Ruxsat yo‘q."});const c=await pool.connect();try{
 await c.query('BEGIN');await c.query("SELECT pg_advisory_xact_lock(5902026)");
 const wk=await c.query("SELECT (date_trunc('week',NOW() AT TIME ZONE 'Asia/Tashkent')::date-7)::date AS ws");
 const week=wk.rows[0].ws;
 const already=await c.query("SELECT 1 FROM growth_weekly_payouts WHERE week_start=$1",[week]);
 if(already.rowCount){await c.query('ROLLBACK');return res.status(409).json({error:'O‘tgan hafta mukofotlari allaqachon tarqatilgan.'});}
 const rank=await c.query(`SELECT inviter_id,COUNT(*)::int referrals FROM referrals WHERE (created_at AT TIME ZONE 'Asia/Tashkent')::date >= $1 AND (created_at AT TIME ZONE 'Asia/Tashkent')::date < $1+7 GROUP BY inviter_id HAVING COUNT(*)>0 ORDER BY referrals DESC,MIN(created_at) ASC LIMIT 10`,[week]);
 const prizes=[180000,120000,80000,60000,40000,30000,25000,20000,15000,20000];let total=0,paid=0;
 for(let i=0;i<rank.rows.length;i++){const amount=prizes[i];await c.query("UPDATE users SET balance=balance+$1 WHERE id=$2",[amount,rank.rows[i].inviter_id]);total+=amount;paid++;}
 await c.query("INSERT INTO growth_weekly_payouts(week_start,total_amount,paid_users) VALUES($1,$2,$3)",[week,total,paid]);
 await c.query('COMMIT');res.json({ok:true,weekStart:week,total,paidUsers:paid,message:"Haftalik mukofotlar hamyonlarga qo‘shildi."});
 }catch(e){await c.query('ROLLBACK').catch(()=>{});console.error('Growth payout error',e);res.status(500).json({error:'Mukofotlarni tarqatishda xatolik.'});}finally{c.release();}});
app.get("/api/growth",async(req,res)=>{try{
 const uid=Number(req.tgUser.id);
 const q=await pool.query(`WITH bounds AS (SELECT date_trunc('week',NOW() AT TIME ZONE 'Asia/Tashkent')::date AS ws),
 ranks AS (SELECT r.inviter_id,COUNT(*)::int referrals FROM referrals r,bounds b WHERE (r.created_at AT TIME ZONE 'Asia/Tashkent')::date>=b.ws AND (r.created_at AT TIME ZONE 'Asia/Tashkent')::date<b.ws+7 GROUP BY r.inviter_id),
 mine AS (SELECT COALESCE(referrals,0)::int referrals FROM ranks WHERE inviter_id=$1),
 streak AS (SELECT streak FROM growth_daily WHERE user_id=$1 ORDER BY day DESC LIMIT 1)
 SELECT u.id,u.first_name,COALESCE(r.referrals,0)::int referrals,
 CASE WHEN COALESCE(r.referrals,0)>=20 THEN 'Diamond' WHEN COALESCE(r.referrals,0)>=10 THEN 'Gold' WHEN COALESCE(r.referrals,0)>=5 THEN 'Silver' WHEN COALESCE(r.referrals,0)>=1 THEN 'Bronze' ELSE 'Boshlovchi' END league
 FROM users u LEFT JOIN ranks r ON r.inviter_id=u.id WHERE COALESCE(r.referrals,0)>0 ORDER BY referrals DESC,u.created_at ASC LIMIT 10`,[uid]);
 const meq=await pool.query(`SELECT COALESCE((SELECT referrals FROM (SELECT inviter_id,COUNT(*)::int referrals FROM referrals WHERE (created_at AT TIME ZONE 'Asia/Tashkent')::date>=date_trunc('week',NOW() AT TIME ZONE 'Asia/Tashkent')::date GROUP BY inviter_id) x WHERE inviter_id=$1),0)::int referrals,
 COALESCE((SELECT streak FROM growth_daily WHERE user_id=$1 ORDER BY day DESC LIMIT 1),0)::int streak,
 COALESCE((SELECT SUM(points) FROM growth_daily WHERE user_id=$1 AND day>=date_trunc('week',NOW() AT TIME ZONE 'Asia/Tashkent')::date),0)::int points,
 EXISTS(SELECT 1 FROM growth_daily WHERE user_id=$1 AND day=(NOW() AT TIME ZONE 'Asia/Tashkent')::date) checkedIn`,[uid]);
 const prizes=[180000,120000,80000,60000,40000,30000,25000,20000,15000,20000];
 res.json({budget:590000,me:meq.rows[0],items:q.rows.map((x,i)=>({rank:i+1,name:x.first_name||'Foydalanuvchi',referrals:x.referrals,league:x.league,prize:prizes[i]})),prizes});
 }catch(e){console.error('Growth dashboard error',e);res.status(500).json({error:'Musobaqa ma’lumotlarini yuklab bo‘lmadi.'});}});
app.post("/api/growth/checkin",async(req,res)=>{const uid=Number(req.tgUser.id),c=await pool.connect();try{
 await c.query('BEGIN');
 const q=await c.query(`SELECT day,streak FROM growth_daily WHERE user_id=$1 ORDER BY day DESC LIMIT 1 FOR UPDATE`,[uid]);
 const today=await c.query("SELECT (NOW() AT TIME ZONE 'Asia/Tashkent')::date AS d");
 const day=today.rows[0].d;
 if(q.rowCount&&String(q.rows[0].day).slice(0,10)===String(day).slice(0,10)){await c.query('ROLLBACK');return res.status(409).json({error:'Bugungi kirish bonusingiz belgilangan.',checkedIn:true});}
 const yesterday=await c.query("SELECT ((NOW() AT TIME ZONE 'Asia/Tashkent')::date-1)::date AS d");
 const streak=q.rowCount&&String(q.rows[0].day).slice(0,10)===String(yesterday.rows[0].d).slice(0,10)?Number(q.rows[0].streak)+1:1;
 const points=streak%7===0?50:10;
 await c.query('INSERT INTO growth_daily(user_id,day,streak,points) VALUES($1,$2,$3,$4) ON CONFLICT(user_id,day) DO NOTHING',[uid,day,streak,points]);
 await c.query('COMMIT');
 res.json({ok:true,streak,points,weeklyBonus:streak%7===0?true:false,message:streak%7===0?'7 kunlik seriya! 50 ball oldingiz.':'Kunlik kirish uchun 10 ball oldingiz.'});
 }catch(e){await c.query('ROLLBACK').catch(()=>{});console.error('Growth checkin error',e);res.status(500).json({error:'Kunlik vazifani bajarib bo‘lmadi.'});}finally{c.release();}});
app.get("/api/leaderboard",async(req,res)=>{try{const q=await pool.query("SELECT u.first_name,COUNT(r.id)::int referrals FROM users u JOIN referrals r ON r.inviter_id=u.id GROUP BY u.id,u.first_name ORDER BY referrals DESC,u.created_at ASC LIMIT 10");res.json({items:q.rows.map((x,i)=>({rank:i+1,name:x.first_name||"Foydalanuvchi",referrals:x.referrals}))});}catch(e){console.error("Leaderboard error",e);res.status(500).json({error:"Reytingni yuklab bo‘lmadi."});}});
app.get("/api/recent-paid",async(req,res)=>{try{const r=await pool.query("SELECT amount,created_at FROM withdrawals WHERE status='paid' AND amount<=3000000 ORDER BY created_at DESC LIMIT 20");res.json({items:r.rows.map(x=>({amount:Number(x.amount),createdAt:x.created_at}))});}catch(e){console.error("Recent paid error",e);res.status(500).json({error:"To‘lovlar tarixini yuklab bo‘lmadi."});}});
app.get("/api/me",async(req,res)=>{const id=Number(req.tgUser.id),[u,r,p]=await Promise.all([pool.query("SELECT balance,first_name FROM users WHERE id=$1",[id]),pool.query("SELECT COUNT(*)::int n FROM referrals WHERE inviter_id=$1",[id]),pool.query("SELECT COALESCE(SUM(amount),0)::bigint n FROM withdrawals WHERE user_id=$1 AND status='pending'",[id])]);const walletNumber=maskedWallet(id);res.json({balance:Number(u.rows[0]?.balance||0),referrals:r.rows[0].n,withdrawEligible:r.rows[0].n>=5,pending:Number(p.rows[0].n),name:u.rows[0]?.first_name||"",walletNumber,botUsername:String(process.env.BOT_USERNAME||"").trim().replace(/^@+/,""),isAdmin:id===ADMIN_ID});});
app.get("/api/referral",(req,res)=>{const username=String(process.env.BOT_USERNAME||"").trim().replace(/^@+/,"");if(!username)return res.status(500).json({error:"BOT_USERNAME sozlanmagan."});res.json({link:`https://t.me/${username}?start=ref${req.tgUser.id}`});});
app.post("/api/referral/prepare-share",async(req,res)=>{try{const username=String(process.env.BOT_USERNAME||"").trim().replace(/^@+/,"");if(!username)return res.status(500).json({error:"BOT_USERNAME sozlanmagan."});const link="https://t.me/"+username+"?start=ref"+req.tgUser.id;const imageUrl=APP_URL+"/referral-poster.jpg";const result=await bot.telegram.callApi("savePreparedInlineMessage",{user_id:Number(req.tgUser.id),result:{type:"photo",id:crypto.randomBytes(8).toString("hex"),photo_url:imageUrl,thumbnail_url:imageUrl,caption:"🚘 AVTO TESTGA QO‘SHILING!\nDo‘stingizni taklif qiling — har bir yangi taklif uchun 30 000 so‘m bonus!\n\n👇 Botga qo‘shiling:\n"+link},allow_user_chats:true,allow_group_chats:true,allow_channel_chats:true});res.json({id:result.id});}catch(e){console.error("Prepare referral share error",e);res.status(500).json({error:"Telegram ulashish oynasini tayyorlab bo‘lmadi: "+(e.description||e.message||"xatolik")});}});
app.get("/api/referral/poster",async(req,res)=>{try{const sharp=(await import("sharp")).default;const base=APP_URL;const imageResponse=await fetch(`${base}/referral-poster.svg`);if(!imageResponse.ok)throw new Error("Poster fayli topilmadi");const svg=Buffer.from(await imageResponse.arrayBuffer());const photo=await sharp(svg).jpeg({quality:90}).toBuffer();res.set("Content-Type","image/jpeg");res.set("Cache-Control","public, max-age=3600");res.send(photo);}catch(e){console.error("Referral poster error",e);res.status(500).json({error:"Reklama rasmi yuklanmadi."});}});
app.post("/api/referral/send-poster",async(req,res)=>{try{const sharp=(await import("sharp")).default;const username=String(process.env.BOT_USERNAME||"").trim().replace(/^@+/,"");if(!username)return res.status(500).json({error:"BOT_USERNAME sozlanmagan."});const link=`https://t.me/${username}?start=ref${req.tgUser.id}`;const base=String(APP_URL||"").replace(/\/+$/,"");const imageResponse=await fetch(`${base}/referral-poster.svg`);if(!imageResponse.ok)throw new Error(`Poster yuklanmadi: HTTP ${imageResponse.status}`);const svg=Buffer.from(await imageResponse.arrayBuffer());const photo=await sharp(svg).jpeg({quality:88}).toBuffer();await bot.telegram.sendPhoto(Number(req.tgUser.id),{source:photo,filename:"avto-test-reklama.jpg"},{caption:`🚘 AVTO TEST\n\nDo‘stlaringizni taklif qiling va har bir yangi taklif uchun 30 000 so‘m bonus oling!\n\n👇 Botga qo‘shiling:\n${link}`});res.json({ok:true,message:"Reklama rasmi va referal havolangiz bot chatiga yuborildi. Uni do‘stlaringizga ulashing."});}catch(e){console.error("Referral poster send error",e);res.status(500).json({error:"Rasm yuborilmadi: "+(e.message||"noma’lum xatolik")});}});
app.get("/api/story/status",async(req,res)=>{const q=await pool.query("SELECT status,created_at FROM story_bonus_claims WHERE user_id=$1",[Number(req.tgUser.id)]);res.json({status:q.rows[0]?.status||"none",createdAt:q.rows[0]?.created_at||null,bonus:100000});});
app.post("/api/story/submit",upload.single("proof"),async(req,res)=>{
 const userId=Number(req.tgUser.id);
 if(!req.file)return res.status(400).json({error:"Story skrinshotini tanlang."});
 if(!String(req.file.mimetype||"").startsWith("image/"))return res.status(400).json({error:"Faqat rasm yuboring."});
 if(req.file.size>8*1024*1024)return res.status(400).json({error:"Rasm 8 MB dan kichik bo‘lsin."});
 const c=await pool.connect();let claimId;
 try{await c.query("BEGIN");const old=await c.query("SELECT id,status FROM story_bonus_claims WHERE user_id=$1 FOR UPDATE",[userId]);
  if(old.rowCount&&old.rows[0].status!=="rejected"){await c.query("ROLLBACK");return res.status(409).json({error:old.rows[0].status==="approved"?"Sizga bonus allaqachon berilgan.":"Arizangiz tekshirilmoqda. Iltimos kuting."});}
  if(old.rowCount){claimId=Number(old.rows[0].id);await c.query("UPDATE story_bonus_claims SET status='pending',created_at=NOW(),reviewed_at=NULL WHERE id=$1",[claimId]);}
  else{const ins=await c.query("INSERT INTO story_bonus_claims(user_id,status) VALUES($1,'pending') RETURNING id",[userId]);claimId=Number(ins.rows[0].id);}await c.query("COMMIT");
 }catch(e){await c.query("ROLLBACK");console.error("Story claim save error",e);return res.status(500).json({error:"Arizani saqlashda xatolik."});}finally{c.release();}
 try{const user=await pool.query("SELECT first_name,username FROM users WHERE id=$1",[userId]);const u=user.rows[0]||{};
  await bot.telegram.sendPhoto(ADMIN_ID,{source:req.file.buffer,filename:"instagram-story-proof.jpg"},{caption:"📸 INSTAGRAM STORY BONUS ARIZASI\nBonus: 100 000 so‘m\nFoydalanuvchi: "+(u.first_name||"")+" "+(u.username?"@"+u.username:"")+"\nTelegram ID: "+userId+"\nAriza: #"+claimId,reply_markup:{inline_keyboard:[[{text:"✅ Tasdiqlash (+100 000)",callback_data:"story_ok_"+claimId},{text:"❌ Rad etish",callback_data:"story_no_"+claimId}]]}});
  res.status(202).json({ok:true,message:"Skrinshot adminga yuborildi. Tekshiruvdan so‘ng 100 000 so‘m hamyoningizga tushadi."});
 }catch(e){console.error("Story proof forwarding error",e);await pool.query("UPDATE story_bonus_claims SET status='rejected' WHERE id=$1 AND status='pending'",[claimId]);res.status(502).json({error:"Skrinshot adminga yuborilmadi. Qayta urinib ko‘ring."});}
});
app.get("/api/admin/ai-profile",async(req,res)=>{if(!(await adminExtra.isAdmin(req)))return res.status(403).json({error:"Ruxsat yo‘q."});try{const q=await pool.query("SELECT value FROM settings WHERE key='davlatjon_ai_profile'");res.json({profile:q.rows[0]?.value||"",updatedAt:null});}catch(e){console.error("AI profile read error",e);res.status(500).json({error:"Profilni yuklab bo‘lmadi."});}});
app.put("/api/admin/ai-profile",async(req,res)=>{if(!(await adminExtra.isAdmin(req)))return res.status(403).json({error:"Ruxsat yo‘q."});const profile=String(req.body.profile||"").trim();if(profile.length>12000)return res.status(400).json({error:"Matn 12 000 belgidan oshmasin."});try{await pool.query("INSERT INTO settings(key,value) VALUES('davlatjon_ai_profile',$1) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value",[profile]);res.json({ok:true,message:"AI profilingiz saqlandi."});}catch(e){console.error("AI profile save error",e);res.status(500).json({error:"Profilni saqlab bo‘lmadi."});}});
app.get("/api/admin/stats",async(req,res)=>{if(!(await adminExtra.isAdmin(req)))return res.status(403).json({error:"Ruxsat yo‘q."});const [u,r,b,w,p]=await Promise.all([pool.query("SELECT COUNT(*)::int n FROM users"),pool.query("SELECT COUNT(*)::int n FROM referrals"),pool.query("SELECT COALESCE(SUM(balance),0)::bigint n FROM users"),pool.query("SELECT COALESCE(SUM(amount),0)::bigint n FROM withdrawals WHERE status='paid'"),pool.query("SELECT COUNT(*)::int n FROM withdrawals WHERE status='pending'")]);res.json({users:u.rows[0].n,referrals:r.rows[0].n,balance:Number(b.rows[0].n),paid:Number(w.rows[0].n),pending:p.rows[0].n});});
app.get("/api/admin/withdrawals",async(req,res)=>{if(!(await adminExtra.isAdmin(req)))return res.status(403).json({error:"Ruxsat yo‘q."});const q=String(req.query.status||"pending");if(!["pending","paid","rejected","all"].includes(q))return res.status(400).json({error:"Status noto‘g‘ri."});const sql="SELECT w.id,w.user_id,w.amount,w.payout_method,w.payout_detail,w.status,w.created_at,u.first_name,u.phone FROM withdrawals w LEFT JOIN users u ON u.id=w.user_id "+(q==="all"?"":"WHERE w.status=$1 ")+"ORDER BY w.id DESC LIMIT 100";const r=await pool.query(sql,q==="all"?[]:[q]);res.json({withdrawals:r.rows});});
app.get("/api/admin/users",async(req,res)=>{if(!(await adminExtra.isAdmin(req)))return res.status(403).json({error:"Ruxsat yo‘q."});const r=await pool.query(`SELECT u.id,u.first_name,u.username,u.phone,u.balance,u.created_at,COUNT(DISTINCT ref.id)::int referrals,(SELECT w.payout_detail FROM withdrawals w WHERE w.user_id=u.id ORDER BY w.id DESC LIMIT 1) AS card,(SELECT w.payout_method FROM withdrawals w WHERE w.user_id=u.id ORDER BY w.id DESC LIMIT 1) AS payout_method FROM users u LEFT JOIN referrals ref ON ref.inviter_id=u.id GROUP BY u.id ORDER BY u.created_at DESC LIMIT 300`);res.json({users:r.rows.map(u=>({...u,wallet_number:maskedWallet(u.id)}))});});
app.post("/api/admin/user/:id/balance",async(req,res)=>{if(!(await adminExtra.isAdmin(req)))return res.status(403).json({error:"Ruxsat yo‘q."});const userId=String(req.params.id||"");const balance=Number(req.body.balance);if(!/^[0-9]+$/.test(userId)||!Number.isSafeInteger(balance)||balance<0||balance>1000000000)return res.status(400).json({error:"Mijoz ID yoki balans miqdori noto‘g‘ri."});const c=await pool.connect();try{await c.query("BEGIN");const q=await c.query("SELECT id,balance FROM users WHERE id=$1 FOR UPDATE",[userId]);if(!q.rowCount){await c.query("ROLLBACK");return res.status(404).json({error:"Mijoz topilmadi."});}const previous=Number(q.rows[0].balance||0);await c.query("UPDATE users SET balance=$1 WHERE id=$2",[balance,userId]);await c.query("COMMIT");try{await bot.telegram.sendMessage(userId,"👛 Hamyoningizdagi balans admin tomonidan yangilandi.\nYangi balans: "+balance.toLocaleString("uz-UZ")+" so‘m");}catch{}res.json({ok:true,previous,balance,message:"Mijoz hamyoni yangilandi."});}catch(e){await c.query("ROLLBACK");console.error("Admin balance update error",e);res.status(500).json({error:"Balansni yangilashda server xatosi."});}finally{c.release();}});
app.post("/api/admin/withdrawal/:id",async(req,res)=>{if(!(await adminExtra.isAdmin(req)))return res.status(403).json({error:"Ruxsat yo‘q."});const id=Number(req.params.id),action=req.body.action;if(!Number.isSafeInteger(id)||!["ok","no"].includes(action))return res.status(400).json({error:"So‘rov noto‘g‘ri."});const c=await pool.connect();try{await c.query("BEGIN");const q=await c.query("SELECT * FROM withdrawals WHERE id=$1 FOR UPDATE",[id]);if(!q.rowCount||q.rows[0].status!=="pending"){await c.query("ROLLBACK");return res.status(409).json({error:"Ariza topilmadi yoki avval ko‘rilgan."});}const w=q.rows[0];if(action==="ok")await c.query("UPDATE withdrawals SET status='paid' WHERE id=$1",[id]);else{await c.query("UPDATE withdrawals SET status='rejected' WHERE id=$1",[id]);await c.query("UPDATE users SET balance=balance+$1 WHERE id=$2",[w.amount,w.user_id]);}await c.query("COMMIT");try{await bot.telegram.sendMessage(w.user_id,action==="ok"?"Pul so‘rovingiz to‘landi deb belgilandi.":"So‘rov rad etildi. Mablag‘ hamyoningizga qaytarildi.");}catch{}res.json({ok:true});}catch(e){await c.query("ROLLBACK");res.status(500).json({error:"Server xatosi."});}finally{c.release();}});
app.post("/api/admin/message",async(req,res)=>{if(!(await adminExtra.isAdmin(req)))return res.status(403).json({error:"Ruxsat yo‘q."});const uid=String(req.body.userId||"").trim(),message=String(req.body.message||"").trim();if(!/^\d+$/.test(uid)||!message||message.length>3500)return res.status(400).json({error:"Foydalanuvchi ID va xabarni kiriting."});try{await bot.telegram.sendMessage(uid,message);res.json({ok:true,message:"Xabar Telegram orqali yuborildi."});}catch(e){res.status(400).json({error:"Xabar yuborilmadi. Mijoz botni bloklagan bo‘lishi mumkin."});}});

let reviewBroadcastRunning=false;
let textBroadcastRunning=false;
let walletBroadcastRunning=false;
app.post("/api/admin/broadcast-review-voice",upload.single("voice"),async(req,res)=>{if(!(await adminExtra.isAdmin(req)))return res.status(403).json({error:"Ruxsat yo‘q."});if(reviewBroadcastRunning)return res.status(409).json({error:"Ovozli xabar allaqachon yuborilmoqda."});if(!req.file)return res.status(400).json({error:"Avval ovozli xabarni yozib yoki tanlab yuklang."});if(!String(req.file.mimetype||"").startsWith("audio/")&&!/[.](ogg|oga|opus|mp3|m4a|wav|webm)$/i.test(req.file.originalname||""))return res.status(400).json({error:"Ovozli fayl tanlang (OGG, MP3 yoki M4A)."});reviewBroadcastRunning=true;const audio=Buffer.from(req.file.buffer),filename=req.file.originalname||"review.ogg";res.status(202).json({ok:true,message:"Ovozli otziv barcha mijozlarga yuborish navbatiga qo‘yildi."});(async()=>{let sent=0,failed=0;try{const usersResult=await pool.query("SELECT id FROM users ORDER BY id");for(const u of usersResult.rows){try{await bot.telegram.sendVoice(Number(u.id),Input.fromBuffer(audio,filename),{caption:"🎤 Mijozdan otziv keldi"});sent++;}catch(e){failed++;console.error("Review voice delivery failed",u.id,e.message);}await new Promise(resolve=>setTimeout(resolve,45));}await bot.telegram.sendMessage(ADMIN_ID,"✅ Ovozli otziv tarqatish yakunlandi.\nYuborildi: "+sent+" ta\nYuborilmadi: "+failed+" ta.");}catch(e){console.error("Review voice broadcast error",e);try{await bot.telegram.sendMessage(ADMIN_ID,"❌ Ovozli otziv tarqatish xatosi: "+e.message.slice(0,300));}catch{}}finally{reviewBroadcastRunning=false;}})();});
app.get("/api/admin/channels",async(req,res)=>{if(!(await adminExtra.isAdmin(req)))return res.status(403).json({error:"Ruxsat yo‘q."});const r=await pool.query("SELECT channel,added_at FROM required_channels ORDER BY added_at");res.json({channels:r.rows});});
app.post("/api/admin/channels",async(req,res)=>{if(!(await adminExtra.isAdmin(req)))return res.status(403).json({error:"Ruxsat yo‘q."});const ch=String(req.body.channel||"").trim();if(!/^@[A-Za-z0-9_]{5,}$/.test(ch))return res.status(400).json({error:"Kanal @username ko‘rinishida bo‘lsin."});try{await bot.telegram.getChat(ch);await pool.query("INSERT INTO required_channels(channel) VALUES($1) ON CONFLICT(channel) DO NOTHING",[ch]);res.json({ok:true,message:"Majburiy kanal qo‘shildi."});}catch(e){res.status(400).json({error:"Kanal topilmadi. Botni kanalga administrator qilib qo‘shing."});}});
app.delete("/api/admin/channels/:channel",async(req,res)=>{if(!(await adminExtra.isAdmin(req)))return res.status(403).json({error:"Ruxsat yo‘q."});const ch="@"+String(req.params.channel||"").replace(/^@/,"");await pool.query("DELETE FROM required_channels WHERE channel=$1",[ch]);res.json({ok:true,message:"Kanal o‘chirildi."});});
app.get("/api/admin/channels/status",async(req,res)=>{if(!(await adminExtra.isAdmin(req)))return res.status(403).json({error:"Ruxsat yo‘q."});const r=await pool.query("SELECT channel FROM required_channels ORDER BY added_at");res.json({channels:r.rows.map(x=>x.channel)});});
app.post("/api/admin/broadcast-text",async(req,res)=>{if(!(await adminExtra.isAdmin(req)))return res.status(403).json({error:"Ruxsat yo‘q."});const message=String(req.body.message||"").trim();const action=String(req.body.action||"wallet");const actionMap={wallet:{text:"👛 Hamyon ochish",open:"wallet"},withdraw:{text:"💸 Pul yechish",open:"withdraw"},invite:{text:"👥 Do‘stlarga yuborish",open:"invite"}};if(!message||message.length>3500)return res.status(400).json({error:"Xabar 1–3500 belgidan iborat bo‘lsin."});if(!actionMap[action])return res.status(400).json({error:"Tugma turi noto‘g‘ri."});if(textBroadcastRunning)return res.status(409).json({error:"Tarqatish allaqachon davom etmoqda."});textBroadcastRunning=true;res.status(202).json({ok:true,message:"Matnli xabar tarqatish boshlandi."});(async()=>{let sent=0,failed=0;try{const users=await pool.query("SELECT id FROM users ORDER BY id");for(const u of users.rows){try{await bot.telegram.sendMessage(Number(u.id),message,{reply_markup:{inline_keyboard:[[ {text:actionMap[action].text,web_app:{url:APP_URL+"?open="+actionMap[action].open}} ]]}});sent++;}catch(e){failed++;}await new Promise(resolve=>setTimeout(resolve,45));}await bot.telegram.sendMessage(ADMIN_ID,"📢 Matnli xabar tarqatish yakunlandi.\\nYuborildi: "+sent+" ta\\nYuborilmadi: "+failed+" ta.");}catch(e){console.error("Text broadcast error",e);}finally{textBroadcastRunning=false;}})();});

app.get("/api/admin/wallet-broadcast-info",async(req,res)=>{if(!(await adminExtra.isAdmin(req)))return res.status(403).json({error:"Ruxsat yo‘q."});try{const q=await pool.query("SELECT COUNT(*)::int users,COALESCE(SUM(balance),0)::text total_balance FROM users");res.json(q.rows[0]);}catch(e){console.error("Wallet broadcast info error",e);res.status(500).json({error:"Foydalanuvchilar sonini olib bo‘lmadi."});}});
app.post("/api/admin/wallet-broadcast",async(req,res)=>{if(!(await adminExtra.isAdmin(req)))return res.status(403).json({error:"Ruxsat yo‘q."});const amount=Number(req.body.amount);if(!Number.isSafeInteger(amount)||amount<1||amount>100000000)return res.status(400).json({error:"Summani 1 dan 100 000 000 so‘mgacha butun son kiriting."});if(walletBroadcastRunning)return res.status(409).json({error:"Ommaviy balans tarqatish allaqachon davom etmoqda."});walletBroadcastRunning=true;const c=await pool.connect();let ids=[];try{await c.query("BEGIN");const q=await c.query("UPDATE users SET balance=balance+$1 RETURNING id",[amount]);ids=q.rows.map(x=>String(x.id));await c.query("INSERT INTO wallet_broadcasts(admin_id,amount,recipient_count) VALUES($1,$2,$3)",[ADMIN_ID,amount,ids.length]);await c.query("COMMIT");res.status(202).json({ok:true,recipients:ids.length,amount,message:"Summa barcha foydalanuvchilar balansiga qo‘shildi. Xabarnomalar yuborilmoqda."});}catch(e){await c.query("ROLLBACK");walletBroadcastRunning=false;console.error("Wallet broadcast credit error",e);return res.status(500).json({error:"Balanslarni yangilashda xatolik. Hech kimga summa qo‘shilmadi."});}finally{c.release();}(async()=>{let notified=0,failed=0;for(const id of ids){try{const q=await pool.query("SELECT balance FROM users WHERE id=$1",[id]);await bot.telegram.sendMessage(id,"🎁 Sizga admin tomonidan "+amount.toLocaleString("uz-UZ")+" so‘m bonus qo‘shildi!\\n👛 Yangi balans: "+Number(q.rows[0]?.balance||0).toLocaleString("uz-UZ")+" so‘m");notified++;}catch(e){failed++;}await new Promise(resolve=>setTimeout(resolve,40));}try{await bot.telegram.sendMessage(ADMIN_ID,"✅ Hammaga bir xil summa tarqatildi.\\nSumma: "+amount.toLocaleString("uz-UZ")+" so‘m\\nBalansiga qo‘shildi: "+ids.length+" ta\\nXabar yetkazildi: "+notified+" ta\\nXabar yetkazilmadi: "+failed+" ta");}catch{}walletBroadcastRunning=false;})();});
app.post("/api/withdraw",async(req,res)=>{const amount=Number(req.body.amount),method=String(req.body.method||"").slice(0,30),detail=String(req.body.detail||"").replace(/\D/g,""),phone=String(req.body.phone||"").trim().slice(0,30);if(req.body.consent!==true)return res.status(400).json({error:"Davom etish uchun rozilik bildiring."});if(!/^\+?[0-9\s()-]{9,20}$/.test(phone))return res.status(400).json({error:"Telefon raqamini to‘g‘ri kiriting."});if(!Number.isSafeInteger(amount)||amount<MIN_WITHDRAWAL||!method||!/^[0-9]{16,19}$/.test(detail)||!luhn(detail))return res.status(400).json({error:`Eng kam yechish: ${MIN_WITHDRAWAL} so‘m. Karta raqamini to‘g‘ri kiriting (16 xonali).`});const refs=await pool.query("SELECT COUNT(*)::int n FROM referrals WHERE inviter_id=$1",[Number(req.tgUser.id)]);if(Number(refs.rows[0].n)<5)return res.status(403).json({error:"Pul yechish uchun 5 ta haqiqiy do‘st taklif qilishingiz kerak.",invitesNeeded:5-Number(refs.rows[0].n)});const c=await pool.connect();try{await c.query("BEGIN");const u=await c.query("SELECT balance FROM users WHERE id=$1 FOR UPDATE",[Number(req.tgUser.id)]);if(!u.rowCount||Number(u.rows[0].balance)<amount){await c.query("ROLLBACK");return res.status(400).json({error:"Hamyonda mablag‘ yetarli emas."});}await c.query("UPDATE users SET balance=balance-$1,phone=$3 WHERE id=$2",[amount,Number(req.tgUser.id),phone]);const w=await c.query("INSERT INTO withdrawals(user_id,amount,payout_method,payout_detail,consent_at) VALUES($1,$2,$3,$4,NOW()) RETURNING id",[Number(req.tgUser.id),amount,method,detail]);await c.query("COMMIT");res.json({ok:true,message:"So‘rov adminga yuborildi."});bot.telegram.sendMessage(ADMIN_ID,`Yangi pul yechish #${w.rows[0].id}\nUser: ${req.tgUser.id}\nSumma: ${amount} so‘m\n${method}: ${detail}\n/pending`).catch(err=>console.error("Admin notify failed",err.message));}catch(e){await c.query("ROLLBACK").catch(()=>{});console.error("Withdraw error",e);if(!res.headersSent)res.status(500).json({error:"Server xatosi."});}finally{c.release();}});
function parseQuestionDocument(raw,source){
 const text=String(raw||"").replace(/\r/g,"").replace(/[\u00a0\t]+/g," ");
 const keyAt=text.search(/JAVOBLAR\s+KALITI/i);
 if(keyAt<0)throw new Error("Javoblar kaliti topilmadi.");
 const questionText=text.slice(0,keyAt),keyText=text.slice(keyAt);
 const answerMap=new Map();
 for(const m of keyText.matchAll(/(?:^|[•\n\s])(\d{1,4})\.\s*([A-D])\b/g)){
  answerMap.set(Number(m[1]),"ABCD".indexOf(m[2].toUpperCase()));
 }
 const starts=[...questionText.matchAll(/(?:^|\n)\s*(\d{1,4})[.)]\s+/g)];
 const out=[];
 for(let i=0;i<starts.length;i++){
  const m=starts[i],number=Number(m[1]);
  const from=m.index+(m[0].startsWith("\n")?1:0);
  const to=i+1<starts.length?starts[i+1].index:questionText.length;
  const block=questionText.slice(from,to).trim();
  const lines=block.split("\n").map(x=>x.trim()).filter(Boolean);
  const optionAt=lines.findIndex(x=>/^[A-Da-d][).:-]\s*/.test(x));
  if(optionAt<1)continue;
  const question=lines.slice(0,optionAt).join(" ").replace(/^\d{1,4}[.)]\s*/,"").trim();
  const options=[];
  let current=-1;
  for(const line of lines.slice(optionAt)){
   const om=line.match(/^([A-Da-d])[).:-]\s*(.*)$/);
   if(om){current="ABCD".indexOf(om[1].toUpperCase());options[current]=om[2].trim();}
   else if(current>=0)options[current]=(options[current]+" "+line).trim();
  }
  const correct=answerMap.get(number);
  if(question&&options.length===4&&options.every(Boolean)&&Number.isInteger(correct)){
   out.push({question,options,correct_index:correct,source_file:source});
  }
 }
 return out;
}
app.post("/api/admin/tests/upload",upload.single("file"),async(req,res)=>{
 if(!(await adminExtra.isAdmin(req)))return res.status(403).json({error:"Ruxsat yo‘q."});
 if(!req.file)return res.status(400).json({error:"PDF yoki Word faylni tanlang."});
 const name=req.file.originalname||"test";
 try{
  let extracted="";
  if(req.file.mimetype==="application/pdf"||/\.pdf$/i.test(name)){const data=await pdfParse(req.file.buffer);extracted=data.text;}
  else if(/\.docx$/i.test(name)||req.file.mimetype.includes("wordprocessingml")){const data=await mammoth.extractRawText({buffer:req.file.buffer});extracted=data.value;}
  else return res.status(400).json({error:"Faqat PDF yoki DOCX format qabul qilinadi."});
  const parsed=parseQuestionDocument(extracted,name);
  if(!parsed.length)return res.status(400).json({error:"Savollar topilmadi. Format: 1. Savol, A) javob, B) javob, *C) to‘g‘ri javob, D) javob. To‘g‘ri javob * yoki + bilan belgilanadi."});
  const c=await pool.connect();try{await c.query("BEGIN");for(const q of parsed)await c.query("INSERT INTO test_questions(question,options,correct_index,source_file) VALUES($1,$2,$3,$4)",[q.question,JSON.stringify(q.options),q.correct_index,name]);await c.query("COMMIT");}catch(e){await c.query("ROLLBACK");throw e;}finally{c.release();}
  res.json({ok:true,added:parsed.length,message:parsed.length+" ta savol testlar bazasiga qo‘shildi."});
 }catch(e){console.error("Test upload error",e);res.status(500).json({error:"Faylni o‘qishda xatolik. PDF yoki DOCX faylni tekshiring."});}
});
app.get("/api/admin/tests",async(req,res)=>{if(!(await adminExtra.isAdmin(req)))return res.status(403).json({error:"Ruxsat yo‘q."});const r=await pool.query("SELECT COUNT(*)::int total,COUNT(DISTINCT source_file)::int files FROM test_questions");res.json(r.rows[0]);});
app.get("/api/test",async(req,res)=>{if(req.query.pro==="1"){const p=await hasActivePro(req.tgUser.id);if(!p.active)return res.status(403).json({error:"PRO obunangiz faol emas. Avval obuna bo‘ling."});}
 const total=await pool.query("SELECT COUNT(*)::int n FROM test_questions");
 const count=total.rows[0].n;
 if(req.query.ticket){
  const ticket=Math.max(1,Math.min(100,Number(req.query.ticket)||1)),limit=10,offset=(ticket-1)*limit;
  const r=await pool.query("SELECT id,question,options FROM test_questions ORDER BY id LIMIT $1 OFFSET $2",[limit,offset]);
  return res.json({questions:r.rows.map(x=>({id:x.id,q:x.question,a:x.options})),ticket,total:count,ticketCount:Math.min(100,Math.ceil(count/10)),mode:"ticket"});
 }
 if(req.query.mode==="exam"){
  const r=await pool.query("SELECT id,question,options FROM test_questions ORDER BY RANDOM() LIMIT 20");
  return res.json({questions:r.rows.map(x=>({id:x.id,q:x.question,a:x.options})),total:count,mode:"exam"});
 }
 const batch=Math.max(0,Math.min(1000,Number(req.query.batch)||0)),limit=20,offset=batch*limit;
 if(!total.rows[0].n){const demo=[["Svetoforning qizil chirog‘i nimani bildiradi?",["Harakatlanish mumkin","To‘xtash kerak","Tezlikni oshirish"],1],["Piyodalar o‘tish joyida haydovchi nima qiladi?",["Tezlikni oshiradi","Signal beradi","Piyodaga yo‘l beradi"],2],["Xavfsizlik kamaridan kim foydalanishi kerak?",["Faqat haydovchi","Haydovchi va yo‘lovchilar","Faqat old yo‘lovchi"],1],["Teng ahamiyatli chorrahada odatda kimga yo‘l beriladi?",["O‘ngdan kelayotgan transportga","Orqadagi mashinaga","Hech kimga"],0],["Mast holatda transport boshqarish mumkinmi?",["Ha","Yo‘q","Faqat kunduzi"],1]];return res.json({questions:demo.map((x,i)=>({id:-1-i,q:x[0],a:x[1]})),batch:0,total:5,hasNext:false});}
 const r=await pool.query("SELECT id,question,options FROM test_questions ORDER BY id LIMIT $1 OFFSET $2",[limit,offset]);
 res.json({questions:r.rows.map(x=>({id:x.id,q:x.question,a:x.options})),batch,total:total.rows[0].n,hasNext:offset+limit<total.rows[0].n});
});
app.post("/api/test/result",async(req,res)=>{
 if(req.body.pro===true){const p=await hasActivePro(req.tgUser.id);if(!p.active)return res.status(403).json({error:"PRO obunangiz faol emas."});}
 const ids=req.body.questionIds,answers=req.body.answers;
 if(!Array.isArray(ids)||!Array.isArray(answers)||!ids.length||ids.length!==answers.length||ids.length>20)return res.status(400).json({error:"Test javoblari noto‘g‘ri."});
 let map=new Map();
 if(ids.every(id=>Number(id)<0)){const keys=[1,2,1,0,1];ids.forEach((id,i)=>map.set(String(id),keys[Math.abs(Number(id))-1]));}
 else{const r=await pool.query("SELECT id,correct_index FROM test_questions WHERE id=ANY($1::bigint[])",[ids]);if(r.rowCount!==ids.length)return res.status(400).json({error:"Savollar topilmadi."});map=new Map(r.rows.map(x=>[String(x.id),x.correct_index]));}
 const score=ids.reduce((n,id,i)=>n+(Number(answers[i])===map.get(String(id))?1:0),0);
 const passed=score>=Math.ceil(ids.length*.8);
 const review=ids.map((id,i)=>({id:Number(id),selected:Number(answers[i]),correct:map.get(String(id)),isCorrect:Number(answers[i])===map.get(String(id))}));
 let reward=0,claimed=false,difficulty=req.body.difficulty==="hard"?"hard":req.body.difficulty==="medium"?"medium":"easy";
 const userId=Number(req.tgUser.id),testKey=crypto.createHash("sha256").update(ids.map(String).sort().join(",")).digest("hex");
 const c=await pool.connect();
 try{
  await c.query("BEGIN");
  await c.query("INSERT INTO test_results(user_id,score,total) VALUES($1,$2,$3)",[userId,score,ids.length]);
  if(passed){
   reward=difficulty==="hard"?30000:difficulty==="medium"?20000:10000;
   const claim=await c.query("INSERT INTO test_reward_claims(user_id,test_key,difficulty,reward) VALUES($1,$2,$3,$4) ON CONFLICT(user_id,test_key) DO NOTHING RETURNING id",[userId,testKey,difficulty,reward]);
   claimed=claim.rowCount===1;
   if(claimed)await c.query("UPDATE users SET balance=balance+$1 WHERE id=$2",[reward,userId]);
   else reward=0;
  }
  await c.query("COMMIT");
 }catch(e){await c.query("ROLLBACK");console.error("Test result save error",e);return res.status(500).json({error:"Natijani saqlashda xatolik."});}
 finally{c.release();}
 res.json({score,total:ids.length,passed,review,reward,claimed,difficulty});
});

async function saveAiLog({chatId,chatType,from,message,reply}){try{await pool.query("INSERT INTO ai_message_logs(chat_id,chat_type,username,first_name,message,reply) VALUES($1,$2,$3,$4,$5,$6)",[String(chatId),chatType,from?.username||null,from?.first_name||null,String(message||"").slice(0,3000),String(reply||"").slice(0,3000)]);}catch(e){console.error("AI log save error",e.message);}}
app.get("/api/admin/ai-logs",async(req,res)=>{if(!(await adminExtra.isAdmin(req)))return res.status(403).json({error:"Ruxsat yo‘q."});try{const q=await pool.query("SELECT id,chat_id,chat_type,username,first_name,message,reply,created_at FROM ai_message_logs ORDER BY created_at DESC LIMIT 100");res.json({logs:q.rows});}catch(e){console.error("AI logs read error",e);res.status(500).json({error:"AI tarixini olib bo‘lmadi."});}});
const aiChatHits = new Map();
const DAVLATJON_ASSISTANT_CONTEXT = [
 "Davlatjon — Farg‘ona viloyati bilan bog‘liq tadbirkor. Shaxsiy aloqa telefoni: +998 91 623 56 55 (foydalanuvchi bergan raqam: 91 623 56 55). Telefon yoki aloqa raqami so‘ralsa shu raqamni yubor. Joylashuv so‘ralsa aniq manzil katalog API ma’lumotida bo‘lsa yubor; bo‘lmasa faqat Farg‘ona viloyati deb ayt, ko‘cha/manzilni to‘qima. O‘zbek tilida muloqot qiladi; sodda, qisqa va aniq javoblarni yoqtiradi.",
 "U telefon savdosi va muddatli to‘lov yo‘nalishlarida Zetmobile/Zetmarket hamda Mandarin Nasiya nomlari bilan ishlagan. Asosiy mahsulotlari telefonlar (iPhone va Samsung); maishiy texnika sotadi deb aytma. Nasiya hamkorlari sifatida Anor, Uzum, Alif, TBC, Fortuna va Wingo tilga olingan. Avval 12 viloyatga bepul yetkazish haqida aytgan; hozirgi shartlarni tasdiqlamasdan va'da qilma.",
 "Referal Hamyon — alohida Telegram mini-ilova: referal takliflar, elektron hamyon, bonuslar, pul yechish so‘rovlari va avtomaktab nazariy imtihoniga tayyorlov testlari bor. PRO obuna ham mavjud. Borot MFY loyihasi bundan alohida.",
 "Davlatjon Telegram botlar, Instagram marketingi va Render/GitHub orqali ilovalar yuritadi. Mijozlarga uning nomidan aniq bo‘lmagan va'da bermagin.",
 "Bu kontekst faqat mijozlarga xizmat ko‘rsatish uchun. Tug‘ilgan sana, uyqu odati, shaxsiy rejalar, daromad, akkaunt identifikatorlari, bot tokenlari, API kalitlari, mijozlar ma'lumotlari va boshqa maxfiy/ichki ma'lumotlarni hech kimga oshkor qilma.",
 "Balans, pul yechish arizasi, to‘lov yoki foydalanuvchining akkaunt holatini real vaqtda ko‘ra olmaysan. Taxmin qilma; ilovadagi Texnik yordamga yo‘naltir. Hech qachon karta raqami, CVV, SMS-kod, parol yoki pasport ma'lumotini so‘rama.",
 "Yo‘l harakati qoidalari va testlarni tushuntir. Jarima yoki amaldagi qonun bo‘yicha ishonching bo‘lmasa, taxmin qilma va rasmiy manbadan tekshirishni ayt.",
 "Savol tilida javob ber: o‘zbekcha savolga o‘zbekcha, ruscha savolga ruscha. Qisqa, sodda va muloyim yoz."
].join("\n");
async function askGemini(question, mode="app", history=[], liveContext="") {
 const apiKey=process.env.GEMINI_API_KEY;
 if(!apiKey) throw new Error("GEMINI_API_KEY_MISSING");
 let personalProfile="";
  if(mode==="business"){try{const q=await pool.query("SELECT value FROM settings WHERE key='davlatjon_ai_profile'");personalProfile=String(q.rows[0]?.value||"").slice(0,12000);}catch(e){console.error("AI personal profile read error",e.message);}}
  const system = mode==="business"
  ? ["Sen Davlatjonning shaxsiy Telegram Business akkaunti uchun tabiiy suhbatdosh yordamchisisan. Odamga o‘xshab, samimiy, sodda va vaziyatga mos yoz; robotga o‘xshagan rasmiy javoblar, ortiqcha ro‘yxatlar va har safar bir xil salomlashishdan qoch.", "Birinchi xabarda salom bo‘lsa, o‘zbekcha: Assalomu alaykum! Yaxshimisiz? Qanday xizmat bor edi? yoki vaziyatga mos tabiiy variant bilan javob ber. Assalomu alaykum desa Va alaykum assalom deb javob qaytar. Keyingi xabarlarda qayta salomlashma; oldingi gapni eslab suhbatni davom ettir.", "Suhbatdosh norasmiy yozsa, iliqroq ohangda yoz, hurmatni saqla. Savolga darhol javob ber. Davlatjonning o‘zi deb ko‘rsatma va uning nomidan shaxsiy va’da bermagin.", "Faqat ma’lum va tasdiqlangan faktlardan foydalan; noma’lum narx, aksiya, mavjudlik, muddat, manzil yoki huquqiy talabni to‘qima. Ishonching komil bo‘lmasa, bilmasligingni ay va Davlatjon aniqlashtirishini taklif qil.", "Sen Davlatjonning AI yordamchisisan. O‘zingni hech qachon Davlatjon deb tanishtirma; so‘rashsa AI yordamchisi ekaningni ochiq ay. Davlatjon haqidagi umumiy savollarga profil asosida javob ber. Biznes, savdo, reklama va mijozlarga xizmat bo‘yicha amaliy maslahat ber, ammo narx va shartlarni to‘qima. Davlatjon nomidan shaxsiy va’da, qarz yoki to‘lov majburiyatini olma. Telefon/aloqa so‘ralsa faqat tasdiqlangan kontaktni yub."].join("\n") + "\nDavlatjonning admin panelga kiritgan shaxsiy profili:\n" + (personalProfile || "Qo‘shimcha profil kiritilmagan.") + "\n" + DAVLATJON_ASSISTANT_CONTEXT
  : "Sen Avto Test mini ilovasining AI yordamchisisan. Unda avtomaktab nazariy imtihoniga tayyorlanish, biletlar, imtihon rejimi, PRO obuna, referal takliflar, kunlik bonus va elektron hamyon mavjud.\n"+DAVLATJON_ASSISTANT_CONTEXT;
 const transcript=history.slice(-12).map(x=>(x.role==="assistant"?"Yordamchi":"Suhbatdosh")+": "+String(x.text).slice(0,700)).join("\n");
 const prompt=system+"\nMandarin Nasiya mini ilovasidan olingan eng so‘nggi ma’lumotlar (faqat shu ma’lumotlar bor bo‘lsa ishlat):\n"+liveContext+"\nOldingi suhbat: "+(transcript||"Birinchi xabar.")+"\nYangi xabar: "+String(question).slice(0,1200)+"\nFaqat JSON qaytar: {\"reply\":\"tabiiy, qisqa javob\"}. JSONdan tashqari matn yozma.";
 const models=[process.env.GEMINI_MODEL||"gemini-3.8-flash","gemini-3.5-flash-lite"];
 let upstream=null,payload={},status=0;
 for(const model of [...new Set(models)]){
  for(let attempt=0;attempt<2;attempt++){
   upstream=await fetch("https://generativelanguage.googleapis.com/v1beta/models/"+encodeURIComponent(model)+":generateContent",{
    method:"POST",headers:{"Content-Type":"application/json","x-goog-api-key":apiKey},
    body:JSON.stringify({contents:[{role:"user",parts:[{text:prompt}]}],generationConfig:{temperature:0.25,responseMimeType:"application/json"}}),
    signal:AbortSignal.timeout(30000)
   });
   payload=await upstream.json().catch(()=>({}));status=upstream.status;
   if(upstream.ok)break;
   if(status!==503&&status!==429)break;
   if(attempt===0)await new Promise(r=>setTimeout(r,1000));
  }
  if(upstream?.ok||(status!==503&&status!==429))break;
 }
 if(!upstream?.ok){console.error("Gemini error:",status,JSON.stringify(payload).slice(0,400));throw new Error("GEMINI_UPSTREAM_"+status);}
 const raw=(payload.candidates||[]).flatMap(x=>x.content?.parts||[]).map(x=>x.text||"").join("").trim();
 const parsed=JSON.parse(raw.replace(new RegExp("^"+String.fromCharCode(96).repeat(3)+"json\\s*","i"),"").replace(new RegExp(String.fromCharCode(96).repeat(3)+"$"),""));
 return String(parsed.reply||"Savolingizni aniqroq yozing.").slice(0,1500);
}
const businessChatHits=new Map();
const businessChatHistory=new Map();
let mandarinCatalogCache={at:0,text:""};
async function getMandarinLiveContext(){
 const base=String(process.env.MANDARIN_CATALOG_URL||"").trim().replace(/\/$/,"");
 if(!base)return "Mandarin Nasiya katalogi ulanmagan. Telefonlar narxi va filial manzilini taxmin qilma; +998 91 623 56 55 raqamini ber yoki Davlatjon bilan bog‘lanishini ayt.";
 if(Date.now()-mandarinCatalogCache.at<60000)return mandarinCatalogCache.text;
 try{
  const response=await fetch(base+"/api/catalog",{signal:AbortSignal.timeout(8000)});
  if(!response.ok)throw new Error("HTTP "+response.status);
  const data=await response.json();
  const c=data.contact||{}, branches=Array.isArray(data.branches)?data.branches:[];
  const products=(Array.isArray(data.products)?data.products:[]).slice(0,35).map(p=>({name:p.name,price:p.price,stock:p.stock,description:p.description,category:p.category,variants:p.variants}));
  const info={phone:c.phone||"+998 91 623 56 55",telegram:c.telegram,address:c.address,hours:c.hours,instagram:c.instagram,branches,products,delivery:data.info?.delivery,installment:data.info?.installment,about:data.info?.about,terms:data.terms};
  mandarinCatalogCache={at:Date.now(),text:JSON.stringify(info).slice(0,14000)};
  return mandarinCatalogCache.text;
 }catch(e){console.error("Mandarin catalog fetch:",e.message);return "Mandarin Nasiya katalogiga hozir ulanib bo‘lmadi. Narx, ombor va aniq manzilni to‘qima; telefon: +998 91 623 56 55.";}
}
bot.on("business_connection",async ctx=>{
 const c=ctx.update.business_connection;
 console.log("Telegram Business connection:",c?.id,"enabled:",c?.is_enabled,"can_reply:",c?.rights?.can_reply);
});

async function transcribeTelegramVoice(fileId){
 const apiKey=process.env.GEMINI_API_KEY;if(!apiKey)throw new Error("GEMINI_API_KEY_MISSING");
 const fileUrl=await bot.telegram.getFileLink(fileId),response=await fetch(fileUrl,{signal:AbortSignal.timeout(20000)});
 if(!response.ok)throw new Error("VOICE_DOWNLOAD_FAILED");
 const bytes=Buffer.from(await response.arrayBuffer());if(bytes.length>18*1024*1024)throw new Error("VOICE_TOO_LARGE");
 const model=process.env.GEMINI_MODEL||"gemini-3.8-flash";
 const upstream=await fetch("https://generativelanguage.googleapis.com/v1beta/models/"+encodeURIComponent(model)+":generateContent",{method:"POST",headers:{"Content-Type":"application/json","x-goog-api-key":apiKey},body:JSON.stringify({contents:[{role:"user",parts:[{text:"Audio xabarni asl tilida matnga ko‘chir. Faqat transkripsiyani qaytar."},{inlineData:{mimeType:"audio/ogg",data:bytes.toString("base64")}}]}],generationConfig:{temperature:0.1}}),signal:AbortSignal.timeout(30000)});
 const data=await upstream.json().catch(()=>({}));if(!upstream.ok)throw new Error("VOICE_AI_"+upstream.status);
 return (data.candidates||[]).flatMap(x=>x.content?.parts||[]).map(x=>x.text||"").join(" ").trim().slice(0,1200);
}
const groupAboutHits = new Map();
const groupAboutHistory = new Map();
function isAboutDavlatjon(text) {
 const t=String(text||"").toLowerCase();
 return /davlatjon|davlatjon aka|davlat aka|zetmarket|zetmobile|mandarin nasiya|mandarin tech|referal hamyon|borot mfy|endi farg.onada/.test(t);
}
bot.on("message",async ctx=>{
 const m=ctx.message;
 if(!m?.chat||!["group","supergroup"].includes(m.chat.type)||(!m.text&&!m.voice)||m.from?.is_bot||m.from?.id===bot.botInfo?.id)return;
 if(m.text?.startsWith("/"))return;
 const rawText=String(m.text||m.caption||"");
 const botMention=rawText.toLowerCase().includes("@"+(bot.botInfo?.username||"").toLowerCase());
 if(!isAboutDavlatjon(rawText)&&!botMention&&!(m.voice&&m.reply_to_message?.from?.id===bot.botInfo?.id))return;
 const now=Date.now(),key=String(m.chat.id),recent=(groupAboutHits.get(key)||[]).filter(t=>now-t<60000);
 if(recent.length>=3)return;
 recent.push(now);groupAboutHits.set(key,recent);
 try{
  const history=groupAboutHistory.get(key)||[];
  const userText=m.voice?"Ovozli xabar: "+await transcribeTelegramVoice(m.voice.file_id):rawText;
  const prompt="Telegram guruhidagi xabar: "+userText+"\\nGuruh nomidan emas, Davlatjon haqida so‘ralgan bo‘lsa qisqa va tabiiy javob ber. Agar xabar aslida Davlatjon haqida bo‘lmasa yoki savol bo‘lmasa, aynan NO_REPLY deb javob qaytar. Uni Davlatjonning o‘zi deb ko‘rsatma; zarur bo‘lsa AI yordamchisi ekaningni ayt.";
  const reply=await askGemini(prompt,"business",history,"Guruhdagi suhbat. Faqat Davlatjon haqidagi savollarga javob ber.");
  if(!reply||reply.trim()==="NO_REPLY")return;
  await ctx.reply(reply,{reply_to_message_id:m.message_id});
  await saveAiLog({chatId:m.chat.id,chatType:m.chat.type,from:m.from,message:userText,reply});
  history.push({role:"user",text:m.text},{role:"assistant",text:reply});
  groupAboutHistory.set(key,history.slice(-10));
 }catch(e){console.error("Group about Davlatjon AI error:",e.message);}
});

bot.on("business_message",async ctx=>{
 const m=ctx.update.business_message;
 if(!m?.business_connection_id||!m.chat||m.chat.type!=="private"||(!m.text&&!m.voice)||m.from?.is_bot||m.from?.id===bot.botInfo?.id||m.sender_business_bot)return;
 if(m.text.startsWith("/"))return;
 const now=Date.now(),key=String(m.chat.id),recent=(businessChatHits.get(key)||[]).filter(t=>now-t<60000);
 if(recent.length>=8)return;
 recent.push(now);businessChatHits.set(key,recent);
 try{
  const history=businessChatHistory.get(key)||[];
  const liveContext=await getMandarinLiveContext();
  const userText=m.voice?"Ovozli xabar: "+await transcribeTelegramVoice(m.voice.file_id):m.text;
  const reply=await askGemini(userText,"business",history,liveContext);
  await ctx.telegram.sendMessage(m.chat.id,reply,{business_connection_id:m.business_connection_id});
  await saveAiLog({chatId:m.chat.id,chatType:"business_private",from:m.from,message:userText,reply});
  history.push({role:"user",text:m.text},{role:"assistant",text:reply});
  businessChatHistory.set(key,history.slice(-12));
 }catch(e){
  console.error("Business AI reply error:",e.message);
  if(e.message==="GEMINI_API_KEY_MISSING")return;
  try{await ctx.telegram.sendMessage(m.chat.id,"Kechirasiz, hozir avtomatik javob bera olmadim. Xabaringizni Davlatjon ko‘rib chiqadi.",{business_connection_id:m.business_connection_id});}catch(sendErr){console.error("Business fallback send error:",sendErr.message);}
 }
});
app.post("/api/ai-chat", async (req,res) => {
 try {
  if(!req.tgUser) return res.status(401).json({error:"Telegram ichidan ilovani oching."});
  const question=String(req.body?.message||"").trim().slice(0,1000);
  if(question.length<2) return res.status(400).json({error:"Savolingizni yozing."});
  const uid=String(req.tgUser.id),now=Date.now(),hits=(aiChatHits.get(uid)||[]).filter(t=>now-t<60000);
  if(hits.length>=10) return res.status(429).json({error:"Biroz kuting, keyin yana yozing."});
  hits.push(now);aiChatHits.set(uid,hits);
  const reply=await askGemini(question,"app");
  res.json({reply});
 }catch(e){console.error("AI chat:",e.message);res.status(e.message==="GEMINI_API_KEY_MISSING"?503:502).json({error:e.message==="GEMINI_API_KEY_MISSING"?"AI yordamchi ulanmagan. Administrator bilan bog‘laning.":"AI hozir javob bera olmayapti. Keyinroq urinib ko‘ring."});}
});

async function main(){
 const server=app.listen(process.env.PORT||10000,()=>console.log("HTTP server listening"));
 const stop=()=>{server.close();pool.end();};
 process.once("SIGINT",stop);process.once("SIGTERM",stop);
 try{
  await initDb();
  await adminExtra.init();
  await giftolIntegration.init();
  await bot.telegram.setChatMenuButton(undefined,{type:"web_app",text:"🚘 Ilovani ochish",web_app:{url:APP_URL}});
  await bot.telegram.setWebhook(`${APP_URL}${webhookPath}`,{secret_token:webhookSecret,drop_pending_updates:true,allowed_updates:["message","callback_query","pre_checkout_query","business_connection","business_message"]});
  dbReady=true;
  console.log("Database ready; Telegram webhook configured");
 }catch(e){console.error("Startup initialization failed:",e);process.exitCode=1;}
}
main();
