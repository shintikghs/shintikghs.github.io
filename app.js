const SUPABASE_URL="https://neqjzxfnbmibnhcgcocq.supabase.co";
const SUPABASE_ANON="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5lcWp6eGZuYm1pYm5oY2djb2NxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTczMzk0MDUsImV4cCI6MjExMjkxNTQwNX0.1Yf4_XWA7Xg36yK22HOkQkXAkDqrke4piGRGdCq5BN8";
const sb=window.supabase.createClient(SUPABASE_URL,SUPABASE_ANON);
const $=id=>document.getElementById(id);
const CHARS=[["沈星回","⭐️"],["祁煜","🐟"],["黎深","🍐"],["秦徹","🚗"],["夏以晝","🍎"]];
const EMOJI=Object.fromEntries([...CHARS,["混池","✨"]]);
let user=null,pulls=[],expenses=[],favorites=[],view="抽卡紀錄",selPool=null,selUnit=null,showCreate=false,createStep=0,createCard="",expanded={},advice=false,version=+(localStorage.getItem("forecast-version")||1),filter="全部排期",expFilter="全部",analysisTab="全部",showImport=false,importDraft="";
const EMPTY_SETTINGS=()=>({diamonds:"",tickets:"",start:"",monthly:false,monthlyDays:"",annual:[false,false,false],annualDays:"",secret:false,packs:{},packScope:""});
let state={units:[],guarantee:{},plans:{},doubleGoldIds:[],probes:[],settings:EMPTY_SETTINGS()};
const isEmptyVal=v=>v===""||v===null||v===undefined;
function settingsMissing(st=state.settings){const m=[];
 if(isEmptyVal(st.diamonds))m.push("目前鑽石");
 if(isEmptyVal(st.tickets))m.push("深空許願券");
 if(!st.start)m.push("起始日");
 if(st.monthly&&isEmptyVal(st.monthlyDays))m.push("月卡剩餘天數");
 if((st.annual||[]).some(Boolean)&&isEmptyVal(st.annualDays))m.push("年卡剩餘天數");
 if(Object.values(st.packs||{}).some(v=>+v>0)&&!st.packScope)m.push("禮包買給哪些池");
 return m}
