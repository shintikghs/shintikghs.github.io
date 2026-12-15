const SUPABASE_URL="https://neqjzxfnbmibnhcgcocq.supabase.co";
const SUPABASE_ANON="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5lcWp6eGZuYm1pYm5oY2djb2NxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTczMzk0MDUsImV4cCI6MjExMjkxNTQwNX0.1Yf4_XWA7Xg36yK22HOkQkXAkDqrke4piGRGdCq5BN8";
const ADMIN_EMAILS=["shintitai@gmail.com"];
const sb=window.supabase.createClient(SUPABASE_URL,SUPABASE_ANON);
const $=id=>document.getElementById(id);
const CHARS=[["沈星回","⭐️"],["黎深","🍐"],["祁煜","🐟"],["秦徹","🚗"],["夏以晝","🍎"]];
let user=null,pulls=[],expenses=[],profile={favorites:[]},forecast={},version=1,wants={};
const FORECAST={
1:[["2026-12-18","秦徹・寂夜花述免五","free","官方簽到：累計7天領卡，2,000鑽累計15天約2027-01-01領"],["2026-12-31","週年慶混池","mixed","社區風聲為古婚混池、全員束髮主題（預測日期12/26~12/26）"],["2027-02-10","情人節混池","mixed","社區風聲為事後清晨主題（預測日期02/10~02/27）"],["2027-03-19","明日無處可逃復刻","rerun-mixed",""],["2027-03-19","夏以晝免五","free",""],["2027-04-06","觸痛訊號復刻","rerun-single",""],["2027-04-30","混池3","mixed",""],["2027-05-31","春天對花所做的事復刻","rerun-mixed",""],["2027-06-08","夏以晝生日卡","birthday","社區風聲為玩偶、吉他、蝴蝶結、氣球主題（預測日期06/08~06/15）"],["2027-07-03","混池4","mixed",""],["2027-07-29","沈星回免五","free",""],["2027-08-05","夏以晝單人月卡","single",""],["2027-09-08","混池5","mixed",""],["2027-09-27","夏以晝日卡3.0","solar",""],["2027-11-20","混池6","mixed",""]],
2:[["2026-12-18","秦徹・寂夜花述免五","free","官方簽到：2,000鑽約2027-01-01領"],["2026-12-31","週年慶混池","mixed","社區風聲為古婚混池、全員束髮主題（預測日期12/26~12/26）"],["2027-02-13","觸痛訊號復刻","rerun-single","日期分歧"],["2027-03-10","黎深日卡3.0","solar",""],["2027-03-19","夏以晝免五","free",""],["2027-05-30","春天對花所做的事復刻","rerun-mixed",""],["2027-06-16","秦徹日卡3.0","solar",""],["2027-07-29","沈星回免五","free",""],["2027-07-30","夏以晝單人月卡","single",""],["2027-09-27","夏以晝日卡3.0","solar",""]],
3:[["2026-12-18","秦徹・寂夜花述免五","free","官方簽到：2,000鑽約2027-01-01領"],["2026-12-31","週年慶混池","mixed","社區風聲為古婚混池、全員束髮主題（預測日期12/26~12/26）"],["2027-02-10","情人節混池","mixed",""],["2027-03-19","夏以晝免五","free",""],["2027-04-30","混池3","mixed",""],["2027-06-08","夏以晝生日卡","birthday",""],["2027-07-29","沈星回免五","free",""],["2027-08-05","夏以晝單人月卡","single",""]]};
function esc(s){return String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]))}
async function init(){
 const {data}=await sb.auth.getSession();
 if(data.session){user=data.session.user;showApp()} 
 sb.auth.onAuthStateChange((_e,s)=>{if(s){user=s.user;showApp()}});
}
$("googleBtn").onclick=async()=>{
 const {error}=await sb.auth.signInWithOAuth({provider:"google",options:{redirectTo:location.href.split("#")[0]}});
 if(error)$("loginMsg").textContent="Google 登入尚未啟用或設定未完成："+error.message+"（請管理者在 Supabase 後台 Authentication > Providers 啟用 Google，並把本站網址加入 Redirect URLs）";
};
$("logout").onclick=async()=>{await sb.auth.signOut();location.reload()};
document.querySelectorAll(".tab").forEach(b=>b.onclick=()=>{
 document.querySelectorAll(".tab").forEach(x=>x.classList.remove("active"));b.classList.add("active");
 ["pulls","spend","forecast","stats","atlas"].forEach(t=>$("tab-"+t).hidden=t!==b.dataset.tab);renderAll();});
