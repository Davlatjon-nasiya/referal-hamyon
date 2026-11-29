const crypto = require("crypto");
function validate(initData, token) {
  const p = new URLSearchParams(initData);
  const hash = p.get("hash"); if (!hash) return null;
  p.delete("hash");
  const data = [...p.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>`${k}=${v}`).join("\n");
  const secret = crypto.createHmac("sha256","WebAppData").update(token).digest();
  const expected = crypto.createHmac("sha256",secret).update(data).digest("hex");
  const a = Buffer.from(hash,"hex"), b = Buffer.from(expected,"hex");
  if (a.length !== b.length || !crypto.timingSafeEqual(a,b)) return null;
  const authDate = Number(p.get("auth_date") || 0);
  if (!authDate || Date.now()/1000-authDate > 86400) return null;
  try { return JSON.parse(p.get("user")); } catch { return null; }
}
module.exports = { validate };