const reqDot=(id,show)=>`<span class="req-dot" id="${id}" ${show?"":"hidden"} title="必填" aria-label="必填"></span>`;
window.toggleReq=(inputId,dotId)=>{const el=$(inputId),dot=$(dotId);if(el&&dot)dot.hidden=el.value!==""};
window.toggleMonthlyReq=()=>{const dot=$("dotMonthlyDays");if(dot)dot.hidden=!($("sMonthly").checked&&$("sMonthlyDays").value==="")};
window.toggleAnnualReq=()=>{const dot=$("dotAnnualDays");if(dot)dot.hidden=!([0,1,2].some(i=>$("sAnnual"+i).checked)&&$("sAnnualDays").value==="")};
const esc=s=>String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const taipeiNowKey=(d=new Date())=>{const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(d).map(x=>[x.type,x.value]));return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`};
const today=()=>taipeiNowKey().slice(0,10);
const fmtD=d=>d?d.replaceAll("-","/").replace(/\/0/g,"/"):"";
const addDays=(d,n)=>{const x=new Date(d+"T00:00:00Z");x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)};
const isStaggeredPool=pool=>/分批|伴生月卡|單人池|生日卡|日卡/.test((pool?.dateNote||"")+(pool?.name||""));
function poolStarts(pool){return[...new Set([pool?.windowStart||pool?.firstDate||pool?.sortDate,...((pool?.rerunNote||"").match(/\d{4}-\d{2}-\d{2}/g)||[])].filter(Boolean))].sort()}
function poolWindows(pool){const starts=poolStarts(pool);if(!starts.length)return[];return starts.map((s,i)=>({start:s,end:i===0&&pool.windowEnd?pool.windowEnd:s===pool.rerunWindowStart&&pool.rerunWindowEnd?pool.rerunWindowEnd:addDays(s,isStaggeredPool(pool)?400:20)}))}
const poolDateMin=pool=>poolWindows(pool)[0]?.start||"";
const poolStateAt=(d,nowKey=taipeiNowKey())=>(d.from&&nowKey<d.from+'T05:00')?'upcoming':(d.to&&nowKey>=d.to+'T05:00')?'ended':'active';
const isCurrentPool=(pool,chain)=>(typeof CURRENT_POOLS!=="undefined"?CURRENT_POOLS:[]).some(d=>d.pool===pool?.name&&(!chain||d.chain===chain)&&poolStateAt(d)==='active');
const poolDateMax=pool=>{const m=poolWindows(pool).reduce((a,w)=>w.end>a?w.end:a,"");return isCurrentPool(pool)&&today()>m?today():m};
function poolWindowText(pool){const ws=poolWindows(pool);if(!ws.length)return"圖鑑未提供開池日期";if(pool.rerunWindowStart&&pool.rerunWindowEnd)return poolStarts(pool)[0]+" 起開放；復刻 "+pool.rerunWindowStart+"～"+pool.rerunWindowEnd;if(isStaggeredPool(pool))return poolStarts(pool).map(s=>s+(pool.name.includes("・")?" 起開放／復刻":" 起分批開放／復刻")).join("；");return ws.map(w=>w.start+"～"+w.end).join("；")}
// 抽卡日期自動帶入：進行中的池帶當天，過往卡池帶開池日（復刻帶復刻開池日）。
function defaultPoolDate(pool,chain){const t=today();const starts=poolStarts(pool);if(!starts.length)return t;
 if(isCurrentPool(pool,chain||"limited"))return t;
 const openStarts=chain==="rerun"?starts.slice(1):chain==="limited"?starts.slice(0,1):starts;
 if(openStarts.some(s=>t>=s&&t<=addDays(s,20)))return t;
 const past=starts.filter(s=>s<=t);if(!past.length)return starts[0];
 if(chain==="rerun"&&past.length>1)return past[past.length-1];
 return past[0]}
window.defaultPoolDateForCreate=chain=>{const pool=window.CATALOG.find(p=>p.name===selPool);return pool?defaultPoolDate(pool,chain):today()};
const dateInPool=(pool,d)=>!d||(d===today()&&isCurrentPool(pool))||!poolWindows(pool).length||poolWindows(pool).some(w=>d>=w.start&&d<=w.end);
const isPermanentCard=name=>window.PERMANENT_CARDS.some(c=>c.name===name);
// 卡片統一表達：男主名•卡名•限定／常駐（☀️日卡／🌙月卡）；不是日卡的都是月卡🌙。只改顯示，內部卡名／池名鍵值不變。
const CHAR_NAMES=CHARS.map(c=>c[0]);
function splitCard(name){const t=String(name||"");const ch=CHAR_NAMES.find(n=>t.startsWith(n+"・")||t.startsWith(n+"•"));return ch?{character:ch,card:t.slice(ch.length+1)}:{character:"",card:t}}
function poolKind(pool){return pool&&pool.name.includes("日卡")&&!pool.name.includes("生日卡")?"日卡":"月卡"}
function formatCard(name,{character,permanent,kind}={}){const t=splitCard(name);const ch=character||t.character;return `${ch?ch+"•":""}${t.card}•${permanent?"常駐":"限定"}（${kind==="日卡"?"☀️日卡":"🌙月卡"}）`}
function catalogCard(name){for(const pool of window.CATALOG){const c=pool.cards.find(x=>x.name===name);if(c)return{card:c,pool}}return null}
function formatCardByName(name){const legacy=window.CATALOG.find(p=>p.poolTitle&&name.endsWith("・"+p.poolTitle));if(legacy)return formatCard(name,{kind:"日卡"});const perm=window.PERMANENT_CARDS.find(c=>c.name===name);if(perm)return formatCard(name,{character:perm.character,permanent:true,kind:perm.kind});const hit=catalogCard(name);if(hit)return formatCard(name,{character:hit.card.character,kind:poolKind(hit.pool)});return formatCard(name,{})}
const formatPoolCard=(c,pool)=>formatCard(c.name,{character:c.character,kind:poolKind(pool)});
// 舊紀錄卡名錯誤偵測：卡名等於池名／不在圖鑑（含常駐）就亮紅點，請使用者重新選卡。
const normCardName=s=>String(s||"").trim().replace(/[•·]/g,"・");
const VALID_CARD_NAMES=new Set([...window.CATALOG.flatMap(p=>p.cards.map(c=>normCardName(c.name))),...window.PERMANENT_CARDS.map(c=>normCardName(c.name)),"秦徹・寂夜花述"]);
const VALID_CARD_SUFFIXES=new Set([...VALID_CARD_NAMES].map(n=>splitCard(n).card));
function pullCardInvalid(p){const n=normCardName(p?.card_name);if(!n)return true;if(VALID_CARD_NAMES.has(n))return false;const t=splitCard(n);if(!t.character&&VALID_CARD_SUFFIXES.has(t.card))return false;return true}
// 每張五星最多 70 抽（70 抽保底）：條長與計算一律封頂 70，超過的舊紀錄亮紅點請使用者重新記錄。
const cap70=n=>Math.min(70,Math.max(0,+n||0));
const capPad=n=>Math.min(69,Math.max(0,+n||0));
const pullCountOver=p=>(+p?.pull_count||0)>70;
// 雙金標記：存在 state.doubleGoldIds（雲端同步），不改抽數與統計；匯入資料若帶 double_gold 也認。
const isDoubleGold=p=>!!p?.double_gold||(state.doubleGoldIds||[]).includes(p?.id);
const doubleGoldBadge=p=>isDoubleGold(p)?'<span class="badge" style="background:#f6c453;color:#5b4300">雙金</span>':"";
const pullInvalid=p=>pullCardInvalid(p)||pullCountOver(p);
function pullInvalidText(p){const a=[];if(pullCardInvalid(p))a.push("卡名有誤，請重新選卡");if(pullCountOver(p))a.push(`抽數 ${p.pull_count} 超過 70，每張五星最多 70 抽，請重新記錄`);return a.join("；")}
function invalidPulls(){return pulls.filter(pullInvalid)}
const invalidDot=(title="紀錄有誤，請重新記錄")=>`<span class="req-dot" title="${title}" aria-label="${title}"></span>`;
function poolForPull(p){const u=state.units.find(x=>x.label===p.pool_name);return (u&&window.CATALOG.find(x=>x.name===u.pool))||window.CATALOG.find(x=>x.poolTitle&&normCardName(p.card_name).endsWith("・"+x.poolTitle))||window.CATALOG.find(x=>x.name===p.pool_name)||window.CATALOG[0]}
// 五星紀錄編輯表單（卡名錯誤時就是重新選卡）：卡片／抽數／日期／歪不歪都能改。
function fixPullFormHtml(p){const pool=poolForPull(p);const prefix="fix-"+p.id;const badCard=pullCardInvalid(p);const over=pullCountOver(p);const bad=badCard||over;
 return `<div id="fixPull-${p.id}" style="background:var(--surface-alt);border-radius:16px;padding:12px;margin:8px 0;outline:${bad?"2px solid var(--danger)":"none"}">
 <b>${bad?invalidDot(pullInvalidText(p))+" 重新記錄（"+pullInvalidText(p)+"）":"編輯這張五星"}</b>
 <div class="sentence"><input id="${prefix}Count" type="number" min="1" max="70" inputmode="numeric" value="${p.pull_count?cap70(p.pull_count):""}" aria-label="抽數（距離上一張五星）"><span>抽抽到</span>
 <div class="picker sentencePicker"><input type="hidden" id="${prefix}Card" value="${badCard?"":esc(p.card_name)}">
 <button type="button" class="pickerBtn" aria-haspopup="listbox" aria-expanded="false" onclick="togglePicker('${prefix}CardPicker',this)">
 <span class="pickerMain"><b id="${prefix}CardLabel">${badCard?"重新選卡…（原紀錄："+esc(formatCardByName(p.card_name))+"）":esc(formatCardByName(p.card_name))}</b><small id="${prefix}CardSub">當期限定＋全部常駐卡（共 ${window.PERMANENT_CARDS.length} 張）</small></span><span class="pickerArrow">▾</span></button>
 <div class="pickerPanel" id="${prefix}CardPicker" hidden>
 <input type="search" placeholder="搜尋卡名或角色…（例如：夏）" aria-label="搜尋卡名或角色" oninput="filterPicker(this,'${prefix}CardList')" onsearch="filterPicker(this,'${prefix}CardList')">
 <div class="pickerList" id="${prefix}CardList" role="listbox" aria-label="五星思念清單（當期限定與全部常駐卡）">
 ${cardItemsHtml(pool,'pickCard',prefix)}
 </div><p class="pickerEmpty muted" hidden>找不到符合的卡片，換個關鍵字試試。</p></div></div><span>卡</span></div>
 <label>抽卡日期<input id="${prefix}Date" type="date" value="${p.pull_date||defaultPoolDate(pool,p.chain)}" min="${poolDateMin(pool)}" max="${poolDateMax(pool)}"><span class="small">開池時間：${poolWindowText(pool)}。不在開池時間內的日期選不了。</span></label>
 <fieldset style="border:0"><legend>是否為想要的卡（歪不歪）</legend><div class="flex">
 <button class="pill ${p.wanted?"active":""}" id="${prefix}Want1" onclick="setWant(1,'${prefix}')">想要的卡</button><button class="pill ${p.wanted?"":"active"}" id="${prefix}Want0" onclick="setWant(0,'${prefix}')">不是想要的卡（歪）</button></div>
 <input type="hidden" id="${prefix}WantVal" value="${p.wanted?1:0}">
 <p id="${prefix}WantNote" class="small" role="status">重新選卡後會依自推（${favorites.join("、")}）自動判定歪不歪，也可以自己改；只改抽數／日期不會動到原判定。</p></fieldset>
 <label><input id="${prefix}Double" type="checkbox" ${isDoubleGold(p)?"checked":""}> 雙金（同一個十連出兩張五星）</label>
 <button class="primary" onclick="saveFixPull('${p.id}')">儲存修改</button> <button onclick="toggleFixPull('${p.id}')">取消</button><p id="${prefix}Msg" class="red"></p></div>`}
window.toggleFixPull=id=>{expanded['fixPull-'+id]=!expanded['fixPull-'+id];render();if(expanded['fixPull-'+id])document.getElementById('fixPull-'+id)?.scrollIntoView({behavior:'smooth',block:'center'})};
window.gotoFixPull=(unitId,pullId)=>{const u=state.units.find(x=>x.id===unitId);if(u){selPool=u.pool;selUnit=u.id}showCreate=false;createStep=0;view="抽卡紀錄";expanded['fixPull-'+pullId]=true;render();document.getElementById('fixPull-'+pullId)?.scrollIntoView({behavior:'smooth',block:'center'})};
window.saveFixPull=async id=>{const p=pulls.find(x=>x.id===id);const prefix="fix-"+id;const card=$(prefix+"Card").value,count=+$(prefix+"Count").value,date=$(prefix+"Date").value,msg=$(prefix+"Msg");
 if(!card){msg.textContent="請從選單重新選擇正確的卡片";return}
 if(!count||count<1){msg.textContent="請輸入抽數（距離上一張五星的抽數，至少 1）";return}
 if(count>70){msg.textContent="每張五星最多 70 抽（70 抽保底），請填距離上一張五星的抽數，不要填累計抽數。";$(prefix+"Count").focus();return}
 const pool=poolForPull(p);if(date&&date!==(p.pull_date||"")&&!dateInPool(pool,date)){msg.textContent="日期不在開池時間內（"+poolWindowText(pool)+"），請改選開池期間內的日期。";return}
 const char=(CHARS.find(([n])=>card.startsWith(n))||[])[0]||"";
 const{error}=await sb.from("pulls").update({card_name:card,character:char,pull_count:count,pull_date:date||null,wanted:$(prefix+"WantVal").value==="1"}).eq("id",id);
 if(error){msg.textContent="儲存失敗，請再試一次。";return}
 const u=state.units.find(x=>x.label===p.pool_name);
 state.doubleGoldIds=[...new Set(state.doubleGoldIds||[])].filter(x=>x!==id);
 if($(prefix+"Double")?.checked)state.doubleGoldIds.push(id);
 if(u&&u.totalPulls!=null&&count!==(p.pull_count||0)){u.totalPulls+=(count-(p.pull_count||0))}
 await saveState();
 expanded['fixPull-'+id]=false;await load()};

const formatPermanentCard=c=>formatCard(c.name,{character:c.character,permanent:true,kind:c.kind});
function poolCardsText(pool){return pool.cards.map(c=>formatPoolCard(c,pool)).join("、")}
function poolDisplay(pool){return pool.poolTitle?pool.poolTitle:pool.cards.length===1?formatPoolCard(pool.cards[0],pool):pool.name}
function unitDisplay(u){if(!u)return"";const pool=window.CATALOG.find(p=>p.name===u.pool);
 const all=[...(pool?pool.cards.map(c=>({name:c.name,fmt:formatPoolCard(c,pool)})):[]),...window.CATALOG.flatMap(p=>p.cards.map(c=>({name:c.name,fmt:formatPoolCard(c,p)})))];
 const hit=all.find(x=>{const card=splitCard(x.name).card;return card&&(u.label||"").includes(card)});
 if(hit)return hit.fmt;
 if(pool&&pool.cards.length===1)return formatPoolCard(pool.cards[0],pool);
 return u.label||pool?.name||""}
function unitDisplayByLabel(label){const u=state.units.find(x=>x.label===label);return u?unitDisplay(u):label}
function formatTextCards(text){let t=String(text||"");const entries=[["秦徹・寂夜花述","秦徹•寂夜花述•限定（🌙月卡）"],...window.CATALOG.flatMap(p=>p.cards.map(c=>[c.name,formatPoolCard(c,p)])),...window.PERMANENT_CARDS.map(c=>[c.name,formatPermanentCard(c)])].sort((a,b)=>b[0].length-a[0].length);for(const[raw,fmt]of entries)t=t.split(raw).join(fmt);return t}
function forecastDisplay(e){const[name,char]=e;if(char==="混池")return name;
 const quoted=name.match(/「([^」]+)」/);const kind=name.includes("日卡")&&!name.includes("生日卡")?"日卡":"月卡";
 if(quoted&&window.CATALOG.some(p=>p.poolTitle===quoted[1]))return name;
 if(quoted)return formatCard(quoted[1],{character:char,kind});
 if(name.startsWith(char+"・"))return formatCard(name,{character:char,kind});
 return name}
// 社區風聲預設不顯示（怕暴雷）：只顯示「查看卡池社區風聲」，點開才看「網傳為××××」。官方消息不藏。
function rumorHtml(e){if(!e[6]||e[6].startsWith("官方"))return"";
 const text=formatTextCards(e[6].replace(/^社區風聲為/,"網傳為"));
 return `<details class="rumor"><summary>查看卡池社區風聲</summary><p class="pink" style="font-weight:500">${esc(text)}</p></details>`}
function cardItemsHtml(pool,fn,extra){const item=(c,sub,fmt)=>`<button type="button" role="option" class="pickerItem" data-search="${esc(c.name+" "+fmt+" "+c.character+" "+sub+" "+(c.name.includes("隱密日出")?"隱秘日出":""))}" onclick="${fn}('${esc(c.name)}','${esc(sub)}'${extra?",'"+extra+"'":""})"><b>${esc(fmt)}</b><small>${esc(sub)}</small></button>`;
 return pool.cards.map(c=>item(c,(pool.poolTitle?pool.poolTitle+"・":"")+pool.name+"（"+pool.year+"）當期",formatPoolCard(c,pool))).join("")+window.PERMANENT_CARDS.map(c=>item(c,"常駐池",formatPermanentCard(c))).join("")}

function dots(label,html){return `<button class="dots" aria-label="查看詳情：${esc(label)}" title="${esc(label)}" onclick="showDots(this)" data-label="${esc(label)}" data-html="${encodeURIComponent(html)}"><i><b></b><b></b><b></b></i></button>`}
// 編輯小鉛筆：和三點同風格、稍微大一點點（24×32 按鈕、17px 圓圈），絕對定位在卡片右下角（父層加 has-edit）。
function pencil(label,onclick){return `<button class="dots edit-pencil" aria-label="${esc(label)}" title="${esc(label)}" onclick="${onclick}"><i><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg></i></button>`}
// 刪除小垃圾桶：和三點、鉛筆同色同風格、同大小，放在鉛筆左邊（父層加 has-edit）。
function trash(label,onclick){return `<button class="dots delete-icon" aria-label="${esc(label)}" title="${esc(label)}" onclick="${onclick}"><i><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/><path d="M10 11v6M14 11v6"/></svg></i></button>`}
window.showDots=el=>{$("modal").innerHTML=`<div class="modal" onclick="if(event.target===this)closeModal()"><div><div class="flex"><h3>${esc(el.dataset.label)}</h3><button class="right" aria-label="關閉詳情" onclick="closeModal()">×</button></div><div class="body">${decodeURIComponent(el.dataset.html)}</div></div></div>`};
window.closeModal=()=>$("modal").innerHTML="";
document.addEventListener("keydown",e=>{if(e.key==="Escape")closeModal()});
$("headDots").innerHTML=dots("圖鑑與墊抽鏈說明",`<p>台服卡池圖鑑共 ${window.CATALOG.length} 個卡池、${window.CATALOG.reduce((s,p)=>s+p.cards.length,0)} 張五星思念，依首次開放日期新到舊排序；日卡與生日卡每位男主各是一個卡池；卡片統一寫成「男主名•卡名•限定／常駐（☀️日卡／🌙月卡）」，不是日卡的都是月卡🌙；同一卡池的復刻可分成多個紀錄單位，各自計算。</p><p>墊抽分<strong>限定</strong>（混池／單人池／生日池／日卡互相延續）與<strong>復刻</strong>（復刻池自己延續）兩條鏈，不互通。已照卡池日期接鏈重算，平均出卡抽數含期初墊抽。</p>`);
$("googleBtn").onclick=async()=>{const{error}=await sb.auth.signInWithOAuth({provider:"google",options:{redirectTo:location.href.split("#")[0]}});if(error)$("loginMsg").textContent=error.message};
async function init(){const{data}=await sb.auth.getSession();if(data.session){user=data.session.user;await load()}sb.auth.onAuthStateChange(async(_e,s)=>{if(s&&!user){user=s.user;await load()}})}
async function load(){$("login").hidden=true;$("app").hidden=false;$("root").innerHTML="<p class='muted' style='text-align:center;padding:40px'>載入中…</p>";
 let r=await sb.from("pulls").select("*").order("pull_date",{ascending:false});pulls=r.data||[];
 r=await sb.from("expenses").select("*").order("exp_date",{ascending:false});expenses=r.data||[];
 r=await sb.from("profiles").select("*").eq("user_id",user.id).maybeSingle();favorites=r.data?.favorites||[];
 r=await sb.from("forecast_settings").select("*").eq("user_id",user.id).maybeSingle();
 if(r.data?.wants&&r.data.wants.units)state={...state,...r.data.wants};
 else if(r.data&&(r.data.diamonds!=null||r.data.tickets!=null||r.data.start_date)){state.settings.diamonds=r.data.diamonds??"";state.settings.tickets=r.data.tickets??"";state.settings.start=r.data.start_date||"";state.settings.monthlyDays=r.data.monthly_days??""}
 state.settings={...EMPTY_SETTINGS(),...(state.settings||{})};
 state.settings.annual=Array.isArray(state.settings.annual)?state.settings.annual:[false,false,false];
 state.settings.packs=state.settings.packs||{};
 state.probes=Array.isArray(state.probes)?state.probes:[];
 // 舊版未填就自動帶入的預設值（從未自己填過）清成空白，避免新使用者看到別人的數字
 const _st=state.settings;
 if(+_st.diamonds===56071&&+_st.tickets===12&&_st.start==="2026-12-12"&&_st.monthly===true&&+_st.monthlyDays===30&&_st.annual.every(Boolean)&&+_st.annualDays===350&&!_st.secret&&!Object.values(_st.packs).some(v=>+v>0))
  state.settings=EMPTY_SETTINGS();
 // 日卡／生日卡已拆成每位男主一個池：舊單位（pool 為彙總名）依標籤／五星紀錄對應到新池
 for(const u of state.units||[]){if(!["24生日卡","25生日卡","26生日卡","1.0日卡","2.0日卡","3.0日卡"].includes(u.pool))continue;
  const hit=window.CATALOG.filter(p=>p.name.startsWith(u.pool+"・")).find(p=>{const ch=p.cards[0].character,card=p.cards[0].name;
   return (u.label||"").includes(ch)||(u.label||"").includes(card.split("・")[1])||pulls.some(x=>x.pool_name===u.label&&(x.character===ch||x.card_name===card))});
  if(hit)u.pool=hit.name}
 if(!selPool||!window.CATALOG.some(p=>p.name===selPool))selPool=[...window.CATALOG].sort((a,b)=>b.sortDate.localeCompare(a.sortDate))[0].name;
 render()}
async function saveState(){await sb.from("forecast_settings").upsert({user_id:user.id,diamonds:Number(state.settings.diamonds)||0,tickets:Number(state.settings.tickets)||0,start_date:state.settings.start||null,monthly_days:Number(state.settings.monthlyDays)||0,annual1:state.settings.annual[0],annual2:state.settings.annual[1],annual3:state.settings.annual[2],secret_pact:false,wants:state})}
async function saveFavs(){await sb.from("profiles").upsert({user_id:user.id,email:user.email,favorites})}
function unitPulls(u){return pulls.filter(p=>p.pool_name===u.label)}
function unitStats(u){const ps=unitPulls(u).filter(p=>p.pull_count);const excess=ps.reduce((s,p)=>s+Math.max(0,p.pull_count-70),0);
 const total=Math.max(0,u.totalPulls!=null?u.totalPulls-excess:ps.reduce((s,p)=>s+cap70(p.pull_count),0)+capPad(u.pad));
 const actual=ps.map((p,i)=>cap70(cap70(p.pull_count)+(i===ps.length-1?capPad(u.openingPad):0)));
 return{ps,total,avg:ps.length?actual.reduce((a,b)=>a+b,0)/ps.length:null,want:ps.filter(p=>p.wanted).length,not:ps.filter(p=>!p.wanted).length,pad:capPad(u.reportedPad??(ps.length?(u.pad||0):capPad(u.openingPad)+capPad(u.pad)))}}
// 別的男主（非自推）的日卡／生日卡單位算墊池失敗、不算歪卡：只排除在「各單位歪卡率比較」圖表，
// 紀錄本身、墊抽／保底鏈、平均與運氣稱號都不動。依圖鑑池型與池內男主判斷，自推改了跟著改。
function isOtherSolarBirthdayUnit(u){const pool=window.CATALOG.find(p=>p.name===u?.pool);
 if(pool)return /日卡|生日卡/.test(pool.name)&&pool.cards.length>0&&pool.cards.every(c=>!favorites.includes(c.character));
 const name=String(u?.pool||"");if(!/日卡|生日卡/.test(name))return false;
 const ch=CHAR_NAMES.find(n=>name.endsWith("・"+n));return !!ch&&!favorites.includes(ch)}
function allStats(){const us=state.units.filter(u=>!u.exclude);const ps=us.flatMap(u=>unitPulls(u));const total=us.reduce((s,u)=>s+unitStats(u).total,0);
 const want=ps.filter(p=>p.wanted).length;return{total,count:ps.length,avg:ps.length?total/ps.length:null,want,not:ps.length-want}}
function luck(){const s=allStats();if(!s.count)return["還沒開始抽","","記錄第一張五星後就會有稱號"];
 const a=s.avg,mi=a<=35?0:a<=42?1:a<=48?2:a<=55?3:a<=62?4:5;
 const main=["天選之人","歐皇附體","運氣不錯","普普通通","有點非","非酋本酋"][mi];
 const r=s.want/s.count*100,si=r>=80?0:r>=65?1:r>=50?2:r>=35?3:4;
 const sub=["本命召喚師","本命常客","一半本命、一半別家男主","攔截常客","歪卡磁鐵"][si];
 const line=[
  ["歐到像開外掛，本命還自己排隊上門","出卡快、本命也常來，卡池根本是自家客廳","歐氣爆棚，本命和別家男主輪流來報到","出卡超快，可惜常被別人的卡插隊","金光來得快，來的卻幾乎都是別人家的孩子"],
  ["很歐，而且本命幾乎不缺席","歐氣在線，本命大多準時報到","很歐，但本命和別家男主各來一半","很歐，可惜常被別人的卡攔胡","歐是歐，歪也是真的歪，別人家的孩子一直來"],
  ["運氣不錯，本命還幾乎全勤","運氣不錯，本命大多有來","運氣不錯，本命和別家男主各來一半","運氣不錯，可惜常被別人的卡攔截","運氣不錯，可惜來的幾乎都是別人家的孩子"],
  ["普普通通，但本命幾乎都來，低調地幸福","普普通通，本命大多有來，不吵不鬧剛剛好","普普通通，本命和別家男主各來一半，主打一個平衡","普普通通，還常被別人的卡攔截，平凡中帶點委屈","普普通通，來的卻幾乎都是別人家的孩子"],
  ["有點非，但至少來的都是本命，痛並快樂著","有點非，好在本命大多有來","有點非，本命和別家男主各來一半，抽得心很累","有點非，還常被別人的卡攔截，雪上加霜","有點非，來的還幾乎都是別人家的孩子"],
  ["很非但至少來的都是本命","很非，好在本命大多有來，算是苦中作樂","很非，本命和別家男主各來一半，保底和歪卡輪流上班","很非，還常被別人的卡攔截，非酋的日常","很非，來的還幾乎都是別人家的孩子，非到沒朋友"]
 ][mi][si];
 return[main,sub,line]}
const LUCK_DEF=`<p>主稱號依平均實際出卡抽數分級（含期初墊抽）：</p><ul><li>≤35 抽：天選之人</li><li>≤42 抽：歐皇附體</li><li>≤48 抽：運氣不錯</li><li>≤55 抽：普普通通</li><li>≤62 抽：有點非</li><li>&gt;62 抽：非酋本酋</li></ul><p>副稱號依想要率（想要的卡 ÷ 五星總數，依你自己的想要／不想要判定）：</p><ul><li>≥80%：本命召喚師</li><li>≥65%：本命常客</li><li>≥50%：一半本命、一半別家男主</li><li>≥35%：攔截常客</li><li>&lt;35%：歪卡磁鐵</li></ul><p>最後一句綜合主稱號和副稱號，例如「非酋本酋・本命召喚師，很非但至少來的都是本命」。</p>`;
function chainPad(chain){const us=state.units.filter(u=>u.chain===chain&&!u.exclude).sort((a,b)=>(b.date||"").localeCompare(a.date||""));return us.length?unitStats(us[0]).pad:capPad(state.guarantee[chain]?.initialPad)}
function guaranteeInfo(chain){const us=state.units.filter(u=>u.chain===chain);const ps=us.flatMap(u=>unitPulls(u)).sort((a,b)=>(b.pull_date||"").localeCompare(a.pull_date||""));
 const last=ps[0];const manual=state.guarantee[chain];
 if(manual?.mode)return{label:manual.mode==="big"?"大保底（手動覆蓋）":"小保底（手動覆蓋）",text:manual.mode==="big"?"大保底中，下一張必出限定":"小保底，下一張不保證限定",last};
 if(!last)return{label:"無法判斷",text:"無法判斷（鏈上還沒有五星紀錄）",last};
 const perm=window.OTHER_CARDS.some(c=>c.name===last.card_name);
 return{label:perm?"大保底":"小保底",text:perm?"大保底中，下一張必出限定":"小保底，下一張不保證限定",last}}
function guaranteeMissing(){return ["limited","rerun"].filter(ch=>guaranteeInfo(ch).label.includes("無法判斷"))}
function tabMissing(t){return t==="抽卡紀錄"?(guaranteeMissing().length>0||invalidPulls().length>0):t==="卡池預測"?settingsMissing().length>0:false}
window.updateGuaranteeDots=()=>{let all=true;for(const ch of["limited","rerun"]){const pad=$("initRemain-"+ch),mode=$("initMode-"+ch);if(!pad)continue;const pd=$("dotInitPad-"+ch),md=$("dotInitMode-"+ch);if(pd)pd.hidden=pad.value!=="";if(md)md.hidden=mode.value!=="";if(pad.value===""||mode.value==="")all=false}const h=$("dotGuaranteeHead"),t=$("tabDot-抽卡紀錄");if(h)h.hidden=all;if(t)t.hidden=all&&!invalidPulls().length};
window.setInitMode=(ch,mode)=>{const el=$("initMode-"+ch);if(el)el.value=mode;$("initBig-"+ch)?.classList.toggle("active",mode==="big");$("initSmall-"+ch)?.classList.toggle("active",mode==="small");updateGuaranteeDots()};
window.setGuaranteeMode=(ch,mode)=>{const el=$("gmode-"+ch);if(el)el.value=mode;$("gBig-"+ch)?.classList.toggle("active",mode==="big");$("gSmall-"+ch)?.classList.toggle("active",mode==="small");$("gAuto-"+ch)?.classList.toggle("active",mode==="")};
// 頁首代表物：顯示我推男主的代表物（沈星回⭐️／黎深🍐／祁煜🐟／秦徹🚗／夏以晝🍎），選推中顯示暫選的。
function updateFavEmoji(){const el=$("favEmoji");if(!el)return;const list=favorites.length?favorites:tempFavs;el.textContent=list.map(n=>EMOJI[n]||"").join("");el.title=list.length?"我推："+list.join("、"):"";el.setAttribute("aria-label",list.length?"我推："+list.join("、"):"")}
function render(){updateFavEmoji();
 if(!favorites.length){$("root").innerHTML=`<section class="card"><h2>先選你推誰 <span class="heart">♡</span></h2>
 <p class="muted">可以多選</p>
 <div class="grid2">${CHARS.map(([n,e])=>`<button aria-label="自推 ${n}" class="${tempFavs.includes(n)?'primary':''}" onclick="toggleFav('${n}')">${e} ${n}${tempFavs.includes(n)?' ✓':''}</button>`).join("")}
 <button aria-label="全選五位" onclick="tempFavs=CHARS.map(c=>c[0]);render()">全推（五位都選）</button></div>
 <p><button class="primary" ${tempFavs.length?"":"disabled"} onclick="confirmFavs()">選好了，開始記錄</button> ${tempFavs.length?"":"<span class='muted'>至少選一位（可以多選）</span>"}</p></section>`;return}
 const totalExp=expenses.reduce((s,e)=>s+e.amount,0);
 $("root").innerHTML=`<div class="flex" style="margin-top:16px"><b>我推：${favorites.map(n=>EMOJI[n]+n).join("、")}</b>
 <button onclick="tempFavs=[...favorites];favorites=[];render()">更改</button>
 ${dots("自推與歪卡自動判定說明","<p>抽限定／復刻池時，抽到自推的限定卡自動記成想要的卡（不是歪卡）；抽到常駐卡或非自推的卡自動記成不是想要的卡（歪卡）。記錄表單裡判定會先自動選好，想偷吃其他人可以直接改，改過的判定不會再被自動蓋掉。</p><p>更改自推只影響之後新記錄的自動判定與卡池預測的禮包範圍，已經記錄好的判定不會被改寫。</p>")}
 <button class="right" onclick="sb.auth.signOut().then(()=>location.reload())">登出</button></div>
 <nav>${["抽卡紀錄","星間探測","消費紀錄","卡池預測","統計圖表"].map(t=>`<button class="tab ${view===t?'active':''}" onclick="view='${t}';render()">${t}${tabMissing(t)?`<span class="req-dot" id="tabDot-${t}" title="有必填還沒填" aria-label="有必填還沒填"></span>`:""}${t==="消費紀錄"?` <span class="font-num">NT$${totalExp.toLocaleString()}</span>`:""}</button>`).join("")}</nav>
 <div id="page"></div>`;
 ({ "抽卡紀錄":renderPulls,"星間探測":renderProbes,"消費紀錄":renderExpenses,"卡池預測":renderForecast,"統計圖表":renderStatsPage })[view]()}
let tempFavs=[];
window.toggleFav=n=>{tempFavs=tempFavs.includes(n)?tempFavs.filter(x=>x!==n):[...tempFavs,n];render()};
window.confirmFavs=async()=>{favorites=tempFavs;await saveFavs();render()};
function expenseHtml(label){const es=expenses.filter(e=>e.pool_name===label);const total=es.reduce((s,e)=>s+e.amount,0);
 return `<div style="border-top:1px solid var(--border);padding-top:12px"><div class="flex"><h4>查看花費</h4><span class="right font-num pink" style="font-size:18px">共 NT$${total.toLocaleString()} <span class="muted">（${es.length} 筆）</span></span></div>
 ${es.length?es.map(e=>`<div class="row"><span><b>${esc(e.name)}</b><br><span class="muted">${e.exp_date||"日期未記錄"}</span></span><span class="font-num pink">NT$${e.amount}</span></div>`).join(""):`<p class="muted">還沒有連結到這個卡池的消費。買了禮包就用下面新增，或把既有消費連結過來。</p>`}
 <button class="primary" onclick="view='消費紀錄';render()">＋ 新增這個卡池的消費</button></div>`}
const CURRENT_POOLS=[
 {chain:"limited",pool:"3.0日卡・沈星回",label:"不朽者的眠歌",display:"不朽者的眠歌（沈星回•恆光初引•限定（☀️日卡）、沈星回•恆光凋華•限定（☀️日卡））",from:"2026-12-03",to:"2026-12-17",match:u=>u.chain==="limited"&&(u.pool==="3.0日卡・沈星回"||u.pool==="3.0日卡")&&(u.label||"").includes("不朽者的眠歌")},
 {chain:"rerun",pool:"單人池2",label:"復刻•黎深•脈脈傾音",display:"黎深•脈脈傾音•限定（🌙月卡）",to:"2026-12-17",match:u=>u.chain==="rerun"&&((u.label||"")==="復刻•黎深•脈脈傾音"||(u.pool==="單人池2"&&(u.label||"").includes("脈脈傾音")))},
 {chain:"rerun",pool:"2.0日卡・夏以晝",label:"復刻•夏以晝•萬鬼行絕",display:"萬鬼行絕（夏以晝•沉冥幽眷•限定（☀️日卡）、夏以晝•沉冥相遙•限定（☀️日卡））",from:"2026-12-18",to:"2026-12-25",match:u=>u.chain==="rerun"&&u.pool==="2.0日卡・夏以晝"&&((u.label||"").includes("萬鬼行絕")||(u.label||"").includes("沉冥"))}];
const activeCurrentPools=(nowKey=taipeiNowKey())=>CURRENT_POOLS.filter(d=>poolStateAt(d,nowKey)==='active');
window.__currentPoolsAt=nowKey=>activeCurrentPools(nowKey).map(d=>d.label);
function currentUnits(){return activeCurrentPools().map(def=>{
 const unit=state.units.filter(def.match).sort((a,b)=>(b.date||"").localeCompare(a.date||""))[0];
 if(unit)return{...unit,displayLabel:def.display,placeholder:false};
 return{id:"current-"+def.chain,pool:def.pool,label:def.label,displayLabel:def.display,chain:def.chain,note:"進行中",date:"",pad:0,totalPulls:0,openingPad:chainPad(def.chain),placeholder:true}})}
window.createCurrentUnit=async(chain,record)=>{const def=activeCurrentPools().find(d=>d.chain===chain);if(!def)return;
 const pool=window.CATALOG.find(x=>x.name===def.pool);
 const u={id:Date.now()+"",pool:def.pool,label:def.label,note:"進行中",chain:def.chain,openingPad:chainPad(def.chain),date:today(),exclude:false,pad:0,totalPulls:0,year:pool?.year};
 state.units.push(u);selPool=def.pool;selUnit=u.id;showCreate=false;createStep=0;expanded[u.id]=true;expanded.pullForm=false;if(record)expanded['pullForm-'+u.id]=true;
 await saveState();render();if(record)document.getElementById('curPullForm-'+u.id)?.scrollIntoView({behavior:'smooth',block:'center'})};
window.toggleCurrentPullForm=(pool,id)=>{selPool=pool;selUnit=id;showCreate=false;createStep=0;expanded[id]=true;expanded.pullForm=false;const open=!expanded['pullForm-'+id];Object.keys(expanded).filter(k=>k.startsWith('pullForm-')).forEach(k=>expanded[k]=false);expanded['pullForm-'+id]=open;render();if(open)document.getElementById('curPullForm-'+id)?.scrollIntoView({behavior:'smooth',block:'center'})};
window.toggleUnitPullForm=()=>{Object.keys(expanded).filter(k=>k.startsWith('pullForm-')).forEach(k=>expanded[k]=false);expanded.pullForm=!expanded.pullForm;render();if(expanded.pullForm)document.getElementById('pullForm')?.scrollIntoView({behavior:'smooth',block:'center'})};
function renderPulls(){const s=allStats();const[main,sub,luckLine]=luck();if(!window.CATALOG.some(p=>p.name===selPool))selPool=[...window.CATALOG].sort((a,b)=>b.sortDate.localeCompare(a.sortDate))[0].name;const pool=window.CATALOG.find(p=>p.name===selPool);
 const units=state.units.filter(u=>u.pool===selPool);
 $("page").innerHTML=`
 <button class="primary addBtn" onclick="showCreate=true;createStep=1;createCard='';selUnit=null;render();document.getElementById('createArea')?.scrollIntoView({behavior:'smooth'})">＋ 新增抽卡記錄</button>
 ${invalidPulls().length?`<section class="card" style="outline:2px solid var(--danger)"><b>${invalidDot()} 有 ${invalidPulls().length} 筆五星紀錄有誤</b>
 <p class="muted">卡名是池名或不在圖鑑裡（例如把池名記成卡名），或抽數超過 70（每張五星最多 70 抽）。統計先以 70 抽封頂計算；點「重新記錄」改正確，改好紅點就會消失。</p>
 ${invalidPulls().map(p=>{const u=state.units.find(x=>x.label===p.pool_name);return `<div class="row"><span>${invalidDot()} <b class="font-num">${cap70(p.pull_count)} 抽</b> ${esc(formatCardByName(p.card_name))}<br><span class="muted">${esc(pullInvalidText(p))} · ${esc(unitDisplayByLabel(p.pool_name))}${p.pull_date?" · "+p.pull_date:" · 日期未記錄"}</span></span><button class="primary" onclick="${u?`gotoFixPull('${u.id}','${p.id}')`:`toggleFixPull('${p.id}')`}">重新記錄</button></div>${!u&&expanded['fixPull-'+p.id]?fixPullFormHtml(p):""}`}).join("")}</section>`:""}
 ${currentUnits().length?`<section class="card" style="outline:2px solid var(--accent)"><h2>當前卡池 <span class="heart">♡</span> ${dots("當前卡池快速記錄說明","<p>這裡只放正在開放的限定／復刻卡池，依台北時間自動換池：開池日 05:00 上、關池日 04:59 下。沒有任何限定或復刻池開放時，整張「當前卡池」卡片會隱藏，不放下一池預告；免五簽到與之後的池子在「卡池預測」看。</p><p>目前排期：復刻「萬鬼行絕」（夏以晝•沉冥幽眷•限定（☀️日卡）、夏以晝•沉冥相遙•限定（☀️日卡））2026-12-18 05:00～2026-12-25 04:59。已結束的池子不列在這裡，下方「選擇卡池」還是看得到全部紀錄。</p><p>還沒有這個池的紀錄時，點「新增抽卡記錄」就會用正確的池名建好，抽數、消費都是你自己的。每池預設收起，點「展開詳情」才顯示抽數統計與修改。</p>")}</h2>
 ${currentUnits().map(u=>{const st=unitStats(u);const exp=expenses.filter(e=>e.pool_name===u.label).reduce((a,e)=>a+e.amount,0);return `<div style="border-top:1px solid var(--border);padding:10px 0">
 <h3>${esc(u.displayLabel||u.label)}${!u.placeholder&&unitPulls(u).some(pullInvalid)?invalidDot():""} <span class="badge ${u.chain==="limited"?"b-blue":"b-pink"}">${u.chain==="limited"?"限定":"復刻"}</span> <span class="muted">${u.date||""}</span></h3>
 <p class="pink">備註：${esc((u.note||"進行中").split(/[，。；]/)[0])}</p>
 <button onclick="expanded['${u.id}']=!expanded['${u.id}'];render()">${expanded[u.id]?"收起詳情 ▴":"展開詳情 ▾"}</button>
 ${expanded[u.id]?`<div class="grid4" style="margin-top:10px">${[["本池總抽數",u.placeholder?"尚未記錄":u.exclude?"抽數不明":st.total+" 抽"],["目前墊抽",(u.placeholder?chainPad(u.chain):st.pad)+" / 70"],["保底還差",(70-(u.placeholder?chainPad(u.chain):st.pad))+" 抽"],["此池花費","NT$"+exp.toLocaleString()]].map(([k,v])=>`<div style="background:var(--surface-alt);border-radius:16px;padding:8px"><div class="small">${k}</div><b class="font-num" style="font-size:18px">${v}</b></div>`).join("")}</div>
 ${u.placeholder?`<p class="muted">還沒有這個池的紀錄。</p>
 <div class="flex"><button class="primary" onclick="createCurrentUnit('${u.chain}')">＋ 新增抽卡記錄</button>
 <button onclick="createCurrentUnit('${u.chain}',true)">記錄抽到的五星</button></div>
 <p><button onclick="expanded['exp-${u.id}']=!expanded['exp-${u.id}'];render()">${expanded["exp-"+u.id]?"收起花費":`查看花費（NT$${exp.toLocaleString()}）`}</button></p>`
 :`<div class="flex" style="margin-top:16px"><button class="primary" onclick="bumpUnit('${u.id}',1)">＋1 抽（墊抽）</button><button onclick="bumpUnit('${u.id}',-1)">－1</button>
 <button onclick="toggleCurrentPullForm('${esc(u.pool)}','${u.id}')">${expanded['pullForm-'+u.id]?"收起表單":"記錄抽到的五星"}</button></div>
 <div id="curPullForm-${u.id}">${expanded['pullForm-'+u.id]?pullFormHtml(u,'cur'+u.id):""}</div>
 <p><button onclick="expanded['exp-${u.id}']=!expanded['exp-${u.id}'];render()">${expanded["exp-"+u.id]?"收起花費":`查看花費（NT$${exp.toLocaleString()}）`}</button></p>
`} ${expanded["exp-"+u.id]?expenseHtml(u.label):""}`:""}</div>`}).join("")}</section>`:""}
 <div class="grid4" style="margin-top:20px">${[["總抽數（含墊抽）",s.total,""],["五星思念",s.count,"gold"],["平均出五星（實際）",s.avg?s.avg.toFixed(1):"—",""],["待確認是否想要",0,"pink"]].map(([k,v,c])=>`<div class="stat"><b class="font-num ${c}">${v}</b><div class="small">${k}</div></div>`).join("")}</div>
 <section class="card" style="background:linear-gradient(120deg,var(--blue-soft),var(--pink-soft))"><div class="flex"><span class="muted"><b>♡ 運氣稱號</b></span><span class="pink" style="font-size:24px;font-weight:900">${main}${sub?"・"+sub:""}</span><b>${luckLine}</b>
 ${dots("運氣稱號定義",`<p>平均實際 ${s.avg?s.avg.toFixed(1):"—"} 抽出一張五星（共 ${s.total} 抽、${s.count} 張五星）· 想要率 ${s.count?Math.round(s.want/s.count*100):"—"}%（想要 ${s.want}／${s.count} 張）</p>${LUCK_DEF}<p>平均依日期接鏈推算；夏以晝•萬里皆與你•限定（🌙月卡）抽數不明與未記錄復刻池可能影響推算，差異都有標明。</p>`)}</div></section>
 <div class="flex" style="margin-top:12px"><b>保底狀態</b>${guaranteeMissing().length?`<span class="req-dot" id="dotGuaranteeHead" title="必填" aria-label="必填"></span>`:""}${dots("抽卡機制與大保底判斷",`<p>自動判斷：看同一條鏈上一張五星出常駐還是限定——出常駐卡是大保底（下一張必出限定），出限定卡是小保底。新增五星後自動更新；判斷不對時可用卡片上的「手動覆蓋」改目前幾抽保底和大保底／小保底。</p><p>保底機制：70 抽一個保底，最非的情況是 140 抽一張限定。</p>`)}</div>
 ${guaranteeMissing().length&&!state.units.length?`<section class="card"><h3>先填目前保底狀態 <span class="req-dot" title="必填" aria-label="必填"></span></h3>
 <p class="muted">照遊戲畫面填就好：每條鏈目前幾抽保底，再點大保底或小保底。之後新增紀錄會自動接著算，填錯也能用下方「手動覆蓋」改。</p>
 <div class="grid2">
 ${[["limited","限定"],["rerun","復刻"]].map(([ch,name])=>`<div><b>${name}</b>
 <label>目前幾抽保底 <span class="req-dot" id="dotInitPad-${ch}" title="必填" aria-label="必填"></span> <input id="initRemain-${ch}" type="number" min="1" max="70" inputmode="numeric" placeholder="例如：47" oninput="updateGuaranteeDots()"></label>
 <div class="flex"><button type="button" class="pill" id="initBig-${ch}" onclick="setInitMode('${ch}','big')">大保底</button><button type="button" class="pill" id="initSmall-${ch}" onclick="setInitMode('${ch}','small')">小保底</button><span class="req-dot" id="dotInitMode-${ch}" title="必填" aria-label="必填"></span></div>
 <input type="hidden" id="initMode-${ch}" value=""></div>`).join("")}
 </div>
 <button class="primary" onclick="saveInitialGuarantee()">儲存保底狀態</button><p id="initMsg" class="red"></p></section>`:""}
 <div class="grid2">${[["limited","限定","blue"],["rerun","復刻","pink"]].map(([ch,name,c])=>{const g=guaranteeInfo(ch);const pad=chainPad(ch);const mode=g.label.includes("大")?"大保":g.label.includes("小")?"小保":"無法判斷";return `<div class="card" style="margin-top:8px"><div class="flex"><b class="${c}">${name}</b>${g.label.includes("無法判斷")?`<span class="req-dot" title="必填" aria-label="必填"></span>`:""}<span class="font-num right" style="font-size:20px">${70-pad}抽保底（${mode}）</span>
 ${dots(name+"判斷依據",`<p>${70-pad}抽保底（${mode}）。</p><p>判斷依據：${g.last?`上一張五星是${esc(formatCardByName(g.last.card_name))}（${g.last.pull_date||"日期未記錄"}）→ ${g.label.replace("（手動覆蓋）","")}。`:"鏈上還沒有五星紀錄，無法自動判斷。"}</p>`)}</div>
 <p><b>${g.text}</b></p><button onclick="editGuarantee('${ch}')" style="background:none;text-decoration:underline">手動覆蓋</button><div id="g-${ch}"></div></div>`}).join("")}</div>
 <div style="text-align:right">${dots("平均與統計說明",`<p>想要的卡 ${s.want} 張 · 不是想要的卡 ${s.not} 張 · 待確認 0 張</p><p>平均出五星是實際出卡抽數的平均：第一張五星會加上上一單位帶進來的期初墊抽，依卡池日期接鏈推算。</p><p>夏以晝•萬里皆與你•限定（🌙月卡）抽數不明、復刻中間可能有未記錄池，推算可能與遊戲畫面差幾抽，差異都有標明，目前墊抽以遊戲畫面為準。</p><p>抽數不明・不計入統計的備註單位不進總抽數、五星數、平均與墊抽。</p>`)}</div>
 ${showCreate?`<div id="createArea">
 <h3 style="margin-top:28px">選擇卡池 ${dots(poolDisplay(pool)+"日期說明",`<p>${esc(pool.name)}（${pool.year}）：${esc(poolCardsText(pool))}</p><p>${pool.firstDate?`首次開放 ${pool.firstDate}${pool.dateNote?`（${esc(formatTextCards(pool.dateNote))}）`:""}`:esc(formatTextCards(pool.dateNote||"首次開放日期未提供"))}${pool.rerunNote?` · ${esc(formatTextCards(pool.rerunNote))}`:""}</p>`)}</h3>
 <div class="picker" id="poolPickerWrap">
 <button type="button" class="pickerBtn" aria-haspopup="listbox" aria-expanded="false" onclick="togglePicker('poolPicker',this)">
 <span class="pickerMain"><b>${esc(poolDisplay(pool))}${pool.cards.length===1?"":"（"+pool.year+"）"}</b><small>${esc(pool.name)}（${pool.year}）・${pool.firstDate?pool.firstDate+" 首次開放":"首次開放日期未提供"}・圖鑑${pool.cards.length}張・${units.length?`已記錄${units.length}個單位`:"尚未記錄"}<br>${esc(poolCardsText(pool))}</small></span><span class="pickerArrow">▾</span></button>
 <div class="pickerPanel" id="poolPicker" hidden>
 <input type="search" placeholder="搜尋卡池、卡名或角色…" aria-label="搜尋卡池、卡名或角色" oninput="filterPicker(this,'poolList')" onsearch="filterPicker(this,'poolList')">
 <div class="pickerList" id="poolList" role="listbox" aria-label="卡池清單（共 ${window.CATALOG.length} 個）">
 ${[...window.CATALOG].sort((a,b)=>(b.sortDate||"").localeCompare(a.sortDate||"")).map(p=>`<button type="button" role="option" aria-selected="${p.name===selPool}" class="pickerItem ${p.name===selPool?'active':''}" data-search="${esc(p.name+" "+(p.poolTitle||"")+" "+p.year+" "+poolCardsText(p)+" "+p.cards.map(c=>c.name+" "+c.character).join(" "))}" onclick="pickPool('${esc(p.name)}')"><b>${esc(poolDisplay(p))}${p.cards.length===1?"":"（"+p.year+"）"}</b><small>${esc(p.name)}（${p.year}）・${p.firstDate?p.firstDate+" 首次開放":"首次開放日期未提供"}・圖鑑${p.cards.length}張・${state.units.some(u=>u.pool===p.name)?`已記錄${state.units.filter(u=>u.pool===p.name).length}個單位`:"尚未記錄"}<br>${esc(poolCardsText(p))}</small></button>`).join("")}
 </div><p class="pickerEmpty muted" hidden>找不到符合的卡池，換個關鍵字試試。</p></div></div>
 <p><b class="small" style="color:var(--text);font-size:14px">${esc(poolDisplay(pool))} 的紀錄單位（各自計算）</b></p>
 <div class="flex">${units.map(u=>`<button class="pill ${selUnit===u.id?'active':''}" onclick="selUnit='${u.id}';showCreate=false;render()">${esc(unitDisplay(u))}${unitPulls(u).some(pullInvalid)?invalidDot():""} · ${u.exclude?"抽數不明":unitStats(u).total+" 抽"}</button>`).join("")}
</div>
 ${createStep>=2?`<section class="card" style="margin-top:16px"><h3 style="margin-top:0">在「${esc(poolDisplay(pool))}」抽到的卡</h3>
 <div class="sentence"><input id="cCount" type="number" min="1" max="70" inputmode="numeric" placeholder="抽數" aria-label="抽數（每張五星最多 70 抽）"><span>抽抽到</span>
 <div class="picker sentencePicker">
 <button type="button" class="pickerBtn" aria-haspopup="listbox" aria-expanded="false" onclick="togglePicker('createCardPicker',this)">
 <span class="pickerMain"><b id="createCardLabel">${createCard?esc(formatCardByName(createCard)):"搜尋卡名或角色…"}</b><small id="createCardSub">當期限定＋全部常駐卡（共 ${window.PERMANENT_CARDS.length} 張）</small></span><span class="pickerArrow">▾</span></button>
 <div class="pickerPanel" id="createCardPicker" hidden>
 <input type="search" placeholder="搜尋卡名或角色…（例如：夏）" aria-label="搜尋卡名或角色" oninput="filterPicker(this,'createCardList')" onsearch="filterPicker(this,'createCardList')">
 <div class="pickerList" id="createCardList" role="listbox" aria-label="五星思念清單（當期限定與全部常駐卡）">
 ${cardItemsHtml(pool,'pickCreateCard')}
 </div><p class="pickerEmpty muted" hidden>找不到符合的卡片，換個關鍵字試試。</p></div></div><span>卡</span></div>
 <p class="small">還沒出五星可不選卡，只填抽數就會記成目前墊抽。每張五星最多 70 抽，填距離上一張五星的抽數。</p>
 <div class="grid2"><label>墊抽鏈別 <select id="cChain" onchange="document.getElementById('cDate').value=defaultPoolDateForCreate(this.value)"><option value="limited">限定</option><option value="rerun">復刻</option><option value="none">未接鏈</option></select></label>
 <label>抽卡日期（自動帶入當天／開池日）<input id="cDate" type="date" value="${defaultPoolDate(pool)}" min="${poolDateMin(pool)}" max="${poolDateMax(pool)}"><span class="small">開池時間：${poolWindowText(pool)}。不在開池時間內的日期選不了。</span></label></div>
 <fieldset style="border:0"><legend>是否為想要的卡（歪不歪）</legend><div class="flex">
 <button class="pill" id="cWant1" onclick="setCreateWant(1)">想要的卡</button><button class="pill" id="cWant0" onclick="setCreateWant(0)">不是想要的卡（歪）</button></div>
 <p id="cWantNote" class="small" role="status">選好卡片後會依自推（${favorites.join("、")}）自動判定歪不歪，也可以自己改。</p></fieldset>
 <label><input id="cDouble" type="checkbox"> 雙金（同一個十連出兩張五星）</label>
 <label><input id="cExclude" type="checkbox"> 抽數不明・不計入統計（只記備註）</label>
 <button class="primary" onclick="saveCreateRecord()">儲存這筆記錄</button> <button onclick="showCreate=false;createStep=0;createCard='';render()">取消</button><p id="cMsg" class="red"></p></section>`:`<p class="muted">先選卡池，選好就在這裡填「幾抽抽到哪張卡」。</p>`}
 </div>`:selUnit?`<div id="unitArea"></div>`:""}
 <h2 style="margin-top:32px;font-size:18px">資料紀錄</h2>
 ${[...state.units].sort((a,b)=>(b.date||"").localeCompare(a.date||"")).map(u=>{const st=unitStats(u);const bad=unitPulls(u).filter(pullInvalid).length;return `<div class="card flex" style="padding:12px 16px"><button style="background:none;flex:1;text-align:left" onclick="selPool='${esc(u.pool)}';selUnit='${u.id}';render()"><b>${esc(unitDisplay(u))}</b>${bad?invalidDot()+` <span class="badge" style="background:#fff;color:var(--danger)">${bad} 筆待修正</span>`:""}</button><span class="font-num" style="font-size:18px">${u.exclude?'<span class="badge b-gold">抽數不明・不計入統計</span>':st.total+" 抽"}</span>
 ${dots(unitDisplay(u)+"詳情",`<p>單位日期：${u.date||u.year+" 年"}</p><p>${u.chain==="limited"?"限定":u.chain==="rerun"?"復刻":"未接鏈"} · 期初墊 ${u.openingPad||0} → 結尾墊 ${st.pad} 抽 · 五星 ${st.ps.length} 張 · 平均實際 ${st.avg?st.avg.toFixed(1):"—"} 抽</p>${u.note?`<p>備註：${esc(formatTextCards(u.note))}</p>`:""}${expenseHtml(u.label)}`)}</div>`}).join("")}
 <div style="text-align:center;margin:36px 0 8px"><button onclick="exportData()" style="background:none;border:0;padding:4px;color:var(--muted);font-size:13px;text-decoration:underline;text-underline-offset:3px;cursor:pointer">匯出抽卡資訊</button> <button id="importToggle" onclick="toggleImport()" aria-expanded="${showImport}" aria-controls="importPanel" style="background:none;border:0;padding:4px;color:var(--muted);font-size:13px;text-decoration:underline;text-underline-offset:3px;cursor:pointer">匯入抽卡資訊</button><input id="importFile" type="file" accept=".json,application/json" hidden onchange="importData(this)">
 <div id="importPanel" ${showImport?"":"hidden"} style="text-align:left;max-width:640px;margin:12px auto 0;padding:14px;background:#fff;border-radius:20px;box-shadow:0 8px 24px rgba(139,123,184,.18)">
 <label style="margin-top:0">貼上匯出的 JSON 文字<textarea id="importText" rows="8" placeholder="把「匯出抽卡資訊」的 JSON 全文貼在這裡" oninput="importDraft=this.value">${esc(importDraft)}</textarea></label>
 <div class="flex" style="flex-wrap:wrap;gap:8px"><button class="primary" onclick="importFromPaste()">貼上文字匯入</button><button onclick="document.getElementById('importFile').click()">上傳檔案匯入</button><button onclick="clearImportText()">清除</button></div>
 <p class="small" style="margin-bottom:0">貼上文字或上傳檔案都可以；匯入會覆寫目前登入帳號的資料，確認前不會更動原資料。</p></div>
 <br><span id="importMsg" class="small" role="status"></span></div>`;
 renderUnitArea()}
// 匯出備份（搬家用）：抽卡、消費、紀錄單位、保底、我推與預測設定一次匯出成 JSON 檔。
window.exportData=()=>{const data={app:"星海紀錄",exportedAt:new Date().toISOString(),email:user?.email||"",favorites,pulls:pulls.map(p=>({...p,double_gold:isDoubleGold(p)})),doubleGoldIds:state.doubleGoldIds||[],expenses,units:state.units,probes:state.probes||[],guarantee:state.guarantee,plans:state.plans,settings:state.settings,forecastVersion:version};
 const blob=new Blob([JSON.stringify(data,null,2)],{type:"application/json"});
 const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="星海紀錄-匯出-"+today()+".json";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1000)};
// 匯入備份（搬家用）：貼上匯出 JSON 文字或上傳檔案，覆寫目前登入帳號自己的抽卡、消費、單位、保底、我推與預測設定。
window.toggleImport=()=>{showImport=!showImport;const panel=$("importPanel");if(panel)panel.hidden=!showImport;$("importToggle")?.setAttribute("aria-expanded",String(showImport));if(showImport)$("importText")?.focus()};
window.clearImportText=()=>{importDraft="";const t=$("importText");if(t){t.value="";t.focus()}const msg=$("importMsg");if(msg)msg.textContent=""};
window.importFromPaste=()=>{const text=($("importText")?.value??importDraft).trim();importDraft=text;
 if(!text){const msg=$("importMsg");const t="請先把匯出的 JSON 文字貼在上面的框框裡。";if(msg)msg.textContent=t;alert(t);$("importText")?.focus();return}
 importFromText(text)};
window.importData=async input=>{const file=input.files?.[0];input.value="";if(!file||!user)return;importFromText(await file.text())};
async function importFromText(rawText){if(!user)return;
 const msg=$("importMsg");const fail=t=>{if(msg)msg.textContent=t;alert(t)};
 const text=String(rawText??"").trim().replace(/^```(?:json)?\s*/i,"").replace(/\s*```$/,"").trim();
 let data;try{data=JSON.parse(text)}catch{fail("匯入失敗：這不是有效的 JSON，請確認有把全文完整貼上／上傳。");return}
 const isObj=v=>v&&typeof v==="object"&&!Array.isArray(v);
 const str=(v,max=200)=>typeof v==="string"&&v.length<=max?v:null;
 const dateOk=v=>v==null||v===""||/^\d{4}-\d{2}-\d{2}$/.test(v);
 if(!isObj(data)||!Array.isArray(data.pulls)||!Array.isArray(data.expenses)||!Array.isArray(data.units)||!Array.isArray(data.favorites)||!isObj(data.settings)){fail("匯入失敗：資料格式不對，請貼上／上傳「匯出抽卡資訊」的 JSON。");return}
 if(data.pulls.length>5000||data.expenses.length>5000||data.units.length>1000){fail("匯入失敗：資料筆數異常，已取消。");return}
 const newPulls=[];
 for(const p of data.pulls){if(!isObj(p)||!str(p.pool_name)||!str(p.card_name)||!dateOk(p.pull_date)||![null,"limited","rerun","none"].includes(p.chain??null)){fail("匯入失敗：抽卡紀錄格式不對，已取消（原資料未更動）。");return}
  const count=p.pull_count==null?null:+p.pull_count;
  if(count!==null&&(!Number.isFinite(count)||count<0||count>10000)){fail("匯入失敗：抽數格式不對，已取消（原資料未更動）。");return}
  newPulls.push({user_id:user.id,pool_name:p.pool_name,card_name:p.card_name,character:str(p.character,20)||"",chain:p.chain||null,pull_count:count,pull_date:p.pull_date||null,wanted:!!p.wanted,_dg:!!p.double_gold})}
 const newExpenses=[];
 for(const e of data.expenses){const amount=+e?.amount;
  if(!isObj(e)||!str(e.name)||!Number.isFinite(amount)||amount<0||amount>10000000||!dateOk(e.exp_date)||(e.pool_name!=null&&!str(e.pool_name))){fail("匯入失敗：消費紀錄格式不對，已取消（原資料未更動）。");return}
  newExpenses.push({user_id:user.id,name:e.name,amount,exp_date:e.exp_date||null,pool_name:e.pool_name||null})}
 const seenIds=new Set(),newUnits=[];
 for(const u of data.units){if(!isObj(u)||!str(u.pool)||!str(u.label)){fail("匯入失敗：紀錄單位格式不對，已取消（原資料未更動）。");return}
  const copy={...u};copy.id=String(copy.id||("import-"+Date.now()+"-"+newUnits.length));if(seenIds.has(copy.id))copy.id+="-"+newUnits.length;seenIds.add(copy.id);newUnits.push(copy)}
 const newFavorites=[...new Set(data.favorites.filter(n=>CHARS.some(([c])=>c===n)))];
 const newState={units:newUnits,probes:Array.isArray(data.probes)?data.probes:(state.probes||[]),guarantee:isObj(data.guarantee)?data.guarantee:{},plans:isObj(data.plans)?data.plans:{},settings:{...EMPTY_SETTINGS(),...data.settings}};
 newState.settings.annual=Array.isArray(newState.settings.annual)?newState.settings.annual.slice(0,3):[false,false,false];
 while(newState.settings.annual.length<3)newState.settings.annual.push(false);
 newState.settings.packs=isObj(newState.settings.packs)?newState.settings.packs:{};
 const newVersion=[1,2,3].includes(+data.forecastVersion)?+data.forecastVersion:version;
 if(!confirm(`匯入會覆寫你目前帳號的全部資料（抽卡 ${pulls.length} 筆、消費 ${expenses.length} 筆），改成匯入資料裡的抽卡 ${newPulls.length} 筆、消費 ${newExpenses.length} 筆。確定匯入？`))return;
 if(msg)msg.textContent="匯入中…";
 const oldPulls=pulls.map(p=>({user_id:user.id,pool_name:p.pool_name,card_name:p.card_name,character:p.character,chain:p.chain,pull_count:p.pull_count,pull_date:p.pull_date,wanted:p.wanted,_dg:isDoubleGold(p)}));
 const oldExpenses=expenses.map(({name,amount,exp_date,pool_name})=>({user_id:user.id,name,amount,exp_date,pool_name}));
 const oldFavorites=[...favorites],oldState=JSON.parse(JSON.stringify(state)),oldVersion=version;
 const insertAll=async(table,rows)=>{for(let i=0;i<rows.length;i+=200){const{error}=await sb.from(table).insert(rows.slice(i,i+200));if(error)throw error}};
 const insertPulls=async rows=>{const ids=[];for(let i=0;i<rows.length;i+=200){const batch=rows.slice(i,i+200).map(({_dg,...r})=>r);const{data,error}=await sb.from("pulls").insert(batch).select("id");if(error)throw error;(data||[]).forEach(r=>ids.push(r.id))}return rows.map((r,i)=>r._dg?ids[i]:null).filter(Boolean)};
 try{
  let r=await sb.from("pulls").delete().eq("user_id",user.id);if(r.error)throw r.error;
  r=await sb.from("expenses").delete().eq("user_id",user.id);if(r.error)throw r.error;
  newState.doubleGoldIds=await insertPulls(newPulls);await insertAll("expenses",newExpenses);
  favorites=newFavorites;state=newState;version=newVersion;localStorage.setItem("forecast-version",String(version));
  await saveFavs();await saveState();
 }catch(err){
  try{await sb.from("pulls").delete().eq("user_id",user.id);await sb.from("expenses").delete().eq("user_id",user.id);
   oldState.doubleGoldIds=await insertPulls(oldPulls);await insertAll("expenses",oldExpenses);
   favorites=oldFavorites;state=oldState;version=oldVersion;localStorage.setItem("forecast-version",String(version));await saveFavs();await saveState();
   fail("匯入失敗，已回復原本資料。請確認貼上／上傳的資料後再試一次。");
  }catch{fail("匯入失敗，回復也未完成，請先不要再匯入，並截圖聯絡協助。")}
  await load();return}
 importDraft="";showImport=false;await load();alert(`匯入完成：抽卡 ${newPulls.length} 筆、消費 ${newExpenses.length} 筆，已覆寫目前帳號資料。`)}
window.pickPool=v=>{const p=window.CATALOG.find(x=>x.name===v)||window.CATALOG.find(x=>v.startsWith(x.name));if(p){selPool=p.name;selUnit=null;createCard="";if(showCreate)createStep=2;render();document.getElementById('createArea')?.scrollIntoView({behavior:'smooth'})}};
let createWantVal=null;
window.setCreateWant=v=>{createWantVal=v;$("cWant1")?.classList.toggle("active",v===1);$("cWant0")?.classList.toggle("active",v===0);const n=$("cWantNote");if(n)n.textContent="判定已改成你選的，不會再自動蓋掉。"};
window.pickCreateCard=(name,sub)=>{createCard=name;const l=$("createCardLabel"),sb2=$("createCardSub");if(l)l.textContent=formatCardByName(name);if(sb2)sb2.textContent=sub;document.querySelectorAll(".pickerPanel").forEach(x=>x.hidden=true);
 const char=(CHARS.find(([n])=>name.startsWith(n))||[])[0];const want=!isPermanentCard(name)&&favorites.includes(char);createWantVal=want?1:0;
 $("cWant1")?.classList.toggle("active",want);$("cWant0")?.classList.toggle("active",!want);
 const n=$("cWantNote");if(n)n.textContent=want?"已依自推自動判定：自推的限定卡，不是歪卡。想改可以直接點上面。":"已依自推自動判定：常駐或非自推，是歪卡。想偷吃可以直接改。"};
window.saveCreateRecord=async()=>{const pool=window.CATALOG.find(p=>p.name===selPool);const count=+$("cCount").value||0,card=createCard,chain=$("cChain").value,date=$("cDate").value,exclude=$("cExclude").checked,msg=$("cMsg");
 if(date&&!dateInPool(pool,date)){msg.textContent="日期不在開池時間內（"+poolWindowText(pool)+"），請改選開池期間內的日期。";$("cDate").focus();return}
 if(!exclude&&card&&!count){msg.textContent="請填抽數：幾抽抽到這張卡。";$("cCount").focus();return}
 if(!exclude&&!card&&!count){msg.textContent="請填抽數，或選一張抽到的卡。";$("cCount").focus();return}
 if(!exclude&&card&&count>70){msg.textContent="每張五星最多 70 抽（70 抽保底），請填距離上一張五星的抽數，不要填累計抽數。";$("cCount").focus();return}
 if(!exclude&&!card&&count>69){msg.textContent="墊抽最多 69 抽，第 70 抽必出五星；已經出五星請選卡記錄。";$("cCount").focus();return}
 let u=exclude?null:state.units.filter(x=>x.pool===selPool&&x.chain===chain&&!x.exclude).sort((a,b)=>(b.date||"").localeCompare(a.date||""))[0];
 const isNew=!u;
 if(isNew){let label=selPool;if(state.units.some(x=>x.label===label))label=selPool+(chain==="rerun"?"（復刻）":"（2）");let i=3;while(state.units.some(x=>x.label===label))label=selPool+"（"+(i++)+"）";
  u={id:Date.now()+"",pool:selPool,label,note:exclude&&card?formatCardByName(card)+" 抽數不明":"",chain,openingPad:chainPad(chain),date,exclude,pad:0,totalPulls:0,year:pool.year};state.units.push(u)}
 const prevTotal=unitStats(u).total;
 if(card&&!exclude){const char=(CHARS.find(([n])=>card.startsWith(n))||[])[0]||"";
  const{data:ins,error}=await sb.from("pulls").insert({user_id:user.id,pool_name:u.label,card_name:card,character:char,chain,pull_count:count,pull_date:date||null,wanted:!!(createWantVal??(!isPermanentCard(card)&&favorites.includes(char)))}).select("id").single();
  if(error){if(isNew)state.units=state.units.filter(x=>x.id!==u.id);msg.textContent="儲存失敗，請再試一次。";return}
  if($("cDouble")?.checked&&ins?.id)state.doubleGoldIds=[...new Set([...(state.doubleGoldIds||[]),ins.id])];
  u.totalPulls=prevTotal+count;u.pad=0;delete u.reportedPad}
 else if(!exclude){u.totalPulls=prevTotal+count;u.pad=(u.pad||0)+count;if(u.reportedPad!=null)u.reportedPad+=count}
 if(date&&(!u.date||date>u.date))u.date=date;
 selUnit=u.id;showCreate=false;createStep=0;createCard="";createWantVal=null;await saveState();await load()};
window.togglePicker=(id,btn)=>{const panel=$(id);const open=panel.hidden;document.querySelectorAll(".pickerPanel").forEach(x=>x.hidden=true);document.querySelectorAll(".pickerBtn").forEach(x=>x.setAttribute("aria-expanded","false"));panel.hidden=!open;btn.setAttribute("aria-expanded",String(open));if(open)panel.querySelector("input[type=search]")?.focus()};
window.filterPicker=(input,listId)=>{const norm=s=>String(s||"").toLowerCase().replace(/[\s・·.\-—]/g,"");const q=norm(input.value);let shown=0;document.querySelectorAll("#"+listId+" .pickerItem").forEach(item=>{const hit=!q||norm(item.dataset.search).includes(q);item.hidden=!hit;item.style.display=hit?"":"none";if(hit)shown++});const empty=input.closest(".pickerPanel").querySelector(".pickerEmpty");if(empty){empty.hidden=shown>0;empty.style.display=shown>0?"none":""}};
document.addEventListener("click",e=>{if(!e.target.closest(".picker")){document.querySelectorAll(".pickerPanel").forEach(x=>x.hidden=true);document.querySelectorAll(".pickerBtn").forEach(x=>x.setAttribute("aria-expanded","false"))}});
window.bumpUnit=async(id,n)=>{const u=state.units.find(x=>x.id===id);const before=capPad(u.pad);u.pad=capPad(before+n);const delta=u.pad-before;if(u.reportedPad!=null)u.reportedPad=capPad(u.reportedPad+delta);u.totalPulls=Math.max(0,(u.totalPulls??unitStats(u).total)+delta);await saveState();render()};
window.saveInitialGuarantee=async()=>{const miss=[];for(const ch of["limited","rerun"]){const name=ch==="limited"?"限定":"復刻";if($("initRemain-"+ch).value==="")miss.push(name+"目前幾抽保底");if(!$("initMode-"+ch).value)miss.push(name+"大保底／小保底")}if(miss.length){$("initMsg").textContent="還沒填："+miss.join("、")+"。亮紅點的地方一定要填。";updateGuaranteeDots();return}for(const ch of["limited","rerun"]){const remain=Math.min(70,Math.max(1,+$("initRemain-"+ch).value||70));state.guarantee[ch]={...(state.guarantee[ch]||{}),mode:$("initMode-"+ch).value,initialPad:70-remain}}state.guarantee.initialDone=true;await saveState();render()};
window.skipInitialGuarantee=async()=>{state.guarantee.initialDone=true;await saveState();render()};
window.editGuarantee=ch=>{const cur=state.guarantee[ch]?.mode||"";$("g-"+ch).innerHTML=`<div style="background:var(--surface-alt);border-radius:16px;padding:12px"><p class="small">${ch==="limited"?"限定":"復刻"}保底狀態</p>
 <label>目前幾抽保底 <input id="gremain-${ch}" type="number" min="1" max="70" inputmode="numeric" value="${70-chainPad(ch)}"></label>
 <div class="flex"><button type="button" class="pill ${cur==="big"?"active":""}" id="gBig-${ch}" onclick="setGuaranteeMode('${ch}','big')">大保底</button><button type="button" class="pill ${cur==="small"?"active":""}" id="gSmall-${ch}" onclick="setGuaranteeMode('${ch}','small')">小保底</button><button type="button" class="pill ${cur===""?"active":""}" id="gAuto-${ch}" onclick="setGuaranteeMode('${ch}','')">自動判斷</button></div>
 <input type="hidden" id="gmode-${ch}" value="${cur}">
 <p><button class="primary" onclick="saveGuarantee('${ch}')">儲存</button> <button onclick="render()">取消</button></p></div>`};
window.saveGuarantee=async ch=>{const mode=$("gmode-"+ch)?.value||"";const remain=Math.min(70,Math.max(1,+$("gremain-"+ch).value||70));const pad=70-remain;state.guarantee[ch]={...(state.guarantee[ch]||{}),mode,initialPad:pad};const us=state.units.filter(u=>u.chain===ch&&!u.exclude).sort((a,b)=>(b.date||"").localeCompare(a.date||""));if(us.length)us[0].reportedPad=pad;state.guarantee.initialDone=true;await saveState();render()};
function renderUnitArea(){if(!$("unitArea"))return;const pool=window.CATALOG.find(p=>p.name===selPool);const u=state.units.find(x=>x.id===selUnit);
 if(showCreate||!u){$("unitArea").innerHTML="";return}
 const st=unitStats(u);
 $("unitArea").innerHTML=`<section class="card has-edit" style="padding-bottom:40px"><div class="flex"><h3>${esc(unitDisplay(u))}</h3><span class="badge ${u.chain==="limited"?"b-blue":u.chain==="rerun"?"b-pink":""}">${u.chain==="limited"?"限定":u.chain==="rerun"?"復刻":"未接鏈"}</span>
 ${u.exclude?'<span class="badge b-gold">抽數不明・不計入統計</span>':""}
 <span class="right">${dots(unitDisplay(u)+"圖鑑詳情",`<p>單位日期：${u.date||pool.year+" 年"}</p>${u.exclude?"<p>只記備註，不計入統計：這個單位抽數不明，所以不計入總抽數、五星數、平均與墊抽統計，也不會用估計數字填抽數。</p><p>之後如果想起或查到確切抽數，點右下角鉛筆取消勾選「抽數不明・不計入統計」，再記錄五星即可。</p>":""}<p>${esc(pool.name)}（${pool.year}）圖鑑首次開放 ${pool.firstDate||""}${pool.dateNote?`（${esc(formatTextCards(pool.dateNote))}）`:""}${pool.rerunNote?` · ${esc(formatTextCards(pool.rerunNote))}`:""}</p><p>此池五星：${esc(poolCardsText(pool))}</p><p>期初墊 ${u.openingPad||0} → 結尾墊 ${st.pad} 抽</p>${u.note?`<p>備註：${esc(formatTextCards(u.note))}</p>`:""}${expenseHtml(u.label)}`)}
 </span></div>
 ${u.note?`<p class="pink">備註：${esc(formatTextCards(u.note.split(/[，。；]/)[0]))}</p>`:""}<div id="unitEdit"></div>
 ${u.exclude?"":`<div class="flex" style="margin-top:16px"><b class="small" style="font-size:14px;color:var(--text)">目前墊抽</b>
 ${dots("墊抽計算方式",`<p>期初墊 ${u.openingPad||0} → 結尾墊 ${st.pad} 抽</p><p>${st.ps.length?"本池墊抽是最後一張五星之後的抽數，會帶進下一單位。":`還沒出五星：結尾墊＝期初 ${u.openingPad||0} ＋本池 ${st.total} 抽。`}</p>`)}
 <span class="right font-num" style="font-size:24px">${st.pad} / 70</span></div>
 <div class="progress"><i style="width:${Math.min(100,st.pad/70*100)}%"></i></div>
 <p><b>${st.pad>=70?"已達保底抽數，下一抽必出五星思念！":`再 ${70-st.pad} 抽保底五星思念`}</b></p>
 <div class="grid4">${[["此單位總抽數",st.total],["五星思念",st.ps.length],["平均出五星（實際）",st.avg?st.avg.toFixed(1)+" 抽":"—"],["想要 / 不想要 / 待確認",`${st.want} / ${st.not} / 0`]].map(([k,v])=>`<div style="background:var(--surface-alt);border-radius:16px;padding:8px"><div class="small">${k}</div><b class="font-num" style="font-size:18px">${v}</b></div>`).join("")}</div>
 <div class="flex" style="margin-top:16px"><button class="primary" onclick="bumpUnit('${u.id}',1)">＋1 抽（墊抽）</button><button onclick="bumpUnit('${u.id}',-1)">－1</button>
 <button onclick="toggleUnitPullForm()">${expanded.pullForm?"收起表單":"記錄抽到的五星"}</button></div>`}
 <div id="pullForm">${expanded.pullForm?pullFormHtml(u):""}</div>
 <h4 class="muted">五星紀錄（新到舊）</h4>
 ${st.ps.length?st.ps.map(p=>{const bad=pullInvalid(p);return `<div class="row has-edit" style="background:var(--gold-soft);border-radius:16px;padding:8px 12px 28px;${bad?"outline:2px solid var(--danger)":""}"><span>${bad?invalidDot(pullInvalidText(p)):""}<b class="font-num gold">${cap70(p.pull_count)} 抽</b> ${esc(formatCardByName(p.card_name))} <span class="gold">♥♥♥♥♥</span>
 <span class="badge ${p.wanted?"b-pink":""}" style="${p.wanted?"":"background:#fff;color:var(--danger)"}">${p.wanted?"想要的卡":"不是想要的卡"}</span>${doubleGoldBadge(p)}${bad?` <span class="badge" style="background:#fff;color:var(--danger)">${esc(pullInvalidText(p))}</span>`:""}</span>
 <span>${dots(formatCardByName(p.card_name)+"詳情",`<p>實際 ${cap70(p.pull_count)} 抽出卡。${isDoubleGold(p)?"雙金：同一個十連出兩張五星。":""}</p><p>${p.pull_date||"日期未記錄"}</p>${bad?`<p>${esc(pullInvalidText(p))}。統計先以 70 抽封頂，點鉛筆重新記錄。</p>`:""}`)}
</span>${trash("刪除這張五星",`delPull('${p.id}')`)}${pencil(bad?"重新記錄":"編輯這張五星",`toggleFixPull('${p.id}')`)}</div>${expanded['fixPull-'+p.id]?fixPullFormHtml(p):""}`}).join("")
 :`<p class="muted">${u.exclude?"沒有計入統計的五星紀錄。":"還沒有五星紀錄。"}</p>`}${trash("刪除紀錄單位",`delUnit('${u.id}')`)}${pencil("編輯紀錄單位",`editUnit('${u.id}')`)}</section>`}
window.createUnit=async()=>{const label=$("uLabel").value.trim();if(!label){$("uMsg").textContent="請輸入紀錄單位名稱";return}
 const pool=window.CATALOG.find(p=>p.name===selPool);
 const chain=$("uChain").value;const u={id:Date.now()+"",pool:selPool,label,note:"",chain,openingPad:chainPad(chain),date:$("uDate").value,exclude:$("uExclude").checked,pad:0,totalPulls:0,year:pool.year};
 state.units.push(u);selUnit=u.id;showCreate=false;createStep=0;if(createCard)expanded.pullForm=true;await saveState();render();if(createCard&&$("pCard"))pickCard(createCard,window.OTHER_CARDS.some(c=>c.name===createCard)?"常駐池":selPool+" 當期");createCard=""};
window.delUnit=async id=>{if(!confirm("確定要刪除這個單位和裡面的五星紀錄嗎？這個動作無法復原。"))return;state.units=state.units.filter(u=>u.id!==id);selUnit=null;await saveState();render()};
window.editUnit=id=>{const u=state.units.find(x=>x.id===id);const pool=window.CATALOG.find(p=>p.name===u.pool);$("unitEdit").innerHTML=`<div class="grid2"><label>紀錄單位名稱 <input id="eLabel" value="${esc(u.label)}"><span class="small">改名會一起更新裡面的五星紀錄與連結消費，不會斷掉。</span></label>
 <label>卡池 <select id="ePool">${[...window.CATALOG].sort((a,b)=>(b.sortDate||"").localeCompare(a.sortDate||"")).map(p=>`<option value="${esc(p.name)}" ${p.name===u.pool?"selected":""}>${esc(poolDisplay(p))}（${esc(p.name)}）</option>`).join("")}</select></label>
 <label>期初墊抽 <input id="eOpening" type="number" min="0" max="69" value="${capPad(u.openingPad)}"><span class="small">進這個池之前已經墊的抽數。</span></label>
 <label>本池目前墊抽 <input id="ePad" type="number" min="0" max="69" value="${capPad(u.pad)}"><span class="small">最後一張五星之後的本池抽數（不含期初）。</span></label>
 <label>墊抽鏈別 <select id="eChain"><option value="limited">限定</option><option value="rerun">復刻</option><option value="none">未接鏈</option></select></label>
 <label>遊戲畫面墊抽（可不填）<input id="eReported" type="number" min="0" max="69" value="${u.reportedPad!=null?capPad(u.reportedPad):""}" placeholder="與推算不同時填"></label>
 <label>抽卡日期（依圖鑑開池時間）<input id="eDate" type="date" value="${u.date||defaultPoolDate(pool)}" min="${poolDateMin(pool)}" max="${poolDateMax(pool)}"><span class="small">開池時間：${poolWindowText(pool)}，不在開池時間內的日期選不了。</span></label>
 <label>備註（可不填）<input id="eNote" value="${esc(u.note||"")}"></label></div>
 <label><input id="eExclude" type="checkbox" ${u.exclude?"checked":""}> 抽數不明・不計入統計（只記備註）<br><span class="small">勾選後不進任何統計；取消後恢復計入。</span></label>
 <button class="primary" onclick="saveUnit('${id}')">儲存修改</button> <button onclick="render()">取消</button><p id="eUnitMsg" class="red"></p>`;$("eChain").value=u.chain;$("unitEdit").scrollIntoView({behavior:"smooth",block:"center"})};
window.saveUnit=async id=>{const u=state.units.find(x=>x.id===id);const pool=window.CATALOG.find(p=>p.name===$("ePool").value);const label=$("eLabel").value.trim(),msg=$("eUnitMsg");
 if(!label){msg.textContent="請輸入紀錄單位名稱";return}
 if(state.units.some(x=>x.id!==id&&x.label===label)){msg.textContent="已經有同名的紀錄單位，請換一個名稱。";return}
 if($("eDate").value&&$("eDate").value!==(u.date||"")&&!dateInPool(pool,$("eDate").value)){msg.textContent="日期不在開池時間內（"+poolWindowText(pool)+"），請改選開池期間內的日期。";return}
 if(label!==u.label){let r=await sb.from("pulls").update({pool_name:label}).eq("pool_name",u.label);if(r.error){msg.textContent="改名同步五星紀錄失敗，請再試一次。";return}
  r=await sb.from("expenses").update({pool_name:label}).eq("pool_name",u.label);if(r.error){msg.textContent="改名同步消費紀錄失敗，請再試一次。";return}}
 const chain=$("eChain").value;
 if(chain!==u.chain){const r=await sb.from("pulls").update({chain}).eq("pool_name",label);if(r.error){msg.textContent="鏈別同步五星紀錄失敗，請再試一次。";return}}
 Object.assign(u,{label,pool:pool.name,openingPad:capPad($("eOpening").value),pad:capPad($("ePad").value),chain,reportedPad:$("eReported").value?capPad($("eReported").value):undefined,date:$("eDate").value,note:$("eNote").value,exclude:$("eExclude").checked,year:pool.year});
 selPool=pool.name;await saveState();await load()};
function pullFormHtml(u,prefix="p"){const pool=window.CATALOG.find(p=>p.name===u.pool);
 return `<div style="background:var(--surface-alt);border-radius:16px;padding:12px;margin-top:12px">
 <div class="sentence"><input id="${prefix}Count" type="number" min="1" max="70" inputmode="numeric" placeholder="抽數" aria-label="抽數（距離上一張五星，最多 70 抽）"><span>抽抽到</span>
 <div class="picker sentencePicker"><input type="hidden" id="${prefix}Card" value="">
 <button type="button" class="pickerBtn" aria-haspopup="listbox" aria-expanded="false" onclick="togglePicker('${prefix}CardPicker',this)">
 <span class="pickerMain"><b id="${prefix}CardLabel">搜尋卡名或角色…</b><small id="${prefix}CardSub">當期限定＋全部常駐卡（共 ${window.PERMANENT_CARDS.length} 張）</small></span><span class="pickerArrow">▾</span></button>
 <div class="pickerPanel" id="${prefix}CardPicker" hidden>
 <input type="search" placeholder="搜尋卡名或角色…（例如：夏）" aria-label="搜尋卡名或角色" oninput="filterPicker(this,'${prefix}CardList')" onsearch="filterPicker(this,'${prefix}CardList')">
 <div class="pickerList" id="${prefix}CardList" role="listbox" aria-label="五星思念清單（當期限定與全部常駐卡）">
 ${cardItemsHtml(pool,'pickCard',prefix)}
 </div><p class="pickerEmpty muted" hidden>找不到符合的卡片，換個關鍵字試試。</p></div></div><span>卡</span></div>
 <p class="small">抽數是距離上一張五星的抽數，每張最多 70 抽；十連出兩張時，第二張填與上一張的間隔。</p>
 <label>抽卡日期（自動帶入當天／開池日）<input id="${prefix}Date" type="date" value="${defaultPoolDate(pool,u.chain)}" min="${poolDateMin(pool)}" max="${poolDateMax(pool)}"><span class="small">開池時間：${poolWindowText(pool)}。不在開池時間內的日期選不了。</span></label>
 <fieldset style="border:0"><legend>是否為想要的卡（歪不歪）</legend><div class="flex">
 <button class="pill" id="${prefix}Want1" onclick="setWant(1,'${prefix}')">想要的卡</button><button class="pill" id="${prefix}Want0" onclick="setWant(0,'${prefix}')">不是想要的卡（歪）</button><button class="pill">待確認</button></div>
 <p id="${prefix}WantNote" class="small" role="status">選好卡片後會依自推（${favorites.join("、")}）自動判定歪不歪，也可以自己改。</p></fieldset>
 <label><input id="${prefix}Double" type="checkbox"> 雙金（同一個十連出兩張五星）</label>
 <label>備註（可不填）<input id="${prefix}Note" placeholder="例如：單抽出奇蹟！"></label>
 <button class="primary" onclick="addPull('${u.id}','${prefix}')">記錄這張五星</button> <button onclick="expanded.pullForm=false;expanded['pullForm-${u.id}']=false;render()">取消</button><p id="${prefix}Msg" class="red"></p></div>`}
let wantVal=null;
window.setWant=(v,prefix="p")=>{wantVal=v;const _h=$(prefix+"WantVal");if(_h)_h.value=v;$(prefix+"Want1").classList.toggle("active",v===1);$(prefix+"Want0").classList.toggle("active",v===0);$(prefix+"WantNote").textContent="判定已改成你選的，不會再自動蓋掉。"};
window.pickCard=(name,sub,prefix="p")=>{$(prefix+"Card").value=name;$(prefix+"CardLabel").textContent=formatCardByName(name);$(prefix+"CardSub").textContent=sub;document.querySelectorAll(".pickerPanel").forEach(x=>x.hidden=true);autoWant(prefix)};
window.autoWant=(prefix="p")=>{const card=$(prefix+"Card").value;const char=(CHARS.find(([n])=>card.startsWith(n))||[])[0];const perm=window.OTHER_CARDS.some(c=>c.name===card);
 const want=!perm&&favorites.includes(char);wantVal=want?1:0;const _h=$(prefix+"WantVal");if(_h)_h.value=wantVal;$(prefix+"Want1").classList.toggle("active",want);$(prefix+"Want0").classList.toggle("active",!want);
 $(prefix+"WantNote").textContent=want?"已依自推自動判定：自推的限定卡，不是歪卡。想改可以直接點上面。":"已依自推自動判定：常駐或非自推，是歪卡。想偷吃可以直接改。"};
window.addPull=async(id,prefix="p")=>{const u=state.units.find(x=>x.id===id);const card=$(prefix+"Card").value,count=+$(prefix+"Count").value;
 if(!card){$(prefix+"Msg").textContent="請從選單選擇抽到的卡片";return}if(!count){$(prefix+"Msg").textContent="請輸入抽數（距離上一張五星的抽數，至少 1）";return}
 if(count>70){$(prefix+"Msg").textContent="每張五星最多 70 抽（70 抽保底），請填距離上一張五星的抽數，不要填累計抽數。";$(prefix+"Count").focus();return}
 const pool=window.CATALOG.find(p=>p.name===u.pool);if($(prefix+"Date").value&&!dateInPool(pool,$(prefix+"Date").value)){$(prefix+"Msg").textContent="日期不在開池時間內（"+poolWindowText(pool)+"），請改選開池期間內的日期。";return}
 const char=(CHARS.find(([n])=>card.startsWith(n))||[])[0]||"";
 const{data:ins,error}=await sb.from("pulls").insert({user_id:user.id,pool_name:u.label,card_name:card,character:char,chain:u.chain,pull_count:count,pull_date:$(prefix+"Date").value||null,wanted:!!wantVal}).select("id").single();
 if(error){$(prefix+"Msg").textContent="儲存失敗，請再試一次。";return}
 if($(prefix+"Double")?.checked&&ins?.id)state.doubleGoldIds=[...new Set([...(state.doubleGoldIds||[]),ins.id])];u.totalPulls=unitStats(u).total+count;u.pad=0;delete u.reportedPad;const pd=$(prefix+"Date").value;if(pd&&(!u.date||pd>u.date))u.date=pd;expanded.pullForm=false;expanded['pullForm-'+u.id]=false;await saveState();await load()};
window.delPull=async id=>{if(!confirm("確定要刪除這張五星紀錄嗎？這個動作無法復原。"))return;const p=pulls.find(x=>x.id===id);const{error}=await sb.from("pulls").delete().eq("id",id);if(error){alert("刪除失敗，請再試一次。");return}const u=p&&state.units.find(x=>x.label===p.pool_name);if(u&&u.totalPulls!=null)u.totalPulls-=(p.pull_count||0);state.doubleGoldIds=(state.doubleGoldIds||[]).filter(x=>x!==id);await saveState();await load()};
function renderExpenses(){const total=expenses.reduce((s,e)=>s+e.amount,0);
 const byMonth={};expenses.forEach(e=>{const k=e.exp_date?e.exp_date.slice(0,7):"未記錄";byMonth[k]=(byMonth[k]||0)+e.amount});
 const max=Math.max(1,...Object.values(byMonth));
 const datedMonths=expenses.filter(e=>e.exp_date).map(e=>e.exp_date.slice(0,7)).sort();const nowD=new Date();const monthCount=datedMonths.length?Math.max(1,(nowD.getFullYear()*12+nowD.getMonth())-(+datedMonths[0].slice(0,4)*12+(+datedMonths[0].slice(5,7)-1))+1):0;const avgMonthly=monthCount?Math.round(total/monthCount):null;
 const list=expenses.filter(e=>expFilter==="全部"||(expFilter==="卡池相關"?e.pool_name:!e.pool_name));
 $("page").innerHTML=`<div class="flex" style="margin-top:20px"><h2>消費紀錄 <span class="heart">♡</span></h2>

 <button class="primary right" onclick="expanded.expForm=!expanded.expForm;render()">${expanded.expForm?"收起表單":"＋ 新增消費"}</button></div>
 <div id="expForm">${expanded.expForm?expFormHtml():""}</div>
 <div class="grid4" style="margin-top:16px">${[[`總消費（${expenses.length} 筆）`,"NT$"+total.toLocaleString(),"pink"],["一般消費","NT$"+expenses.filter(e=>!e.pool_name).reduce((s,e)=>s+e.amount,0).toLocaleString(),""],["卡池相關消費","NT$"+expenses.filter(e=>e.pool_name).reduce((s,e)=>s+e.amount,0).toLocaleString(),"blue"],["平均每月",avgMonthly!=null?"NT$"+avgMonthly.toLocaleString():"—",""]].map(([k,v,c])=>`<div class="stat"><b class="font-num ${c}" style="font-size:24px">${v}</b><div class="small">${k}</div></div>`).join("")}</div>
 <section class="card"><h3 style="font-size:16px">每月消費</h3>${Object.entries(byMonth).sort().reverse().map(([k,v])=>`<div class="row"><span>${k==="未記錄"?"日期未記錄":k.replace("-"," 年 ")+" 月"}</span><b class="font-num">NT$${v.toLocaleString()}</b></div><div class="progress"><i style="width:${Math.max(2,v/max*100)}%"></i></div>`).join("")}</section>
 <div class="flex" style="margin-top:24px">${["全部","一般消費","卡池相關"].map(f=>`<button class="pill ${expFilter===f?'active':''}" onclick="expFilter='${f}';render()">${f}</button>`).join("")}</div>
 ${list.length?list.map(e=>`<div class="card flex has-edit" style="padding:12px 40px 28px 16px"><span><b>${esc(e.name)}</b> <span class="badge ${e.pool_name?"b-blue":"b-pink"}">${e.pool_name?"卡池相關消費":"一般消費"}</span><br><span class="muted">${e.exp_date||"日期未記錄"}${e.pool_name?" · "+esc(unitDisplayByLabel(e.pool_name)):""}</span></span>
 <span class="right font-num pink" style="font-size:20px">NT$${e.amount.toLocaleString()}</span>
 ${dots(e.name+"詳情",`<p>${e.exp_date||"日期未記錄"}${e.pool_name?` · 連結單位：${esc(unitDisplayByLabel(e.pool_name))}`:""}</p>`)}
${trash("刪除消費",`delExp('${e.id}')`)}${pencil("編輯消費",`expanded['expEdit-${e.id}']=!expanded['expEdit-${e.id}'];render()`)}</div>${expanded['expEdit-'+e.id]?expEditFormHtml(e):""}`).join("")
 :`<section class="card muted">${expenses.length?"這個分類還沒有消費紀錄。":"還沒有消費紀錄。用「新增消費」記下第一筆氪金。"}</section>`}`}
let expSelName='',expSelAmt='',expSelPrice=0,expSelMax=0;
function expProductOptions(){const base=[["30天鎏金卡（月卡）",150,"每日多領 100 鑽、30 天共 3,000 鑽，儲存後月卡剩餘天數 +30",0],["密約・約NT$340檔",340,"約 NT$340、12 抽，儲存後深空許願券（金券）自動 +12，最多買 1 個",1],["密約・約NT$490檔",490,"約 NT$490、12 抽，可拿 2 個人的四星卡（約 NT$340 檔只能拿 1 人）、多一兩個飾品異色，其餘資源一樣；儲存後深空許願券（金券）自動 +12，最多買 1 個",1],["心跳密約",150,"約 NT$150：10 抽＋女主混池衣服自選×1＋一些資源，最多買 1 個",1],["年卡一檔・鑽輝華禮",0,"680 紫鑽：立得 680 鑽，每週 120 紅鑽，最多買 1 個",1],["年卡二檔・啟願華禮",320,"NT$320：立得 680 鑽，每週 1 張許願券，最多買 1 個",1],["年卡三檔・相伴華禮",320,"NT$320：立得 680 鑽＋1 心，每週 1 個相伴寶箱，最多買 1 個",1],["周卡",225,"約 NT$225、7 抽，最多買 1 個",1],["曇花一現・第1頁1元檔",5,"約 NT$5、1 抽，最多買 1 個",1],["翻頁禮包・第1頁3元檔",15,"約 NT$15、2 抽，最多買 1 個",1],["翻頁禮包・第2頁6元檔",30,"約 NT$30、3 抽，最多買 1 個",1],["翻頁禮包・第3頁18元檔",90,"約 NT$90、6 抽，最多買 1 個",1],["翻頁禮包・第4頁30元檔",150,"約 NT$150、7 抽，最多買 1 個",1],["活動小額禮包",0,"活動小額，自行填金額",0]];
 const packs=Object.entries(PACKS).flatMap(([cat,tiers])=>tiers.map(([price,count,each])=>[cat+"禮包・約NT$"+price.toLocaleString()+"檔",price,"單個約 NT$"+price.toLocaleString()+"、"+fmtPulls(each)+" 抽，最多買 "+count+" 個",count]));
 return [...base,...packs]}
function expProductMax(name){const o=expProductOptions().find(x=>x[0]===name);return o?(o[3]||0):0}
// 購買件數不可以超過可購買件數：輸入當下就夾回上限。
window.clampQtyInput=(el,amtId,price)=>{const max=+el.dataset.max||0;let q=parseInt(el.value,10);if(el.value!==""&&(!q||q<1)){q=1;el.value=1}if(max&&q>max){q=max;el.value=max}if(price&&amtId&&$(amtId))$(amtId).value=price*(q||1);return q||1};
window.pickExpProduct=(name,price,maxQty)=>{expSelName=name;expSelPrice=price||0;expSelMax=maxQty||0;const n=$("eName"),l=$("eNameLabel"),qty=$("eQty"),hint=$("eQtyHint");if(n)n.value=name;if(l)l.textContent=name;if(qty){qty.dataset.max=expSelMax||"";if(expSelMax)qty.max=expSelMax;else qty.removeAttribute("max");clampQtyInput(qty,"eAmt",expSelPrice)}else if(price&&$("eAmt"))$("eAmt").value=price;if(hint)hint.textContent=expSelMax?"（最多買 "+expSelMax+" 個）":"（可不填）";if($("eAmt"))expSelAmt=$("eAmt").value;const mn=$("monthNote");if(mn){mn.hidden=!isMonthlyName(name)&&!isSecretName(name);mn.textContent=isSecretName(name)?"這是密約：儲存後深空許願券（金券）自動 +12，不用再去預測設定改。":"這是月卡：儲存後自動把月卡剩餘天數 +30 天（一張 30 天），不用再去預測設定改。"}document.querySelectorAll(".pickerPanel").forEach(x=>x.hidden=true)};
window.pickCustomExpProduct=()=>{const q=$("eNameSearch")?.value.trim();if(q)pickExpProduct(q,0)};
function expFormHtml(){return `<section class="card"><h3 style="font-size:16px">新增消費</h3>
 <span class="pickerLabel">商品名稱</span><div class="picker">
 <button type="button" class="pickerBtn" aria-haspopup="listbox" aria-expanded="false" onclick="togglePicker('expProductPicker',this)"><span class="pickerMain"><b id="eNameLabel">${expSelName?esc(expSelName):"搜尋商品名稱…"}</b><small>禮包／鎏金卡／密約／年卡，可搜尋，選了自動帶金額</small></span><span class="pickerArrow">▾</span></button>
 <div class="pickerPanel" id="expProductPicker" hidden>
 <input type="search" id="eNameSearch" placeholder="搜尋禮包、鎏金卡、密約、年卡…" aria-label="搜尋商品名稱" oninput="filterPicker(this,'expProductList')" onsearch="filterPicker(this,'expProductList')">
 <div class="pickerList" id="expProductList" role="listbox" aria-label="商品名稱清單">
 ${expProductOptions().map(([name,price,sub,maxQty])=>`<button type="button" role="option" class="pickerItem" data-search="${esc(name+" "+sub)}" onclick="pickExpProduct('${esc(name)}',${price||0},${maxQty||0})"><b>${esc(name)}</b><small>${esc(sub)}</small></button>`).join("")}
 </div><p class="pickerEmpty muted" hidden>找不到符合的商品。<button type="button" onclick="pickCustomExpProduct()">用搜尋文字當商品名稱</button></p></div></div>
 <input type="hidden" id="eName" value="${esc(expSelName)}">
 <div class="grid2">
 <label>金額（NT$）<input id="eAmt" type="number" placeholder="例如：150" value="${expSelAmt}" oninput="expSelAmt=this.value"></label>
 <label>日期（可空白＝未記錄）<input id="eDate" type="date" value="${today()}"></label>
 <label>件數 <span id="eQtyHint">${expSelMax?"（最多買 "+expSelMax+" 個）":"（可不填）"}</span><input id="eQty" type="number" min="1" step="1" ${expSelMax?`max="${expSelMax}"`:""} data-max="${expSelMax||""}" placeholder="例如：5" oninput="clampQtyInput(this,'eAmt',expSelPrice);expSelAmt=$('eAmt').value"></label></div>
 <fieldset style="border:0"><legend>消費分類</legend><div class="flex"><button class="pill active" onclick="expCat='一般消費';render()">一般消費</button><button class="pill" onclick="expCat='卡池相關消費';render()">卡池相關消費</button></div></fieldset>
 ${expCat==="卡池相關消費"?`<label>連結的紀錄單位（可不選）<select id="ePool"><option value="">未連結特定單位</option>${state.units.map(u=>`<option value="${esc(u.label)}">${esc(unitDisplay(u))}</option>`).join("")}</select></label>`:""}
 <label>訂單ID（可不填）<input id="eOrder" placeholder="Infold 訂單ID"></label>
 <label>備註（可不填）<input id="eNote" placeholder="例如：已出貨"></label>
 <p id="monthNote" hidden style="background:var(--blue-soft);border-radius:16px;padding:8px 12px">這是月卡：儲存後自動把月卡剩餘天數 +30 天（一張 30 天），不用再去預測設定改。</p>
 <button class="primary" onclick="addExp()">記錄這筆消費</button> <button onclick="expanded.expForm=false;render()">取消</button><p id="eMsg" class="red"></p></section>`}
let expCat="一般消費";
window.addExp=async()=>{const name=$("eName").value.trim(),amt=+$("eAmt").value;
 if(!name){$("eMsg").textContent="請從選單選擇商品名稱";return}if(!amt||amt<1){$("eMsg").textContent="請輸入正確金額（NT$，至少 1）";return}
 const maxQty=expSelMax||expProductMax(name),qty=parseInt($("eQty")?.value,10);if(maxQty&&qty>maxQty){$("eQty").value=maxQty;$("eMsg").textContent="購買件數不可以超過可購買件數（最多買 "+maxQty+" 個）";return}
 const{error}=await sb.from("expenses").insert({user_id:user.id,name,amount:amt,exp_date:$("eDate").value||null,pool_name:expCat==="卡池相關消費"?($("ePool")?.value||null):null});
 if(error){$("eMsg").textContent="儲存失敗，請再試一次。";return}
 expSelName="";expSelAmt="";expSelPrice=0;expSelMax=0;if(isMonthlyName(name)){adjustMonthlyDays(30);await saveState()}if(isSecretName(name)){adjustTickets(12);await saveState()}
 await load()};
const isMonthlyName=name=>/月卡|鎏金卡/.test(name||"");
const isSecretName=name=>/^密約/.test((name||"").trim());
function adjustTickets(delta){state.settings.tickets=Math.max(0,(Number(state.settings.tickets)||0)+delta)}
function adjustMonthlyDays(delta){state.settings.monthlyDays=Math.max(0,(Number(state.settings.monthlyDays)||0)+delta);if(delta>0)state.settings.monthly=true;if(state.settings.monthlyDays===0)state.settings.monthly=false}
function expEditFormHtml(e){const prefix="xe-"+e.id;return `<section class="card" style="outline:2px solid var(--accent)"><h3 style="font-size:16px">編輯消費</h3>
 <span class="pickerLabel">商品名稱</span><div class="picker">
 <button type="button" class="pickerBtn" aria-haspopup="listbox" aria-expanded="false" onclick="togglePicker('${prefix}Picker',this)"><span class="pickerMain"><b id="${prefix}NameLabel">${esc(e.name)}</b><small>禮包／鎏金卡／密約／年卡，可搜尋，選了自動帶金額</small></span><span class="pickerArrow">▾</span></button>
 <div class="pickerPanel" id="${prefix}Picker" hidden>
 <input type="search" id="${prefix}Search" placeholder="搜尋禮包、鎏金卡、密約、年卡…" aria-label="搜尋商品名稱" oninput="filterPicker(this,'${prefix}List')" onsearch="filterPicker(this,'${prefix}List')">
 <div class="pickerList" id="${prefix}List" role="listbox" aria-label="商品名稱清單">
 ${expProductOptions().map(([name,price,sub,maxQty])=>`<button type="button" role="option" class="pickerItem" data-search="${esc(name+" "+sub)}" onclick="pickEditExpProduct('${e.id}','${esc(name)}',${price||0},${maxQty||0})"><b>${esc(name)}</b><small>${esc(sub)}</small></button>`).join("")}
 </div><p class="pickerEmpty muted" hidden>找不到符合的商品。<button type="button" onclick="pickCustomEditExpProduct('${e.id}')">用搜尋文字當商品名稱</button></p></div></div>
 <input type="hidden" id="${prefix}Name" value="${esc(e.name)}">
 <div class="grid2">
 <label>金額（NT$）<input id="${prefix}Amt" type="number" placeholder="例如：150" value="${e.amount}"></label>
 <label>日期（可空白＝未記錄）<input id="${prefix}Date" type="date" value="${e.exp_date||""}"></label>
 <label>件數 <span id="${prefix}QtyHint">${expProductMax(e.name)?"（最多買 "+expProductMax(e.name)+" 個）":"（可不填）"}</span><input id="${prefix}Qty" type="number" min="1" step="1" ${expProductMax(e.name)?`max="${expProductMax(e.name)}"`:""} data-max="${expProductMax(e.name)||""}" data-price="" placeholder="例如：5" oninput="clampQtyInput(this,'${prefix}Amt',+this.dataset.price||0)"></label></div>
 <label>連結的紀錄單位（選了就是卡池相關消費，沒選是一般消費）<select id="${prefix}Pool"><option value="">未連結（一般消費）</option>${state.units.map(u=>`<option value="${esc(u.label)}" ${e.pool_name===u.label?"selected":""}>${esc(unitDisplay(u))}</option>`).join("")}</select></label>
 <p class="small">商品名稱改成月卡／鎏金卡會自動把月卡剩餘天數 +30；從月卡改成其他商品會 −30。改成密約會自動把深空許願券（金券）+12；從密約改成其他商品會 −12。</p>
 <button class="primary" onclick="saveExpEdit('${e.id}')">儲存修改</button> <button onclick="expanded['expEdit-${e.id}']=false;render()">取消</button><p id="${prefix}Msg" class="red"></p></section>`}
window.pickEditExpProduct=(id,name,price,maxQty)=>{const prefix="xe-"+id;$(prefix+"Name").value=name;$(prefix+"NameLabel").textContent=name;const qty=$(prefix+"Qty"),hint=$(prefix+"QtyHint");if(qty){qty.dataset.max=maxQty||"";qty.dataset.price=price||"";if(maxQty)qty.max=maxQty;else qty.removeAttribute("max");clampQtyInput(qty,prefix+"Amt",price||0)}else if(price)$(prefix+"Amt").value=price;if(hint)hint.textContent=maxQty?"（最多買 "+maxQty+" 個）":"（可不填）";document.querySelectorAll(".pickerPanel").forEach(x=>x.hidden=true)};
window.pickCustomEditExpProduct=id=>{const q=$("xe-"+id+"Search")?.value.trim();if(q)pickEditExpProduct(id,q,0)};
window.saveExpEdit=async id=>{const e=expenses.find(x=>x.id===id);const prefix="xe-"+id;const name=$(prefix+"Name").value.trim(),amt=+$(prefix+"Amt").value,msg=$(prefix+"Msg");
 if(!name){msg.textContent="請從選單選擇商品名稱";return}if(!amt||amt<1){msg.textContent="請輸入正確金額（NT$，至少 1）";return}
 const maxQty=expProductMax(name),qty=parseInt($(prefix+"Qty")?.value,10);if(maxQty&&qty>maxQty){$(prefix+"Qty").value=maxQty;msg.textContent="購買件數不可以超過可購買件數（最多買 "+maxQty+" 個）";return}
 const{error}=await sb.from("expenses").update({name,amount:amt,exp_date:$(prefix+"Date").value||null,pool_name:$(prefix+"Pool").value||null}).eq("id",id);
 if(error){msg.textContent="儲存失敗，請再試一次。";return}
 if(isMonthlyName(name)&&!isMonthlyName(e.name)){adjustMonthlyDays(30);await saveState()}
 else if(!isMonthlyName(name)&&isMonthlyName(e.name)){adjustMonthlyDays(-30);await saveState()}
 if(isSecretName(name)&&!isSecretName(e.name)){adjustTickets(12);await saveState()}
 else if(!isSecretName(name)&&isSecretName(e.name)){adjustTickets(-12);await saveState()}
 expanded['expEdit-'+id]=false;await load()};
window.delExp=async id=>{if(!confirm("確定要刪除這筆消費嗎？這個動作無法復原。"))return;const e=expenses.find(x=>x.id===id);const{error}=await sb.from("expenses").delete().eq("id",id);if(error){alert("刪除失敗，請再試一次。");return}if(e&&isMonthlyName(e.name)){adjustMonthlyDays(-30);await saveState()}if(e&&isSecretName(e.name)){adjustTickets(-12);await saveState()}await load()};
// 禮包表每檔：[單個禮包約台幣, 最多可買個數, 每個禮包抽數]。
// 每個抽數已含禮包送鑽石換算的等值抽數（含小數如 1.2 抽），照表單個抽數×買的個數算，
// 不要用券數重算（例如日卡首發累計 15 抽是含鑽換算）。表上的「all抽數／累計抽數」
// 是該檔全部買滿的總抽數，不是買 1 個的抽數；例如五人混池 6r 檔每個 2 抽、最多買 3 個，買滿共 6 抽、約 NT$30×3。
// 五人混池復刻表上沒有，照四人混池復刻估算（小忻 2027-01-02 確認）。
const PACKS={"限定混池（五人）":[[15,5,1.2],[30,3,2],[150,5,6],[340,5,10],[440,5,12],[640,3,16],[1840,1,40],[940,10,20]],
"限定單人月卡／生日卡":[[15,3,1],[30,3,2],[150,3,6],[300,2,10],[440,2,12],[940,10,20]],
"限定日卡":[[15,5,1.2],[30,5,1.8],[150,5,6],[340,5,10],[440,3,12],[1840,1,40],[940,10,20]],
"復刻混池（四人）":[[30,1,2],[150,1,6],[340,1,10],[440,3,12],[640,3,16],[940,10,20]],
"復刻混池（五人）":[[30,1,2],[150,1,6],[340,1,10],[440,3,12],[640,3,16],[940,10,20]],
"復刻單人月卡／生日卡":[[30,1,2],[150,1,6],[300,1,10],[440,3,12],[940,10,20]],
"復刻日卡":[[30,1,2],[150,3,6],[340,5,10],[440,3,12],[940,10,20]],
"限定混池（四人）":[[15,5,1.2],[30,3,2],[150,5,6],[340,3,10],[440,3,12],[640,3,16],[1840,1,40],[940,10,20]],
"限定混池（三人）":[[15,5,1.2],[30,3,2],[150,5,6],[340,1,10],[440,1,12],[1840,1,40],[940,10,20]],
"復刻混池（三人）":[[30,1,2],[150,1,6],[340,1,10],[440,3,12],[940,10,20]]};
// 遞進（翻頁）禮包（各最多買 1 個）：[名稱, 約台幣, 抽數]
// 翻頁禮包／心跳密約跟著混池輪流，一個混池一個：週年慶混池是翻頁，下一個要抽混池是心跳密約，再下一個翻頁，依序交替。
// 輪到翻頁的要抽混池買翻頁禮包、輪到心跳的買心跳密約（約 NT$150：10 抽＋女主混池衣服自選×1＋一些資源，最多 1 個，必買），兩種都列入建議與可買抽數；非混池沒有翻頁／心跳。
const LADDER=[["曇花一現・第1頁1元檔",5,1],["翻頁禮包・第1頁3元檔",15,2],["翻頁禮包・第2頁6元檔",30,3],["翻頁禮包・第3頁18元檔",90,6],["翻頁禮包・第4頁30元檔",150,7]];
// 心跳密約／翻頁禮包必買：跟著要抽混池輪流（週年慶混池翻頁起點，之後心跳、翻頁交替），
// 不管鑽石夠不夠、該池有沒有差額，每池都列、都算抽數與金額。心跳 10 抽約 NT$150、翻頁 19 抽約 NT$290。
function mandatoryMap(rows){const mixed=rows.filter(r=>planFor(r.e).want&&r.e[1]==="混池"&&r.e[2]!=="免五");
 const anchor=rows.find(r=>r.e[0]==="週年慶混池");
 const offset=anchor&&!mixed.some(r=>r.e[0]==="週年慶混池")&&mixed.length&&anchor.e[3]<mixed[0].e[3]?1:0;
 const map=new Map();
 mixed.forEach((r,i)=>{if((i+offset)%2===1)map.set(r.e[0],{kind:"心跳密約",pulls:10,price:150,
   detail:"心跳密約（必買）10 抽・約 NT$150（每抽約 NT$15，含女主混池衣服自選×1＋一些資源，最多 1 個）"});
  else map.set(r.e[0],{kind:"翻頁禮包",pulls:19,price:290,
   detail:"翻頁禮包（必買）19 抽・約 NT$290（每抽約 NT$15.3；"+LADDER.map(([n,p,pu])=>`${n} ${pu} 抽・約 NT$${p}`).join("、")+"，各最多 1 個）"})});
 return map}
const packCum=(tiers,tier)=>tiers.slice(0,tier).reduce((a,[,count,each])=>a+count*each,0);
const packCumPrice=(tiers,tier)=>tiers.slice(0,tier).reduce((a,[price,count])=>a+price*count,0);
const fmtPulls=n=>Number.isInteger(Math.round(n*10)/10)?String(Math.round(n*10)/10):n.toFixed(1);
function packType(e){const[name,char,type]=e;const solar=(name.includes("日卡")&&!name.includes("生日卡")),mixed=char==="混池";
 if(type==="復刻")return solar?"復刻日卡":mixed?(name.includes("奔湧")?"復刻混池（四人）":"復刻混池（五人）"):"復刻單人月卡／生日卡";
 return solar?"限定日卡":mixed?"限定混池（五人）":"限定單人月卡／生日卡"}
function planFor(e){return state.plans[e[0]]||{want:false,rank:0,outfit:true,hair:e[0]==="週年慶混池",manual:null}}
function giftPulls(e){if(e[2]!=="限定")return 0;if(e[0].includes("生日卡"))return 20;return(e[1]==="混池"||(e[0].includes("日卡")&&!e[0].includes("生日卡")))?10:0}
function avgPulls(e,rank){const[name,char]=e;if((name.includes("日卡")&&!name.includes("生日卡")))return[125.2,216.6,354.4,496][rank];
 return (char==="混池"?82.67:70.86)*(rank+1)}
// 保底繼承：限定／復刻分開接鏈，帶入目前墊抽與大保／小保，不再每池 0 墊小保重算。
// 期望出五星 E5=47.24（混池 82.67=1.75×E5、單人 70.86=1.5×E5）；有墊 p 時距下一張五星期望 ≈ E5×(70-p)/70。
// 與小程式同一模型（2027-01-02 對齊）：預計抽數＝平均期望四捨五入，衣服／髮型門檻只在
// 四捨五入後平均低於門檻時才墊到門檻；墊出＝預計−期望（小數、夾 0~69）帶到同鏈下一池；
// 平均與最非各維護一組鏈狀態（最非剩墊不同），最非需要＝最非目標上限與門檻／手動值取較多者。
const E5=47.24;
const isSolar=e=>e[0].includes("日卡")&&!e[0].includes("生日卡");
function chainOf(e){return e[2]==="復刻"?"rerun":e[2]==="限定"?"limited":null}
function initialChainState(){const st={};for(const ch of["limited","rerun"])st[ch]={pad:Math.min(69,Math.max(0,chainPad(ch)||0)),big:guaranteeInfo(ch).label.includes("大")};return st}
function targetAvg(e,rank,st){const pad=Math.min(69,Math.max(0,st.pad||0)),rem=E5*(70-pad)/70;
 if(isSolar(e))return Math.max(1,[125.2,216.6,354.4,496][rank]-(E5-rem)-(st.big?0.5*E5:0));
 const first=rem+(st.big?0:(e[1]==="混池"?0.75:0.5)*E5);
 return first+(e[1]==="混池"?82.67:70.86)*rank}
function worstWith(e,rank,st){const pad=Math.min(69,Math.max(0,st.pad||0));
 if(isSolar(e))return Math.max(1,[150,420,700,980][rank]-pad);
 return (70-pad)+(st.big?0:70)+140*rank}
function breakdownWith(e,st){const p=planFor(e),avg=targetAvg(e,p.rank,st),expectedRounded=Math.round(avg);
 const threshold=e[1]==="混池"?Math.max(p.outfit&&expectedRounded<75?75:0,p.hair&&expectedRounded<85?85:0):0;
 const planned=p.manual!=null?p.manual:Math.max(expectedRounded,threshold);
 const worstTarget=worstWith(e,p.rank,st);
 const worst=Math.max(worstTarget,threshold,p.manual||0);
 const clampPad=v=>Math.min(69,Math.max(0,v));
 return{planned,avg,threshold,worst,worstTarget,padOut:clampPad(planned-avg),worstPadOut:clampPad(worst-worstTarget)}}
function plannedWith(e,st){const b=breakdownWith(e,st);return{planned:b.planned,avg:b.avg}}
const dayMs=86400000;
const dateMs=d=>new Date(d+"T00:00:00Z").getTime();
// 鎏金卡續買鑽石：已開就從到期日（起始日＋剩餘天數）起續買、沒開就從起始日先開，
// 每池只算該池結束前領得到的（每日 100 鑽，多張是延長天數不是每日更多）。
function monthlyRenewFrom(){const st=state.settings,start=st.start||today();
 return dateMs(start)+(st.monthly?Math.max(0,Math.floor(Number(st.monthlyDays)||0))*dayMs:0)}
function renewalDiaBy(endStr){return Math.max(0,(dateMs(endStr)-monthlyRenewFrom())/dayMs)*100}
// 收入（與小程式同一模型）：從起始日到開池日按天數比例累積。月卡只算剩餘天數內與
// 開池日的重疊天數；年卡照剩餘天數窗口（2027-01-01 與起始日較晚者起算），每週資源
// 照重疊天數比例（上限 50 週），二檔每週 1 券以 150 鑽等值計入鑽石收入、不另列券；
// 立得 680 鑽只有開通日在未來（起始日早於 2027-01-01）才加，起始日已在開通日之後
// 視為已領、已含在目前鑽石，不重複加。三檔全開每週隨機禮袋約 67 鑽同照週數累計到開池日。
// 券：原有券＋密約券（已開密約照天數比例每月 12 張；未開密約預計買夏以晝／沈星回
// 68 檔 12 券先計入可用券、照開賣時間列）。免五 2,000 鑽照領取日計（秦徹・寂夜花述
// 約 2027-01-01，其餘照開始日），領取日在起始日之前視為已領、不重複加。
function income(dateStr){const st=state.settings;const startStr=st.start||today();
 const start=dateMs(startStr),end=dateMs(dateStr),days=(end-start)/dayMs;
 let dia=Number(st.diamonds)||0,tix=Math.max(0,Number(st.tickets)||0);
 if(days>0){let inc=days*4330/30;
  if(st.monthly){const overlap=Math.min(end,start+Math.max(0,Math.floor(Number(st.monthlyDays)||0))*dayMs)-start;
   if(overlap>0)inc+=overlap/dayMs*100}
  const annual=st.annual||[false,false,false];
  if(annual.some(Boolean)){const aStart=Math.max(start,dateMs("2027-01-01"));
   const aEnd=aStart+Math.max(0,Math.floor(Number(st.annualDays)||0))*dayMs;
   const overlapDays=(Math.min(end,aEnd)-aStart)/dayMs;
   if(overlapDays>0){const weeks=Math.min(50,overlapDays/7);
    if(annual[0]&&annual[1]&&annual[2])inc+=weeks*67;
    const equiv=[120,150,0];
    annual.forEach((on,i)=>{if(on){inc+=weeks*equiv[i];if(aStart>start)inc+=680}})}}
  dia+=Math.round(inc)}
 for(const e of window.FORECAST[version])if(e[2]==="免五"){const gift=e[0].includes("寂夜花述")?"2027-01-01":e[3];
  if(gift>=startStr&&gift<=dateStr)dia+=2000}
 tix+=st.secret?(days>0?Math.floor(days*12/30):0):12;
 return{dia,tix}}
// 每池必買划算檔：基準之上每抽 ≤ 約 NT$25 的檔位，不管鑽石夠不夠都買，
// 上限是平均預計抽數扣送抽、基準、心跳／翻頁後剩下的抽數（平均／最非買同一批），
// 禮包抽數限該池、不溢出。沒設定基準檔或無自推跳過時不自動買。
function cheapFor(e,planned,mandPulls,noFav,packTier){const type=packType(e),tiers=PACKS[type];
 const items=[];let pulls=0,price=0;
 if(!packTier||noFav)return{pulls,price,items};
 let capLeft=Math.max(0,planned-giftPulls(e)-packCum(tiers,packTier)-mandPulls);
 for(let i=packTier;i<tiers.length;i++){const[unitPrice,maxCount,each]=tiers[i],rate=unitPrice/each;
  if(rate>25)break;
  let count=0;while(count<maxCount&&each<=capLeft+1e-9){count++;capLeft-=each}
  if(count){const label=`${type}禮包・約 NT$${unitPrice.toLocaleString()} 檔（每個 ${fmtPulls(each)} 抽${type==="復刻混池（五人）"?"，五人復刻照四人復刻估算":""}）`;
   items.push({label,count,price:unitPrice*count,pulls:each*count,rate});pulls+=each*count;price+=unitPrice*count}}
 return{pulls:Math.round(pulls*10)/10,price,items}}
function entryChars(e){return e[1]==="混池"?(e[0].includes("奔湧")?["沈星回","黎深","祁煜","秦徹"]:["沈星回","黎深","祁煜","秦徹","夏以晝"]):[e[1]]}
function forecastRows(){let spentDia=0,ticketsSpent=0;
 const chains=initialChainState(),worstChains=initialChainState(),start=state.settings.start||"";
 const mandMap=mandatoryMap(window.FORECAST[version].map(e=>({e})));
 return window.FORECAST[version].map(e=>{const inc=income(e[3]);
 const p=planFor(e);const packTier=state.settings.packs[packType(e)]||0;
 const noFav=state.settings.packScope==="fav"&&!entryChars(e).some(c=>favorites.includes(c));
 // 起始日在池期內＝該池已抽、起始鑽石已是抽後數字，不重複扣，也不推進鏈（鏈狀態已含該池結果）；
 // 開池日在起始日之前（含已抽）的要抽池同樣不扣、不推進。
 const already=!!(p.want&&e[2]!=="免五"&&start&&e[3]<=start&&start<=e[4]);
 const deducts=!!(p.want&&e[2]!=="免五"&&(!start||e[3]>start));
 const pack=deducts&&!noFav&&packTier?packCum(PACKS[packType(e)],packTier):0;
 const packPrice=deducts&&!noFav&&packTier?packCumPrice(PACKS[packType(e)],packTier):0;
 // 心跳／翻頁必買抽數計入該池可用抽數、抵掉要扣的鑽（只算該池，不帶到下一池）
 const mand=deducts?mandMap.get(e[0])||null:null;
 const gift=deducts?giftPulls(e):0;
 const ch=chainOf(e),st=ch?chains[ch]:{pad:0,big:false},wst=ch?worstChains[ch]:{pad:0,big:false};
 const b=breakdownWith(e,st),wb=breakdownWith(e,wst);
 const cheap=deducts?cheapFor(e,b.planned,mand?mand.pulls:0,noFav,packTier):{pulls:0,price:0,items:[]};
 const renewalDia=renewalDiaBy(e[4]);
 const diaAtStart=inc.dia+renewalDia-spentDia,tixAtStart=Math.max(0,inc.tix-ticketsSpent);
 const avail=Math.max(0,Math.floor(diaAtStart/150))+tixAtStart+gift+pack+(mand?mand.pulls:0)+cheap.pulls;
 const row={e,inc,avail,pack,packPrice,packTier,mand,gift,noFav,planned:b.planned,avg:b.avg,already,deducts,
  padIn:st.pad,bigIn:st.big,padOut:b.padOut,worst:wb.worst,worstPadOut:wb.worstPadOut,
  cheapPulls:cheap.pulls,cheapPrice:cheap.price,cheapItems:cheap.items,renewalDia,diaAtStart,tixAtStart};
 if(deducts){const giftUsed=Math.min(b.planned,gift);
  const packUsed=Math.min(b.planned-giftUsed,pack+(mand?mand.pulls:0)+cheap.pulls);
  const tixUsed=Math.min(b.planned-giftUsed-packUsed,tixAtStart);
  spentDia+=(b.planned-giftUsed-packUsed-tixUsed)*150;ticketsSpent+=tixUsed;
  // 抽完剩墊（小數）帶到同鏈下一池；最後一張是目標卡，下一池小保。平均／最非分開接鏈。
  if(ch){chains[ch]={pad:b.padOut,big:false};worstChains[ch]={pad:wb.worstPadOut,big:false}}}
 return row})}
function consensus(name){const starts=[1,2,3].map(v=>window.FORECAST[v].find(e=>e[0]===name)?.[3]).filter(Boolean);
 if(starts.length<2)return"單一來源";const ds=starts.map(s=>new Date(s));return(Math.max(...ds)-Math.min(...ds))/86400000>14?"日期分歧":"多方一致"}
// 星間探測：版面仿遊戲星盤（深藍星空、左上直式星系名、中央圓盤刻度、開始／快速探測、前往另一星系）。
// 跟抽卡完全分開記，不進抽卡統計／保底／稱號。只記探測限定的四星／五星，卡名手填＋選星級，不編造卡名。
// 紀錄跟著 state 存進 forecast_settings.wants（雲端、綁帳號），不需新資料表。
let probeGalaxy="銀砂",probeFilter="全部",probeStar=5,probeLeft=24,probeRight=4,probeChar="",probeStatChar="全部";
const probeList=()=>Array.isArray(state.probes)?state.probes:(state.probes=[]);
const pad2=n=>String(Math.max(0,Math.min(100,+n||0))).padStart(2,"0");
const clampLeft=v=>Math.max(0,Math.min(100,Math.round((parseInt(v,10)||0)/2)*2));
const clampRight=v=>Math.max(0,Math.min(20,parseInt(v,10)||0));
const probeCharOf=r=>r.character||CHAR_NAMES.find(n=>(r.card||"").startsWith(n+"・")||(r.card||"").startsWith(n+"•"))||"";
const probeCardBare=r=>{const ch=probeCharOf(r);return ch&&(r.card||"").startsWith(ch)?r.card.slice(ch.length+1):(r.card||"")};
const probeCardDisplay=r=>{const ch=probeCharOf(r);return (ch?ch+"•":"")+probeCardBare(r)};
const probeCoordText=r=>r.coordLeft!=null?`左${pad2(r.coordLeft)} 右${pad2(r.coordRight)}`:(r.coord||"未記錄");
function probeStats(list){return{total:list.length,five:list.filter(r=>+r.star===5).length,four:list.filter(r=>+r.star===4).length}}
window.setProbeGalaxy=g=>{probeGalaxy=g;if(g==="銀砂"){probeLeft=24;probeRight=4}else{probeLeft=20;probeRight=5}render()};
window.setProbeCoord=(side,v)=>{const n=side==="left"?clampLeft(v):clampRight(v);
 if(side==="left")probeLeft=n;else probeRight=n;
 const num=$("probeNum-"+side),rng=$("probeRange-"+side),mark=$("probeMark-"+side),dial=$("probeDial"+(side==="left"?"Left":"Right"));
 if(num)num.value=pad2(n);if(rng)rng.value=n;if(dial)dial.textContent=pad2(n);
 if(mark)mark.setAttribute("transform",`rotate(${side==="left"?n/100*360:n/20*360} 160 160)`)};
// 拖星盤外圈指針調座標：按住指針沿圓拖，角度換算座標（左 0–100 偶數、右 0–20）
window.dragProbe=(ev,side)=>{ev.preventDefault();const svg=ev.currentTarget.ownerSVGElement||ev.currentTarget.closest("svg");if(!svg)return;
 const move=e=>{const r=svg.getBoundingClientRect(),x=(e.clientX-r.left)/r.width*320-160,y=(e.clientY-r.top)/r.height*320-160;
  let deg=Math.atan2(x,-y)*180/Math.PI;if(deg<0)deg+=360;
  setProbeCoord(side,side==="left"?deg/360*100:deg/360*20)};
 const up=()=>{removeEventListener("pointermove",move);removeEventListener("pointerup",up)};
 addEventListener("pointermove",move);addEventListener("pointerup",up);move(ev)};
function probeDialHtml(){const gold=probeGalaxy==="輝曜";
 const ticks=Array.from({length:60},(_,i)=>{const a=i*6*Math.PI/180,r1=i%5?138:130;
  return `<line x1="${160+r1*Math.sin(a)}" y1="${160-r1*Math.cos(a)}" x2="${160+144*Math.sin(a)}" y2="${160-144*Math.cos(a)}" stroke="rgba(220,228,255,${i%5?.35:.7})" stroke-width="${i%5?1:2}"/>`}).join("");
 const stars=[[70,60,2],[250,48,1.6],[286,150,2.2],[52,210,1.5],[120,282,1.8],[238,268,1.4],[160,36,1.3],[36,120,1.2]]
  .map(([x,y,r])=>`<circle cx="${x}" cy="${y}" r="${r}" fill="#eaf0ff" opacity=".85"/>`).join("");
 return `<section class="probeStage ${gold?"gold":""}" aria-label="${probeGalaxy}星系星盤">
 <div class="probeGalaxyName"><span>${probeGalaxy.slice(0,1)}</span><span>${probeGalaxy.slice(1)}星系</span></div>
 <svg class="probeDial" viewBox="0 0 320 320" role="img" aria-label="座標星盤，左${pad2(probeLeft)}，右${pad2(probeRight)}">
  <defs><radialGradient id="probeCore" cx="50%" cy="46%"><stop offset="0%" stop-color="${gold?"#8a6fd6":"#4a5fa5"}" stop-opacity=".85"/><stop offset="55%" stop-color="${gold?"#4b3a7d":"#2c3a6e"}" stop-opacity=".55"/><stop offset="100%" stop-color="#141b3d" stop-opacity="0"/></radialGradient></defs>
  <circle cx="160" cy="160" r="150" fill="url(#probeCore)"/>
  <circle cx="160" cy="160" r="144" fill="none" stroke="rgba(200,212,255,.35)" stroke-width="10"/>
  <circle cx="160" cy="160" r="118" fill="none" stroke="rgba(200,212,255,.28)" stroke-width="1.5" stroke-dasharray="3 6"/>
  <ellipse cx="160" cy="160" rx="118" ry="44" fill="none" stroke="rgba(230,238,255,.5)" stroke-width="1.5" transform="rotate(-14 160 160)"/>
  <ellipse cx="160" cy="160" rx="92" ry="118" fill="none" stroke="rgba(230,238,255,.3)" stroke-width="1.2" transform="rotate(24 160 160)"/>
  ${ticks}${stars}
  <g id="probeMark-left" transform="rotate(${probeLeft/100*360} 160 160)" style="cursor:grab;touch-action:none" onpointerdown="dragProbe(event,'left')"><circle cx="160" cy="14" r="22" fill="transparent"/><path d="M160 2 l11 20 h-22 Z" fill="#7fd4e8"/></g>
  <g id="probeMark-right" transform="rotate(${probeRight/20*360} 160 160)" style="cursor:grab;touch-action:none" onpointerdown="dragProbe(event,'right')"><circle cx="160" cy="306" r="22" fill="transparent"/><path d="M160 318 l11 -20 h-22 Z" fill="${gold?"#f2c14e":"#b9c8ff"}"/></g>
  <text x="216" y="104" class="probeDialNum" id="probeDialRight">${pad2(probeRight)}</text>
  <text x="78" y="238" class="probeDialNum" id="probeDialLeft">${pad2(probeLeft)}</text>
  <text x="160" y="166" text-anchor="middle" fill="rgba(234,240,255,.75)" font-size="17">＋</text>
 </svg>
 <div class="probeCoords">
  ${[["left","左座標（0–100 偶數）",probeLeft,100,2],["right","右座標（0–20）",probeRight,20,1]].map(([side,label,v,max,step])=>`<label>${label}
   <span class="probeCoordRow"><input type="range" id="probeRange-${side}" min="0" max="${max}" step="${step}" value="${v}" aria-label="${label}滑桿" oninput="setProbeCoord('${side}',this.value)">
   <input type="number" id="probeNum-${side}" min="0" max="${max}" step="${step}" value="${pad2(v)}" aria-label="${label}數字" onchange="setProbeCoord('${side}',this.value);render()"></span></label>`).join("")}
 </div>
 <div class="probeActions">
  <button class="probeSwitch" onclick="setProbeGalaxy('${gold?"銀砂":"輝曜"}')">${gold?"‹":""} 前往${gold?"銀砂":"輝曜"}星系 ${gold?"":"›"}</button>
  <div class="probeBtnCol">
   <button class="probeQuick" onclick="expanded.probeForm=true;render();document.getElementById('probeForm')?.scrollIntoView({behavior:'smooth'})">快速<br>探測</button>
   <button class="probeStart" onclick="expanded.probeForm=true;render();document.getElementById('probeForm')?.scrollIntoView({behavior:'smooth'})">開始<br>探測${gold?'<span class="probeSurprise">驚喜掉落</span>':""}</button>
  </div>
 </div></section>`}
// 探測卡下拉清單：依輝曜／銀砂「掉落思念」截圖逐字轉錄去重。輝曜五星 15＋四星 123；銀砂只有四星（與輝曜四星同一批 123 張、無五星，三星不收）。清單沒有的可用搜尋文字手填。
const PROBE_CARDS=[["沈星回","流光輕躍",5,"月卡"],["沈星回","毛絨陷阱",5,"月卡"],["沈星回","時光碎片",5,"月卡"],["沈星回","鎏光碎夢",4,"日卡"],["沈星回","鎏光蜃影",4,"日卡"],["沈星回","匿光守護",4,"日卡"],["沈星回","匿光星闌",4,"日卡"],["沈星回","心晴暗號",4,"日卡"],["沈星回","心晴攻略",4,"日卡"],["沈星回","弦光軌跡",4,"日卡"],["沈星回","弦光淺噠",4,"日卡"],["沈星回","暇日餘香",4,"日卡"],["沈星回","暇日約定",4,"日卡"],["沈星回","細琢辰光",4,"月卡"],["沈星回","漫航悸遇",4,"月卡"],["沈星回","兩心同",4,"月卡"],["沈星回","預謀心動",4,"月卡"],["沈星回","覓光",4,"月卡"],["沈星回","蒙光",4,"月卡"],["沈星回","星音",4,"月卡"],["沈星回","聽夢",4,"月卡"],["沈星回","暖燈心願",4,"月卡"],["沈星回","春信夏至",4,"月卡"],["沈星回","朝花夕遇",4,"月卡"],["沈星回","星河同鳴",4,"月卡"],["沈星回","微光懶陽",4,"月卡"],["沈星回","指尖甜夢",4,"月卡"],["沈星回","花野秘語",4,"月卡"],["沈星回","落雪之日",4,"月卡"],["沈星回","失控訊號",4,"月卡"],["沈星回","恰至日暮",4,"月卡"],["沈星回","定格瞬間",4,"月卡"],["沈星回","咫尺心緒",4,"月卡"],["黎深","眷眷餘暉",5,"月卡"],["黎深","失序",5,"月卡"],["黎深","餘溫過午",5,"月卡"],["黎深","終序牽懷",4,"日卡"],["黎深","終序永劫",4,"日卡"],["黎深","深林晴風",4,"日卡"],["黎深","深林山眠",4,"日卡"],["黎深","心晴樂園",4,"日卡"],["黎深","心晴邂逅",4,"日卡"],["黎深","夜色霓虹",4,"日卡"],["黎深","夜色繁星",4,"日卡"],["黎深","靜謐瞬息",4,"日卡"],["黎深","靜謐心聲",4,"日卡"],["黎深","甘味成飲",4,"月卡"],["黎深","花間逢時",4,"月卡"],["黎深","第五肋間",4,"月卡"],["黎深","聲聲惜",4,"月卡"],["黎深","堆疊心跳",4,"月卡"],["黎深","末日遊戲",4,"月卡"],["黎深","預占",4,"月卡"],["黎深","命定",4,"月卡"],["黎深","長夜",4,"月卡"],["黎深","淺嘗風甜",4,"月卡"],["黎深","深語",4,"月卡"],["黎深","秘密童話",4,"月卡"],["黎深","人間至味",4,"月卡"],["黎深","夢境裂痕",4,"月卡"],["黎深","絨雪永駐",4,"月卡"],["黎深","闌珊燈火",4,"月卡"],["黎深","不期而遇",4,"月卡"],["黎深","春日迴響",4,"月卡"],["黎深","囈語成真",4,"月卡"],["黎深","糖分密約",4,"月卡"],["黎深","薄曉危影",4,"月卡"],["祁煜","花落未夏",5,"月卡"],["祁煜","聞香",5,"月卡"],["祁煜","隱秘日出",5,"月卡"],["祁煜","烽燧同天",4,"日卡"],["祁煜","烽燧金戈",4,"日卡"],["祁煜","墜浪神威",4,"日卡"],["祁煜","墜浪盈波",4,"日卡"],["祁煜","碧海夢眠",4,"日卡"],["祁煜","碧海癒痕",4,"日卡"],["祁煜","心晴瞬間",4,"日卡"],["祁煜","心晴遊戲",4,"日卡"],["祁煜","點染晨曦",4,"日卡"],["祁煜","點染虹色",4,"日卡"],["祁煜","斑斕餘暈",4,"日卡"],["祁煜","斑斕心跡",4,"日卡"],["祁煜","馭夜燈闌",4,"月卡"],["祁煜","透明洋",4,"月卡"],["祁煜","一剪春",4,"月卡"],["祁煜","輕叩心扉",4,"月卡"],["祁煜","透亮心期",4,"月卡"],["祁煜","纏繞",4,"月卡"],["祁煜","匿影",4,"月卡"],["祁煜","覓旅",4,"月卡"],["祁煜","危險距離",4,"月卡"],["祁煜","縈香入夢",4,"月卡"],["祁煜","熾雨",4,"月卡"],["祁煜","鯨落之歌",4,"月卡"],["祁煜","午後弧光",4,"月卡"],["祁煜","迷思",4,"月卡"],["祁煜","夜海",4,"月卡"],["祁煜","光墜其間",4,"月卡"],["祁煜","海底靈犀",4,"月卡"],["祁煜","純白入夜",4,"月卡"],["祁煜","繁花漫語",4,"月卡"],["祁煜","迷失於眸",4,"月卡"],["秦徹","飛羽向夜",5,"月卡"],["秦徹","無效禁錮",5,"月卡"],["秦徹","方寸盈餘",5,"月卡"],["秦徹","純白迷吮",4,"日卡"],["秦徹","純白虔願",4,"日卡"],["秦徹","戮夜渡夢",4,"日卡"],["秦徹","戮夜灼心",4,"日卡"],["秦徹","鋒尖流連",4,"日卡"],["秦徹","鋒尖欲擒",4,"日卡"],["秦徹","秋繪映眸",4,"月卡"],["秦徹","流輝",4,"月卡"],["秦徹","喧囂時速",4,"月卡"],["秦徹","人間事",4,"月卡"],["秦徹","獨占心野",4,"月卡"],["秦徹","恣肆視線",4,"月卡"],["秦徹","溫柔弧度",4,"月卡"],["秦徹","音懸一線",4,"月卡"],["秦徹","續曲交響",4,"月卡"],["秦徹","虛位以待",4,"月卡"],["夏以晝","無盡夏",5,"月卡"],["夏以晝","暗潮邊緣",5,"月卡"],["夏以晝","限定餘味",5,"月卡"],["夏以晝","殘宵緋夢",4,"日卡"],["夏以晝","殘宵蓮燼",4,"日卡"],["夏以晝","離途幻樂",4,"日卡"],["夏以晝","離途密觸",4,"日卡"],["夏以晝","長晝如昨",4,"日卡"],["夏以晝","長晝頃刻",4,"日卡"],["夏以晝","躍躍紙端",4,"月卡"],["夏以晝","奔夏一刻",4,"月卡"],["夏以晝","繞金枝",4,"月卡"],["夏以晝","適配流言",4,"月卡"],["夏以晝","回夏",4,"月卡"],["夏以晝","天際線",4,"月卡"],["夏以晝","戲中局外",4,"月卡"],["夏以晝","預支約定",4,"月卡"]];

function probeCardPicker(prefix,sel,char,galaxy){const seen=new Map();
 for(const [ch,name,star,kind] of PROBE_CARDS.filter(c=>galaxy!=="銀砂"||c[2]===4))if(!char||ch===char)seen.set(name,[star,kind]);
 for(const r of probeList())if(r.card&&(!char||probeCharOf(r)===char)&&!seen.has(probeCardBare(r)))seen.set(probeCardBare(r),[+r.star===5?5:4,r.kind||"月卡"]);
 const opts=[...seen.entries()].map(([name,[star,kind]])=>[name,star,kind]).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));
 return `<span class="pickerLabel">得到的卡（探測限定四星／五星）</span><div class="picker">
 <button type="button" class="pickerBtn" aria-haspopup="listbox" aria-expanded="false" onclick="togglePicker('${prefix}CardPicker',this)"><span class="pickerMain"><b id="${prefix}CardLabel">${sel?esc(sel):"選卡片…"}</b><small>可搜尋，點了跳清單；清單沒有就手填</small></span><span class="pickerArrow">▾</span></button>
 <div class="pickerPanel" id="${prefix}CardPicker" hidden>
 <input type="search" id="${prefix}CardSearch" placeholder="搜尋卡名…" aria-label="搜尋卡名" oninput="filterPicker(this,'${prefix}CardList')" onsearch="filterPicker(this,'${prefix}CardList')">
 <div class="pickerList" id="${prefix}CardList" role="listbox" aria-label="探測限定卡清單">
 ${opts.map(([name,star,kind])=>`<button type="button" role="option" class="pickerItem" data-search="${esc((char||"")+name)}" onclick="pickProbeCard('${prefix}','${esc(name)}',${star},'${kind}')"><b>${char?esc(char)+"•":""}${esc(name)}</b><small>${star} 星・${kind==="日卡"?"☀️日卡":"🌙月卡"}</small></button>`).join("")}
 </div><p class="pickerEmpty muted" ${opts.length?"hidden":""}>${opts.length?"找不到符合的卡。":"清單找不到這張卡。"}<button type="button" onclick="pickCustomProbeCard('${prefix}')">用搜尋文字當卡名（手填）</button></p></div></div>
 <input type="hidden" id="${prefix}Card" value="${esc(sel||"")}"><input type="hidden" id="${prefix}Kind" value="">`}
window.pickProbeCard=(prefix,name,star,kind)=>{$(prefix+"Card").value=name;$(prefix+"CardLabel").textContent=name;const k=$(prefix+"Kind");if(k&&kind)k.value=kind;
 if(star){$(prefix+"Star").value=star;if(prefix==="pr")probeStar=star;
  document.querySelectorAll(".probeStarBtn").forEach(b=>b.classList.toggle("active",b.textContent.startsWith(star+"")))}
 document.querySelectorAll(".pickerPanel").forEach(x=>x.hidden=true)};
window.pickCustomProbeCard=prefix=>{const q=$(prefix+"CardSearch")?.value.trim();
 if(!q){$(prefix+"CardSearch")?.focus();return}pickProbeCard(prefix,q)};
function probeFormHtml(r){const prefix=r?"xp-"+r.id:"pr";const star=r?+r.star:probeStar;
 const galaxy=r?r.galaxy:probeGalaxy,left=r?(r.coordLeft??probeLeft):probeLeft,right=r?(r.coordRight??probeRight):probeRight;
 const char=r?probeCharOf(r):(probeChar||favorites[0]||"沈星回");
 return `<section class="card" ${r?'style="outline:2px solid var(--accent)"':""}><h3 style="font-size:16px">${r?"編輯探測紀錄":"這次探測得到什麼？"}</h3>
 <p class="muted">${esc(galaxy)}星系・座標 左${pad2(left)} 右${pad2(right)}</p>
 <div class="flex">${CHARS.map(([n,e])=>`<button class="pill ${r?'probeCharBtn-'+r.id:''} ${char===n?'active':''}" onclick="${r?`$('${prefix}Char').value='${n}';document.querySelectorAll('.probeCharBtn-${r.id}').forEach(b=>b.classList.toggle('active',b.textContent.includes('${n}')))`:`probeChar='${n}';render()`}">${e} ${n}</button>`).join("")}</div>
 <input type="hidden" id="${prefix}Char" value="${esc(char)}">
 <input type="hidden" id="${prefix}Galaxy" value="${esc(galaxy)}">
 ${r?`<div class="grid2"><label>左座標（0–100 偶數）<input id="${prefix}Left" type="number" min="0" max="100" step="2" value="${pad2(left)}"></label>
 <label>右座標（0–20）<input id="${prefix}Right" type="number" min="0" max="20" step="1" value="${pad2(right)}"></label></div>`
 :`<input type="hidden" id="${prefix}Left" value="${left}"><input type="hidden" id="${prefix}Right" value="${right}">`}
 ${probeCardPicker(prefix,r?probeCardBare(r):"",char,r?r.galaxy:probeGalaxy)}
 <label>日期<input id="${prefix}Date" type="date" value="${r?(r.date||""):today()}"></label>
 <div class="flex">${[5,4].map(n=>`<button class="pill probeStarBtn ${r?'probeStar-'+r.id:''} ${star===n?'active':''}" onclick="${r?`$('${prefix}Star').value='${n}';document.querySelectorAll('.probeStar-${r.id}').forEach(b=>b.classList.toggle('active',b.textContent.startsWith('${n}')))`:`probeStar=${n};render()`}">${n} 星</button>`).join("")}</div>
 <input type="hidden" id="${prefix}Star" value="${star}">
 <p style="margin-top:14px"><button class="primary" onclick="saveProbe('${r?r.id:""}')">${r?"儲存修改":"記錄這張卡"}</button>
 <button onclick="${r?`expanded['probeEdit-${r.id}']=false`:"expanded.probeForm=false"};render()">取消</button></p><p id="${prefix}Msg" class="red"></p></section>`}
window.saveProbe=async id=>{const prefix=id?"xp-"+id:"pr";const card=$(prefix+"Card").value.trim(),msg=$(prefix+"Msg");
 if(!card){msg.textContent="請選得到的卡（清單沒有就搜尋後手填，只記探測限定的四星／五星）";return}
 const left=clampLeft($(prefix+"Left").value),right=clampRight($(prefix+"Right").value);
 const character=$(prefix+"Char").value||"",bare=character&&(card.startsWith(character+"・")||card.startsWith(character+"•"))?card.slice(character.length+1):card;
 const rec={id:id||("probe-"+Date.now()),galaxy:$(prefix+"Galaxy").value==="輝曜"?"輝曜":"銀砂",coordLeft:left,coordRight:right,coord:`左${pad2(left)} 右${pad2(right)}`,character,card:bare,star:+$(prefix+"Star").value===4?4:5,kind:$(prefix+"Kind")?.value||"月卡",date:$(prefix+"Date").value||today()};
 if(id){const i=probeList().findIndex(r=>r.id===id);if(i>-1)state.probes[i]=rec;expanded["probeEdit-"+id]=false}
 else{probeList().push(rec);expanded.probeForm=false}
 await saveState();render()};
window.delProbe=async id=>{if(!confirm("確定要刪除這筆探測紀錄嗎？這個動作無法復原。"))return;state.probes=probeList().filter(r=>r.id!==id);await saveState();render()};
// 每張卡最常出的座標：只用使用者自己的紀錄算，同次數並列，明細可展開。
function probeCardStatsHtml(all){if(!all.length)return"";
 const byCard=new Map();
 for(const r of all){if(!r.card)continue;if(probeStatChar!=="全部"&&probeCharOf(r)!==probeStatChar)continue;
  const key=probeCoordText(r),ck=probeCardDisplay(r);
  if(!byCard.has(ck))byCard.set(ck,{card:ck,star:+r.star===5?5:4,total:0,coords:new Map()});
  const c=byCard.get(ck);c.total++;c.coords.set(key,(c.coords.get(key)||0)+1)}
 const cards=[...byCard.values()].sort((a,b)=>b.total-a.total||b.star-a.star||a.card.localeCompare(b.card));
 return `<section class="card"><h3 style="font-size:16px">每張卡最常出的座標 ${dots("座標統計說明","<p>只用你自己的探測紀錄算：每張卡出現次數、出現最多次的座標組合（同次數並列），點開可看各座標次數明細。不是外部攻略座標。</p>")}</h3>
 <div class="flex" style="margin-bottom:8px">${["全部",...CHAR_NAMES].map(n=>`<button class="pill ${probeStatChar===n?'active':''}" onclick="probeStatChar='${n}';render()">${n==="全部"?"全部男主":EMOJI[n]+" "+n}</button>`).join("")}</div>
 ${cards.length?"":'<p class="muted">這個男主還沒有探測紀錄。</p>'}
 ${cards.map((c,i)=>{const coords=[...c.coords.entries()].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));
  const top=coords[0][1],best=coords.filter(([,n])=>n===top).map(([k])=>k);
  return `<div class="row"><span><b>${esc(c.card)}</b> <span class="badge ${c.star===5?"b-gold":"b-pink"}">${c.star===5?"五星":"四星"}</span><br>
  <span class="muted">最常出：${best.map(esc).join("、")}（${top} 次）</span></span>
  <span class="flex"><b class="font-num" style="font-size:18px">${c.total} 次</b>
  <button onclick="expanded['probeCardStat-${i}']=!expanded['probeCardStat-${i}'];render()">${expanded["probeCardStat-"+i]?"收起明細 ▴":"各座標明細 ▾"}</button></span></div>
  ${expanded["probeCardStat-"+i]?coords.map(([k,n])=>`<div class="row" style="padding-left:16px"><span class="muted">座標 ${esc(k)}</span><span class="font-num">${n} 次</span></div>`).join(""):""}`}).join("")}</section>`}
function renderProbes(){const all=probeList();const list=all.filter(r=>probeFilter==="全部"||r.galaxy===probeFilter)
  .sort((a,b)=>(b.date||"").localeCompare(a.date||"")||String(b.id).localeCompare(String(a.id)));
 const statCard=(label,st,cls)=>`<div class="stat"><b class="font-num ${cls}" style="font-size:24px">五星 ${st.five}・四星 ${st.four}</b><div class="small">${label}・共 ${st.total} 筆</div></div>`;
 $("page").innerHTML=`<div class="flex" style="margin-top:20px"><h2>星間探測 <span class="heart">♡</span></h2>
 ${dots("星間探測說明","<p>照遊戲星盤調左、右座標，點「開始探測」記下這次得到的卡。只記探測限定的四星／五星（抽卡抽不到的卡），常駐卡和三星以下不用記，卡名手填、再選星級。</p><p>銀砂星系消耗藍色磁石、輝曜星系消耗金色磁石（有驚喜掉落）。探測跟抽卡分開記，不會算進抽卡統計、保底和運氣稱號。紀錄存在雲端、跟著你的帳號走。下拉清單依兩星系掉落思念分開：輝曜含五星與四星，銀砂只有四星。</p>")}</div>
 ${probeDialHtml()}
 <div id="probeForm">${expanded.probeForm?probeFormHtml(null):""}</div>
 <div class="grid4" style="margin-top:16px">${statCard("全部星系",probeStats(all),"pink")}${statCard("銀砂星系",probeStats(all.filter(r=>r.galaxy==="銀砂")),"blue")}${statCard("輝曜星系",probeStats(all.filter(r=>r.galaxy==="輝曜")),"gold")}<div class="stat"><b class="font-num" style="font-size:24px">${all.length} 筆</b><div class="small">探測限定卡紀錄</div></div></div>
 ${probeCardStatsHtml(all)}
 <div class="flex" style="margin-top:24px">${["全部","銀砂","輝曜"].map(f=>`<button class="pill ${probeFilter===f?'active':''}" onclick="probeFilter='${f}';render()">${f==="全部"?"全部":f+"星系"}</button>`).join("")}</div>
 ${list.length?list.map(r=>`<div class="card flex has-edit" style="padding:12px 40px 28px 16px"><span><b>${esc(probeCardDisplay(r))}</b> <span class="badge ${+r.star===5?"b-gold":"b-pink"}">${+r.star===5?"五星":"四星"}</span> <span class="badge ${r.galaxy==="輝曜"?"b-gold":"b-blue"}">${esc(r.galaxy)}星系</span><br><span class="muted">座標 ${esc(probeCoordText(r))} · ${r.date?fmtD(r.date):"日期未記錄"}</span></span>
 ${dots("探測紀錄詳情",`<p>${esc(r.galaxy)}星系・座標 ${esc(probeCoordText(r))}・${r.date||"日期未記錄"}</p><p>${+r.star===5?"五星":"四星"}：${esc(probeCardDisplay(r))}</p>`)}
 ${trash("刪除探測紀錄",`delProbe('${r.id}')`)}${pencil("編輯探測紀錄",`expanded['probeEdit-${r.id}']=!expanded['probeEdit-${r.id}'];render()`)}</div>${expanded["probeEdit-"+r.id]?probeFormHtml(r):""}`).join("")
 :`<section class="card muted">${all.length?"這個星系還沒有探測紀錄。":"還沒有探測紀錄。調好座標、點「開始探測」，把探到的四星／五星限定卡記下來。"}</section>`}`}

function renderForecast(){_adviceCache=null;const rows=forecastRows();const next=rows.find(r=>planFor(r.e).want&&r.e[2]!=="免五"&&!r.already&&r.e[4]>=today());
 const wantCount=rows.filter(r=>planFor(r.e).want).length;
 const list=rows.filter(r=>filter==="全部排期"||(filter.includes("只看要抽")?planFor(r.e).want:filter==="只看有自推的池"?(r.e[1]==="混池"||favorites.includes(r.e[1])):r.e[2]===filter));
 $("page").innerHTML=`<div class="flex" style="margin-top:20px"><h2>卡池預測 <span class="heart">♡</span></h2>${dots("卡池預測說明",forecastNote())}</div>
 <p class="muted">以下所有預測僅供參考，不要太依賴；此為依照玩家自行推測順序，實際排期以官方為準。</p>
 <div class="flex" style="background:#fff;border-radius:999px;padding:4px">${[1,2,3].map(v=>`<button class="ver ${version===v?'active':''}" style="flex:1" onclick="version=${v};localStorage.setItem('forecast-version',${v});render()">版本${v}</button>`).join("")}</div>
 <section class="card wantcard">${next?`<div class="flex"><b style="color:var(--want-text)">♥ 下一個要抽</b>
 ${dots("下一個要抽詳情",`<p>到時預估 ${Math.round(next.diaAtStart).toLocaleString()} 鑽${next.tixAtStart?` ＋ ${next.tixAtStart} 券`:""}${next.gift?` ＋ 送 ${next.gift} 抽`:""}${next.pack?` ＋ 基準禮包 ${fmtPulls(next.pack)} 抽`:""}${next.mand?` ＋ ${next.mand.kind} ${next.mand.pulls} 抽（必買）`:""}${next.cheapPulls?` ＋ 划算檔 ${fmtPulls(next.cheapPulls)} 抽`:""}，約 ${next.avail} 抽。</p><p>預計抽 ${next.planned} 抽，抽完後剩約 ${Math.max(0,Math.round(next.diaAtStart-Math.max(0,next.planned-next.gift-next.pack-(next.mand?next.mand.pulls:0)-next.cheapPulls-next.tixAtStart)*150)).toLocaleString()} 鑽（未計補差額加買，照氪金建議清單為準）。</p>`)}
 <span class="right font-num pink" style="font-size:24px">約 ${next.avail} 抽</span></div>
 <p><b>${EMOJI[next.e[1]]||""} ${esc(forecastDisplay(next.e))}</b> <span class="badge b-blue">${consensus(next.e[0])}</span></p>
 ${next.e[6].startsWith("官方")?`<p class="blue" style="font-weight:500">${esc(formatTextCards(next.e[6]))}</p>`:rumorHtml(next.e)}
 <p>${fmtD(next.e[3])} ~ ${fmtD(next.e[4])}</p>
 <p><b>預計抽 ${next.planned} 抽${next.gift?`（送 ${next.gift} 抽先扣）`:""}（平均約 ${next.avg.toFixed(1)} 抽可得${(next.e[0].includes("日卡")&&!next.e[0].includes("生日卡"))?"雙":""}${planFor(next.e).rank}階）</b></p>`
 :`<p style="color:var(--want-text)"><b>♥ 目前沒有即將到來的要抽排期，在下方排期點「標記要抽」就能加上。</b></p>`}</section>
 <section class="card flex"><span><b>氪金建議 <span class="heart">♡</span></b><br><span class="muted">開啟後，每個要抽池會顯示該池建議補的禮包（逐檔列幾個）。</span></span>
 <button class="switch ${advice?'on':''} right" aria-label="氪金建議開關" onclick="advice=!advice;render()"></button></section>
 ${advice?adviceHtml(rows):""}
 ${settingsMissing().length?`<section class="card" style="outline:2px solid var(--danger)"><b><span class="req-dot" title="必填"></span> 預測設定還沒填完</b><p class="muted">還沒填：${settingsMissing().join("、")}。在下方「預測設定」把亮紅點的地方填好，試算才會照你的鑽石算。</p></section>`:""}
 ${settingsHtml()}
 <div class="flex" style="margin-top:20px">${["全部排期",`♥ 只看要抽（${wantCount}）`,"只看有自推的池","限定","復刻","免五"].map(f=>`<button class="pill ${filter===f?'active':''}" onclick="filter='${f}';render()">${f}</button>`).join("")}</div>
 ${list.length?list.map(r=>forecastCard(r)).join(""):`<p class="muted">這個篩選下沒有排期。切回「全部排期」可以把想抽的池子標記要抽。</p>`}`}
function forecastNote(){const st=state.settings;const free=window.FORECAST[version].filter(e=>e[2]==="免五");
 return `<p>目前限定保底 ${70-chainPad("limited")} 抽，復刻保底 ${70-chainPad("rerun")} 抽。</p>
 <p>保底繼承：限定與復刻分開接鏈，預測帶入你目前的墊抽與大保／小保逐池往下算，不再每池 0 墊小保重算。抽滿服裝／髮型門檻後剩的墊抽會帶到同鏈下一池、抵掉下一池的期望抽數；歪後大保的機率也照接鏈狀態算。起始日在池期內的要抽池視為已抽（起始鑽石已是抽後數字），不重複扣預計抽數。</p>
 <p>以下所有預測僅供參考，不要太依賴。排期是玩家預測、非官方公告，日期可能變動；名稱用台服用字，自推的單人排期有 highlight。官方已公布的標「官方」、三個版本同步同一筆；以後收到官方排期消息會直接更新到這裡。</p>
 <p>版本1是綜合全部來源後判斷最有可能的一版（2026-12-30 綜合官方已確認事項、2026-12-22 製玩家排期表與舊三版；官方優先，週年慶「白首共此約」照官方 2026-12-29～2027-01-21，秦徹免五進行中保留到 2027-01-02、2,000 鑽只算一次）；版本2保留 2026-12-22 製玩家排期表的原始日期作對照（秦徹單人月卡 1/23、情人節混池 2/10～2/28、夏以晝 3.0 日卡 7/28、夏以晝單人月卡 9/16），版本3保留另一份完整原始預測。舊版本2與舊綜合版重複最高，已淘汰不再單獨保留，其合理部分（如舞台卡混池復刻）已併入綜合版。生日卡復刻、免五日期等與舊版不同處標為日期分歧，實際以官方為準。切換版本後，鑽石試算與氪金建議照該版本的日期重算；同一池的要抽標記、疊階與預計抽數跨版本保留，不用重標。每池的標籤是三個版本的對照結果：多方一致＝多個版本都有這池且開始日相差 14 天內；日期分歧＝多個版本都有但開始日相差超過 14 天（點三點可看各版本日期）；單一來源＝只有一個版本有這池。已結束的排期條目會從清單移除、不再顯示，進行中的先留著、結束再拿掉。</p>
 <p>鑽石只算保底可重複獲取的收入（不含其他活動贈送、首通與運氣成分），並依順序扣掉前面「要抽」池子的預計抽數。送抽先扣：限定生日池送 20 抽、限定日卡與混池送 10 抽，單人月卡與復刻池不送；預計抽數先扣送抽、再扣禮包（基準禮包＋心跳密約／翻頁禮包必買，混池輪流、每池都算）、再用許願券抵（1 券 = 1 抽），不足才扣鑽。送抽算進該池總抽數（服裝／髮型門檻照總抽數計），沒用完不帶到下一池；不買鎏金寶箱、不買週卡。免五送的鑽石在領取日計入（秦徹•寂夜花述•限定（🌙月卡）累計簽到 15 天領的 2,000 鑽約 1/1 計入收入；條目進行中先留著，結束再移除顯示）。</p>
 <p>收入明細（照目前版本${version}與預測設定即時算，切版本或改設定就會更新）：</p><ul>
 <li>免費每月 4,330 鑽：日常（50×30） 1,500＋週常（150×4） 600＋家園週常（50×4） 200＋簽到 190＋分享（10×4） 40＋免費禮包（30×4） 120＋錦標賽（840×2） 1,680。日活、週活、錦標賽都包在這裡，按天數比例累積（月收入 ÷ 30 × 天數）。</li>
 <li>免五 ${free.length} 筆、累計 ${free.length*2000} 鑽：${free.map(e=>esc(forecastDisplay(e))+"（"+(e[0].includes("寂夜花述")?"約 2027-01-01 領":e[3])+"）").join("、")}，每筆送 2,000 鑽、不用抽，在領取日一次計入。</li>
 <li>月卡（鎏金卡）：${st.monthly?`有開，每日多領 100 鑽，剩餘 ${st.monthlyDays} 天；收入照開池日累計（只算剩餘天數內領得到的），到期後逐月續買列入氪金建議、續買鑽石照每池結束前領得到的天數算。在消費紀錄記月卡會自動 +30 天。`:"未開，氪金建議會從起始日先開鎏金卡（每日多領 100 鑽，續買鑽石照每池結束前領得到的天數算）。"}</li>
 <li>年卡三檔（2027-01-01 起計、50 週，可分開勾選）：一檔鑽輝華禮立得 680 鑽、每週 120 紅鑽；二檔啟願華禮立得 680 鑽、每週 1 張許願券；三檔相伴華禮立得 680 鑽＋1 心、每週 1 個相伴寶箱（寶箱不計鑽）。三檔全買另有每週隨機禮袋，50 週約 3,350 鑽、平均每週約 67 鑽，只在三檔全開時計，照週數累計到各池開池日、不一次全給。年卡收入照剩餘天數算，二檔每週 1 券以 150 鑽等值計入鑽石收入；立得 680 鑽只有起始日早於 2027-01-01（開通在未來）才加，起始日已在開通日之後視為已領、已含在目前鑽石，不重複加。</li>
