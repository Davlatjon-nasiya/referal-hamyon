const tg=window.Telegram?.WebApp;
try{tg?.ready();tg?.expand();tg?.disableVerticalSwipes?.();tg?.setHeaderColor?.("#0b1020");tg?.setBackgroundColor?.("#0b1020");}catch{}
window.addEventListener("load",()=>{try{tg?.expand();tg?.disableVerticalSwipes?.();}catch{}});
document.addEventListener("visibilitychange",()=>{if(!document.hidden){try{tg?.expand();tg?.disableVerticalSwipes?.();}catch{}}});
function applyTheme(){const dark=(tg?.colorScheme||(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"))==="dark";document.documentElement.dataset.theme=dark?"dark":"light";const bg=dark?"#0b1020":"#f1f4fb";try{tg?.setHeaderColor?.(bg);tg?.setBackgroundColor?.(bg);tg?.setBottomBarColor?.(bg)}catch{}}
applyTheme();tg?.onEvent?.("themeChanged",applyTheme);
let lastHapticAt=0;
const tap=t=>{try{lastHapticAt=Date.now();if(t==="ok"||t==="err")tg?.HapticFeedback?.notificationOccurred?.(t==="ok"?"success":"error");else tg?.HapticFeedback?.impactOccurred?.("light");}catch{}};
document.addEventListener("click",e=>{const b=e.target.closest("button");if(!b||b.disabled)return;if(Date.now()-lastHapticAt>90)tap();},{capture:false});
const $=id=>document.getElementById(id);let me=null,questions=[],answers=[],testBatch=0,testHasNext=false,mode="ticket",ticket=1,current=0,examTimer=null,secondsLeft=1500;
let proMode=false,proActive=false;let toastTimer;function toast(s){const t=$("toast");t.textContent=s;t.style.display="block";clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.style.display="none",3500)}
function showRequiredChannels(channels){let box=document.getElementById("requiredChannelsGate");if(!box){box=document.createElement("div");box.id="requiredChannelsGate";box.style.cssText="position:fixed;inset:0;z-index:99999;background:#0b1020;color:white;padding:28px 18px;display:flex;align-items:center;justify-content:center;text-align:center;font-family:Arial";document.body.append(box);}box.innerHTML="<div style='max-width:420px;width:100%;background:#172033;padding:24px;border-radius:18px'><h2>📢 Kanalga obuna bo‘ling</h2><p>Ilovani ochish uchun quyidagi kanallarga obuna bo‘ling:</p>"+channels.map(c=>"<p><a style='display:block;padding:13px;background:#2586e8;color:white;border-radius:10px;text-decoration:none;margin:8px 0' href='https://t.me/"+encodeURIComponent(c.replace(/^@/,""))+"' target='_blank'>➕ "+c+" kanaliga obuna bo‘lish</a></p>").join("")+"<button id='verifyRequiredChannels' style='width:100%;padding:14px;border:0;border-radius:10px;background:#20b26b;color:white;font-weight:bold'>✅ Obunani tekshirish</button></div>";document.getElementById("verifyRequiredChannels").onclick=()=>location.reload();}
async function api(path,opts={}){const r=await fetch("/api"+path,{...opts,headers:{"Content-Type":"application/json","X-Telegram-Init-Data":tg?.initData||"",...(opts.headers||{})}});const d=await r.json();if(!r.ok){if(r.status===403&&Array.isArray(d.requiredChannels))showRequiredChannels(d.requiredChannels);throw Object.assign(new Error(d.error||"Xatolik"),{data:d});}const gate=document.getElementById("requiredChannelsGate");if(gate)gate.remove();return d}
const money=n=>Number(n||0).toLocaleString("uz-UZ");
function showPage(name){if(name==="tests"){window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTop=0;document.body.scrollTop=0;}document.querySelectorAll(".page").forEach(x=>x.classList.toggle("hidden",x.id!=="page-"+name));document.querySelectorAll(".nav-item").forEach(x=>x.classList.toggle("active",x.dataset.page===name));}
document.querySelectorAll(".nav-item").forEach(x=>x.onclick=()=>{if(x.dataset.page==="admin"){location.href="/admin.html";return;}showPage(x.dataset.page);if(x.dataset.page==="wallet")loadRecentPaid();if(x.dataset.page==="giftol"){giftolLoadBalance();giftolLoadOrders();}});

let recentPaidItems=[],recentPaidIndex=0,recentPaidTimer=null;
function renderRecentPaid(){const box=$("recentPaidList");if(!box)return;if(!recentPaidItems.length){box.innerHTML="<p class='muted'>Hozircha tasdiqlangan yechimlar yo‘q.</p>";return;}const x=recentPaidItems[recentPaidIndex%recentPaidItems.length];box.innerHTML="<article class='news'><b>💸 Foydalanuvchi · "+money(x.amount)+" so‘m</b><p>To‘lov tasdiqlangan · "+new Date(x.createdAt).toLocaleString("uz-UZ")+"</p></article>";recentPaidIndex=(recentPaidIndex+1)%recentPaidItems.length;}
async function loadRecentPaid(){const box=$("recentPaidList");if(!box)return;try{const d=await api("/recent-paid");recentPaidItems=d.items||[];recentPaidIndex=0;renderRecentPaid();if(recentPaidTimer)clearInterval(recentPaidTimer);if(recentPaidItems.length>1)recentPaidTimer=setInterval(renderRecentPaid,3500);}catch(e){box.textContent=e.message}}

let wheelBusy=false,wheelRotation=0;
async function loadWheel(){try{const d=await api("/wheel/status");$("wheelCount").textContent=d.remaining+" / 3";$("spinWheel").disabled=d.remaining<=0;$("spinWheel").textContent=d.remaining>0?"🎡 Barabanni aylantirish":"Bugungi urinishlar tugadi";}catch(e){$("wheelCount").textContent="—";}}
$("spinWheel").onclick=async()=>{if(wheelBusy)return;wheelBusy=true;const btn=$("spinWheel"),wheel=$("prizeWheel");btn.disabled=true;$("wheelResult").textContent="Baraban aylanmoqda...";tap();wheelRotation+=1440+Math.floor(Math.random()*360);wheel.style.transform="rotate("+wheelRotation+"deg)";try{const d=await api("/wheel/spin",{method:"POST",body:"{}"});setTimeout(()=>{const msg=d.prizeType==="cash"?"🎉 TABRIKLAYMIZ! "+d.prize+" hamyoningizga qo‘shildi!":d.prizeType==="pro"?"⭐ TABRIKLAYMIZ! "+d.prize+" obunangiz faollashtirildi!":"🙂 Bu safar 0 so‘m. Keyingi safar omad!";$("wheelResult").textContent=msg;tap(d.prizeType==="zero"?"":"ok");$("wheelCount").textContent=d.remaining+" / 3";btn.disabled=d.remaining<=0;btn.textContent=d.remaining>0?"🎡 Yana aylantirish":"Bugungi urinishlar tugadi";if(d.prizeType==="cash"){$("balance").textContent=money((me?.balance||0)+d.amount);if(me)me.balance=(me.balance||0)+d.amount;}if(d.prizeType==="pro")loadPro();},4200);}catch(e){wheel.style.transform="rotate(0deg)";$("wheelResult").textContent=e.message;await loadWheel();}finally{setTimeout(()=>{wheelBusy=false;},4300);}};

async function loadPro(){try{const p=await api("/pro/status");proActive=p.active;$("proStatusTitle").textContent=p.active?"✅ PRO faol":"🔒 PRO faol emas";$("proStatusText").textContent=p.active?"Obuna muddati: "+new Date(p.expiresAt).toLocaleString("uz-UZ"):"30 kunlik obuna narxi — 10 ⭐. To‘lovdan keyin PRO avtomatik ochiladi.";$("openProTests").classList.toggle("hidden",!p.active);}catch(e){$("proStatusText").textContent=e.message}}
$("buyPro").onclick=async()=>{try{const r=await api("/pro/invoice",{method:"POST",body:"{}"});if(!tg?.openInvoice)throw new Error("Telegram ilovasini yangilang.");tg.openInvoice(r.url,async status=>{if(status==="paid"){toast("To‘lov qabul qilindi. PRO faollashmoqda...");setTimeout(loadPro,1200);}else if(status==="failed")toast("To‘lov amalga oshmadi.");});}catch(e){toast(e.message)}};
$("openProTests").onclick=()=>{proMode=true;showPage("tests");$("testCategories").classList.remove("hidden");$("ticketHome").classList.add("hidden");$("quizScreen").classList.add("hidden");$("resultScreen").classList.add("hidden");loadTickets()};
async function load(){try{me=await api("/me");$("adminNav").hidden=!me.isAdmin;$("name").textContent=me.name||"Avto Test";$("balance").textContent=money(me.balance);if($("walletNumber"))$("walletNumber").textContent=me.walletNumber||"8600 **** **** ****";$("refs").textContent=me.referrals;$("pending").textContent=money(me.pending)+" so‘m";renderWithdrawGate();const r=await api("/referral");$("refLink").textContent=r.link;await loadTickets();await loadPro();await loadWheel();await loadStoryStatus();await loadCommunityFeatures();await loadGrowth()}catch(e){toast(e.message)}}

function renderWithdrawGate(){const n=Number(me?.referrals||0),ok=n>=5;$("withdrawProgress").textContent=Math.min(n,5)+" / 5";$("withdrawGateText").textContent=ok?"✅ 5 ta do‘st taklif qilindi. Pul yechish arizasini yuborishingiz mumkin.":"Pul yechish uchun yana "+(5-n)+" ta haqiqiy do‘st taklif qiling.";$("withdrawFormPanel").classList.toggle("hidden",!ok);}
$("walletWithdrawTop").onclick=()=>{if(Number(me?.referrals||0)<5){$("withdrawGate").scrollIntoView({behavior:"smooth",block:"center"});toast("Avval 5 ta do‘st taklif qiling.");return;}$("withdrawFormPanel").scrollIntoView({behavior:"smooth",block:"start"});};
$("walletInviteTop").onclick=()=>{$("share").click();};$("inviteFromWallet").onclick=()=>{$("share").click();};
$("copyLink").onclick=async()=>{const t=$("refLink").textContent;if(!t.startsWith("http"))return toast("Havola hali yuklanmadi.");try{await navigator.clipboard.writeText(t)}catch{const i=document.createElement("textarea");i.value=t;document.body.append(i);i.select();document.execCommand("copy");i.remove()}tap("ok");toast("Havola nusxalandi.")};
$("share").onclick=async()=>{try{if(!tg?.shareMessage)throw new Error("Telegram ilovangiz rasmli ulashishni qo‘llamaydi. Telegramni yangilang.");const prepared=await api("/referral/prepare-share",{method:"POST",body:JSON.stringify({})});tg.shareMessage(prepared.id,ok=>{if(ok)toast("Rasm va referal havola Telegram orqali yuborildi.");else toast("Ulashish bekor qilindi yoki yuborilmadi.");});}catch(e){toast(e.message||"Ulashishda xatolik.");}};
async function loadGrowth(){try{const d=await api("/growth");const m=d.me||{};$("growthLeague").textContent=Number(m.referrals)>=20?"Diamond":Number(m.referrals)>=10?"Gold":Number(m.referrals)>=5?"Silver":Number(m.referrals)>=1?"Bronze":"Boshlovchi";$("growthRefs").textContent=m.referrals||0;$("growthStreak").textContent=(m.streak||0)+" kun";$("growthPoints").textContent=m.points||0;$("growthCheckin").disabled=!!m.checkedIn;$("growthCheckin").textContent=m.checkedIn?"Bugungi kirish belgilandi":"🔥 Kunlik kirishni belgilash (+10 ball)";$("growthStatus").textContent=m.checkedIn?"Bugungi kirish qayd etilgan. 7 kunlik seriyada 50 ball!":"Har kuni kirib seriyani davom ettiring. 7-kun +50 ball.";const box=$("growthLeaderboard");box.innerHTML="";if(!d.items.length){box.textContent="Bu haftada hali takliflar yo‘q. Birinchi bo‘lib boshlang!";return;}d.items.forEach(x=>{const row=document.createElement("div");row.className="growth-row";const left=document.createElement("b");left.textContent=x.rank+". "+x.name+" · "+x.league;const right=document.createElement("strong");right.textContent=money(x.prize)+" so‘m";const p=document.createElement("small");p.textContent=x.referrals+" ta haqiqiy taklif";row.append(left,right,p);box.append(row);});}catch(e){$("growthLeaderboard").textContent=e.message}}
$("growthCheckin")?.addEventListener("click",async()=>{const b=$("growthCheckin");b.disabled=true;try{const d=await api("/growth/checkin",{method:"POST",body:"{}"});$("growthStatus").textContent="✅ "+d.message;tap("ok");await loadGrowth();}catch(e){toast(e.message);await loadGrowth();}});
async function loadCommunityFeatures(){try{const d=await api("/daily/status");$("dailyStatus").textContent=d.claimed?"✅ Bugungi 5 000 so‘m bonus olindi.":"Bugungi bonus: 5 000 so‘m";$("claimDaily").disabled=!!d.claimed;$("claimDaily").textContent=d.claimed?"Bugungi bonus olindi":"🎁 5 000 so‘mni olish";}catch(e){$("dailyStatus").textContent=e.message}try{const r=await api("/leaderboard");const box=$("leaderboard");box.innerHTML="";if(!r.items.length){box.textContent="Hozircha reyting bo‘sh.";return;}r.items.forEach(x=>{const row=document.createElement("div");row.className="news";const b=document.createElement("b");b.textContent=x.rank+". "+x.name;const p=document.createElement("p");p.textContent=x.referrals+" ta taklif";row.append(b,p);box.append(row);});}catch(e){$("leaderboard").textContent=e.message}}
$("claimDaily").onclick=async()=>{const b=$("claimDaily");b.disabled=true;try{const d=await api("/daily/claim",{method:"POST",body:"{}"});if(me)me.balance=Number(me.balance||0)+d.amount;$("balance").textContent=money(me?.balance||d.amount);$("dailyStatus").textContent="🎉 5 000 so‘m hamyoningizga qo‘shildi!";b.textContent="Bugungi bonus olindi";tap("ok");}catch(e){toast(e.message);await loadCommunityFeatures();}};
async function loadStoryStatus(){try{const d=await api("/story/status");const el=$("storyStatus");if(!el)return;el.textContent=d.status==="pending"?"⏳ Arizangiz admin tekshiruvida.":d.status==="approved"?"✅ 100 000 so‘m bonus berilgan.":d.status==="rejected"?"❌ Oldingi ariza rad etilgan. Yangi skrinshot yuborishingiz mumkin.":"Story joylang va skrinshotni yuboring — admin tasdiqlasa 100 000 so‘m olasiz.";if(d.status==="approved")$("submitStory").disabled=true;}catch(e){if($("storyStatus"))$("storyStatus").textContent=e.message}}
$("shareStory").onclick=async()=>{try{const r=await fetch("/referral-poster.jpg");if(!r.ok)throw Error("Reklama rasmi yuklanmadi.");const blob=await r.blob();const link=$("refLink").textContent.trim();if(!link.startsWith("http"))throw Error("Referal havola hali yuklanmadi.");const base=await createImageBitmap(blob);const canvas=document.createElement("canvas");canvas.width=base.width;canvas.height=base.height;const ctx=canvas.getContext("2d");ctx.drawImage(base,0,0);const scale=canvas.width/1080;const pad=42*scale,boxH=190*scale,boxY=canvas.height-boxH-45*scale;ctx.fillStyle="rgba(10,18,35,.92)";ctx.beginPath();ctx.roundRect(pad,boxY,canvas.width-pad*2,boxH,28*scale);ctx.fill();ctx.fillStyle="#ffffff";ctx.font="bold "+(34*scale)+"px Arial";ctx.fillText("DO‘STLARINGIZNI TAKLIF QILING",pad+28*scale,boxY+55*scale);ctx.fillStyle="#8ef0b0";ctx.font="bold "+(25*scale)+"px Arial";const maxW=canvas.width-pad*2-56*scale;let line="",lines=[];for(const ch of link){if(ctx.measureText(line+ch).width>maxW){lines.push(line);line=ch;}else line+=ch;}if(line)lines.push(line);lines.slice(0,2).forEach((v,i)=>ctx.fillText(v,pad+28*scale,boxY+(105+i*36)*scale));const out=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",.94));if(!out)throw Error("Rasm tayyorlanmadi.");const file=new File([out],"avto-test-story.jpg",{type:"image/jpeg"});if(navigator.share&&(!navigator.canShare||navigator.canShare({files:[file]}))){await navigator.share({files:[file],title:"AVTO TEST",text:"AVTO TEST — mening taklif havolam: "+link});toast("Ulashish oynasidan Instagram Stories ni tanlang.");}else{const url=URL.createObjectURL(out);const a=document.createElement("a");a.href=url;a.download="avto-test-story.jpg";a.click();toast("Rasm yuklandi. Instagramga kirib Storyga joylang.");setTimeout(()=>URL.revokeObjectURL(url),60000);}base.close();}catch(e){if(e.name!=="AbortError")toast(e.message||"Ulashishda xatolik.")}};
$("submitStory").onclick=async()=>{const file=$("storyProof")?.files?.[0];if(!file)return toast("Avval Instagram Story skrinshotini tanlang.");const fd=new FormData();fd.append("proof",file,file.name||"story-proof.jpg");const btn=$("submitStory");btn.disabled=true;btn.textContent="Yuborilmoqda...";try{const r=await fetch("/api/story/submit",{method:"POST",headers:{"X-Telegram-Init-Data":tg?.initData||""},body:fd});const d=await r.json();if(!r.ok)throw Error(d.error||"Yuborishda xatolik.");$("storyStatus").textContent="⏳ "+d.message;$("storyProof").value="";toast(d.message);await loadStoryStatus();}catch(e){toast(e.message)}finally{btn.disabled=false;btn.textContent="📤 Skrinshotni yuborish"}};
$("withdraw").onclick=async()=>{const btn=$("withdraw");if(btn.disabled)return;btn.disabled=true;try{const d=await api("/withdraw",{method:"POST",body:JSON.stringify({amount:Number($("amount").value),method:$("method").value,detail:$("detail").value,phone:$("phone").value,consent:$("consent").checked})});tap("ok");toast(d.message);$("amount").value="";$("consent").checked=false;await load()}catch(e){if(e.data?.channel){toast(e.message);if(tg?.openTelegramLink)tg.openTelegramLink("https://t.me/"+e.data.channel.replace("@",""))}else{tap("err");toast(e.message)}}finally{btn.disabled=false}};
$("detail").oninput=e=>{const d=e.target.value.replace(/\D/g,"").slice(0,19);e.target.value=d.replace(/(.{4})/g,"$1 ").trim()};
const uid=tg?.initDataUnsafe?.user?.id||"anon",SKEY="avtotest:v1:"+uid,PASS=.8;
let prog={tickets:{},exam:null},ticketN=0,lastReview=[],resultQuestions=[],submitting=false;
try{prog={...prog,...JSON.parse(localStorage.getItem(SKEY)||"{}")}}catch{}
const saveProg=()=>{try{localStorage.setItem(SKEY,JSON.stringify(prog))}catch{}};
const isPass=r=>!!r&&r.best>=Math.ceil(r.total*PASS);
const fmt=s=>Math.floor(s/60)+":"+String(s%60).padStart(2,"0");
function confirmBox(msg,cb){if(tg?.showConfirm)tg.showConfirm(msg,cb);else cb(window.confirm(msg))}
function updateExamInfo(){const e=prog.exam;$("examInfo").textContent="20 ta savol • 25 daqiqa"+(e?" • Eng yaxshi: "+e.best+"/"+e.total:"")}
function renderTickets(){
 const g=$("ticketGrid");g.innerHTML="";
 const keys=Object.keys(prog.tickets).filter(k=>+k>=1&&+k<=ticketN);
 $("ticketProgress").textContent=keys.length+" / "+ticketN;
 const avg=keys.length?Math.round(keys.reduce((s,k)=>s+prog.tickets[k].best/prog.tickets[k].total,0)/keys.length*100):null;
 $("questionProgress").textContent=avg===null?"—":avg+"%";
 if(!ticketN){g.innerHTML='<p class="empty">Hozircha savollar yuklanmagan. Keyinroq qaytib ko‘ring.</p>';$("continueTicket").classList.add("hidden");return}
 let next=0;for(let i=1;i<=ticketN;i++)if(!prog.tickets[i]){next=i;break}
 $("continueTicket").classList.toggle("hidden",!next);
 if(next)$("continueTicket").textContent="▶ Davom etish: Bilet "+next;
 for(let i=1;i<=ticketN;i++){const r=prog.tickets[i],b=document.createElement("button");b.className="ticket"+(r?(isPass(r)?" done":" fail"):"");b.innerHTML="<small>Bilet</small><b>"+i+"</b><i>"+(r?(isPass(r)?"✓ ":"")+r.best+"/"+r.total:"Yangi")+"</i>";b.onclick=()=>loadTicket(i);g.append(b)}
}
async function loadTickets(){try{const d=await api("/test?ticket=1");ticketN=Math.min(100,d.ticketCount||Math.ceil(d.total/10));renderTickets();updateExamInfo();window.scrollTo({top:0,behavior:"instant"});document.documentElement.scrollTop=0;document.body.scrollTop=0}catch(e){toast(e.message)}}
async function loadTicket(n){try{const d=await api("/test?ticket="+n+(proMode?"&pro=1":""));if(!d.questions.length)return toast("Bu biletda savollar yo‘q.");mode="ticket";ticket=n;questions=d.questions;answers=Array(questions.length).fill(-1);current=0;openQuiz("Bilet "+n);renderQuestion()}catch(e){toast(e.message)}}
async function startExam(){try{const d=await api("/test?mode=exam"+(proMode?"&pro=1":""));if(!d.questions.length)return toast("Admin hali savol yuklamagan.");mode="exam";questions=d.questions;answers=Array(questions.length).fill(-1);current=0;secondsLeft=1500;openQuiz("Imtihon");clearInterval(examTimer);examTimer=setInterval(()=>{secondsLeft--;if(secondsLeft<=0){clearInterval(examTimer);submitTest(true);return}updateCounter()},1000);renderQuestion()}catch(e){toast(e.message)}}
function openQuiz(t){$("testCategories").classList.add("hidden");$("ticketHome").classList.add("hidden");$("resultScreen").classList.add("hidden");$("quizScreen").classList.remove("hidden");$("quizTitle").textContent=t;window.scrollTo({top:0,behavior:"instant"})}
function updateCounter(){const c=$("quizCounter");c.textContent=mode==="exam"?"⏱ "+fmt(secondsLeft)+" · "+(current+1)+"/"+questions.length:"Savol "+(current+1)+" / "+questions.length;c.classList.toggle("warn",mode==="exam"&&secondsLeft<=300)}
function renderQuestion(){
 const q=questions[current];$("questionText").textContent=q.q;updateCounter();
 $("progressBar").style.width=(answers.filter(x=>x>=0).length/questions.length*100)+"%";
 const nums=$("questionNumbers");nums.innerHTML="";
 questions.forEach((_,i)=>{const b=document.createElement("button");b.className="number "+(answers[i]>=0?"answered ":"")+(i===current?"current":"");b.textContent=i+1;b.onclick=()=>{current=i;renderQuestion()};nums.append(b)});
 const el=nums.children[current];if(el)nums.scrollLeft=el.offsetLeft-nums.clientWidth/2+el.clientWidth/2;
 const box=$("answerOptions");box.innerHTML="";
 q.a.forEach((a,j)=>{const b=document.createElement("button");b.className="answer"+(answers[current]===j?" selected":"");b.textContent=(j+1)+") "+a;b.onclick=()=>{tap();answers[current]=j;renderQuestion()};box.append(b)});
 $("prevQuestion").disabled=current===0;
 $("nextQuestion").textContent=current===questions.length-1?"Natijani ko‘rish":"Keyingisi";
}
async function submitTest(force){
 if(submitting)return;
 const missing=answers.filter(x=>x<0).length;
 if(!force&&missing)return confirmBox(missing+" ta savolga javob bermadingiz. Baribir yakunlaysizmi?",ok=>{if(ok)submitTest(true);else{current=answers.indexOf(-1);renderQuestion()}});
 submitting=true;clearInterval(examTimer);
 try{
  const d=await api("/test/result",{method:"POST",body:JSON.stringify({questionIds:questions.map(x=>x.id),answers,pro:proMode,difficulty:proMode?"hard":mode==="exam"?"medium":"easy"})});
  const pct=d.total?Math.round(d.score/d.total*100):0;
  if(mode==="ticket"){const p=prog.tickets[ticket];if(!p||d.score>p.best)prog.tickets[ticket]={best:d.score,total:d.total};else if(p.total!==d.total)prog.tickets[ticket]={best:d.score,total:d.total}}
  else{const e=prog.exam;prog.exam={best:Math.max(e?.best||0,d.score),total:d.total}}
  saveProg();renderTickets();updateExamInfo();
  lastReview=d.review||[];resultQuestions=questions.slice();
  $("quizScreen").classList.add("hidden");$("resultScreen").classList.remove("hidden");
  $("reviewList").classList.add("hidden");$("reviewList").innerHTML="";$("reviewAnswers").textContent="Javoblarni ko‘rish";
  tap(d.passed?"ok":"err");
  $("resultMessage").textContent=d.passed?"🎉 Tabriklaymiz! Testdan o‘tdingiz.":"Yana bir bor urinib ko‘ring";
  $("resultScore").textContent=d.score+" / "+d.total+" to‘g‘ri";
  const rewardBox=$("resultReward");if(rewardBox){rewardBox.textContent=d.reward>0?"💰 Hamyonga +"+Number(d.reward).toLocaleString("uz-UZ")+" so‘m tushdi":(d.passed?"Bu test uchun mukofot avval olingan.":"80% va undan yuqori natija uchun mukofot beriladi.");rewardBox.classList.remove("hidden");}
  const ring=$("resultRing");ring.style.setProperty("--p",pct);ring.classList.toggle("bad",!d.passed);$("resultPercent").textContent=pct+"%";
  $("resultDots").innerHTML=lastReview.map((x,i)=>'<span class="'+(x.isCorrect?"good":"bad")+'">'+(i+1)+'</span>').join("");
  window.scrollTo({top:0,behavior:"instant"});
 }catch(e){toast(e.message)}finally{submitting=false}
}
function renderReview(){
 const box=$("reviewList");box.innerHTML="";
 lastReview.forEach((r,i)=>{const q=resultQuestions[i];if(!q)return;
  const card=document.createElement("div");card.className="review-item"+(r.isCorrect?"":" bad");
  const h=document.createElement("div");h.className="review-q";h.textContent=(i+1)+". "+q.q;card.append(h);
  q.a.forEach((a,j)=>{const o=document.createElement("div");o.className="review-opt"+(j===r.correct?" correct":j===r.selected?" wrong":"");o.textContent=(j+1)+") "+a+(j===r.correct?"  ✓":j===r.selected?"  ✗":"");card.append(o)});
  if(r.selected<0){const n=document.createElement("small");n.textContent="Javob berilmagan";card.append(n)}
  box.append(card)});
}
function leaveQuiz(){clearInterval(examTimer);$("quizScreen").classList.add("hidden");if(mode==="exam")$("testCategories").classList.remove("hidden");else $("ticketHome").classList.remove("hidden");window.scrollTo({top:0,behavior:"instant"})}
function askLeave(){if(!answers.some(x=>x>=0))return leaveQuiz();confirmBox("Testni to‘xtatasizmi? Natija saqlanmaydi.",ok=>{if(ok)leaveQuiz()})}
$("nextQuestion").onclick=()=>{if(current<questions.length-1){current++;renderQuestion()}else submitTest()};
$("prevQuestion").onclick=()=>{if(current>0){current--;renderQuestion()}};
$("openTickets").onclick=()=>{$("testCategories").classList.add("hidden");$("ticketHome").classList.remove("hidden");window.scrollTo({top:0,behavior:"instant"})};
$("backCategories").onclick=()=>{$("ticketHome").classList.add("hidden");$("testCategories").classList.remove("hidden");window.scrollTo({top:0,behavior:"instant"})};
$("openExam").onclick=startExam;
$("continueTicket").onclick=()=>{for(let i=1;i<=ticketN;i++)if(!prog.tickets[i])return loadTicket(i)};
$("backTickets").onclick=$("closeQuiz").onclick=askLeave;
$("resultHome").onclick=()=>{$("resultScreen").classList.add("hidden");if(mode==="exam")$("testCategories").classList.remove("hidden");else $("ticketHome").classList.remove("hidden");window.scrollTo({top:0,behavior:"instant"})};
$("retryTest").onclick=()=>mode==="exam"?startExam():loadTicket(ticket);
$("reviewAnswers").onclick=()=>{const box=$("reviewList"),show=box.classList.contains("hidden");if(show)renderReview();box.classList.toggle("hidden");$("reviewAnswers").textContent=show?"Yashirish":"Javoblarni ko‘rish";if(show)box.scrollIntoView({behavior:"smooth",block:"start"})};
updateExamInfo();
load().then(()=>{const open=new URLSearchParams(location.search).get("open");if(["wallet","withdraw","invite"].includes(open)){showPage(open==="invite"?"invite":"wallet");if(open==="withdraw")setTimeout(()=>{const target=Number(me?.referrals||0)>=5?$("withdrawFormPanel"):$("withdrawGate");target?.scrollIntoView({behavior:"smooth",block:"center"});},500);}});

/* AI yordamchi chat */
(()=>{
 const form=$("aiChatForm"),input=$("aiChatInput"),box=$("aiChatMessages"),send=$("aiChatSend");
 if(!form||!input||!box||!send)return;
 function bubble(text,who){const el=document.createElement("div");el.className="ai-bubble "+(who==="user"?"ai-user":"ai-bot");el.textContent=text;box.append(el);box.scrollTop=box.scrollHeight;return el;}
 form.addEventListener("submit",async e=>{
  e.preventDefault();const message=input.value.trim();if(message.length<2)return;
  bubble(message,"user");input.value="";send.disabled=true;send.textContent="...";
  const pending=bubble("Javob tayyorlanmoqda...","bot");
  try{const d=await api("/ai-chat",{method:"POST",body:JSON.stringify({message})});pending.textContent=d.reply||"Javob topilmadi.";}
  catch(err){pending.textContent=err.message||"AI bilan bog‘lanib bo‘lmadi.";}
  finally{send.disabled=false;send.textContent="Yuborish";box.scrollTop=box.scrollHeight;input.focus();}
 });
})();

/* GiftOl mijozlar bo‘limi */
(()=>{
 const $=id=>document.getElementById(id); if(!$("giftolType"))return;
 let lastPrice=null,lastParams=null,busy=false;
 const setMsg=(t)=>$("giftolMessage").textContent=t;
 function typeChanged(){
  const t=$("giftolType").value;
  $("giftolQuantityWrap").classList.toggle("hidden",!["stars","smm","pubg","ff"].includes(t));
  $("giftolMonthsWrap").classList.toggle("hidden",t!=="premium");
  $("giftolGiftWrap").classList.toggle("hidden",t!=="gift");
  $("giftolTextWrap").classList.toggle("hidden",t!=="gift");
  $("giftolSlugWrap").classList.toggle("hidden",t!=="nft");
  lastPrice=null;$("giftolBuy").disabled=true;$("giftolPrice").textContent="Narxni hisoblang";
 }
 function params(){
  const type=$("giftolType").value,p={type};
  const username=$("giftolUsername").value.trim().replace(/^@+/,"");
  if(["stars","premium","gift","nft"].includes(type)){if(!username)throw Error("Telegram username kiriting.");p.username=username;}
  if(["stars","smm","pubg","ff"].includes(type)){const n=Number($("giftolQuantity").value);if(!Number.isSafeInteger(n)||n<1)throw Error("Miqdorni to‘g‘ri kiriting.");p.quantity=n;}
  if(type==="premium")p.months=Number($("giftolMonths").value);
  if(type==="gift"){p.gift_id=$("giftolGiftId").value.trim();if(!p.gift_id)throw Error("Gift ID kiriting.");if($("giftolText").value.trim())p.text=$("giftolText").value.trim();}
  if(type==="nft"){p.slug=$("giftolSlug").value.trim();if(!p.slug)throw Error("NFT slug kiriting.");}
  return p;
 }
 async function calculate(){
  try{const p=params();setMsg("Narx olinmoqda…");$("giftolCalc").disabled=true;
   const q=new URLSearchParams(p);const d=await api("/giftol/price?"+q.toString());
   if(!Number.isSafeInteger(Number(d.customerPrice))||Number(d.customerPrice)<=0)throw Error("GiftOl narx javobidan summa aniqlanmadi. Buyurtma berilmadi.");
   lastPrice=Number(d.customerPrice);lastParams=p;
   $("giftolPrice").textContent=money(lastPrice)+" so‘m";$("giftolBuy").disabled=false;
   setMsg("Narx yangilandi. Buyurtma berishda narx serverda yana tekshiriladi.");
  }catch(e){lastPrice=null;$("giftolBuy").disabled=true;$("giftolPrice").textContent="Narx aniqlanmadi";setMsg(e.message);}
  finally{$("giftolCalc").disabled=false;}
 }
 async function buy(){
  if(busy||!lastPrice||!lastParams)return;
  if(!confirm(money(lastPrice)+" so‘m hamyoningizdan yechilsinmi?"))return;
  busy=true;$("giftolBuy").disabled=true;setMsg("Buyurtma yuborilmoqda…");
  try{const orderRef=(window.crypto?.randomUUID?.()||("ref"+Date.now()+Math.random().toString(36).slice(2))).replace(/-/g,"").slice(0,64);const d=await api("/giftol/order",{method:"POST",body:JSON.stringify({...lastParams,ref:orderRef})});
   if(d.pending)setMsg(d.message);else setMsg("Buyurtma qabul qilindi. Ref: "+d.ref);
   lastPrice=null;lastParams=null;$("giftolPrice").textContent="Narxni hisoblang";await giftolLoadBalance();await loadGiftolOrders();
  }catch(e){setMsg(e.message);$("giftolBuy").disabled=false;}
  finally{busy=false;}
 }
 window.giftolLoadBalance=async()=>{try{const d=await api("/me");$("giftolBalance").textContent="Hamyon: "+money(d.balance)+" so‘m";}catch(e){$("giftolBalance").textContent=e.message;}};
 window.giftolLoadOrders=loadGiftolOrders;
 async function loadGiftolOrders(){try{const d=await api("/giftol/orders"),box=$("giftolOrders");box.innerHTML="";if(!d.orders?.length){box.textContent="Hozircha buyurtma yo‘q.";return;}for(const o of d.orders){const el=document.createElement("div");el.className="giftol-order";const b=document.createElement("b");b.textContent="#"+o.id+" · "+o.service_type.toUpperCase();const p=document.createElement("p");p.textContent=money(o.amount)+" so‘m · "+o.status+" · "+o.ref;el.append(b,p);box.append(el);}}catch(e){$("giftolOrders").textContent=e.message;}}
 $("giftolType").addEventListener("change",typeChanged);$("giftolCalc").onclick=calculate;$("giftolBuy").onclick=buy;
 $("giftolRefresh").onclick=loadGiftolOrders;
 $("giftolServicesLoad").onclick=async()=>{try{const d=await api("/giftol/services");$("giftolServices").textContent=JSON.stringify(d,null,2);}catch(e){$("giftolServices").textContent=e.message;}};
 typeChanged();
})();