async function showApp(){
 $("login").hidden=true;$("app").hidden=false;$("who").textContent=user.email;
 $("adminBox").hidden=!ADMIN_EMAILS.includes(user.email);
 $("poolList").innerHTML=window.CATALOG.map(p=>`<option value="${esc(p.name)}">`).join("");
 $("favs").innerHTML=CHARS.map(([n,e])=>`<label style="display:inline-block;margin-right:12px"><input type="checkbox" class="fav" value="${n}" style="width:auto"> ${e}${n}</label>`).join("");
 document.querySelectorAll(".fav").forEach(c=>c.onchange=saveProfile);
 const today=new Date().toISOString().slice(0,10);$("pullDate").value=today;$("expDate").value=today;$("fStart").value=today;
 await loadAll();renderAll();
}
async function loadAll(){
 let r=await sb.from("pulls").select("*").order("pull_date",{ascending:false});pulls=r.data||[];
 r=await sb.from("expenses").select("*").order("exp_date",{ascending:false});expenses=r.data||[];
 r=await sb.from("profiles").select("*").eq("user_id",user.id).maybeSingle();
 if(r.data){profile=r.data;document.querySelectorAll(".fav").forEach(c=>c.checked=(profile.favorites||[]).includes(c.value));}
 r=await sb.from("forecast_settings").select("*").eq("user_id",user.id).maybeSingle();
 if(r.data){forecast=r.data;$("fDiamonds").value=forecast.diamonds||0;$("fTickets").value=forecast.tickets||0;
  $("fMonthlyDays").value=forecast.monthly_days||0;$("fAnnual1").checked=!!forecast.annual1;$("fAnnual2").checked=!!forecast.annual2;
  $("fAnnual3").checked=!!forecast.annual3;$("fSecret").checked=!!forecast.secret_pact;wants=forecast.wants||{};}
}
async function saveProfile(){
 profile.favorites=[...document.querySelectorAll(".fav:checked")].map(c=>c.value);
 await sb.from("profiles").upsert({user_id:user.id,email:user.email,favorites:profile.favorites});
}
$("poolSearch").oninput=()=>{
 const p=window.CATALOG.find(x=>x.name===$("poolSearch").value);
 $("cardList").innerHTML=p?p.cards.map(c=>`<option value="${esc(c.name)}">`).join(""):"";
};
$("addPull").onclick=async()=>{
 const pool=$("poolSearch").value,card=$("cardSearch").value,count=+$("pullCount").value;
 if(!pool||!card||!count){$("pullMsg").textContent="卡池、卡片、抽數都要填";return}
 const char=(CHARS.find(([n])=>card.startsWith(n))||[])[0]||"";
 let want=$("want").value;
 if(want==="auto")want=(profile.favorites||[]).includes(char)?1:0; else want=+want;
 const {error}=await sb.from("pulls").insert({user_id:user.id,pool_name:pool,card_name:card,character:char,chain:$("chain").value,pull_count:count,pull_date:$("pullDate").value,wanted:!!want});
 $("pullMsg").textContent=error?("儲存失敗："+error.message+"（資料表可能尚未建立，請管理者執行 supabase/schema.sql）"):"已儲存到雲端";
 if(!error){await loadAll();renderAll()}
};
$("addExp").onclick=async()=>{
 const name=$("expName").value,amt=+$("expAmt").value;
 const {error}=await sb.from("expenses").insert({user_id:user.id,name,amount:amt,exp_date:$("expDate").value,pool_name:$("expPool").value||null});
 if(!error&&/月卡|鎏金卡/.test(name)){$("fMonthlyDays").value=(+$("fMonthlyDays").value||0)+30;await saveForecastSettings();}
 await loadAll();renderAll();
};
async function saveForecastSettings(){
 forecast={user_id:user.id,diamonds:+$("fDiamonds").value||0,tickets:+$("fTickets").value||0,start_date:$("fStart").value,
 monthly_days:+$("fMonthlyDays").value||0,annual1:$("fAnnual1").checked,annual2:$("fAnnual2").checked,annual3:$("fAnnual3").checked,
 secret_pact:$("fSecret").checked,wants};
 await sb.from("forecast_settings").upsert(forecast);renderForecast();
}
$("saveForecast").onclick=saveForecastSettings;
document.querySelectorAll(".ver").forEach(b=>b.onclick=()=>{version=+b.dataset.v;
 document.querySelectorAll(".ver").forEach(x=>x.classList.toggle("primary",x===b));renderForecast();});