</ul>
 <p>預計抽數可選疊幾階、以平均期望抽數算（2026-12-15 依抽卡機率全表，玩家整理、非官方）：混池指定限定平均 82.67 抽／張（首金指定 25%、非定向後下金必目標、最遲 140 抽），單人月卡／生日卡平均 70.86 抽／張（首金限定 50%、最遲 140 抽），疊幾階就乘幾張。日卡雙卡含 150 抽自選盒，表上中位數雙 0／1／2／3 階為 138／211／354／495 抽、最遲 150／420／700／980 抽；平均依同一套機率推算，約 125／217／354／496 抽。</p>
 <p>服裝／髮型門檻只有混池有：混池勾「要拿服裝」（累計 75 抽）；卡池推測有說會有頭髮的混池才另外勾「要拿髮型」（累計 85 抽），推測沒說頭髮就不以髮型門檻計。單人月卡／生日卡／日卡都沒有抽多少送服裝，不另外問、照平均抽數計。平均抽數小於要拿的門檻時，以較多者（門檻）計。預計抽數也能手動改，手動值優先；改疊階或服裝／髮型會回到平均估算。</p>
 <p>禮包檔位：預測設定可依類型選通常買禮包買到第幾檔（限定／復刻 × 混池／單人月卡・生日卡／日卡，混池再依人數分）。什麼池就只有什麼禮包、不混用：生日卡只有單人月卡／生日卡禮包，不會有混池禮包。要抽池開池時基準禮包累計抽數加進可用抽數，心跳密約／翻頁禮包必買抽數也加進來（跟著要抽混池輪流：週年慶混池翻頁起點，之後心跳、翻頁交替，不管鑽石夠不夠都買、都算）。預計抽數先扣送抽、再扣禮包抽數、再扣原有許願券、最後才扣鑽；送抽與禮包抽數只算在該池，沒用完不帶到下一池、不溢出抵後面的池，省下的鑽才帶得走。基準禮包金額計入氪金建議合計。檔位照禮包表（@络绎不绝的洛弈）：每檔有最多可買個數，表上的 all抽數／累計抽數是該檔全部買滿的總抽數、不是買 1 個的抽數（例如最多買 3 個、每個 2 抽，買滿共 6 抽，總價是單個價格×3）；金額改用台幣約數：以 6r = NT$30 為基準（1r 約 NT$5）換算，取整數且只往上取、不能比換算少，實際以台服商店價格為準。預設全部不買。禮包表尚無五人混池復刻，五人復刻照四人混池復刻表估算。各檔抽數已含禮包送鑽石換算的等值抽數（含小數如 1.2 抽），照表單個抽數×買的個數算，不要用券數重算。禮包範圍可選「只買有我推的卡池」：開啟後池內沒有自推的要抽池不買禮包（混池看池內名單，奔湧至昨夜盡頭是四人池、沒有夏以晝；其餘混池五人全員）。</p>
 <p>試算方式：從起始日到每個排期開始日，按天數比例累積每月保底鑽石收入（月收入 ÷ 30 × 天數，跨 2027-01-01 分段計算年卡）；開始時預估鑽石 ＝ 目前鑽石 ＋ 累積收入 － 前面所有要抽池扣掉的鑽（預計抽數先扣送抽、再扣禮包抽數、再扣許願券、不足的部分才 × 150 扣鑽），可抽數 ＝ 預估鑽石 ÷ 150（取整）＋ 當時剩餘許願券 ＋ 該池送抽、基準禮包、心跳／翻頁必買與划算檔抽數（要抽池才計入；補差額加買只列在氪金建議清單，鎏金續買鑽石照每池結束前領得到的天數計入預估鑽石）。實際抽完一池後，請更新目前鑽石、許願券與起始日，試算會從新的數字往下扣。</p>
 <p>預測設定預設全部空白，不會預填任何人的鑽石、許願券或日期；亮紅點的欄位一定要填（目前鑽石、深空許願券、起始日），有開月卡／年卡時剩餘天數也要填，填好紅點就會消失。</p>
 <p>社區風聲是玩家推測、非官方；已標註到對應排期。怕有人不想被暴雷，每池預設只顯示「查看卡池社區風聲」，點開才看「網傳為××××（預測日期月/日~月/日）」；日期照預測日（只寫月份的寫該月起訖），與排期日期不同時以風聲日期為準、不改排期。</p>
 <details class="rumor"><summary>查看卡池社區風聲（沒有對應排期的）</summary><ul><li>網傳 1/21 秦徹單人池（改裝吉普車）——與現有排期日期不同，未套到其他池子</li><li>網傳 8 月混池（節氣，有新髮型）——現有排期 8 月沒有混池，未套到其他池子</li></ul></details>`}

function worstPulls(r){return r.worst}
// 氪金建議（長期最划算）：不是鑽石不夠才補，而是每池先下划算的禮包把鑽留下來。
// 1) 必買：心跳密約／翻頁禮包跟著要抽混池輪流，每池都買（mandatoryMap）。
// 2) 基準禮包：預測設定選的檔位，每池都買，抽數與金額都計入合計。
// 3) 划算檔先買：基準以上、每抽 ≤ 約 NT$25 的便宜檔（約 30r 檔以下），每池都買，不管當下鑽石夠不夠。
// 4) 補差額加買：逐池看累計差額（後面的收入不能補前面的池），照每抽台幣成本由低到高，
//    從該池以前（含該池）還沒買的檔位挑最便宜的補；貴檔（例如約 NT$940 檔 47 元/抽）只有差額補不起來才會被挑到。
// 禮包抽數限該池：每池加買上限＝該池預計抽數扣送抽、基準、心跳/翻頁後剩下的抽數，買的抽數只抵該池、
// 不溢出帶去抵後面的池；省下的鑽石才會留到後面。禮包表抽數已含送鑽換算，券與鑽的拆分表上沒分，
// 一律照「券限該池、鑽可留」的保守口徑：加買不超買溢出，剩鑽照實際扣鑽算。
// 鎏金卡：有開月卡就到期後逐月續買、沒開就從起始日先開（約 NT$150/30 天、每日 100 鑽，
// 多張是延長天數不是每日更多），續買鑽石照每池結束前領得到的天數算，必列必算。
// 與小程式同一模型（2027-01-02 對齊）：差額照逐池累計剩餘（鑽/150＋剩券）取整向上，
// 貴檔逐個挑、照每抽成本全域排序，同一池的檔位要依序買（便宜檔先買才能買下一檔），
// 每池貴檔上限照該池還需要的抽數逐檔封頂、不溢出；最後一池剩餘不多時，
// 一次補滿的選項比逐個買便宜才改挑一次補滿的。
// 密約：只推夏以晝／沈星回約 NT$340 檔（12 抽），照開賣時間列（下一次開賣就買），不等差額觸發；
// 約 NT$490 檔同 12 抽、可拿 2 人四星卡＋飾品異色，只註明不預設推薦。
const CHEAP_RATE=25; // 每抽 ≤ 約 NT$25 算划算檔，每池先買
function advicePlan(rows,mode){
 const start=state.settings.start||"";
 const wants=rows.filter(r=>planFor(r.e).want&&r.e[2]!=="免五"&&!r.already&&r.e[4]>=today()&&(!start||r.e[3]>start));
 const st=state.settings;
 const secret=st.secret?null:{pulls:12,price:340};
 const pools=wants.map(r=>{
  const need=mode==="worst"?r.worst:r.planned;
  return{r,need,type:packType(r.e),basePulls:r.pack,basePrice:r.packPrice,mand:r.mand,
   mandPulls:r.mand?r.mand.pulls:0,mandPrice:r.mand?r.mand.price:0,
   cheapPulls:r.cheapPulls,cheapPrice:r.cheapPrice,cheapItems:r.cheapItems,
   extraPulls:0,extraPrice:0,extraItems:[],monthlyCount:0,monthlyPrice:0,monthlyDia:0,deficitLeft:0}});
 // 逐池累計差額（後面的收入不能補前面的池）：先扣送抽、再扣課的抽數
 // （基準＋心跳／翻頁＋划算檔）、再扣券、最後扣鑽；剩餘換算抽數（鑽/150＋剩券），
 // 差額取整向上。券含原有券、已開密約照天數累計的券、未開密約預計買的 12 券；
 // 年卡二檔每週 1 券已以 150 鑽等值計入收入（見 income），不另列券。
 const shortfalls=[];{let spentDia=0,ticketsSpent=0;
  for(const p of pools){const grossDia=p.r.inc.dia+renewalDiaBy(p.r.e[4]);
   const giftUsed=Math.min(p.need,p.r.gift);
   const packUsed=Math.min(p.need-giftUsed,p.basePulls+p.mandPulls+p.cheapPulls);
   const tixBefore=Math.max(0,p.r.inc.tix-ticketsSpent);
   const tixUsed=Math.min(p.need-giftUsed-packUsed,tixBefore);
   const diaCost=(p.need-giftUsed-packUsed-tixUsed)*150;
   spentDia+=diaCost;ticketsSpent+=tixUsed;
   const surplus=(grossDia-spentDia)/150+(tixBefore-tixUsed);
   shortfalls.push(Math.max(0,Math.ceil(-surplus)))}}
 // 貴檔選項：基準之上逐個列（划算檔已每池必買、不再列；沒設定基準檔時划算檔也列入候選），
 // 每池上限照還需要的抽數逐檔封頂，同一池依序買（前一個買了才能買下一個），限該池不溢出。
 const options=[];
 pools.forEach((p,idx)=>{if(p.r.noFav)return;const tiers=PACKS[p.type];
  let capLeft=Math.max(0,p.need-p.r.gift-p.basePulls-p.mandPulls-p.cheapPulls),prevId=null;
  for(let i=p.r.packTier;i<tiers.length&&capLeft>0;i++){const[unitPrice,maxCount,each]=tiers[i],rate=unitPrice/each;
   if(p.r.packTier>0&&rate<=CHEAP_RATE)continue;
   for(let n=1;n<=maxCount&&capLeft>0;n++){
    if(each>capLeft+1e-9)break;
    const id=`pack-${idx}-${i}-${n}`;
    options.push({id,poolIdx:idx,requires:prevId,rate,price:unitPrice,pulls:each,
     label:`${p.type}禮包・約 NT$${unitPrice.toLocaleString()} 檔（每個 ${fmtPulls(each)} 抽${p.type==="復刻混池（五人）"?"，五人復刻照四人復刻估算":""}）`});
    prevId=id;capLeft-=each}}});
 // 照每抽台幣成本由低到高挑補差額：先看最早還差的池，從該池以前（含該池）挑最便宜的，
 // 所以前面池子的便宜檔會先被買來省鑽（例如復刻二檔每抽約 NT$25 比新混池貴檔便宜，
 // 就先在復刻池下）；貴檔（約 NT$940 檔、每抽約 NT$47）只有便宜檔買完還補不起來才挑到。
 const selected=new Set(),covered=pools.map(()=>0);
 const select=o=>{selected.add(o.id);for(let j=o.poolIdx;j<pools.length;j++)covered[j]+=o.pulls};
 for(;;){const idx=shortfalls.findIndex((sf,i)=>covered[i]<sf);if(idx<0)break;
  const candidates=options.filter(o=>!selected.has(o.id)&&o.poolIdx<=idx&&(!o.requires||selected.has(o.requires)))
   .sort((a,b)=>a.rate-b.rate||a.price-b.price);
  if(!candidates.length)break;
  let pick=candidates[0];
  // 最後一池的差額是長期總差額：剩餘不多時，一次補滿的選項比逐個買便宜才改挑它。
  if(idx===shortfalls.length-1){const remaining=shortfalls[idx]-covered[idx];
   const finishing=candidates.filter(o=>o.pulls>=remaining).sort((a,b)=>a.price-b.price)[0];
   if(finishing){const sim=new Set(selected);let simCovered=covered[idx],greedyCost=0;
    while(simCovered<shortfalls[idx]){const next=options
      .filter(o=>!sim.has(o.id)&&o.poolIdx<=idx&&(!o.requires||sim.has(o.requires)))
      .sort((a,b)=>a.rate-b.rate||a.price-b.price)[0];
     if(!next)break;sim.add(next.id);simCovered+=next.pulls;greedyCost+=next.price}
    if(finishing.price<greedyCost)pick=finishing}}
  select(pick)}
 pools.forEach((p,idx)=>{p.deficitLeft=Math.max(0,shortfalls[idx]-covered[idx]);
  for(const o of options)if(o.poolIdx===idx&&selected.has(o.id)){
   p.extraPulls=Math.round((p.extraPulls+o.pulls)*10)/10;p.extraPrice+=o.price;
   const ex=p.extraItems.find(x=>x.label===o.label);
   if(ex){ex.count++;ex.price+=o.price;ex.pulls+=o.pulls}
   else p.extraItems.push({label:o.label,count:1,price:o.price,pulls:o.pulls,rate:o.rate})}});
 // 鎏金卡續買：到期後逐月續買到最後一個要抽池（沒開就從起始日先開），必列必算；
 // 列到續買開始後第一個開池的要抽池（沒有就列最後一池），金額計入該池。
 const renewFrom=monthlyRenewFrom(),lastEnd=wants.length?wants[wants.length-1].e[4]:today();
 const monthlyTotal=pools.length&&renewFrom<dateMs(lastEnd)?Math.max(1,Math.ceil((dateMs(lastEnd)-renewFrom)/(30*dayMs))):0;
 for(let i=0;i<monthlyTotal;i++){const a=renewFrom+i*30*dayMs,b=a+30*dayMs;
  const p=pools.find(x=>dateMs(x.r.e[3])>a)||pools[pools.length-1];
  if(p){p.monthlyCount++;p.monthlyPrice+=150;
   p.monthlyDia+=Math.max(0,(Math.min(b,dateMs(p.r.e[4]))-a)/dayMs)*100}}
 // 逐池結算：送抽→禮包（基準＋心跳/翻頁＋划算檔＋加買）→券→鑽
 let diaSpent=0,tixUsedTotal=0,totalPrice=secret?secret.price:0;
 const perPool={},lines=[];
 for(const p of pools){
  const paidPulls=p.basePulls+p.mandPulls+p.cheapPulls+p.extraPulls;
  const price=p.basePrice+p.mandPrice+p.cheapPrice+p.extraPrice+p.monthlyPrice;
  const rem=Math.max(0,p.need-p.r.gift-paidPulls);
  const tixAvail=Math.max(0,p.r.inc.tix-tixUsedTotal);
  const tixUse=Math.min(tixAvail,rem);tixUsedTotal+=tixUse;
  const diaBefore=Math.round(p.r.inc.dia-diaSpent+renewalDiaBy(p.r.e[4]));
  const diaDeduct=Math.max(0,rem-tixUse)*150;diaSpent+=diaDeduct;
  const diaAfter=Math.round(p.r.inc.dia-diaSpent+renewalDiaBy(p.r.e[4]));
  const padOut=mode==="worst"?p.r.worstPadOut:p.r.padOut;
  totalPrice+=price;
  const line={pool:forecastDisplay(p.r.e),date:p.r.e[3],need:p.need,gift:p.r.gift,
   basePulls:p.basePulls,basePrice:p.basePrice,mand:p.mand,mandPulls:p.mandPulls,mandPrice:p.mandPrice,
   cheapPulls:p.cheapPulls,cheapPrice:p.cheapPrice,cheapItems:p.cheapItems,
   extraPulls:p.extraPulls,extraPrice:p.extraPrice,extraItems:p.extraItems,
   monthlyCount:p.monthlyCount,monthlyPrice:p.monthlyPrice,monthlyDia:Math.round(p.monthlyDia),
   paidPulls,tixUse,diaBefore,diaDeduct,diaAfter,padOut,price,deficitLeft:p.deficitLeft,
   items:[...p.cheapItems,...p.extraItems],pulls:paidPulls};
  perPool[p.r.e[0]]=line;lines.push(line)}
 const sum=k=>pools.reduce((s,p)=>s+p[k],0);
 return{wants,perPool,lines,monthlyTotal,totalPrice,secret,shortfall:Math.max(0,...shortfalls),
  baseTotal:sum("basePrice"),mandTotal:sum("mandPrice"),cheapTotal:sum("cheapPrice"),
  extraTotal:sum("extraPrice"),monthlyPriceTotal:monthlyTotal*150,
  coverageEnd:st.monthly?new Date(dateMs(st.start||today())+(Number(st.monthlyDays)||0)*dayMs):null};
}
function adviceLineText(l){
 const seg=[];
 seg.push(`基準禮包 ${fmtPulls(l.basePulls)} 抽・約 NT$${l.basePrice.toLocaleString()}${l.basePulls?`（每抽約 NT$${fmtPulls(Math.round(l.basePrice/l.basePulls*10)/10)}）`:""}`);
 if(l.mand)seg.push(esc(l.mand.detail));
 if(l.cheapItems.length)seg.push(`划算檔先買 ${fmtPulls(l.cheapPulls)} 抽・約 NT$${l.cheapPrice.toLocaleString()}（${l.cheapItems.map(x=>`${esc(x.label)} ×${x.count}（每抽約 NT$${fmtPulls(Math.round(x.rate*10)/10)}）`).join("、")}）`);
 if(l.extraItems.length)seg.push(`補差額加買 ${fmtPulls(l.extraPulls)} 抽・約 NT$${l.extraPrice.toLocaleString()}（${l.extraItems.map(x=>`${esc(x.label)} ×${x.count}（每抽約 NT$${fmtPulls(Math.round(x.rate*10)/10)}）`).join("、")}）`);
 if(l.monthlyCount)seg.push(`鎏金卡續買 ×${l.monthlyCount}・約 NT$${l.monthlyPrice.toLocaleString()}（每日 100 鑽，到該池結束前共領約 ${l.monthlyDia.toLocaleString()} 鑽）`);
 return `<b>${esc(l.pool)}</b> <span class="small">${l.date}</span><br>`+
  `預計總抽 ${l.need} 抽；送抽 ${l.gift} 抽；課的抽數 ${fmtPulls(l.paidPulls)} 抽（${seg.join("；")}）；`+
  `券用 ${l.tixUse} 張；到時鑽約 ${l.diaBefore.toLocaleString()} 鑽，鑽石扣 ${l.diaDeduct.toLocaleString()} 鑽，池後剩鑽約 ${l.diaAfter.toLocaleString()} 鑽；`+
  `墊出約 ${Math.round(l.padOut)} 抽（小保）；該池合計約 NT$${l.price.toLocaleString()}`+
  (l.deficitLeft>0.05?`；<b>禮包買滿仍差約 ${fmtPulls(Math.ceil(l.deficitLeft))} 抽</b>，要再直充或跳池`:"");
}
function adviceListHtml(plan,emptyText){
 if(!plan.lines.length)return `<p><b>${emptyText}</b></p>`;
 const secretLine=plan.secret?`<li><b>密約（夏以晝／沈星回）・約 NT$340 檔</b>：12 抽（每抽約 NT$28.3），下一次夏以晝／沈星回密約開賣時就買（照開賣時間列、不等差額才買，開賣日以官方為準；12 券先計入可用券，實際開賣較晚就改用到後面的池）。約 NT$490 檔同為 12 抽，可拿 2 人四星卡＋飾品異色，只註明、不預設推薦。</li>`:"";
 return `<ul>${secretLine}${plan.lines.map(l=>`<li>${adviceLineText(l)}</li>`).join("")}</ul>
 <p><b>合計約 NT$${plan.totalPrice.toLocaleString()}</b>（基準禮包約 NT$${plan.baseTotal.toLocaleString()}＋心跳密約／翻頁禮包約 NT$${plan.mandTotal.toLocaleString()}＋划算檔先買約 NT$${plan.cheapTotal.toLocaleString()}＋補差額加買約 NT$${plan.extraTotal.toLocaleString()}${plan.monthlyTotal?`＋鎏金卡 ×${plan.monthlyTotal} 約 NT$${plan.monthlyPriceTotal.toLocaleString()}`:""}${plan.secret?"＋密約約 NT$340":""}）</p>`;
}
function adviceHtml(rows){const wants=rows.filter(r=>planFor(r.e).want&&r.e[2]!=="免五"&&!r.already&&r.e[4]>=today());const avgPlan=advicePlan(rows,"avg"),worstPlan=advicePlan(rows,"worst");
 const need=wants.reduce((s,r)=>s+r.planned,0);const needDiaPulls=wants.reduce((s,r)=>s+Math.max(0,r.planned-r.gift),0);
 return `<section class="card"><div class="flex"><b>氪金建議（照需要的鑽石長期算） <span class="heart">♡</span></b>
 ${dots("氪金建議試算方式",`<p>以需要的鑽石為主、長期一起算：把所有未結束的要抽池依順序排好，每池平均需要＝預計抽數（疊階平均期望四捨五入，衣服／髮型門檻只在四捨五入後平均低於門檻時才墊到門檻，手動改的抽數以手動為準），最非需要＝保底上限與門檻／手動值取較多者（混池／單人每張 140 抽×張數；日卡雙 0／1／2／3 階 150／420／700／980 抽）。平均與最非各照保底繼承接鏈：帶入目前墊抽與大保／小保，抽完剩墊（預計−期望的小數、夾 0~69）帶到同鏈下一池；起始日在池期內的已抽池不重複扣、也不列入建議。</p><p>長期最划算的買法：不是鑽石不夠才補，而是每池先下划算的禮包、把鑽石留下來。每池都買的有三種——基準禮包（預測設定選的「通常買到第幾檔」，抽數和金額都計入合計）、心跳密約／翻頁禮包（跟著要抽混池輪流，必買）、划算檔（基準以上每抽 ≤ 約 NT$25 的便宜檔，約 30r 檔以下）。這三種不管當下鑽石夠不夠都先買，因為每抽比後面貴檔便宜、先買能省下鑽留給後面的池。扣抽順序：送抽→禮包→券→鑽。禮包抽數限該池：加買上限是該池預計抽數扣掉送抽與必買／基準後剩下的抽數，不超買、不溢出帶去抵後面的池，省下的鑽才帶得走；禮包表抽數已含送鑽換算、券與鑽沒分開標，一律照「券限該池、鑽可留」保守算。</p><p>補差額加買照每抽台幣成本由低到高挑：逐池看累計差額（後面的收入不能補前面的池），從該池以前（含該池）還沒買的檔位挑最便宜的補，所以前面池子的便宜檔會先被買來省鑽；跨池也照每抽成本比：例如復刻二檔（約 NT$150／6 抽、每抽約 NT$25）比新混池要買的貴檔便宜，就先在復刻池下復刻二檔、在復刻池抽掉，把鑽留給新混池，不在新混池買貴檔。每檔都標每抽約 NT$多少，可以直接對照。貴檔（例如約 NT$940 檔、每抽約 NT$47）只有全域便宜檔都買完、差額還補不起來才會被挑到。什麼池就只有什麼禮包、不混用，只買有我推時無自推池不買禮包。</p><p>月卡（鎏金卡）最划算：每日多領 100 鑽、30 天共 3,000 鑽。有開月卡就到期後逐月續買到最後一個要抽池，續買列在續買開始後第一個開池的要抽池、金額計入合計；沒開月卡就從起始日先開。買多張是延長天數、不是每日領更多，續買鑽石照每池結束前領得到的天數算，結束後才領到的留到後面的池；消費紀錄記到月卡會自動 +30 天，年卡一檔／二檔／三檔可分開開、次之（只有年初週年慶能開，週年慶結束後不再推薦；已勾選的檔位收入照剩餘天數算、價格列在「未來要買的月卡／年卡」，未勾選的檔位需要補差額時逐檔建議；三檔相伴寶箱非抽卡資源、不計抽數；三檔全買的每週隨機禮袋約 67 鑽/週、50 週約 3,350 鑽，已照週數算進收入）。禮包逐池逐檔列出買幾個：每檔最多可買個數與每個抽數照禮包表（不超過上限），價格是單個價格×個數；表上的 all抽數／累計抽數是買滿的總抽數，不是買 1 個的抽數。周卡平常不買、單抽價也偏貴，不列入；直充放最後，真的缺鑽再考慮。</p><p>最非是上限，不是建議先課滿。每池先買便宜檔，抽到想要的就停，真的吃保底／歪了再照清單逐檔往上補：鑽石留著能帶到下一池，禮包抽數限該池、先買貴檔抽太歐會浪費。這樣長期利益最大。</p><p>單抽價與禮包檔位照禮包表（@络绎不绝的洛弈），金額全部用新台幣約數，實際以台服商店價格為準；遞進翻頁禮包跟心跳密約跟著混池輪流：週年慶混池是翻頁，下一個要抽混池是心跳密約，再下一個翻頁，依序交替；輪到翻頁的要抽混池列翻頁禮包（曇花一現約 NT$5／1 抽起，各最多 1 個）、輪到心跳的列心跳密約（約 NT$150：10 抽＋女主混池衣服自選×1＋一些資源，最多 1 個，必買），兩種都算進可買抽數，非混池沒有翻頁／心跳。密約只推夏以晝／沈星回的約 NT$340 檔（12 抽），照開賣時間列：下一次夏以晝／沈星回密約開賣時就買，不等差額觸發，開賣日以官方為準；約 NT$490 檔同為 12 抽，差別是可拿 2 個人的四星卡（約 NT$340 檔只能拿 1 人）、多一兩個飾品異色，其餘資源一樣，只註明、不預設推薦。各檔抽數已含禮包送鑽石換算的等值抽數（含小數），照表單個抽數×個數算。五人混池復刻禮包表尚無、照四人混池復刻表估算。排期是玩家預測、收入只算保底，實際開池日期與贈送不同時數字會變，更新目前鑽石／券／起始日後會重算。</p>`)}</div>
 ${wants.length?`<p>要抽 ${wants.length} 池平均共需要 ${need} 抽（送抽先扣後約 ${(needDiaPulls*150).toLocaleString()} 鑽等值）。</p>
 <h4>建議購買清單（平均）</h4>${adviceListHtml(avgPlan,"平均不用額外買，照目前鑽石／券／送抽／基準禮包就夠。")}
 <h4>建議購買清單（最非最多・上限）</h4>${adviceListHtml(worstPlan,"最非也夠，不用額外買。")}
 <p class="muted">最非是上限、不要先課滿：先照平均清單買，真的吃保底／歪了再逐檔往上補。</p>
 <p class="muted">每池的預計總抽、送抽、課的抽數（基準＋心跳／翻頁＋划算檔＋補差額加買分開列）、券用幾張、鑽石扣多少、池後剩鑽與墊出，都列在上面清單的每一池裡。</p>
 <h4>未來要買的月卡／年卡</h4><p class="muted">${state.settings.monthly?`續買月卡（鎏金卡）：剩餘 ${state.settings.monthlyDays} 天，到期後每月買一張（每日多領 100 鑽），約 NT$150/月。`:"開月卡（鎏金卡）：還沒開月卡，每月買一張（每日多領 100 鑽），約 NT$150/月。"}${avgPlan.monthlyTotal?`照平均清單共建議購買鎏金卡 ×${avgPlan.monthlyTotal}。`:""}${worstPlan.monthlyTotal>avgPlan.monthlyTotal?`最非最多共鎏金卡 ×${worstPlan.monthlyTotal}。`:""}</p>`
 :`<p class="muted">先在下方排期標記要抽的池，這裡會直接列建議哪一池買哪個禮包、鎏金卡買幾張。</p>`}</section>`}
function settingsHtml(){const st=state.settings;const missing=settingsMissing(st);
 return `<section class="card"><details ${missing.length?"open":""}><summary class="flex">預測設定${missing.length?reqDot("dotSettings",true):""} <span class="right muted">${isEmptyVal(st.diamonds)?"鑽石未填":(+st.diamonds).toLocaleString()+" 鑽"}・${isEmptyVal(st.tickets)?"許願券未填":st.tickets+" 券"}・${st.start||"起始日未填"} ▸</span></summary>
 ${missing.length?`<p class="red"><span class="req-dot" title="必填"></span> 還沒填：${missing.join("、")}。亮紅點的地方一定要填，填好才能照你的鑽石試算。</p>`:""}
 <div class="grid2" style="margin-top:12px"><label>目前鑽石 ${reqDot("dotDia",isEmptyVal(st.diamonds))} <input id="sDia" type="number" min="0" placeholder="請填目前鑽石" value="${st.diamonds}" oninput="toggleReq('sDia','dotDia')"></label>
 <label>深空許願券（張）${reqDot("dotTix",isEmptyVal(st.tickets))}<input id="sTix" type="number" min="0" placeholder="請填許願券張數" value="${st.tickets}" oninput="toggleReq('sTix','dotTix')"><span class="small">1 券 = 1 抽，抽卡先扣券、再扣鑽</span></label>
 <label>起始日 ${reqDot("dotStart",!st.start)} <input id="sStart" type="date" value="${st.start}" oninput="toggleReq('sStart','dotStart')"><span class="small">上面鑽石／許願券是哪一天的數字，就填那天</span></label></div>
 <label><input id="sMonthly" type="checkbox" ${st.monthly?"checked":""} onchange="toggleMonthlyReq()"> 有開月卡（鎏金卡，每日多領 100 鑽）</label>
 <label style="margin-left:24px">剩餘 ${reqDot("dotMonthlyDays",st.monthly&&isEmptyVal(st.monthlyDays))} <input id="sMonthlyDays" type="number" min="0" placeholder="請填剩餘天數" value="${st.monthlyDays}" style="width:110px;display:inline" oninput="toggleMonthlyReq()"> 天<br><span class="small">收入照開池日累計；到期後逐月續買列入氪金建議，在消費紀錄記月卡會自動 +30 天</span></label>
 <fieldset style="border:0"><legend>年卡（2027-01-01 起計；只有年初週年慶能開，三檔可分開勾選）</legend>
 ${["年卡一檔・鑽輝華禮（680 紫鑽）：立得 680 鑽，每週 120 紅鑽（50 週）","年卡二檔・啟願華禮（NT$320）：立得 680 鑽，每週 1 張許願券（50 週）","年卡三檔・相伴華禮（NT$320）：立得 680 鑽＋1 心，每週 1 個相伴寶箱（不計鑽）（50 週）"].map((l,i)=>`<label><input id="sAnnual${i}" type="checkbox" ${st.annual[i]?"checked":""} onchange="toggleAnnualReq()"> ${l}</label>`).join("")}
 <label style="margin-left:24px">剩餘 ${reqDot("dotAnnualDays",(st.annual||[]).some(Boolean)&&isEmptyVal(st.annualDays))} <input id="sAnnualDays" type="number" min="0" placeholder="請填剩餘天數" value="${st.annualDays}" style="width:110px;display:inline" oninput="toggleAnnualReq()"> 天</label></fieldset>
 <h4>通常買禮包買到第幾檔 ${dots("禮包檔位說明",`<p>什麼池就只有什麼禮包、不混用：混池用混池禮包（依人數分，復刻用復刻表）、單人月卡與生日卡用單人月卡禮包（復刻用復刻表）、日卡用日卡禮包（復刻用日卡復刻表）。例如生日卡只有單人月卡／生日卡禮包，不會有混池禮包。</p><p>檔位與累計抽數照禮包表（@络绎不绝的洛弈），金額全部用新台幣約數顯示（約 NT$15／30／150／300／340／440／640／940／1,840），實際以台服商店價格為準；「買到第幾檔」的累計抽數是買齊該檔以下所有禮包（每檔都買滿最多個數）的總抽數，總價也是每檔單個價格×個數再加總；表上的 all抽數是該檔買滿的總抽數，不是買 1 個就拿到。預設全部不買。</p><p>選了之後，該類型的要抽池開池時，基準禮包累計抽數會加進可用抽數，金額計入氪金建議合計；心跳密約／翻頁禮包必買、划算檔（每抽 ≤ 約 NT$25）每池先買，也都逐池列出。預計抽數先扣送抽、再扣禮包抽數、再扣原有許願券、最後才扣鑽。送抽與禮包抽數只算在該池，沒用完不帶到下一池；沒標記要抽的池不買禮包。</p><p>禮包範圍選「只買有我推的卡池」時，池內沒有自推的要抽池不買禮包：單人月卡／生日卡／日卡看該角色是不是自推；混池看池內名單——限定混池與五人復刻混池是五人全員（一定有自推），奔湧至昨夜盡頭是四人池（沈星回／黎深／祁煜／秦徹，沒有夏以晝）。被跳過的池會標「無自推・不買禮包」。</p><p>目前排期的限定混池都是五人；復刻混池有四人（奔湧至昨夜盡頭）與五人（明日無處可逃／春天對花所做的事／于深空見證的）。禮包表尚無五人混池復刻，五人復刻照四人混池復刻表估算，實際以官方為準。</p>`)}</h4>
 <fieldset style="border:0"><legend>禮包買給哪些池 ${reqDot("dotPackScope",Object.values(st.packs||{}).some(v=>+v>0)&&!st.packScope)}</legend>
 <label><input type="radio" name="packScope" value="all" ${st.packScope==="all"?"checked":""} onchange="document.getElementById('dotPackScope').hidden=true"> 要抽池都買（照下面各類型檔位）</label>
 <label><input type="radio" name="packScope" value="fav" ${st.packScope==="fav"?"checked":""} onchange="document.getElementById('dotPackScope').hidden=true"> 只買有我推的卡池（自推：${favorites.join("、")}；沒有自推的要抽池不買禮包）</label></fieldset>
 <div class="grid2">${Object.entries(PACKS).map(([k,tiers])=>`<label>${k} <select id="pack-${k}"><option value="0">不買</option>${tiers.map(([price,count,each],i)=>`<option value="${i+1}" ${st.packs[k]===i+1?"selected":""}>買到約 NT$${price.toLocaleString()} 檔（該檔最多 ${count} 個、每個 ${fmtPulls(each)} 抽；買滿累計 ${fmtPulls(packCum(tiers,i+1))} 抽、共約 NT$${packCumPrice(tiers,i+1).toLocaleString()}）</option>`).join("")}</select></label>`).join("")}</div>
 <p><b>每月保底收入：2026 年 12 月 ${(4330+(st.monthly?3000:0)).toLocaleString()} 鑽/月、2027-01 起 ${(4330+(st.monthly?3000:0)+(st.annual[0]?520:0)+(st.annual[1]?600:0)+((st.annual[0]&&st.annual[1]&&st.annual[2])?290:0)).toLocaleString()} 鑽/月</b>
 ${dots("每月保底收入明細",`<p>免費 4,330 鑽${st.monthly?` ＋ 月卡 3,000（剩 ${st.monthlyDays} 天，到期後不再給鑽，未來續買列入氪金建議）`:""} ＝ 2026 年 12 月 ${(4330+(st.monthly?3000:0)).toLocaleString()} 鑽/月。每抽 150 鑽。</p><p>免費收入明細（每月 4,330 鑽）：</p><ul><li>日常（50×30）：1,500 鑽</li><li>週常（150×4）：600 鑽</li><li>家園週常（50×4）：200 鑽</li><li>簽到：190 鑽</li><li>分享（10×4）：40 鑽</li><li>免費禮包（30×4）：120 鑽</li><li>錦標賽（840×2）：1,680 鑽</li></ul><p>只算保底可重複獲取的收入，不含活動贈送與首通。</p>`)}</p>
 <button class="primary" onclick="saveSettings()">儲存設定</button> ${missing.length?'<span class="muted">亮紅點的欄位填好再儲存。</span>':'<span class="muted">設定已儲存，重新整理也會保留。</span>'}<p id="sMsg" class="red"></p>
 </details></section>`}
window.saveSettings=async()=>{const st=state.settings;
 st.diamonds=$("sDia").value===""?"":+$("sDia").value;st.tickets=$("sTix").value===""?"":+$("sTix").value;st.start=$("sStart").value;
 st.monthly=$("sMonthly").checked;st.monthlyDays=$("sMonthlyDays").value===""?"":+$("sMonthlyDays").value;st.annual=[0,1,2].map(i=>$("sAnnual"+i).checked);
 st.annualDays=$("sAnnualDays").value===""?"":+$("sAnnualDays").value;st.secret=false;
 st.packScope=document.querySelector("input[name=packScope]:checked")?.value||"";
 Object.keys(PACKS).forEach(k=>st.packs[k]=+$("pack-"+k).value||0);
 const missing=settingsMissing(st);
 if(missing.length){render();const msg=$("sMsg");if(msg)msg.textContent="還沒填："+missing.join("、")+"。亮紅點的地方一定要填。";
  const first=missing.includes("目前鑽石")?"sDia":missing.includes("深空許願券")?"sTix":missing.includes("起始日")?"sStart":missing.includes("月卡剩餘天數")?"sMonthlyDays":missing.includes("年卡剩餘天數")?"sAnnualDays":null;
  if(first&&$(first))$(first).focus();return}
 await saveState();render()};

let _adviceCache=null;
function adviceCardHtml(r){
 if(!_adviceCache)_adviceCache={avg:advicePlan(forecastRows(),"avg"),worst:advicePlan(forecastRows(),"worst")};
 const a=_adviceCache.avg.perPool[r.e[0]],w=_adviceCache.worst.perPool[r.e[0]];
 const fmt=(x,empty)=>x?adviceLineText(x):empty;
 return `<div style="background:var(--surface-alt);border-radius:16px;padding:8px 12px"><b class="pink">氪金建議</b><p><b>平均：</b>${fmt(a,"不用額外買")}</p><p><b>最非最多：</b>${fmt(w,"不用額外買")}</p></div>`;
}
function forecastCard(r){const e=r.e,p=planFor(e);const isFree=e[2]==="免五";const official=e[6].startsWith("官方");
 const hairTheme=/髮|頭髮|髮型|束髮/.test(e[6]);
 return `<section class="card ${p.want?"wantcard":""}" style="padding:12px 16px;${e[3]<today()?"opacity:.55":""}">
 <div class="flex"><b>${EMOJI[e[1]]||""} ${esc(forecastDisplay(e))}</b>
 ${dots(forecastDisplay(e)+"試算詳情",`${official?`<p>${esc(formatTextCards(e[6]))}。</p>`:""}<p>${official?"官方消息，三個版本同步同一筆：":`版本對照（${consensus(e[0])}）：`}${[1,2,3].map(v=>{const x=window.FORECAST[v].find(y=>y[0]===e[0]);return x?`版本${v} ${x[3].replaceAll("-","/")} 開始`:""}).filter(Boolean).join("、")}。</p><p>${fmtD(e[3])} ~ ${fmtD(e[4])}</p><p>預估 ${Math.round(r.diaAtStart).toLocaleString()} 鑽${r.tixAtStart?` ＋ ${r.tixAtStart} 券`:""}${r.gift?` ＋ 送 ${r.gift} 抽`:""}${r.pack?` ＋ 基準禮包 ${fmtPulls(r.pack)} 抽`:""}${r.mand?` ＋ ${r.mand.kind} ${r.mand.pulls} 抽（必買）`:""}${r.cheapPulls?` ＋ 划算檔 ${fmtPulls(r.cheapPulls)} 抽`:""}，約 ${r.avail} 抽。</p>${p.want?(r.already?`<p>已抽：起始日在池期內，起始鑽石已是抽後數字，不重複扣預計抽數。</p>`:`<p>預計抽 ${r.planned} 抽（帶入墊 ${Math.round(r.padIn)} 抽${r.bigIn?"、大保":"、小保"}，抽完剩墊約 ${Math.round(r.padOut)} 抽帶到下一池），抽完後剩約 ${Math.max(0,Math.round(r.diaAtStart-Math.max(0,r.planned-r.gift-r.pack-(r.mand?r.mand.pulls:0)-r.cheapPulls-r.tixAtStart)*150)).toLocaleString()} 鑽（未計補差額加買，照氪金建議清單為準）。</p>`):""}`)}
 <span class="right font-num pink" style="font-size:24px">約 ${r.avail} 抽</span></div>
 <div class="flex" style="margin-top:4px">${p.want?`<span class="badge b-want">♥ 要抽</span><span class="badge">${(e[0].includes("日卡")&&!e[0].includes("生日卡"))?"雙":""}${p.rank}階${p.manual!=null?"・手動抽數":""}</span>`:""}
 ${giftPulls(e)?`<span class="badge b-gold">送 ${giftPulls(e)} 抽</span>`:""} ${r.pack?`<span class="badge b-gold">基準禮包 +${fmtPulls(r.pack)} 抽</span>`:""} ${r.mand?`<span class="badge b-gold">${r.mand.kind} +${r.mand.pulls} 抽・必買</span>`:""}
 <span class="badge ${e[2]==="限定"?"b-blue":e[2]==="復刻"?"b-pink":"b-gold"}">${e[2]}</span><span class="badge">${e[1]}</span>
 ${e[5]?'<span class="badge">不占排期</span>':""}${favorites.includes(e[1])&&e[1]!=="混池"?'<span class="badge" style="background:var(--blue);color:#fff">自推</span>':""}
 ${r.noFav&&p.want?'<span class="badge">無自推・不買禮包</span>':""}
 ${official?'<span class="badge" style="background:var(--blue);color:#fff">官方</span>':`<span class="badge ${consensus(e[0])==="多方一致"?"b-blue":consensus(e[0])==="日期分歧"?"b-gold":""}">${consensus(e[0])}</span>`}
 ${r.already?'<span class="badge">已抽・不重複扣</span>':e[3]<today()?'<span class="badge">已開始／已過</span>':""}</div>
 ${official?`<p class="blue" style="font-weight:500">${esc(formatTextCards(e[6]))}</p>`:rumorHtml(e)}
 <div class="flex"><span>${fmtD(e[3])} ~ ${fmtD(e[4])}</span><span class="right">
 ${isFree?`<span class="badge b-gold" style="padding:6px 14px;font-size:14px">${e[0].includes("秦徹")?"2,000 鑽約 1/1 領，不用抽":"登入送 2,000 鑽，不用抽"}</span>`
 :`<button class="${p.want?"":"pill"}" style="${p.want?"background:var(--want-border);color:#fff":""}" onclick="togglePlan('${esc(e[0])}')">${p.want?"♥ 要抽":"♡ 標記要抽"}</button>`}</span></div>
 ${p.want&&!isFree?`<div style="margin-top:8px"><span>疊幾階</span> ${[0,1,2,3].map(i=>`<button class="pill ${p.rank===i?'active':''}" onclick="setRank('${esc(e[0])}',${i})">${(e[0].includes("日卡")&&!e[0].includes("生日卡"))?"雙":""}${i}階</button>`).join("")}
 <span>平均約 ${r.avg.toFixed(1)} 抽可得${(e[0].includes("日卡")&&!e[0].includes("生日卡"))?"雙":""}${p.rank}階</span>
 ${e[1]==="混池"?`<div class="flex"><label><input type="checkbox" ${p.outfit?"checked":""} onchange="setPlanFlag('${esc(e[0])}','outfit',this.checked)"> 要拿服裝</label>
 ${hairTheme?`<label><input type="checkbox" ${p.hair?"checked":""} onchange="setPlanFlag('${esc(e[0])}','hair',this.checked)"> 要拿髮型</label>`:""}</div>`:""}
 <p>預計抽 <input type="number" value="${r.planned}" style="width:80px;display:inline;text-align:center" onchange="setManual('${esc(e[0])}',this.value)"> 抽${r.gift?`（送 ${r.gift} 抽先扣）`:""}${p.manual!=null?"（手動設定）":e[1]==="混池"&&r.planned>r.avg?`（以${p.hair?"髮型":"衣服"}門檻計）`:"（以平均計）"}
 ${p.manual!=null?`<button class="pill" onclick="setManual('${esc(e[0])}','')">回到平均估算</button>`:""}</p>
 ${advice?adviceCardHtml(r):""}
 </div>`:""}</section>`}
window.togglePlan=async name=>{const p=planFor([name]);state.plans[name]={...p,want:!p.want};await saveState();render()};
window.setRank=async(name,rank)=>{state.plans[name]={...planFor([name]),rank,manual:null};await saveState();render()};
window.setPlanFlag=async(name,k,v)=>{state.plans[name]={...planFor([name]),[k]:v,manual:null};await saveState();render()};
window.setManual=async(name,v)=>{state.plans[name]={...planFor([name]),manual:v===""?null:+v};await saveState();render()};
function renderStatsPage(){const s=allStats();const[main,sub,luckLine]=luck();
 const chains=[["limited","限定"],["rerun","復刻"]];
 const list=pulls.filter(p=>analysisTab==="全部"||p.chain===(analysisTab==="限定"?"limited":"rerun"));
 const byMonth={};expenses.forEach(e=>{const k=e.exp_date?e.exp_date.slice(0,7):"未記錄";byMonth[k]=(byMonth[k]||0)+e.amount});
 const byUnit=state.units.filter(u=>unitPulls(u).length).map(u=>[unitDisplay(u),unitStats(u),u]);
 const chart=(title,sub,rows,empty)=>`<section class="card"><h3 style="font-size:16px">${title} ${dots(title+"說明",`<p>${sub}</p>`)}</h3>
 ${rows.length?rows.map(([label,val,detail])=>`<div class="row"><span>${esc(label)}</span><b class="font-num blue">${val}</b></div><div class="progress"><i style="width:${Math.min(100,detail)}%"></i></div>`).join(""):`<p class="muted">${empty}</p>`}</section>`;
 $("page").innerHTML=`<div class="flex" style="margin-top:20px"><h2>抽卡分析 <span class="heart">♡</span></h2>
 ${dots("統計範圍說明","<p>依目前紀錄即時計算；抽數不明・不計入統計的備註單位不列入分析與抽卡圖表，也不會用估計數字填抽數。</p>")}</div>
 <section class="card"><div class="flex"><span class="badge" style="background:#d9f2e4;color:#276749">運氣稱號</span>
 <span class="pink" style="font-size:20px;font-weight:900">${main}${sub?"・"+sub:""}，${luckLine}</span>
 ${dots("運氣稱號與平均定義",`<p>總消耗 ${s.total} 抽 · 平均出金 ${s.avg?s.avg.toFixed(1):"—"} · 五星 ${s.count} 張 · 歪 ${s.not} 張</p>${LUCK_DEF}<p>歪依每筆紀錄的想要／不想要判定：新紀錄會依自推自動判定（自推限定卡不是歪、常駐或非自推是歪），想偷吃可以自己改，統計照改完的判定算。</p><p>想要卡平均＝想要卡實際出卡抽數平均（含期初墊抽），看想要卡本身出得多快；每張想要卡花費＝總抽 ÷ 想要卡張數（含歪卡與墊抽），看平均花多少抽才拿到一張想要的。兩個定義不同。</p>`)}</div>
 <div class="grid2" style="margin-top:12px">${chains.map(([ch,name])=>{const ps=pulls.filter(p=>p.chain===ch);const total=state.units.filter(u=>u.chain===ch&&!u.exclude).reduce((a,u)=>a+unitStats(u).total,0);
 const want=ps.filter(p=>p.wanted);return `<div style="background:var(--surface-alt);border-radius:16px;padding:12px;text-align:center"><div class="muted"><b>${name}</b></div>
 <div class="font-num" style="font-size:28px;font-weight:900">${total}<span class="small">抽</span></div>
 <div class="grid2" style="border-top:1px solid var(--border);padding-top:8px"><span>${ps.length}/<span class="pink">${ps.length-want.length}</span><br><span class="small">出卡數/歪</span></span>
 <span>${want.length?(want.reduce((a,p)=>a+cap70(p.pull_count),0)/want.length).toFixed(1):"—"}<br><span class="small">UP平均</span></span></div></div>`}).join("")}</div>
 <div class="flex" style="margin-top:12px">
 <span class="badge" style="background:#d9f2e4;color:#276749">超歐 x${pulls.filter(p=>cap70(p.pull_count)<=20).length}</span>
 <span class="badge" style="background:#ffd6e8;color:#a63a55">超非 x${pulls.filter(p=>cap70(p.pull_count)>=65).length}</span>
 <span class="badge b-gold">一發入魂 x${pulls.filter(p=>cap70(p.pull_count)<=10).length}</span>
 <span class="badge b-pink">十連雙金 x${pulls.filter(isDoubleGold).length}</span>
 ${dots("成就標籤定義","<ul><li>超歐：實際 ≤20 抽出五星</li><li>超非：實際 ≥65 抽才出五星</li><li>一發入魂：實際 ≤10 抽出五星</li><li>十連雙金：依紀錄上的雙金標記計算（新增／編輯五星時可勾選），不以抽數近似判斷。</li></ul>")}</div>
 <div class="flex" style="margin-top:16px;border-bottom:1px solid var(--border)">${["全部","限定","復刻"].map(t=>`<button style="background:none;border-radius:0;${analysisTab===t?"box-shadow:inset 0 -3px 0 var(--accent)":""}" onclick="analysisTab='${t}';render()">${t}<span class="font-num small">${t==="全部"?pulls.length:pulls.filter(p=>p.chain===(t==="限定"?"limited":"rerun")).length}</span></button>`).join("")}
 <span class="right">${dots("長條與墊抽說明",`<p>長條長度依實際出卡抽數（含期初墊抽，依卡池日期接鏈推算），以 70 抽為滿格，每張五星最多 70 抽，超過的舊紀錄以 70 封頂並亮紅點請重新記錄；≤30 綠、31–55 黃、&gt;55 紅。列表由新到舊，依單位日期排序，置頂的「?」條是目前墊抽。</p><p>UP平均＝該鏈想要的卡的實際出卡抽數平均（含期初墊抽，依日期接鏈推算）。</p><p>限定目前墊 ${chainPad("limited")} 抽（${70-chainPad("limited")} 抽內必得）；復刻目前墊 ${chainPad("rerun")} 抽。</p>`)}</span></div>
 ${chains.filter(([ch,name])=>analysisTab==="全部"||analysisTab===name).map(([ch,name])=>`<div class="flex" style="padding:8px 0;border-bottom:1px solid var(--border)">
 <span style="width:40px;height:40px;border-radius:16px;background:var(--blue-soft);color:var(--blue);display:flex;align-items:center;justify-content:center;font-weight:900">?</span>
 <span style="flex:1"><span class="small" style="font-size:14px;color:var(--text)">${name}目前墊抽</span><div class="bar" style="width:${Math.min(100,Math.max(18,chainPad(ch)/70*100))}%;background:repeating-linear-gradient(115deg,#ffffff26 0 10px,transparent 10px 20px),linear-gradient(90deg,#f472a8,#1b9aaa)">${chainPad(ch)} 抽</div></span></div>`).join("")}
 ${list.length?list.map(p=>{const pc=cap70(p.pull_count);const color=pc<=30?"#f472a8":pc<=55?"#1b9aaa":"#d63d78";
 return `<div class="flex" style="padding:8px 0;border-bottom:1px solid var(--border)">
 <span style="width:40px;height:40px;border-radius:16px;background:#ffe3b3;display:flex;align-items:center;justify-content:center">${EMOJI[p.character]||"♡"}</span>
 <span style="flex:1"><span class="small" style="font-size:14px;color:var(--text)">${pullInvalid(p)?invalidDot(pullInvalidText(p)):""}${esc(formatCardByName(p.card_name))}</span>${pullInvalid(p)?` <span class="badge" style="background:#fff;color:var(--danger)">${esc(pullInvalidText(p))}</span> <button style="background:none;text-decoration:underline" onclick="gotoFixPull('${(state.units.find(u=>u.label===p.pool_name)||{}).id||""}','${p.id}')">重新記錄</button>`:""}
 ${dots(formatCardByName(p.card_name)+"詳情",`<p>${esc(unitDisplayByLabel(p.pool_name))}${p.pull_date?" · "+p.pull_date:" · 日期未記錄"}</p><p>實際 ${pc} 抽出卡 · ${p.wanted?"想要的卡":"不是想要的卡（歪）"}${isDoubleGold(p)?" · 雙金":""}</p>${pullInvalid(p)?`<p>${esc(pullInvalidText(p))}。統計先以 70 抽封頂。</p>`:""}`)}
 <div class="bar" style="width:${Math.min(100,Math.max(18,pc/70*100))}%;background:repeating-linear-gradient(115deg,#ffffff26 0 10px,transparent 10px 20px),${color}">${pc} 抽
 ${pc>=65?'<span class="badge" style="background:#fff;color:#a63a55">超非</span>':pc<=20?'<span class="badge" style="background:#fff;color:#276749">超歐</span>':""}${doubleGoldBadge(p)}</div></span>
 <span style="width:36px">${p.wanted?"":'<span style="display:inline-flex;width:32px;height:32px;border:2px solid var(--pink);border-radius:50%;background:var(--pink-soft);color:var(--pink);align-items:center;justify-content:center;font-weight:900;transform:rotate(-12deg)">歪</span>'}</span></div>`}).join("")
 :`<p class="muted">${analysisTab==="復刻"?`復刻還沒有計入統計的五星（目前墊 ${chainPad("rerun")} 抽）。`:"這個鏈別還沒有五星紀錄。"}</p>`}
 </section>
 <h3 style="margin-top:24px">統計圖表</h3>
 ${chart("每月消費趨勢",`依消費日期月份加總（共 NT$${expenses.reduce((s,e)=>s+e.amount,0).toLocaleString()}、${expenses.length} 筆）；區間內沒有消費紀錄的月份以 NT$0 顯示。`,
 Object.entries(byMonth).sort().map(([k,v])=>[k==="未記錄"?"日期未記錄":k.replace("-","/")+"月","NT$"+v.toLocaleString(),Math.max(2,v/Math.max(1,...Object.values(byMonth))*100)]),"還沒有消費紀錄。")}
 ${chart("各單位平均出卡抽數","每單位平均實際出卡抽數（含期初墊抽），由高到低。",
 byUnit.sort((a,b)=>b[1].avg-a[1].avg).map(([n,st])=>[n,(st.avg?st.avg.toFixed(1):"—")+" 抽",st.avg||0]),"還沒有五星紀錄。")}
 ${chart("卡池類型比較","依圖鑑卡池名稱分類：單人池／生日卡／日卡依名稱判斷，其餘命名池為混池，伴生月卡歸其他。平均為實際出卡抽數（含期初墊抽，依日期接鏈推算）。",
 [["混池",s.total+" 抽",80],["單人池","—",10],["生日卡","—",10],["日卡","—",10],["其他","—",10]],"還沒有抽卡紀錄。")}
 ${chart("各單位歪卡率比較","歪卡率 = 不是想要的卡 ÷ 五星數 × 100%，由高到低。別的男主（非自推）的日卡／生日卡單位算墊池失敗、不算歪卡，不列入這張圖表。",
 byUnit.filter(([,st,u])=>st.ps.length&&!isOtherSolarBirthdayUnit(u))
  .sort((a,b)=>(b[1].not/b[1].ps.length)-(a[1].not/a[1].ps.length)||b[1].ps.length-a[1].ps.length)
  .map(([n,st])=>[n,`${Math.round(st.not/st.ps.length*100)}%（${st.not}/${st.ps.length}）`,st.not/st.ps.length*100]),"還沒有五星紀錄。")}`}
init();