$("adviceToggle").onchange=renderForecast;
$("addPool").onclick=async()=>{
 const {error}=await sb.from("banners").insert({name:$("newPool").value,year:+$("newYear").value||null,type:$("newType").value,created_by:user.id});
 alert(error?error.message:"已新增到共同圖鑑");renderAtlas();};
window.delPull=async id=>{await sb.from("pulls").delete().eq("id",id);await loadAll();renderAll()};
window.delExp=async id=>{await sb.from("expenses").delete().eq("id",id);await loadAll();renderAll()};
window.toggleWant=(name,el)=>{wants[name]=el.checked;saveForecastSettings()};
function renderAll(){renderPulls();renderSpend();renderForecast();renderStats();renderAtlas()}
function renderPulls(){
 $("pullList").innerHTML=pulls.length?pulls.map(p=>`<div class="row"><span>${esc(p.pool_name)}・${esc(p.card_name)}<br><span class="muted">${p.pull_date}・${p.chain==="rerun"?"復刻鏈":"限定鏈"}・${p.wanted?"想要":"歪卡"}</span></span><span>${p.pull_count} 抽 <button onclick="delPull('${p.id}')">刪除</button></span></div>`).join(""):"還沒有紀錄，先選自推再新增。";
 for(const chain of["limited","rerun"]){}
 const last={};[...pulls].sort((a,b)=>a.pull_date.localeCompare(b.pull_date)).forEach(p=>last[p.chain]=p);
 $("guarantee").innerHTML=["limited","rerun"].map(c=>{const p=last[c];
  return `<div class="row"><span>${c==="limited"?"限定鏈":"復刻鏈"}</span><span>${p?("上一張 "+esc(p.card_name)+"・"+(p.wanted?"小保底":"大保底推測")):"尚無紀錄"}</span></div>`}).join("");
}
function renderSpend(){
 const total=expenses.reduce((s,e)=>s+e.amount,0);
 $("expList").innerHTML=`<p>總消費 NT$${total.toLocaleString()}</p>`+expenses.map(e=>`<div class="row"><span>${esc(e.name)}<br><span class="muted">${e.exp_date}${e.pool_name?"・"+esc(e.pool_name):"・一般消費"}</span></span><span>NT$${e.amount} <button onclick="delExp('${e.id}')">刪除</button></span></div>`).join("");
}
function incomeUntil(dateStr){
 const start=new Date($("fStart").value||new Date()),end=new Date(dateStr);
 const days=Math.max(0,(end-start)/86400000);
 let diamonds=(+$("fDiamonds").value||0)+days*4330/30;
 diamonds+=Math.min(days,+$("fMonthlyDays").value||0)*100;
 let tickets=+$("fTickets").value||0;
 if($("fSecret").checked)tickets+=Math.floor(days/30)*12;
 const annualStart=new Date("2027-01-01");
 if(end>=annualStart){const weeks=Math.min(50,Math.max(0,(end-annualStart)/(7*86400000)));
  if($("fAnnual1").checked)diamonds+=680+weeks*120;
  if($("fAnnual2").checked){diamonds+=680;tickets+=Math.floor(weeks)}
  if($("fAnnual3").checked)diamonds+=680;}
 for(const [d,n,t] of FORECAST[version])if(t==="free"){
   const gift=n.includes("秦徹")?"2027-01-01":d; if(end>=new Date(gift)&&new Date(gift)>=start)diamonds+=2000;}
 return {diamonds:Math.floor(diamonds),tickets};
}
function renderForecast(){
 if(!user)return;let spentPulls=0;
 $("forecastList").innerHTML=FORECAST[version].map(([d,n,t,note])=>{
  const inc=incomeUntil(d);const avail=Math.floor(inc.diamonds/150)+inc.tickets-spentPulls;
  const avg=t==="mixed"?82.7:t==="solar"?125:t==="free"?0:70.9;
  const planned=t==="mixed"?85:Math.ceil(avg);
  const isWant=!!wants[n]; if(isWant&&t!=="free")spentPulls+=planned;
  const advice=$("adviceToggle").checked&&isWant&&t!=="free"?`<br><span class="chip">氪金建議：先買小禮包（約NT$15／NT$30）補差額${(+$("fMonthlyDays").value||0)===0?"，沒月卡先買月卡":""}</span>`:"";
  return `<div class="row"><span>${t==="mixed"?"✨":""}<b>${esc(n)}</b> <span class="muted">${d}</span><br>${note?esc(note)+"<br>":""}${t==="free"?"登入送 2,000 鑽，不用抽":`平均約 ${avg} 抽可得0階${t==="mixed"?' <label style="display:inline"><input type="checkbox" checked style="width:auto">要拿服裝</label>':""}`}${advice}</span>
  <span>約 ${avail} 抽<br>${t!=="free"?`<label style="display:inline"><input type="checkbox" ${isWant?"checked":""} onchange="toggleWant('${esc(n)}',this)" style="width:auto">要抽</label>`:""}</span></div>`}).join("");
}
async function renderStats(){
 const total=pulls.reduce((s,p)=>s+p.pull_count,0),want=pulls.filter(p=>p.wanted);
 const avg=pulls.length?(total/pulls.length).toFixed(1):"-";
 let cross="—";
 try{const {data}=await sb.rpc("cross_user_target_average");if(data&&data[0])cross=Number(data[0].avg_pulls).toFixed(1)+" 抽（"+data[0].samples+" 筆）";}catch(e){}
 $("statsBox").innerHTML=`<p>總抽數 ${total}・五星 ${pulls.length} 張・平均 ${avg} 抽・想要 ${want.length}／不想要 ${pulls.length-want.length}</p>
 <p>跨使用者目標卡平均：${cross}（只顯示彙總，不看對方明細）</p>
 <p>運氣稱號：${pulls.length?(avg<=45?"運氣不錯":"穩穩攢鑽中"):"還沒開始"}</p>`;
 const byPool={};pulls.forEach(p=>{(byPool[p.pool_name]=byPool[p.pool_name]||[]).push(p)});
 $("charts").innerHTML=Object.entries(byPool).map(([n,ps])=>{const a=ps.reduce((s,p)=>s+p.pull_count,0)/ps.length;
  return `<div>${esc(n)} 平均 ${a.toFixed(1)} 抽<div class="bar"><i style="width:${Math.min(100,a)}%"></i></div></div>`}).join("");
}
async function renderAtlas(){
 let extra=[];try{const {data}=await sb.from("banners").select("*").order("year",{ascending:false});extra=data||[]}catch(e){}
 $("atlasList").innerHTML=window.CATALOG.map(p=>`<div class="row"><span><b>${esc(p.name)}</b> <span class="muted">${p.year||""}・圖鑑${p.cards.length}張</span><br><span class="muted">${p.cards.map(c=>esc(c.name)).join("、")}</span></span></div>`).join("")
 +extra.map(p=>`<div class="row"><span><b>${esc(p.name)}</b> <span class="muted">${p.year||""} ${esc(p.type||"")}</span></span></div>`).join("");
}
init();
