const STORAGE_KEY = 'icsswh-occupational-exposures-v1';
const APP_VER = 222;   // ต้องตรงกับ ?v= ใน index.html — ใช้ตรวจเวอร์ชันอัตโนมัติ
// ตรวจเวอร์ชันล่าสุด: ถ้ามีอัปเดตใหม่กว่า ให้รีโหลดหน้าเอง (กันปัญหา cache หน้าเก่าค้าง)
(async()=>{ try{ const r=await fetch('index.html?_v='+Date.now(),{cache:'no-store'}); if(r.ok){ const m=(await r.text()).match(/app\.js\?v=(\d+)/); if(m){ const live=+m[1]; if(live>APP_VER && !/[?&]fresh=/.test(location.search)) location.replace(location.pathname+'?fresh='+live); } } }catch(e){} })();
const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const form = $('#accidentForm');
let currentStep = 0;
let selectedId = null;

// ---- Dropdown options (loaded from a public Google Sheet, with built-in fallback) ----
const SHEET_ID = '1MREAXB4CB5LMKc5LliTep45iUahomoYnid3JABh-bxM';
const SHEET_CSV_URL = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&sheet=index`;
const FIELDS_CSV_URL = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&sheet=fields`;
const SOUNDEX_CSV_URL = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&sheet=code`;
const LOGO_CSV_URL = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&sheet=logo`;
const FLOW_CSV_URL = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&sheet=flow`;
const FLOW_CACHE_KEY = 'icsswh-flow-cache-v1';
const MENU_CSV_URL = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&sheet=menu`;
const MENU_CACHE_KEY = 'icsswh-menu-cache-v1';
const VCT_CSV_URL = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&sheet=vct`;
const VCT_CACHE_KEY = 'icsswh-vct-cache-v1';
const DOCS_CSV_URL = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&sheet=docs`;
const DOCS_CACHE_KEY = 'icsswh-docs-cache-v1';
// Home menu cards from the "menu" tab (ลำดับ | ไอคอน | หัวข้อ | คำอธิบาย | ข้อความปุ่ม | การทำงาน | เด่น)
const DEFAULT_MENU = [
  { order:1, icon:'+', title:'บันทึกเหตุการณ์', desc:'สำหรับเจ้าหน้าที่ • กรอกข้อมูลเหตุการณ์ การสัมผัส และผลตรวจ Day 0 (ขั้นตอน 1-3) ในหน้าเดียว', arrow:'เริ่มบันทึก →', go:'new', level:1 },
  { order:2, icon:'✚', title:'ICN / เวรตรวจการ', desc:'เลือกรายการเพื่อบันทึกการรักษาเพื่อป้องกัน (ส่วนที่ 4)', arrow:'เข้าโหมด ICN →', go:'icn', level:0 },
  { order:3, icon:'▤', title:'ทะเบียนอุบัติเหตุ', desc:'ดู ค้นหา และติดตามผลรายการที่บันทึกไว้ทั้งหมด', arrow:'เปิดทะเบียน →', go:'records', level:0 },
  { order:4, icon:'⚙', title:'ส่วนแอดมิน', desc:'บันทึกการรักษาและติดตามผล (ขั้นตอน 4-5) พร้อมส่งออก CSV และสำรองข้อมูล JSON', arrow:'เข้าส่วนแอดมิน →', go:'admin', level:0 },
];
function menuLevel(v){ const s=String(v||'').trim().toLowerCase(); if(!s)return 0; if(/^(✓|ใช่|yes|true|y|เด่น|มาก|1)$/.test(s))return 1; if(/^(2|กลาง|ปานกลาง|medium|mid)$/.test(s))return 2; if(/^(3|อ่อน|น้อย|light|เฟด|fade)$/.test(s))return 3; return 0; }
function menuAction(v){ const s=String(v||'').trim().toLowerCase(); if(/hero|แสดง|display|banner/.test(s))return'hero'; if(/vct|z114|คัดกรอง/.test(s))return'vct'; if(/stat|วิเคราะห์|สถิติ|analytic/.test(s))return'stats'; if(/new|บันทึกเหตุการณ์|บันทึก/.test(s))return'new'; if(/icn|เวรตรวจการ/.test(s))return'icn'; if(/admin|แอดมิน/.test(s))return'admin'; if(/record|ทะเบียน/.test(s))return'records'; return''; }
function loadCachedMenu(){ try { const v=JSON.parse(localStorage.getItem(MENU_CACHE_KEY)); return (Array.isArray(v)&&v.length)?v:null; } catch { return null; } }
let MENU_ITEMS = loadCachedMenu();
function parseMenuRows(rows){
  if(!rows||rows.length<2)return null;
  const H=rows[0].map(h=>String(h).trim());
  const idx=n=>H.indexOf(n);
  const co=idx('ลำดับ'), ci=idx('ไอคอน'), ct=idx('หัวข้อ'), cd=idx('คำอธิบาย'), cb=idx('ข้อความปุ่ม'), ca=idx('การทำงาน'), cf=idx('เด่น');
  if(ct<0||ca<0)return null;
  const out=[];
  for(let r=1;r<rows.length;r++){ const row=rows[r]||[], title=(row[ct]||'').trim(); if(!title)continue; const go=menuAction(row[ca]); if(!go)continue;
    const g=v=>v>=0?(row[v]||'').trim():'';
    if(go==='hero'){ out.push({ order:parseFloat(row[co])||0, go:'hero', eyebrow:g(ci), title, desc:g(cd), art:g(cb) }); continue; }
    out.push({ order:parseFloat(row[co])||0, icon:g(ci)||'•', title, desc:g(cd), arrow:g(cb)||'เปิด →', go, level:cf>=0?menuLevel(row[cf]):0 }); }
  return out.length?out:null;
}
// Display-only hero banner (การทำงาน = แสดง). Only overrides parts that are provided.
function applyHero(h){
  const hero=$('.hero'); if(!hero||!h)return;
  if(h.eyebrow){ const e=hero.querySelector('.eyebrow'); if(e)e.textContent=h.eyebrow; }
  if(h.title){ const el=hero.querySelector('h1'); if(el){ const parts=String(h.title).split('|'); el.innerHTML = parts.length>1 ? `${esc(parts[0].trim())}<br><em>${esc(parts.slice(1).join('|').trim())}</em>` : esc(parts[0].trim()); } }
  if(h.desc){ const el=hero.querySelector('p'); if(el)el.textContent=h.desc; }
  if(h.art){ const el=hero.querySelector('.hero-art span'); if(el)el.innerHTML=String(h.art).split('|').map(s=>esc(s.trim())).join('<br>'); }
}
function renderMenu(){
  const box=$('.menu-grid'); if(!box)return;
  let items=(MENU_ITEMS&&MENU_ITEMS.length?MENU_ITEMS:DEFAULT_MENU).slice();
  if(MENU_ITEMS&&MENU_ITEMS.length){ // keep built-in feature cards reachable even if a custom sheet omits them
    const have=new Set(items.map(m=>m.go));
    let mx=items.reduce((a,m)=>Math.max(a,m.order||0),0);
    DEFAULT_MENU.forEach(d=>{ if(!have.has(d.go)) items.push({...d, order:++mx}); });
  }
  items=items.sort((a,b)=>(a.order||0)-(b.order||0));
  const cards=items.filter(m=>m.go!=='hero');
  const lvClass=m=>{ const lv=m.level!=null?m.level:(m.feature?1:0); return lv===1?' feature':(lv===2?' tint2':(lv===3?' tint3':'')); };
  box.innerHTML=cards.map(m=>`<button type="button" class="menu-card${lvClass(m)}" data-go="${esc(m.go)}"><span class="menu-icon">${esc(m.icon)}</span><b>${esc(m.title)}</b><small>${esc(m.desc)}</small><span class="menu-arrow">${esc(m.arrow)}</span></button>`).join('');
  const hero=items.find(m=>m.go==='hero'); if(hero) applyHero(hero);
}
async function loadMenuFromSheet(){
  try {
    const ctrl=new AbortController(); const timer=setTimeout(()=>ctrl.abort(),6000);
    const res=await fetch(MENU_CSV_URL,{signal:ctrl.signal}); clearTimeout(timer);
    if(!res.ok)return;
    const menu=parseMenuRows(parseCSV(await res.text()));
    if(menu){ MENU_ITEMS=menu; localStorage.setItem(MENU_CACHE_KEY,JSON.stringify(menu)); renderMenu(); }
  } catch { /* keep DEFAULT_MENU / cache */ }
}
// ICN workflow steps from the "flow" tab (คอลัมน์: ส่วนที่ | ลำดับ | รายการ). Falls back to DEFAULT_FLOW.
const DEFAULT_FLOW = [
  { section:1, order:1, item:'เลือกรายการอุบัติเหตุรายใหม่|คลิกรายการด้านล่างเพื่อเข้าฟอร์มส่วนที่ 4 ทันที' },
  { section:1, order:2, item:'กรอกการรักษาเพื่อป้องกัน|ผลตรวจเลือด Day 0, การรักษา PEP และผล CBC/ตับ-ไต' },
  { section:1, order:3, item:'ตรวจทานและบันทึก|ดูใบรายงาน แล้วบันทึก / พิมพ์ / บันทึก PDF' },
];
function loadCachedFlow(){ try { const v=JSON.parse(localStorage.getItem(FLOW_CACHE_KEY)); return (Array.isArray(v)&&v.length)?v:null; } catch { return null; } }
let FLOW_STEPS = loadCachedFlow();
function parseFlowRows(rows){
  if(!rows||rows.length<2)return null;
  const H=rows[0].map(h=>String(h).trim()), cs=H.indexOf('ส่วนที่'), cn=H.indexOf('ลำดับ'), ci=H.indexOf('รายการ'), cd=H.indexOf('คำอธิบาย');
  if(ci<0)return null;
  const out=[];
  for(let r=1;r<rows.length;r++){ const row=rows[r]||[]; let item=(row[ci]||'').trim(); if(!item)continue; const detail=cd>=0?(row[cd]||'').trim():''; if(detail&&!item.includes('|')) item=item+'|'+detail; out.push({ section:(cs>=0?(row[cs]||'').trim():'')||'1', order:parseFloat(row[cn])||0, item }); }
  return out.length?out:null;
}
async function loadFlowFromSheet(){
  try {
    const ctrl=new AbortController(); const timer=setTimeout(()=>ctrl.abort(),6000);
    const res=await fetch(FLOW_CSV_URL,{signal:ctrl.signal}); clearTimeout(timer);
    if(!res.ok)return;
    const flow=parseFlowRows(parseCSV(await res.text()));
    if(flow){ FLOW_STEPS=flow; localStorage.setItem(FLOW_CACHE_KEY,JSON.stringify(flow)); const at=$('.icn-tab.active'); if(dashMode==='icn'&&$('#dashboard').classList.contains('active')&&at&&at.dataset.icntab==='flow') icnRenderPane('flow'); }
  } catch { /* keep DEFAULT_FLOW / cache */ }
}
// ไฟล์/ลิงก์แชร์จากแท็บ "docs" (ประเภท | หัวข้อ | ลิงค์ | คำอธิบาย | แสดง)
// ประเภท: lab-staff, lab-patient, flow, doc — ใช้แสดงไฟล์จริงในแท็บ ICN แทนแบบฟอร์มตัวอย่าง
function loadCachedDocs(){ try { const v=JSON.parse(localStorage.getItem(DOCS_CACHE_KEY)); return Array.isArray(v)?v:null; } catch { return null; } }
let DOCS_LIST = loadCachedDocs() || [];
const docShown=v=>{ const s=String(v==null?'':v).trim().toLowerCase(); return !/^(ไม่|ซ่อน|no|false|0|off|hide)$/.test(s); };
function parseDocsRows(rows){
  if(!rows||rows.length<2)return null;
  const H=rows[0].map(h=>String(h).trim());
  const idx=(...names)=>{ for(const n of names){ const i=H.indexOf(n); if(i>=0)return i; } return -1; };
  const ct=idx('ประเภท','type'), ch=idx('หัวข้อ','ชื่อ','title'), cl=idx('ลิงค์','ลิงก์','link','url'), cd=idx('คำอธิบาย','รายละเอียด','desc'), cs=idx('แสดง','สถานะ','show');
  if(ct<0||cl<0)return null;
  const out=[];
  for(let r=1;r<rows.length;r++){ const row=rows[r]||[]; const type=(row[ct]||'').trim().toLowerCase(); const link=(row[cl]||'').trim();
    if(!type&&!link)continue; if(!/^https?:\/\//.test(link))continue;
    out.push({ type, title:(ch>=0?(row[ch]||'').trim():''), link, desc:(cd>=0?(row[cd]||'').trim():''), show:cs>=0?docShown(row[cs]):true }); }
  return out;
}
async function loadDocsFromSheet(){
  try {
    const ctrl=new AbortController(); const timer=setTimeout(()=>ctrl.abort(),6000);
    const res=await fetch(DOCS_CSV_URL,{signal:ctrl.signal}); clearTimeout(timer);
    if(!res.ok)return;
    const docs=parseDocsRows(parseCSV(await res.text()));
    if(docs){ DOCS_LIST=docs; localStorage.setItem(DOCS_CACHE_KEY,JSON.stringify(docs)); const at=$('.icn-tab.active'); if(dashMode==='icn'&&$('#dashboard').classList.contains('active')&&at) icnRenderPane(at.dataset.icntab); }
  } catch { /* keep cache / example templates */ }
}
// รายการเอกสารตามประเภท (เฉพาะที่ตั้งค่าแสดง)
function docsFor(type){ return (DOCS_LIST||[]).filter(d=>d.type===type&&d.show); }
// แปลงลิงก์ Google Drive → ลิงก์ preview (ฝัง iframe ได้) + ลิงก์เปิด/ดาวน์โหลด
function docEmbed(u){ u=String(u||'').trim(); const m=u.match(/\/d\/([\w-]+)/)||u.match(/[?&]id=([\w-]+)/); const id=m?m[1]:''; return { id, preview:id?`https://drive.google.com/file/d/${id}/preview`:u, open:id?`https://drive.google.com/file/d/${id}/view`:u }; }
function docViewerHtml(list){
  if(!list||!list.length)return '';
  return `<div class="doc-wrap">`+list.map(d=>{ const e=docEmbed(d.link);
    return `<div class="doc-card"><div class="doc-head"><div class="doc-meta"><b>${esc(d.title||'เอกสารแนบ')}</b>${d.desc?`<small>${esc(d.desc)}</small>`:''}</div><a class="btn ghost dark doc-open" href="${esc(e.open)}" target="_blank" rel="noopener">↗ เปิด / ดาวน์โหลด</a></div>`
      + (e.id?`<div class="doc-frame"><iframe src="${esc(e.preview)}" loading="lazy" referrerpolicy="no-referrer" allowfullscreen></iframe></div>`
             :`<div class="doc-frame doc-noembed"><a href="${esc(e.open)}" target="_blank" rel="noopener">เปิดไฟล์ในแท็บใหม่</a></div>`);
  }).join('')+`</div>`;
}
// ---- ทะเบียนเดิมจากแท็บ "01-บันชีรายชื่อ" (อ่านอย่างเดียว ไม่มีการเขียนกลับ ป้องกันไฟล์ต้นฉบับเสียหาย) ----
const REGISTRY_SHEET = '01-บันชีรายชื่อ';
const REGISTRY_CSV_URL = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(REGISTRY_SHEET)}`;
const REGISTRY_CACHE_KEY = 'icsswh-registry-cache-v1';
function loadCachedRegistry(){ try { const v=JSON.parse(localStorage.getItem(REGISTRY_CACHE_KEY)); return Array.isArray(v)?v:[]; } catch { return []; } }
let IMPORTED_RECORDS = loadCachedRegistry();
let REGISTRY_HEADERS = null;   // หัวคอลัมน์จริงของแท็บทะเบียน (อัปเดตตอนโหลดชีต) ใช้เขียนข้อมูลลงตรงตำแหน่งคอลัมน์
// วันที่ไทย dd/mm/พ.ศ. -> ISO yyyy-mm-dd (คืนค่าดิบถ้าแปลงไม่ได้)
function parseThaiDate(s){ s=String(s||'').trim(); const m=s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{3,4})$/); if(!m)return ''; let[_,d,mo,y]=m; y=+y; if(y>2400)y-=543; return `${y}-${String(+mo).padStart(2,'0')}-${String(+d).padStart(2,'0')}`; }
const REG_GENDER={female:'หญิง',male:'ชาย',f:'หญิง',m:'ชาย'};
function parseRegistryRows(rows){
  if(!rows||!rows.length)return null;
  // หาแถวหัวตาราง (มีคำว่า "ชื่อบุคลากร")
  let hi=-1; for(let i=0;i<Math.min(rows.length,8);i++){ if((rows[i]||[]).some(c=>String(c).trim()==='ชื่อบุคลากร')){hi=i;break;} }
  if(hi<0)return null;
  const H=rows[hi].map(h=>String(h).trim());
  REGISTRY_HEADERS=H.slice();   // เก็บหัวคอลัมน์จริงไว้ใช้เขียนข้อมูลลงตรงตำแหน่ง (รองรับหัวคอลัมน์ชื่อซ้ำ)
  const col=(...names)=>{ for(const n of names){ const i=H.indexOf(n); if(i>=0)return i; } return -1; };
  const colN=(name,n)=>{ let cnt=0; for(let i=0;i<H.length;i++){ if(H[i]===name){ if(cnt===n)return i; cnt++; } } return -1; };  // หาคอลัมน์ชื่อซ้ำ ลำดับที่ n (0-based)
  const c={ seq:col('ลำดับที่','ลำดับ'), dept:col('หน่วยงาน'), pos:col('ตำแหน่ง'), fn:col('ชื่อบุคลากร'), ln:col('นามสกุลบุคลากร'),
    soundex:col('Soundex code'), hncode:col('HN code'), hn:col('HNบุคลากร','HN บุคลากร'), age:col('อายุ (ปี)','อายุ'), tel:col('Tel','เบอร์โทร'),
    gender:col('เพศ'), date:col('วันที่เกิดเหตุ'), time:col('เวลา'), shift:col('เวร'), nature:col('ลักษณะเหตุ'), site:col('ตำแหน่งสัมผัส'),
    fluid:col('เลือด/สารคัดหลั่ง'), event:col('เหตุการณ์'), hand:col('มือ'), finger:col('นิ้ว'), workYears:col('อายุการทำงาน จนท. (ปี)','อายุการทำงาน จนท.'),
    pHn:col('HN ผู้ป่วย'), pFn:col('ชื่อผู้ป่วย'), pLn:col('นามสกุลผู้ป่วย'),
    pHiv:col('Anti HIV CLIA'), pHivRap:col('Anti HIV rap'), pHbs:col('HBs Ag'), pHcv:col('Anti HCV'),
    // B) กลุ่มรักษา / ผลบุคลากร Day0 / ติดตาม / อื่น ๆ
    pRisk:col('พฤติกรรมเสี่ยง'), pRights:col('สิทธิผู้ป่วย'),
    pepReg:col('ยา 28 day'), pepStart:colN('วันที่เริ่มยา',1), pepFull:col('ครบ'), pepNotFull:col('ไม่ครบ'), pepStop:col('หยุดยาเนื่องจาก'),
    sHiv:col('HIV','HIVrap'), sAntiHbs:col('Anti-HBs'), sHcv:col('Anti-HCV'), sHbsAg:colN('HBs Ag',1),
    creat:col('Creatinine'), sgpt:col('SGPT'), sgot:col('SGOT'), bun:col('Bun'),
    labBase:col('Labพื้นฐาน','Lab พื้นฐาน','Labพื้นฐาน '), fu0:col('FU0'), fu1:col('FU1'), fu2:col('FU2'), fu3:col('FU3'), fu4:col('FU4'),
    json:col('JSON'), sign:col(SIGN_COL), vctSign:col(VCTSIGN_COL), attach:col(ATTACH_COL), fy:col('ปีงบ') };
  if(c.fn<0)return null;
  // คอลัมน์ค่าใช้จ่าย: ทุกหัวคอลัมน์ที่มีคำว่า "ราคา" หรือ "ค่ายา" (รวมค่าตรวจแล็บ+ค่ายา)
  const costCols=[]; H.forEach((h,i)=>{ if(/ราคา|ค่ายา/.test(h)) costCols.push(i); });
  // คอลัมน์ผลแล็บ (เพื่อสรุป "Lab ที่เจาะ") + คอลัมน์ราคาที่อยู่ถัดไป (หัว "ราคา" หรือว่าง)
  const LAB_NAMES=['Anti HIV rap','Anti B rap','Anti C rap','Anti HIV CLIA','HIV Ag','HBs Ag','Anti HBs','Anti HBc','HBe Ag','Anti HCV'];
  const labCols=LAB_NAMES.map(n=>{ const i=col(n); let pi=-1; if(i>=0){ const nx=(H[i+1]||'').trim(); if(nx===''||/ราคา/.test(nx)) pi=i+1; } return {name:n,i,pi}; }).filter(x=>x.i>=0);
  const drawn=v=>{ v=String(v||'').trim(); return v && !/^(no\s*lab|0|-|ไม่ตรวจ|ไม่ได้ตรวจ)$/i.test(v); };
  const money=v=>{ const n=parseFloat(String(v||'').replace(/[, ฿]/g,'')); return isNaN(n)?0:n; };
  const g=(row,i)=>i>=0?String(row[i]||'').trim():'';
  const out=[];
  for(let r=hi+1;r<rows.length;r++){ const row=rows[r]||[];
    const fn=g(row,c.fn), ln=g(row,c.ln), seq=g(row,c.seq);
    if(!fn&&!ln&&!g(row,c.hn))continue;                 // ข้ามแถวว่าง
    const gv=g(row,c.gender).toLowerCase();
    const pFn=g(row,c.pFn), pLn=g(row,c.pLn);
    const nature=g(row,c.nature), fluid=g(row,c.fluid), site=g(row,c.site), finger=g(row,c.finger);
    let cost=0; costCols.forEach(i=>{ const n=parseFloat(String(row[i]||'').replace(/[, ฿]/g,'')); if(!isNaN(n))cost+=n; });
    // ค่าใช้จ่ายตรวจติดตาม: Labพื้นฐาน + FU0-FU4 (บาท) — FU คือค่าเจาะเลือดนัดติดตามแต่ละครั้ง
    const num=i=>i>=0?money(row[i]):0;
    const labBaseCost=num(c.labBase), fu0=num(c.fu0), fu1=num(c.fu1), fu2=num(c.fu2), fu3=num(c.fu3), fu4=num(c.fu4);
    const followCost=fu1+fu2+fu3+fu4;                 // รวมค่าตรวจติดตาม FU1-FU4
    cost += labBaseCost+fu0+followCost;               // รวมเข้ายอดค่าใช้จ่ายทั้งหมด
    const labsDrawn=[], labCosts={};
    labCols.forEach(x=>{ if(drawn(row[x.i])){ labsDrawn.push(x.name); if(x.pi>=0){ const c=money(row[x.pi]); if(c>0)labCosts[x.name]=(labCosts[x.name]||0)+c; } } });
    const rec={
      id:'sheet-'+(r+1), _row:(r+1), imported:true,   // อ้างอิง "เลขแถวจริง" (ไม่ซ้ำ) แทนลำดับที่ (ซ้ำได้ต่อปีงบ)
      staffName:fn, staffName2:ln, soundex:g(row,c.soundex), hn:g(row,c.hncode),
      staffHn:g(row,c.hn), age:g(row,c.age), phone:g(row,c.tel),
      gender:REG_GENDER[gv]||g(row,c.gender), department:g(row,c.dept), staffType:g(row,c.pos),
      incidentDate:parseThaiDate(g(row,c.date)), incidentTime:g(row,c.time), shift:g(row,c.shift),
      workYears:g(row,c.workYears), cost:cost, labsDrawn:labsDrawn, labCosts:labCosts,
      sharpType:nature, exposureType:fluid?[fluid]:[], bodySite:site?[site]:[], hand:g(row,c.hand), fingerSite:finger?[finger]:[],
      incidentDescription:g(row,c.event),
      sourceName:[pFn,pLn].filter(Boolean).join(' '), sourceHn:g(row,c.pHn),
      sourceHiv:g(row,c.pHiv)||g(row,c.pHivRap), sourceHbsAg:g(row,c.pHbs), sourceHcv:g(row,c.pHcv),
      sourceRisk:g(row,c.pRisk), sourceRights:g(row,c.pRights),
      // B) ผลบุคลากร Day0 / การรักษา PEP
      staffHiv:g(row,c.sHiv), staffAntiHbs:g(row,c.sAntiHbs), staffHcv:g(row,c.sHcv), staffHbsAg:g(row,c.sHbsAg),
      creatinine:g(row,c.creat), sgpt:g(row,c.sgpt), sgot:g(row,c.sgot), bun:g(row,c.bun),
      pepRegimen:g(row,c.pepReg), pepStart:parseThaiDate(g(row,c.pepStart)),
      pepOutcome:(g(row,c.pepFull)?'ครบ':(g(row,c.pepNotFull)?'ไม่ครบ':'')), pepNote:g(row,c.pepStop),
      // ค่าใช้จ่ายตรวจติดตามเจาะเลือด (บาท): Labพื้นฐาน, FU0, FU1-FU4
      labBaseCost:labBaseCost, fu0Cost:fu0, fu1Cost:fu1, fu2Cost:fu2, fu3Cost:fu3, fu4Cost:fu4, followCost:followCost,
      budgetYear:g(row,c.fy),   // ปีงบจากคอลัมน์ในชีตโดยตรง (ว่าง = ยังไม่กำหนดปีงบ → ไม่นับ)
    };
    // A) ถ้ามีคอลัมน์ JSON (บันทึกผ่านแอป) = ข้อมูลเต็ม → ใช้แทนทั้งหมด (คงสถานะนำเข้า/อ่านอย่างเดียว)
    if(c.json>=0){ const jv=g(row,c.json); if(jv){ try{ const full=JSON.parse(jv); if(full&&typeof full==='object'){ Object.assign(rec, full); rec.id='sheet-'+(r+1); rec._row=(r+1); rec.imported=true; } }catch(e){} } }
    // รูปลายเซ็นจากคอลัมน์แยก (ไม่ถูกตัดแม้ JSON ใหญ่) → ชนะค่าใน JSON เสมอ เพื่อใช้ประกอบใบรายงาน
    if(c.sign>=0){ const sv=g(row,c.sign); if(sigSrc(sv)) rec.sign=sv; }
    if(c.vctSign>=0){ const vv=g(row,c.vctSign); if(vv){ try{ const vb=JSON.parse(vv); if(vb&&typeof vb==='object') Object.assign(rec, vb); }catch(e){} } }
    if(c.attach>=0){ const av=g(row,c.attach); if(av){ try{ const al=JSON.parse(av); if(Array.isArray(al)) rec.attachments=al.filter(a=>a&&a.url); }catch(e){} } }   // รายการไฟล์แนบ (ลิงก์ Drive) → ชนะค่าใน JSON
    if(rec.sign && !sigSrc(rec.sign)) rec.sign='';   // กัน placeholder '[image]' ทำรูปเสียบนรายงาน
    rec.createdAt=rec.incidentDate?rec.incidentDate+'T00:00:00':'';
    out.push(rec);
  }
  return out;
}
async function loadRegistryFromSheet(){
  try {
    const ctrl=new AbortController(); const timer=setTimeout(()=>ctrl.abort(),8000);
    const res=await fetch(REGISTRY_CSV_URL,{signal:ctrl.signal}); clearTimeout(timer);
    if(!res.ok)return;
    const recs=parseRegistryRows(parseCSV(await res.text()));
    if(recs){ IMPORTED_RECORDS=recs; localStorage.setItem(REGISTRY_CACHE_KEY,JSON.stringify(recs));
      // ลบสำเนาในเครื่องที่ขึ้นชีตแล้ว (ไม่ให้ค้าง/ซ้ำ) → ให้ "ดึงจากชีตหลังบ้าน" เป็นหลัก ไม่จำจาก local
      try{ const impKeys=new Set(recs.map(recKey).filter(Boolean)); const impById={}; recs.forEach(x=>{ impById[x.id]=x; }); const loc=records();
        const keep=loc.filter(r=>{ const id=String(r.id||'');
          if(isCleanableLocal(r)) return false;   // ล้างรายการว่าง/ข้อมูลตัวอย่างที่ค้างในเครื่องทิ้ง
          if(id.indexOf('sheet-')===0){   // ฉบับแก้ไขในเครื่อง — ปล่อยทิ้งเมื่อชีตอัปเดตตามทันแล้ว แล้วใช้ของชีตแทน
            const imp=impById[id];
            return !(imp && String(imp.updatedAt||'') >= String(r.updatedAt||''));
          }
          const k=recKey(r); return !(k && impKeys.has(k));   // เรคคอร์ดใหม่ที่ขึ้นชีตแล้ว → ทิ้ง ใช้ของชีต
        });
        if(keep.length!==loc.length) persist(keep);
      }catch(e){}
      if($('#dashboard').classList.contains('active')) renderDashboard($('#search').value); }
  } catch { /* เก็บแคชไว้ ใช้งานต่อได้ */ }
}
// ซิงก์ชีตอัตโนมัติ (เรียลไทม์เบาๆ): ดึงซ้ำเป็นระยะเมื่อหน้าจอเปิดอยู่ + ทันทีเมื่อสลับกลับมาที่แอป
let SHEET_SYNC_TIMER=null;
function startSheetSync(){
  if(SHEET_SYNC_TIMER) return;
  SHEET_SYNC_TIMER=setInterval(()=>{ if(document.visibilityState==='visible') loadRegistryFromSheet(); }, 45000);
  document.addEventListener('visibilitychange', ()=>{ if(document.visibilityState==='visible') loadRegistryFromSheet(); });
  window.addEventListener('focus', ()=>loadRegistryFromSheet());
}
// กุญแจระบุเรคคอร์ด (ชื่อ+นามสกุล+วันเวลา+HN) ใช้จับคู่ว่าเรคคอร์ดในเครื่อง = เรคคอร์ดในชีตแล้ว
function recKey(r){ const nm=String(r.staffName||'').trim(), hn=String(r.staffHn||'').trim(); if(!nm && !hn) return ''; return [nm, String(r.staffName2||'').trim(), String(r.incidentDate||'').trim(), String(r.incidentTime||'').trim(), hn].join('|').toLowerCase(); }
// รายการ "ขยะ" ที่ไม่ควรแสดง: ว่างเปล่า (ไม่มีชื่อ/HN/soundex) หรือเป็นข้อมูลตัวอย่างทดสอบ
function isJunkRec(r){ return !String(r.staffName||'').trim() && !String(r.staffHn||'').trim() && !String(r.soundex||'').trim(); }
function isDemoRec(r){ const n=String(r.staffName||'').trim(), s=String(r.staffName2||'').trim(); return s==='ใจดี' && (n==='สมหญิง'||n==='สมชาย'); }
function isCleanableLocal(r){ return isJunkRec(r) || isDemoRec(r); }   // รายการในเครื่องที่ควรล้างทิ้ง
// จำนวนวันห่างจากวันนี้ (เทียบแบบปฏิทิน เที่ยงคืนถึงเที่ยงคืน) — ลบ=อดีต, บวก=อนาคต
const ICN_WINDOW_DAYS=7;   // หน้า ICN แสดงเฉพาะอุบัติเหตุในช่วง ±7 วัน
function daysFromToday(iso){ if(!iso)return NaN; const d=new Date(iso+'T00:00:00'); if(isNaN(d))return NaN; const t=new Date(); t.setHours(0,0,0,0); return Math.round((d.getTime()-t.getTime())/86400000); }
// รายการทั้งหมด: ยึด "ชีต" เป็นหลัก (ทุกเครื่องเห็นตรงกัน) + ทับด้วยฉบับแก้ไขในเครื่อง (id sheet-N)
// + เรคคอร์ดใหม่ในเครื่องที่ "ยังไม่ขึ้นชีต" เท่านั้น (พอขึ้นชีตแล้วใช้ฉบับชีต ไม่ค้าง/ไม่ซ้ำ)
function allRecords(){
  const imp=IMPORTED_RECORDS||[], loc=records();
  const impIds=new Set(imp.map(r=>r.id)), impKeys=new Set(imp.map(recKey).filter(Boolean));
  const overlay=new Map(); loc.forEach(r=>{ if(String(r.id||'').indexOf('sheet-')===0) overlay.set(r.id,r); });
  const out=imp.map(r=> overlay.has(r.id)? overlay.get(r.id):r);
  loc.forEach(r=>{ const id=String(r.id||''); if(id.indexOf('sheet-')===0) return; if(impIds.has(r.id)) return; const k=recKey(r); if(k && impKeys.has(k)) return; out.push(r); });
  return out;
}
// ---- PDPA: ปกปิดข้อมูลส่วนบุคคลในหน้าทะเบียน (โหมด records) ; แอดมินเห็นครบ ----
function maskMid(s,keep){ s=String(s==null?'':s); if(s.length<=keep)return s?'•'.repeat(Math.max(1,s.length)):''; return '•'.repeat(s.length-keep)+s.slice(-keep); }
function maskName(s){ s=String(s==null?'':s).trim(); if(!s)return ''; const a=[...s]; return a[0]+'•'.repeat(Math.max(1,a.length-1)); }
function pdpaClone(r){
  const m={...r};
  m.staffName=maskName(r.staffName); m.staffName2=maskName(r.staffName2);
  m.staffHn=maskMid(r.staffHn,3); m.hn=maskMid(r.hn,3); m.soundex=r.soundex?maskMid(r.soundex,2):'';
  m.phone=maskMid(r.phone,3); m.line=r.line?maskMid(r.line,2):'';
  m.sourceName=r.sourceName?maskName(r.sourceName.split(' ')[0])+(r.sourceName.includes(' ')?' •••':''):'';
  m.sourceHn=maskMid(r.sourceHn,3);
  if(Array.isArray(r.sourcePatients)) m.sourcePatients=r.sourcePatients.map(p=>({...p,name:p.name?maskName(String(p.name).split(' ')[0]):'',hn:maskMid(p.hn,3)}));
  return m;
}
// มุมมองตามโหมด: ทะเบียนสาธารณะ = ปกปิด PDPA, โหมดอื่น = ครบ
function pdpaView(r){ if(dashMode!=='records') return r; var role=AUTH&&AUTH.role; return (role==='admin'||role==='sup') ? r : pdpaClone(r); }  // แอดมิน+เวรตรวจการเห็นเต็ม, บทบาททะเบียนปกปิด
// Header logos from the "logo" tab (col A=name, col B=file). Keeps the static assets/ images as fallback.
function driveImg(u) { u = String(u || '').trim(); const m = u.match(/\/d\/([\w-]+)/) || u.match(/[?&]id=([\w-]+)/); return m ? `https://drive.google.com/thumbnail?id=${m[1]}&sz=w480` : u; }
function applyLogos(map) { if (!map) return; Object.entries(map).forEach(([name, url]) => { const img = document.querySelector(`img[data-logo="${name}"]`); if (img && url) img.src = driveImg(url); }); }
function loadCachedLogoMap() { try { return JSON.parse(localStorage.getItem(LOGO_CACHE_KEY)) || null; } catch { return null; } }
async function loadLogoFromSheet() {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 6000);
    const res = await fetch(LOGO_CSV_URL, { signal: ctrl.signal });
    clearTimeout(timer);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const map = {};
    parseCSV(await res.text()).forEach(r => { const name = (r[0] || '').trim(), url = (r[1] || '').trim(); if (name && /^https?:\/\//.test(url)) map[name] = url; });
    if (Object.keys(map).length) { localStorage.setItem(LOGO_CACHE_KEY, JSON.stringify(map)); applyLogos(map); }
  } catch (e) { /* keep the static assets/ logos */ }
}
const OPT_CACHE_KEY = 'icsswh-options-cache-v1';
const FIELDS_CACHE_KEY = 'icsswh-fields-cache-v1';
const SOUNDEX_CACHE_KEY = 'icsswh-soundex-cache-v1';
// Thai consonant -> digit group (from the "code" sheet tab; this is the built-in fallback)
const DEFAULT_SOUNDEX = (() => { const g = { 1: 'กขคฆงจ', 2: 'มวศษส', 3: 'ฉชซหอฮฌ', 4: 'ญยนณลฬรฤ', 5: 'ดตฎฏฐฑฒถทธ', 6: 'บปผฝพฟภ' }; const m = {}; for (const d in g)[...g[d]].forEach(c => m[c] = d); return m; })();
function loadCachedSoundex() { try { return JSON.parse(localStorage.getItem(SOUNDEX_CACHE_KEY)) || {}; } catch { return {}; } }
let SOUNDEX_MAP = { ...DEFAULT_SOUNDEX, ...loadCachedSoundex() };
// Keep only Thai consonants (ก–ฮ); skip vowels, tone marks, spaces, etc.
function consonants(s) { return [...(s || '')].filter(c => c >= 'ก' && c <= 'ฮ'); }
// Format A.000.00 — A = 1st consonant of surname; 3 digits from surname consonants 2-4; 2 digits from first-name consonants 1-2 (missing/unmapped = 0)
function soundexCode(first, last) {
  const L = consonants(last), F = consonants(first);
  if (!L.length && !F.length) return '';
  const val = ch => (ch && SOUNDEX_MAP[ch]) || '0';
  return `${L[0] || ''}.${val(L[1])}${val(L[2])}${val(L[3])}.${val(F[0])}${val(F[1])}`;
}
function updateSoundex() {
  const s = form.elements.soundex; if (!s) return;
  s.value = soundexCode(form.elements.staffName ? form.elements.staffName.value : '', form.elements.staffName2 ? form.elements.staffName2.value : '');
}
async function loadSoundexFromSheet() {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 6000);
    const res = await fetch(SOUNDEX_CSV_URL, { signal: ctrl.signal });
    clearTimeout(timer);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const map = {};
    parseCSV(await res.text()).forEach(r => { const ch = (r[0] || '').trim(), dg = (r[1] || '').trim(); if ([...ch].length === 1 && /^\d$/.test(dg)) map[ch] = dg; });
    if (Object.keys(map).length) { SOUNDEX_MAP = map; localStorage.setItem(SOUNDEX_CACHE_KEY, JSON.stringify(map)); if (!$('#editor').classList.contains('active')) updateSoundex(); }
  } catch (e) { /* keep built-in / cached map */ }
}
const DEFAULT_OPTIONS = {
  department: ['กลุ่มงานการพยาบาลด้านการควบคุมและป้องกันการติดเชื้อ', 'งานจ่ายกลาง', 'ห้องผ่าตัด', 'ตรวจรักษาพิเศษ (Scope)', 'สูติกรรม/นรีเวชกรรม', 'วิสัญญี', 'ตรวจรักษาพิเศษ (เคมีบำบัด)', 'ผู้ป่วยนอก ชั้น 1', 'ผู้ป่วยนอก ชั้น 2', 'อุบัติเหตุและฉุกเฉิน', 'ศูนย์เปล', 'ผู้ป่วยหนัก', 'อายุรกรรมชาย', 'โรคหลอดเลือดสมอง', 'อายุรกรรมหญิง', 'ศัลยกรรมชาย', 'ศัลยกรรมหญิง', 'Cohort', 'กุมารเวชกรรม', 'ทารกวิกฤต', 'หอผู้ป่วยพิเศษ 6/1', 'หอผู้ป่วยพิเศษ 6/2', 'หอผู้ป่วยพิเศษ 6/3', 'หอผู้ป่วยพิเศษ 6/4', 'หอผู้ป่วยพิเศษ 6/5', 'จิตต์โกศล', 'รพ.สต.', 'อื่นๆ'],
  workGroup: ['กลุ่มงานการพยาบาล', 'องค์กรแพทย์', 'กลุ่มงานทันตกรรม', 'กลุ่มงานรังสีวิทยา (ไม่รวมแพทย์)', 'กลุ่มงานเทคนิคการแพทย์และพยาธิวิทยาคลินิก', 'งานซักฟอก', 'งานศูนย์สะอาด', 'กลุ่มงานเวชกรรมสังคม', 'กลุ่มงานอาชีวเวชกรรม', 'กลุ่มงานการแพทย์แผนไทยฯ', 'กลุ่มงานเภสัชกรรม', 'กลุ่มงานเวชกรรมฟื้นฟู', 'กลุ่มงานจิตเวชและยาเสพติด', 'สสอ.ศรีสำโรง', 'อื่นๆ'],
  staffType: ['พยาบาลวิชาชีพ', 'ช่างตัดเย็บผ้า', 'ช่างทันตกรรม', 'ทันตแพทย์', 'นักกายภาพบำบัด', 'นักกิจกรรมบำบัด', 'นักจิตวิทยาคลินิก', 'นักรังสีการแพทย์', 'นักวิชาการสาธารณสุข', 'นักวิทยาศาสตร์การแพทย์', 'นักเทคนิคการแพทย์', 'นักเทคโนโลยีหัวใจและทรวงอก', 'นายแพทย์', 'ผู้ช่วยทันตแพทย์', 'ผู้ช่วยนักกายภาพบำบัด', 'ผู้ช่วยพยาบาล', 'ผู้ช่วยแพทย์แผนไทยด้านการนวดไทย', 'พนักงานการแพทย์และรังสี', 'พนักงานช่วยการพยาบาล', 'พนักงานช่วยเหลือคนไข้', 'พนักงานซักฟอก', 'พนักงานบริการ', 'พนักงานบริการทำความสะอาด', 'พนักงานประจำห้องทดลอง', 'พนักงานวิทยาศาสตร์', 'พยาบาลเทคนิค', 'เจ้าพนักงานวิทยาศาสตร์การแพทย์', 'เจ้าพนักงานเภสัชกรรม', 'เภสัชกร', 'แพทย์แผนไทย', 'นักศึกษาพยาบาล', 'พนักงาน/คนงาน', 'อื่นๆ'],
  gender: ['หญิง', 'ชาย', 'ไม่ระบุ'],
  sharpType: ['มีด', 'แก้ว', 'เข็มมีรู', 'เข็มแบบตัน', 'อื่น ๆ'],
  riskHistory: ['มี', 'ไม่มี', 'ไม่ทราบ', 'ไม่ได้ถาม'],
  pepRegimen: ['TDF/3TC/DTG', 'AZT/3TC/DTG', 'อื่น ๆ'],
  pepOutcome: ['ครบ 4 สัปดาห์ ไม่มีผลข้างเคียง', 'ครบ 4 สัปดาห์ มีผลข้างเคียง', 'รับประทานไม่ครบ'],
  testResult: ['บวก', 'ลบ', 'ไม่ทราบ', 'ไม่ได้ตรวจ'],
  consent: ['ใช่', 'ไม่ใช่'],
};
// จับคู่รหัสย่อตำแหน่ง (ที่ใช้ในชีต) ↔ ชื่อตำแหน่งไทย — เก็บ/นับเป็นรหัสเดียวกัน ไม่ให้นับซ้ำ
const POS_CODES = [
  ['RN','พยาบาลวิชาชีพ'], ['PN','ผู้ช่วยพยาบาล'], ['NA','พนักงานช่วยเหลือคนไข้'],
  ['DR','นายแพทย์'], ['SN','นักศึกษาพยาบาล'], ['LA','พนักงานช่วยการพยาบาล'],
  ['Worker','พนักงาน/คนงาน'],
];
const CODE_TO_POS = new Map(), POS_TO_CODE = new Map();
POS_CODES.forEach(([c,th])=>{ CODE_TO_POS.set(c.toLowerCase(),{code:c,th}); POS_TO_CODE.set(th,c); });
function posInfo(v){ v=String(v||'').trim(); if(!v)return null; const byC=CODE_TO_POS.get(v.toLowerCase()); if(byC)return byC; const c=POS_TO_CODE.get(v); return c?{code:c,th:v}:null; }
function posCode(v){ const i=posInfo(v); return i?i.code:String(v||'').trim(); }   // → รหัส (ถ้ารู้จัก) ใช้ตอนนับ/เก็บ
function posThai(v){ const i=posInfo(v); return i?i.th:String(v||'').trim(); }      // → ชื่อไทย ใช้บนใบรายงานทางการ
function posLabel(v){ const i=posInfo(v); return i?`${i.code} – ${i.th}`:String(v||'').trim(); }  // → "รหัส – ไทย" ให้คนอ่าน
// Thai column headers in the sheet -> internal option key (compared lower-cased & trimmed)
const HEADER_MAP = {
  'ชื่อหน่วยงาน': 'department', 'ชื่อกลุ่มงาน': 'workGroup', 'ตำแหน่ง': 'staffType',
  'เพศ': 'gender', 'ประเภทบุคลากร': 'staffType', 'ชนิดของแหลมคม': 'sharpType',
  'ประวัติพฤติกรรมเสี่ยง': 'riskHistory', 'สูตรยา pep': 'pepRegimen',
  'ผลการรับประทานยา': 'pepOutcome', 'ผลตรวจเลือด': 'testResult', 'ความยินยอม': 'consent',
};
// <select> fields -> option key + its leading placeholder (kept as the first option)
const SELECT_FIELDS = [
  { name: 'department', key: 'department', placeholder: 'เลือกหน่วยงาน' },
  { name: 'workGroup', key: 'workGroup', placeholder: 'เลือกกลุ่มงาน' },
  { name: 'gender', key: 'gender', placeholder: 'เลือก' },
  { name: 'staffType', key: 'staffType', placeholder: 'เลือกตำแหน่ง' },
  { name: 'sharpType', key: 'sharpType', placeholder: 'ไม่เกี่ยวข้อง' },
  { name: 'sourceRisk', key: 'riskHistory', placeholder: 'เลือก' },
  { name: 'staffRisk', key: 'riskHistory', placeholder: 'เลือก' },
  { name: 'pepRegimen', key: 'pepRegimen', placeholder: 'ไม่ได้รับยา' },
  { name: 'pepOutcome', key: 'pepOutcome', placeholder: 'เลือก' },
];
function loadCachedOptions() { try { return JSON.parse(localStorage.getItem(OPT_CACHE_KEY)) || {}; } catch { return {}; } }
let OPTIONS = { ...DEFAULT_OPTIONS, ...loadCachedOptions() };
// Per-field config from the "fields" sheet tab: { fieldKey: {label, options[], required} }
function loadCachedFields() { try { return JSON.parse(localStorage.getItem(FIELDS_CACHE_KEY)) || {}; } catch { return {}; } }
let FIELD_CFG = loadCachedFields();
function fieldOptions(name) { const c = FIELD_CFG[name]; return (c && c.options && c.options.length) ? c.options : null; }

// ---- Field status control (การจัดการข้อมูล) ----
// Local admin overrides for a field's สถานะ, kept in sync with the sheet's own สถานะ column.
const FIELD_STATUS_KEY = 'icsswh-field-status-v1';
function loadFieldStatus() { try { return JSON.parse(localStorage.getItem(FIELD_STATUS_KEY)) || {}; } catch { return {}; } }
function saveFieldStatus() { localStorage.setItem(FIELD_STATUS_KEY, JSON.stringify(FIELD_STATUS)); }
let FIELD_STATUS = loadFieldStatus();     // { key: 'ยังไม่กรอก' | 'ซ่อน' | '' }  (only keys the admin touched)
let FIELD_SHEET_STATUS = {};              // snapshot of the status coming from the sheet itself
const statusOfCfg = c => c ? (c.pull ? 'ดึงข้อมูล' : (c.hidden ? 'ซ่อน' : (c.locked ? 'ยังไม่กรอก' : ''))) : '';
function applyStatusVal(c, v) { if (!c) return; c.hidden = (v === 'ซ่อน'); c.locked = (v === 'ยังไม่กรอก'); c.pull = (v === 'ดึงข้อมูล'); }
// Snapshot the sheet's own สถานะ, drop local overrides that already match it, then apply the rest.
function reconcileFieldStatus() {
  FIELD_SHEET_STATUS = {};
  Object.keys(FIELD_CFG).forEach(k => { FIELD_SHEET_STATUS[k] = statusOfCfg(FIELD_CFG[k]); });
  Object.keys(FIELD_STATUS).forEach(k => { if ((FIELD_SHEET_STATUS[k] || '') === (FIELD_STATUS[k] || '')) delete FIELD_STATUS[k]; });
  saveFieldStatus();
  Object.entries(FIELD_STATUS).forEach(([k, v]) => applyStatusVal(FIELD_CFG[k], v));
}
// Effective สถานะ shown/used right now (override wins, else the sheet's value)
const effStatus = k => (k in FIELD_STATUS) ? FIELD_STATUS[k] : (FIELD_SHEET_STATUS[k] || '');

const sourceLabNames =[['sourceHiv','Anti HIV'],['sourceHbsAg','HBs Ag'],['sourceHcv','Anti HCV']];
const staffLabNames = [['staffHiv','Anti HIV'],['staffHbsAg','HBs Ag'],['staffAntiHbs','Anti HBs'],['staffHcv','Anti HCV']];
const consentNames = [['understandsTesting','ทราบข้อดีและข้อเสียของการตรวจเลือด'],['consentBloodTest','ยินยอมให้ตรวจเลือด'],['consentHivPep','ยินดีรับการรักษาเบื้องต้นเพื่อป้องกัน HIV'],['consentHbvPep','ยินดีรับการรักษาเบื้องต้นเพื่อป้องกัน Hepatitis B']];
const baselineNames = [['hemoglobin','Hemoglobin (mg%)'],['hematocrit','Hematocrit (vol%)'],['redCellMorphology','Red cell morphology'],['plateletCount','Platelet count'],['wbc','WBC count / cu.mm.'],['neutrophil','Neutrophil (%)'],['lymphocyte','Lymphocyte (%)'],['monocyte','Monocyte (%)'],['basophil','Basophil (%)'],['eosinophil','Eosinophil (%)'],['bandForm','Band form (%)'],['creatinine','Creatinine (mg/dl)'],['sgpt','SGPT / ALT (U/L)'],['sgot','SGOT / AST (U/L)']];

function segmented(name, options) { options = options || OPTIONS.testResult; return `<div class="segmented">${options.map(o => `<label><input type="radio" name="${name}" value="${esc(o)}"><span>${esc(o)}</span></label>`).join('')}</div>`; }
function labLabel(n, def) { return (FIELD_CFG[n] && FIELD_CFG[n].label) || def; }
function labItem(n, def) { return `<div class="lab-item"><span>${esc(labLabel(n, def))}</span>${segmented(n, fieldOptions(n) || OPTIONS.testResult)}</div>`; }
// ===== วันนัดติดตามผลเลือด (ใช้ชุดวันหยุด TH_HOLIDAYS + prevWorkday + บัตรนัด apptCardHtml เดิม) =====
// รันวันนัดเดือน 1/3/6 ลงช่องที่แก้ไขได้ — คำนวณจากวันเกิดเหตุ เลี่ยงเสาร์-อาทิตย์+วันหยุดราชการ
function runFollowAppoints(){
  const inc=form.incidentDate&&form.incidentDate.value; if(!inc){ popup('กรุณากรอก “วันที่เกิดเหตุ” ก่อน เพื่อคำนวณวันนัดติดตาม','warn'); return; }
  const base=new Date(inc+'T00:00:00'); if(isNaN(base)){ popup('วันที่เกิดเหตุไม่ถูกต้อง','warn'); return; }
  const add=m=>{ const d=new Date(base); d.setMonth(d.getMonth()+m); return prevWorkday(toISOlocal(d)); };
  [1,3,6].forEach(m=>{ const el=form['follow'+m+'Appoint']; if(el){ el.value=add(m); try{markFilled(el);}catch(e){} } });
  formDirty=true; toast('📅 รันวันนัดแล้ว — ตรวจสอบ/แก้ไขวันได้');
}
// รายการตรวจที่เลือกนัดได้ + ค่าตั้งต้นต่อครั้งนัด (ปรับได้ตามผู้รับบริการ)
const FU_LAB_MENU=['Anti HIV','Anti HCV','HCV VL','HBsAg','Anti HBs','CBC','LFT (SGOT/SGPT)','Cr'];
const FU_LAB_DEFAULT={1:['Anti HIV','HCV VL'],3:['Anti HIV'],6:['Anti HIV','HBsAg','Anti HCV']};
const APPT_ADVICE=[
  'มาตรวจตามวัน–เวลาที่นัดทุกครั้ง และนำบัตรนัดนี้มาแสดงด้วย',
  'งดน้ำ–อาหารก่อนเจาะเลือดตามที่เจ้าหน้าที่แจ้ง (กรณีมีรายการที่ต้องงด)',
  'หากมีไข้ ผื่น ต่อมน้ำเหลืองโต หรืออาการผิดปกติ ให้รีบพบแพทย์ก่อนวันนัด',
  'รับประทานยาต้านไวรัสป้องกัน (PEP) ให้ครบตามแพทย์สั่ง (กรณีได้รับยา)',
  'ป้องกันการแพร่เชื้อระหว่างรอผล: ใช้ถุงยางอนามัย งดบริจาคเลือด',
  'หากไม่สะดวกมาตามนัด กรุณาติดต่อล่วงหน้า โทร 1324',
];
// เปิดพรีวิวบัตรนัด (A5 แนวตั้ง) พร้อมปุ่มพิมพ์ + บันทึก PDF — ทำงานบนมือถือได้
function printAppointSlip(){
  const d=formDataObject();
  if(!d.incidentDate){ popup('กรุณากรอก “วันที่เกิดเหตุ” ก่อน เพื่อออกใบนัด','warn'); return; }
  // ค่าตั้งต้นผู้ออกใบนัด: ใช้ชื่อ+ตำแหน่งจากบัญชีที่ล็อกอิน (ข้ามชื่อบทบาททั่วไป เช่น แอดมิน/เวรตรวจการ/ทะเบียน)
  if(AUTH){
    const generic=['แอดมิน','เวรตรวจการ','ทะเบียน'];
    if(!String(d.apptIssuer||'').trim() && AUTH.name && !generic.includes(AUTH.name)) d.apptIssuer=AUTH.name;
    if(!String(d.apptIssuerTitle||'').trim() && AUTH.title) d.apptIssuerTitle=AUTH.title;
  }
  reportRecord={...d};
  openReportHtml(`<div class="a5-page appt-a5">${apptCardHtml(d)}</div>`, null, 'a5');
}
function buildDynamicFields() {
  $('#staffLabs').innerHTML = staffLabNames.map(([n,l]) => labItem(n,l)).join('');
  $('#consents').innerHTML = consentNames.map(([n,l]) => `<div class="consent-row"><span>${esc(labLabel(n,l))}</span>${segmented(n, fieldOptions(n) || OPTIONS.consent)}</div>`).join('');
  $('#baselineLabs').innerHTML = baselineNames.map(([n,l]) => `<label>${esc(labLabel(n,l))}<input name="${n}"></label>`).join('');
  const groups = [{m:'1',labs:[['HIV','Anti HIV'],['HCV','Anti HCV']]},{m:'3',labs:[['HIV','Anti HIV']]},{m:'6',labs:[['HIV','Anti HIV'],['HbsAg','HBsAg'],['HCV','Anti HCV']]}];
  $('#followups').innerHTML =
    `<div class="fu-tools"><button type="button" class="btn ghost dark" id="runAppointBtn">📅 รันวันนัดอัตโนมัติ</button><button type="button" class="btn ghost dark" id="printAppointBtn">🖨 พิมพ์ใบนัด</button><label class="fu-issuer">✍️ ผู้ออกใบนัด<input name="apptIssuer" placeholder="ชื่อ-สกุล (ว่าง=ดึงจากผู้ล็อกอิน)"></label><label class="fu-issuer">ตำแหน่ง<input name="apptIssuerTitle" placeholder="ตำแหน่ง (ว่าง=ดึงจากผู้ล็อกอิน)"></label><small class="fu-note">คำนวณจากวันเกิดเหตุ +1/3/6 เดือน เลี่ยงเสาร์-อาทิตย์และวันหยุดราชการ — แก้วันได้เอง, เลือกรายการตรวจที่จะนัดได้ (บัตรนัดแสดงเฉพาะที่เลือก) และติ๊ก “เจาะแล้ว” เมื่อตรวจจริง</small></div>`
    + `<div class="fu-advice"><div class="fu-lp-title">📋 คำแนะนำในใบนัด (เลือก/แก้ไขได้ — บัตรแสดงเฉพาะที่ติ๊ก)</div><div class="fu-adv-grid">${APPT_ADVICE.map(a=>`<label class="fu-adv-item"><input type="checkbox" name="apptAdvice" value="${esc(a)}" checked><span>${esc(a)}</span></label>`).join('')}</div><label class="fu-adv-extra">➕ คำแนะนำเพิ่มเติม (พิมพ์ได้หลายบรรทัด แต่ละบรรทัดเป็น 1 ข้อ)<textarea name="apptAdviceExtra" rows="2" placeholder="เช่น นำบัตรประชาชนมาด้วย"></textarea></label></div>`
    + groups.map(g => `<section class="followup"><h3>เดือนที่ ${g.m} หลังเกิดอุบัติเหตุ</h3>`
      + `<div class="grid cols-2"><label>📅 วันนัดตรวจ<input type="date" name="follow${g.m}Appoint"></label><label class="fu-done"><input type="checkbox" name="follow${g.m}Done" value="1"><span>✔ เจาะแล้ว (ตรวจตามนัด)</span></label></div>`
      + `<div class="fu-labpick"><div class="fu-lp-title">🧪 รายการตรวจที่จะนัด (เลือกได้ตามผู้รับบริการ)</div><div class="fu-lp-grid">${FU_LAB_MENU.map(o=>`<label class="fu-chip"><input type="checkbox" name="follow${g.m}Lab" value="${esc(o)}"${(FU_LAB_DEFAULT[g.m]||[]).includes(o)?' checked':''}><span>${esc(o)}</span></label>`).join('')}</div></div>`
      + `<div class="grid cols-2"><label>วันที่ตรวจจริง<input type="date" name="follow${g.m}Date"></label><label>เหตุผลที่ไม่ได้ตรวจ<input name="follow${g.m}Reason"></label></div>`
      + `<div class="lab-grid">${g.labs.map(([k,l])=>labItem(`follow${g.m}${k}`,l)).join('')}</div></section>`).join('');
}
// ---- Source patient (repeatable) ----
// Handled by the repeatable patient cards — must NOT be auto-generated from the "fields" sheet tab
const SOURCE_KEYS = new Set(['sourceName','sourceHn','sourceHiv','sourceHbsAg','sourceHcv','sourceRisk','sourceRiskDetail']);
function srcSeg(key, i, val){ const o=fieldOptions(key)||OPTIONS.testResult; return `<div class="segmented">${o.map(x=>`<label><input type="radio" name="sp_${key}_${i}" value="${esc(x)}"${x===val?' checked':''}><span>${esc(x)}</span></label>`).join('')}</div>`; }
function patientCard(p, i, total){ const risk=fieldOptions('sourceRisk')||OPTIONS.riskHistory; return `<div class="patient-card" data-idx="${i}"><div class="patient-head"><b>ผู้ป่วย/ผู้รับบริการ คนที่ ${i+1}</b><button type="button" class="btn ghost dark sp-remove"${total>1?'':' style="display:none"'}>ลบ</button></div><div class="grid cols-2"><label>ชื่อผู้ป่วย<input data-sp="name" value="${esc(p.name||'')}"></label><label>HN ผู้ป่วย<input data-sp="hn" value="${esc(p.hn||'')}"></label></div><div class="lab-grid"><div class="lab-item"><span>${esc(labLabel('sourceHiv','Anti HIV'))}</span>${srcSeg('sourceHiv',i,p.hiv)}</div><div class="lab-item"><span>${esc(labLabel('sourceHbsAg','HBs Ag'))}</span>${srcSeg('sourceHbsAg',i,p.hbsAg)}</div><div class="lab-item"><span>${esc(labLabel('sourceHcv','Anti HCV'))}</span>${srcSeg('sourceHcv',i,p.hcv)}</div></div><div class="grid cols-2"><label>ประวัติพฤติกรรมเสี่ยง<select data-sp="risk"><option value="">เลือก</option>${risk.map(x=>`<option${x===p.risk?' selected':''}>${esc(x)}</option>`).join('')}</select></label><label>รายละเอียดความเสี่ยง<input data-sp="riskDetail" value="${esc(p.riskDetail||'')}"></label></div></div>`; }
function renderSourcePatients(list){ const box=$('#sourcePatients'); if(!box)return; const arr=(list&&list.length)?list:[{}]; box.innerHTML=arr.map((p,i)=>patientCard(p,i,arr.length)).join(''); }
function collectSourcePatients(){ return $$('#sourcePatients .patient-card').map(card=>{ const val=s=>{ const el=card.querySelector(s); return el?(el.value||'').trim():''; }; const rv=key=>{ const c=card.querySelector(`input[name^="sp_${key}_"]:checked`); return c?c.value:''; }; const rs=card.querySelector('[data-sp="risk"]'); return { name:val('[data-sp="name"]'), hn:val('[data-sp="hn"]'), hiv:rv('sourceHiv'), hbsAg:rv('sourceHbsAg'), hcv:rv('sourceHcv'), risk:rs?rs.value:'', riskDetail:val('[data-sp="riskDetail"]') }; }); }
const BODYSITE_DEFAULT = ['มือซ้าย','มือขวา','ตาซ้าย','ตาขวา','ใบหน้า','อื่นๆ'];
function populateChecks() {
  const box = $('#bodySiteChoices'); if (!box) return;
  const opts = fieldOptions('bodySite') || BODYSITE_DEFAULT;
  const checked = new Set([...box.querySelectorAll('input:checked')].map(i => i.value));
  box.innerHTML = opts.map(o => `<label class="choice"><input type="checkbox" name="bodySite" value="${esc(o)}"${checked.has(o) ? ' checked' : ''}><span><b>${esc(o)}</b></span></label>`).join('');
}

function populateSelects() {
  SELECT_FIELDS.forEach(f => {
    const el = form.elements[f.name]; if (!el || !el.tagName) return;
    const isPos = (f.name === 'staffType');   // ตำแหน่ง: เก็บเป็นรหัส แสดงเป็น "รหัส – ไทย"
    const cur = isPos ? posCode(el.value) : el.value;
    const opts = fieldOptions(f.name) || OPTIONS[f.key] || [];
    el.innerHTML = `<option value="">${esc(f.placeholder)}</option>` + opts.map(o => {
      if (isPos) { const i = posInfo(o); if (i) return `<option value="${esc(i.code)}">${esc(i.code)} – ${esc(i.th)}</option>`; }
      return `<option value="${esc(o)}">${esc(o)}</option>`;
    }).join('');
    if (cur && ![...el.options].some(o => o.value === cur)) el.add(new Option(isPos ? posLabel(cur) : cur, cur));
    el.value = cur;
  });
}
function parseCSV(text) {
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(cur); cur = ''; }
    else if (c === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; }
    else if (c !== '\r') cur += c;
  }
  if (cur.length || row.length) { row.push(cur); rows.push(row); }
  return rows;
}
function optionsFromRows(rows) {
  if (!rows || rows.length < 2) return null;
  const keys = rows[0].map(h => HEADER_MAP[String(h).trim().toLowerCase()] || null);
  const cols = {};
  for (let r = 1; r < rows.length; r++) {
    keys.forEach((key, ci) => {
      if (!key) return;
      const v = (rows[r][ci] || '').trim();
      if (v) { (cols[key] ??= []); if (!cols[key].includes(v)) cols[key].push(v); }
    });
  }
  return Object.keys(cols).length ? cols : null;
}
function refreshOptionUI() { buildDynamicFields(); populateSelects(); populateChecks(); addDynamicFields(); reorderFieldsBySheet(); applyFieldConfig(); applySectionTitles(); setupOtherInputs(); updateDurationNote(); updateSoundex(); }
// "อื่นๆ" free-text: a select whose value — or a checkbox group whose "อื่นๆ" box —
// is chosen reveals a companion text input ({name}Other)
const OTHER_RE = /^อื่น\s*ๆ$/;
function otherCandidates() {
  const names = new Set();
  $$('select', form).forEach(s => { if (s.name && [...s.options].some(o => OTHER_RE.test((o.value || '').trim()))) names.add(s.name); });
  $$('input[type=checkbox]', form).forEach(c => { if (c.name && OTHER_RE.test((c.value || '').trim())) names.add(c.name); });
  return [...names];
}
function isOtherActive(name) {
  const el = form.elements[name];
  if (!el) return false;
  if (el.tagName === 'SELECT') return OTHER_RE.test((el.value || '').trim());
  const nodes = el.tagName ? [el] : [...el];
  return nodes.some(n => n.type === 'checkbox' && n.checked && OTHER_RE.test((n.value || '').trim()));
}
function setupOtherInputs() {
  $$('.dyn-other').forEach(n => n.remove());
  otherCandidates().forEach(name => {
    const cn = name + 'Other';
    if (!form.elements[cn]) {
      const anchor = ctrlWrapper(name);
      if (!anchor) return;
      const lab = document.createElement('label');
      lab.className = 'wide dyn-other';
      lab.innerHTML = `โปรดระบุ<input name="${esc(cn)}">`;
      anchor.insertAdjacentElement('afterend', lab);
    }
  });
  updateAllOther();
}
function updateOtherVisibility(name) {
  const comp = form.elements[name + 'Other'];
  if (!comp || !comp.closest) return;
  const w = comp.closest('label') || comp;
  w.classList.toggle('other-hidden', !isOtherActive(name));
}
function updateAllOther() { otherCandidates().forEach(updateOtherVisibility); }
function updateDurationNote() { const el = $('#durNote'); if (!el) return; const m = (FIELD_CFG.workMonths && FIELD_CFG.workMonths.label) || ''; el.textContent = (m && m !== 'เดือน') ? m : ''; }
const PAGE_BY_SECTION = { '1': 0, '2': 1, '3': 2, '4': 3, '5': 4 };
function renderField(f) {
  const label = esc(f.label || f.key), name = esc(f.key), t = f.type || 'text';
  const req = f.required ? ' required' : '';
  if (t === 'select') { const opts = fieldOptions(f.key) || f.options || OPTIONS[f.key] || []; return `<label class="dyn-extra">${label}<select name="${name}"${req}><option value="">เลือก</option>${opts.map(o => `<option value="${esc(o)}">${esc(o)}</option>`).join('')}</select></label>`; }
  if (t === 'textarea') { return `<label class="wide dyn-extra">${label}<textarea name="${name}" rows="3"${req}></textarea></label>`; }
  if (t === 'radio') { const opts = f.options || OPTIONS.testResult; return `<div class="lab-item wide dyn-extra"><span>${label}</span>${segmented(name, opts)}</div>`; }
  if (t === 'checkbox') { MULTI_FIELDS.add(f.key); const opts = f.options || []; return `<fieldset class="wide dyn-extra"><legend>${label}</legend><div class="choice-grid">${opts.map(o => `<label class="choice"><input type="checkbox" name="${name}" value="${esc(o)}"><span><b>${esc(o)}</b></span></label>`).join('')}</div></fieldset>`; }
  const it = (t === 'number' || t === 'date' || t === 'time') ? t : 'text';
  return `<label class="dyn-extra">${label}<input name="${name}" type="${it}"${req}></label>`;
}
// Outer flow-level wrapper of a field control (handles single controls and radio/checkbox groups)
function ctrlWrapper(name) {
  const el = form.elements[name];
  if (!el) return null;
  if (el.tagName) return el.closest('label,.lab-item,fieldset'); // single control
  const node = el[0]; if (!node) return null;                    // group: use its outer container, not the inner choice label
  return node.closest('fieldset,.lab-item,.consent-row,.followup') || node.closest('label');
}
// The wrapping element of an existing field with the largest order <= the new field's order (same section)
function referenceElementFor(f) {
  const cand = Object.entries(FIELD_CFG)
    .filter(([k, c]) => c.type !== 'section' && String(c.section) === String(f.section) && k !== f.key && (c.order || 0) <= (f.order || 0) && ctrlWrapper(k))
    .sort((a, b) => (b[1].order || 0) - (a[1].order || 0));
  for (const [k] of cand) { const w = ctrlWrapper(k); if (w) return w; }
  return null;
}
// Create form controls for sheet keys that have no matching field in the static form, inserted by ลำดับ
function addDynamicFields() {
  $$('.dyn-extra').forEach(n => n.remove());
  const news = Object.entries(FIELD_CFG)
    .filter(([k, c]) => c.type !== 'section' && !SOURCE_KEYS.has(k) && !form.elements[k])
    .map(([k, c]) => ({ key: k, ...c }))
    .sort((a, b) => (a.order || 0) - (b.order || 0));
  news.forEach(f => {
    const page = $$('.form-page')[PAGE_BY_SECTION[String(f.section)] ?? 0];
    if (!page) return;
    const ref = referenceElementFor(f);
    if (ref) { ref.insertAdjacentHTML('afterend', renderField(f)); }
    else { // no earlier field to anchor to -> start of the page's first grid, else end of page
      const grid = page.querySelector('.grid');
      if (grid) grid.insertAdjacentHTML('afterbegin', renderField(f));
      else page.insertAdjacentHTML('beforeend', renderField(f));
    }
  });
}
// Override section headings (title + subtitle) from rows whose ประเภท = "section"
function applySectionTitles() {
  Object.values(FIELD_CFG).forEach(c => {
    if (c.type !== 'section' || !c.section) return;
    const page = $$('.form-page')[PAGE_BY_SECTION[String(c.section)]];
    if (!page) return;
    const h2 = page.querySelector('.section-title h2'), pEl = page.querySelector('.section-title p');
    if (c.label && h2) h2.textContent = c.label;
    if (pEl && c.options && c.options.length) pEl.textContent = c.options.join(' ');
  });
}
// Reorder the field controls inside every grid to follow the sheet's ลำดับ (order) exactly.
// Runs after fields are built so both static and dynamic fields end up in sheet sequence.
function reorderFieldsBySheet() {
  const ord = key => { const c = FIELD_CFG[key]; return (c && c.order != null) ? c.order : Infinity; };
  $$('.form-page').forEach(page => {
    $$('.grid', page).forEach(grid => {
      const decorated = [...grid.children].map((el, i) => {
        const named = el.matches('[name]') ? el : el.querySelector('[name]');
        const key = named ? named.getAttribute('name') : null;
        return { el, i, ord: key ? ord(key) : Infinity };
      });
      decorated.sort((a, b) => {
        if (a.ord === b.ord) return a.i - b.i;
        if (a.ord === Infinity) return 1;
        if (b.ord === Infinity) return -1;
        return a.ord - b.ord;
      });
      decorated.forEach(d => grid.appendChild(d.el));
    });
  });
}
function parseFieldsRows(rows) {
  if (!rows || rows.length < 2) return null;
  const H = rows[0].map(h => String(h).trim());
  const ck = H.indexOf('key'), cl = H.indexOf('คำถาม'), co = H.indexOf('ตัวเลือก'), cr = H.indexOf('จำเป็น'), cs = H.indexOf('ส่วน'), cn = H.indexOf('ลำดับ'), ct = H.indexOf('ประเภท'), cst = H.indexOf('สถานะ');
  if (ck < 0) return null;
  const cfg = {};
  for (let r = 1; r < rows.length; r++) {
    const row = rows[r], key = (row[ck] || '').trim(); if (!key) continue;
    const c = {};
    if (cl >= 0) { const l = (row[cl] || '').trim(); if (l) c.label = l; }
    if (co >= 0) { const raw = (row[co] || '').trim(); if (raw && raw !== '(จากรายการในชีต)') { const o = raw.split('|').map(s => s.trim()).filter(Boolean); if (o.length) c.options = o; } }
    if (cr >= 0) c.required = /^(✓|ใช่|yes|true|1|จำเป็น|y)$/i.test((row[cr] || '').trim());
    if (cs >= 0) c.section = (row[cs] || '').trim();
    if (cn >= 0) c.order = Number(row[cn]) || 0;
    if (ct >= 0) c.type = ((row[ct] || 'text').trim() || 'text').toLowerCase();
    if (cst >= 0) { const s = (row[cst] || '').trim(); if (/ดึง|pull|auto|ดึงข้อมูล/i.test(s)) c.pull = true; else if (/ซ่อน|hide|ปิด|ไม่ใช้|ไม่แสดง/i.test(s)) c.hidden = true; else if (/ล็อก|lock|ยังไม่กรอก|ยังไม่|รอ|later|disable/i.test(s)) c.locked = true; }
    cfg[key] = c;
  }
  return Object.keys(cfg).length ? cfg : null;
}
function applyFieldConfig() {
  Object.entries(FIELD_CFG).forEach(([key, cfg]) => {
    const el = form.elements[key];
    // label rename (single controls only)
    if (el && el.tagName && cfg.label) {
      const lab = el.closest('label');
      if (lab) {
        const t = [...lab.childNodes].find(n => n.nodeType === 3 && n.textContent.trim());
        if (t) t.textContent = cfg.label; else lab.insertBefore(document.createTextNode(cfg.label), lab.firstChild);
      }
    }
    // show / hide / lock (ยังไม่ต้องกรอก) — works for single controls and radio/checkbox groups
    const wrap = ctrlWrapper(key);
    if (wrap) {
      wrap.classList.toggle('field-hidden', !!cfg.hidden);
      wrap.classList.toggle('field-locked', !!cfg.locked && !cfg.hidden);
    }
    // required: force off while hidden/locked so it never blocks บันทึก; otherwise honor the sheet
    const nodes = el ? (el.tagName ? [el] : [...el]) : [];
    nodes.forEach(n => {
      if (!n.tagName) return;
      if (cfg.hidden || cfg.locked) n.required = false;
      else if (cfg.required != null) n.required = !!cfg.required;
    });
  });
}
async function loadFieldsFromSheet() {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 6000);
    const res = await fetch(FIELDS_CSV_URL, { signal: ctrl.signal });
    clearTimeout(timer);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const cfg = parseFieldsRows(parseCSV(await res.text()));
    if (!cfg) return;
    FIELD_CFG = cfg;
    localStorage.setItem(FIELDS_CACHE_KEY, JSON.stringify(cfg));
    reconcileFieldStatus();
    if (dataMgrOpen()) renderDataMgr();
    if (!$('#editor').classList.contains('active')) { buildDynamicFields(); populateSelects(); populateChecks(); addDynamicFields(); reorderFieldsBySheet(); applyFieldConfig(); applySectionTitles(); setupOtherInputs(); updateDurationNote(); updateSoundex(); }
  } catch (e) { /* keep static labels / cached config */ }
}
async function loadOptionsFromSheet() {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 6000);
    const res = await fetch(SHEET_CSV_URL, { signal: ctrl.signal });
    clearTimeout(timer);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const cols = optionsFromRows(parseCSV(await res.text()));
    if (!cols) return;
    OPTIONS = { ...DEFAULT_OPTIONS, ...cols };
    localStorage.setItem(OPT_CACHE_KEY, JSON.stringify(OPTIONS));
    if (!$('#editor').classList.contains('active')) refreshOptionUI(); // don't disrupt an open form
  } catch (e) { /* keep built-in defaults / cached options */ }
}
function records() { try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || []; } catch { return []; } }
function persist(items) { localStorage.setItem(STORAGE_KEY, JSON.stringify(items)); }
function esc(v='') { return String(v).replace(/[&<>'"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c])); }
function thaiDate(v) { if(!v) return '—'; return new Intl.DateTimeFormat('th-TH',{dateStyle:'medium'}).format(new Date(`${v}T00:00:00`)); }
function thaiLongDate(v){ if(!v) return '.......................................'; const d=new Date(`${v}T00:00:00`); if(isNaN(d))return '.......................................'; return new Intl.DateTimeFormat('th-TH',{day:'numeric',month:'long',year:'numeric'}).format(d); }
// วันหยุดราชการไทย (YYYY-MM-DD) — ควรตรวจสอบ/ปรับปรุงรายปี (วันพระจันทรคติเปลี่ยนทุกปี)
const TH_HOLIDAYS=new Set([
  // 2568 (2025)
  '2025-01-01','2025-02-12','2025-04-06','2025-04-07','2025-04-13','2025-04-14','2025-04-15','2025-04-16','2025-05-01','2025-05-04','2025-05-05','2025-05-11','2025-05-12','2025-06-02','2025-06-03','2025-07-10','2025-07-11','2025-07-28','2025-08-11','2025-08-12','2025-10-13','2025-10-23','2025-12-05','2025-12-10','2025-12-31',
  // 2569 (2026)
  '2026-01-01','2026-01-02','2026-03-03','2026-04-06','2026-04-13','2026-04-14','2026-04-15','2026-05-01','2026-05-04','2026-05-31','2026-06-01','2026-06-03','2026-07-29','2026-07-30','2026-07-31','2026-07-28','2026-08-12','2026-10-13','2026-10-23','2026-12-05','2026-12-07','2026-12-10','2026-12-31',
  // 2570 (2027)
  '2027-01-01','2027-02-20','2027-02-22','2027-04-06','2027-04-13','2027-04-14','2027-04-15','2027-05-04','2027-05-20','2027-05-21','2027-06-03','2027-07-18','2027-07-19','2027-07-20','2027-07-28','2027-08-12','2027-10-13','2027-10-23','2027-12-05','2027-12-06','2027-12-10','2027-12-31',
]);
function toISOlocal(d){ return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); }
function isThNonWork(d){ const w=d.getDay(); if(w===0||w===6)return true; return TH_HOLIDAYS.has(toISOlocal(d)); }   // เสาร์-อาทิตย์ หรือวันหยุดราชการ
function prevWorkday(iso){ if(!iso)return iso; let d=new Date(iso+'T00:00:00'); if(isNaN(d))return iso; let g=0; while(isThNonWork(d)&&g<40){ d.setDate(d.getDate()-1); g++; } return toISOlocal(d); }
// วันนัดติดตาม: ครั้งที่ 1 = วันเกิดเหตุ (Day 0, ไม่เลื่อน), +1/+3/+6 เดือน แล้วเลื่อนมาก่อนถ้าตรงวันหยุด
function apptDates(r){ const base=r&&r.incidentDate?new Date(r.incidentDate+'T00:00:00'):null; const add=m=>{ if(!base||isNaN(base))return ''; const d=new Date(base); d.setMonth(d.getMonth()+m); return toISOlocal(d); }; return [add(0), (r&&r.follow1Appoint)||prevWorkday(add(1)), (r&&r.follow3Appoint)||prevWorkday(add(3)), (r&&r.follow6Appoint)||prevWorkday(add(6))]; }
// บัตรนัดติดตามผลเลือด (พิมพ์แจกผู้สัมผัส)
function apptCardHtml(r){
  const dts=apptDates(r);
  const code=String(r.soundex||'').trim();
  const boxes=code?[...code].map(ch=>`<span class="ac-box">${esc(ch)}</span>`).join(''):'<span class="ac-box">&nbsp;</span>'.repeat(8);
  const chk='<span class="ac-ck ac-on">☑</span>';
  const pick=(m,def)=>{ const a=r&&r['follow'+m+'Lab']; return (Array.isArray(a)&&a.length)?a:def; };
  const labsLine=arr=>(arr&&arr.length)?arr.map(x=>`${chk} ${esc(x)}`).join(' &nbsp; '):'<span class="ac-none">— ไม่นัดตรวจ —</span>';
  const rows=[
    {no:1,tests:labsLine(pick(1,FU_LAB_DEFAULT[1])),moth:'Month 1',di:1},
    {no:2,tests:labsLine(pick(3,FU_LAB_DEFAULT[3])),moth:'Month 3',di:2},
    {no:3,tests:labsLine(pick(6,FU_LAB_DEFAULT[6])),moth:'Month 6',di:3},
  ];
  const name=[r.staffName,r.staffName2].filter(x=>x&&String(x).trim()).join(' ').trim();
  const now=new Date();
  const printTs=new Intl.DateTimeFormat('th-TH',{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}).format(now);
  const issuer=String(r.apptIssuer||'').trim();
  const issuerTitle=String(r.apptIssuerTitle||'').trim();
  let adviceList=(Array.isArray(r.apptAdvice))?r.apptAdvice.slice():(r.apptAdvice===undefined?APPT_ADVICE.slice():[]);
  String(r.apptAdviceExtra||'').split('\n').map(s=>s.trim()).filter(Boolean).forEach(s=>adviceList.push(s));
  const advice=adviceList.map(a=>`<li>${esc(a)}</li>`).join('');
  return `<div class="appt-card">
    <div class="ac-top">
      <img class="ac-logo" src="assets/logo-sswh.png" alt="">
      <div class="ac-org"><div class="ac-org-name">โรงพยาบาลศรีสังวรสุโขทัย</div><div class="ac-org-unit">กลุ่มงานการพยาบาลด้านการควบคุมและป้องกันการติดเชื้อ (IC) · โทร 1324</div></div>
    </div>
    <div class="ac-title">บัตรนัดติดตามผลเลือด (ผู้สัมผัสเลือด/สารคัดหลั่ง)</div>
    <div class="ac-pt"><span>ชื่อ–สกุล <b>${esc(name||'.........................................')}</b></span><span>HN <b>${esc(r.staffHn||'..............')}</b></span></div>
    <div class="ac-code">CODE ${boxes}</div>
    <table class="ac-tbl"><tbody>${rows.map(row=>`<tr><td class="ac-tests">${row.tests}${row.moth?` <span class="ac-moth">(${row.moth})</span>`:''}</td><td class="ac-when"><b>ครั้งที่ ${row.no}</b> <span class="ac-date">${thaiLongDate(dts[row.di])}</span></td></tr>`).join('')}</tbody></table>
    ${adviceList.length?`<div class="ac-advice"><div class="ac-advice-h">📋 คำแนะนำสำหรับผู้รับบริการ</div><ul class="ac-check">${advice}</ul></div>`:''}
    <div class="ac-sign"><div class="ac-sign-box"><div class="ac-sign-line">${issuer?`<span class="ac-sign-name">${esc(issuer)}</span>`:''}</div><div class="ac-sign-cap">ผู้ออกใบนัด${issuerTitle?` · ตำแหน่ง ${esc(issuerTitle)}`:''}</div></div><div class="ac-print">พิมพ์เมื่อ ${esc(printTs)} น.</div></div>
    <div class="ac-foot"><img class="ac-foot-logo" src="assets/logo-ic.png" alt=""><span>รพ.ศรีสังวรสุโขทัย · กลุ่มงานการพยาบาลด้านการควบคุมและป้องกันการติดเชื้อ (IC) · โทร 1324 (ภายใน)</span></div>
  </div>`;
}
function isComplete(r) { return r.imported ? true : Boolean(r.follow6Date && (r.follow6HIV || r.follow6HbsAg || r.follow6HCV)); } // เคสนำเข้า (ทะเบียนเดิม) ถือว่าติดตามครบแล้ว
// นัดติดตามถัดไป: คำนวณจากวันเกิดเหตุ +1/+3/+6 เดือน ตามนัดที่ยังไม่มีผล; คืน null ถ้าครบแล้ว/ไม่มีวันเกิดเหตุ
function followDue(r){
  if(!r||!r.incidentDate) return null;
  const has1=!!(r.follow1HIV||r.follow1HCV), has3=!!(r.follow3HIV), has6=!!(r.follow6HIV||r.follow6HbsAg||r.follow6HCV);
  if(has6) return null;   // มีผลเดือน 6 = ติดตามครบ ไม่ต้องไล่นัด
  let months, label;
  if(!has1){months=1;label='เดือนที่ 1';} else if(!has3){months=3;label='เดือนที่ 3';} else {months=6;label='เดือนที่ 6';}
  const base=new Date(r.incidentDate+'T00:00:00'); if(isNaN(base)) return null;
  const due=new Date(base); due.setMonth(due.getMonth()+months);
  const today=new Date(); today.setHours(0,0,0,0);
  const days=Math.round((due-today)/86400000);
  return {label, dueISO:due.toISOString().slice(0,10), days, state:days<0?'overdue':(days<=14?'soon':'upcoming')};
}
// ควรอยู่ใน worklist ไล่นัดไหม: ยังติดตามไม่ครบ + เหตุเกิดไม่เกิน ~7 เดือน (ตัดเคสเก่าที่เลยรอบติดตาม)
function inFollowWorklist(r){ const fd=followDue(r); if(!fd) return false; const base=new Date((r.incidentDate||'')+'T00:00:00'); if(isNaN(base)) return false; const ageDays=Math.round((Date.now()-base)/86400000); return ageDays<=220; }
function followBadge(r){ const fd=followDue(r); if(!fd) return ''; if(fd.state==='overdue') return `<span class="due due-over">⚠ เลยกำหนด ${-fd.days} วัน</span>`; if(fd.state==='soon') return `<span class="due due-soon">⏰ อีก ${fd.days} วัน</span>`; return `<span class="due due-up">📅 ${thaiDate(fd.dueISO)}</span>`; }
function exposureLabel(r) { const value = Array.isArray(r.exposureType) ? r.exposureType.join(', ') : r.exposureType; return value || 'ไม่ระบุ'; }
// Prominent centered popup box (top layer). auto>0 = ปิดเองอัตโนมัติ (โหมด toast)
function showPopup(message, kind, auto){ const d=$('#popupBox'); if(!d){ const el=$('#toast'); if(el){el.textContent=message; el.classList.add('show'); clearTimeout(el._t); el._t=setTimeout(()=>el.classList.remove('show'),2600);} return; } const k=kind||'ok'; const ico={ok:'✓',warn:'!',error:'✕',info:'i',note:'i'}[k]||'✓'; $('#popupIco').textContent=ico; $('#popupIco').className='popup-ico '+k; $('#popupMsg').textContent=message; d.classList.toggle('auto', !!auto); if(d.open)d.close(); d.showModal(); clearTimeout(d._t); if(auto) d._t=setTimeout(()=>{ try{d.close();}catch(e){} }, auto); }
function popup(message, kind){ showPopup(message, kind||'ok', 0); }     // สำคัญ: ปิดเอง = ไม่ (มีปุ่มตกลง)
function toast(message){ showPopup(message, 'note', 1900); }            // ทั่วไป: กล่องกลางจอ ปิดเองใน ~2 วิ
$('#popupOk')&&($('#popupOk').onclick=()=>$('#popupBox').close());
// กล่องยืนยันสไตล์เดียวกับแอป (แทน confirm() ของเบราว์เซอร์) — คืนค่าเป็น Promise<boolean>
function confirmDialog(message, opts){ opts=opts||{}; const d=$('#confirmBox'); if(!d) return Promise.resolve(window.confirm(message)); const k=opts.kind||'warn'; const ico={ok:'✓',warn:'!',error:'✕',info:'i',ask:'?'}[k]||'?'; $('#confirmIco').textContent=ico; $('#confirmIco').className='popup-ico '+k; $('#confirmMsg').textContent=message; $('#confirmYes').textContent=opts.yes||'ยืนยัน'; $('#confirmNo').textContent=opts.no||'ยกเลิก'; if(d.open)d.close(); d.showModal(); return new Promise(res=>{ const done=v=>{ $('#confirmYes').onclick=null; $('#confirmNo').onclick=null; d.onclose=null; try{d.close();}catch(e){} res(v); }; $('#confirmYes').onclick=()=>done(true); $('#confirmNo').onclick=()=>done(false); d.onclose=()=>done(false); }); }
// กล่องกรอกข้อความสไตล์แอป (แทน prompt()) — คืนค่าเป็น Promise<string|null>; validate = ฟังก์ชันคืน error string หรือ '' ถ้าผ่าน
function promptDialog(message, opts){ opts=opts||{}; const d=$('#promptBox'); if(!d) return Promise.resolve(window.prompt(message, opts.value||'')); $('#promptMsg').textContent=message; const inp=$('#promptInput'); inp.value=opts.value||''; inp.placeholder=opts.placeholder||''; const err=$('#promptErr'); err.classList.add('hidden'); err.textContent=''; if(d.open)d.close(); d.showModal(); setTimeout(()=>{inp.focus();inp.select();},30); return new Promise(res=>{ const done=v=>{ $('#promptYes').onclick=null; $('#promptNo').onclick=null; inp.onkeydown=null; d.onclose=null; try{d.close();}catch(e){} res(v); }; const ok=()=>{ const v=inp.value.trim(); if(opts.validate){ const m=opts.validate(v); if(m){ err.textContent=m; err.classList.remove('hidden'); return; } } done(v); }; $('#promptYes').onclick=ok; $('#promptNo').onclick=()=>done(null); inp.onkeydown=e=>{ if(e.key==='Enter'){e.preventDefault();ok();} }; d.onclose=()=>done(null); }); }

let dashMode='records';      // dashboard viewing mode: 'records' | 'admin' | 'icn'
let followOnly=false;        // หน้าทะเบียน: กรองเฉพาะรายการที่ต้องไล่นัดติดตาม
let cardView=true;           // หน้าทะเบียน: มุมมองการ์ด (ค่าเริ่มต้น) / ตาราง
// section 4 (การรักษาเพื่อป้องกัน) not started yet -> a "new" incident awaiting ICN
function icnPending(r){ return !r.icnReviewed && !(r.staffHiv||r.staffHbsAg||r.staffAntiHbs||r.staffHcv||r.pepRegimen||r.hemoglobin||r.otherTreatment||r.noTreatmentReason); }
// ---- Overview charts (inline SVG/CSS, no external libraries) ----
const THMON_SHORT=['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'];
// พาเลทสีหลัก (ธีมแดง MOPH) สำหรับสีกราฟแบบหลายหมวด
const CAT_COLORS=['#C8102E','#E53935','#F25C54','#FF8A80','#FFC1C8','#B71C1C','#D32F2F','#FAD2D2','#BDBDBD'];
const sumVals=arr=>arr.reduce((s,d)=>s+(d.value||0),0);
function svgBars(data,color='#c8102e'){
  const w=460,h=220,pl=34,pr=12,pt=32,pb=30,iw=w-pl-pr,ih=h-pt-pb,max=Math.max(1,...data.map(d=>d.value)),bw=iw/data.length,total=sumVals(data);
  // เส้นแกน + เส้นกริด + สเกลค่า
  const nT=4; let grid='';
  for(let t=0;t<=nT;t++){ const gy=(pt+ih-ih*t/nT).toFixed(1), val=Math.round(max*t/nT);
    grid+=`<line x1="${pl}" y1="${gy}" x2="${w-pr}" y2="${gy}" class="grid"/><text x="${pl-6}" y="${(+gy+4).toFixed(1)}" text-anchor="end" class="ctick">${val}</text>`; }
  const axis=`<line x1="${pl}" y1="${pt}" x2="${pl}" y2="${pt+ih}" class="axis"/><line x1="${pl}" y1="${pt+ih}" x2="${w-pr}" y2="${pt+ih}" class="axis"/>`;
  const body=data.map((d,i)=>{ const bh=Math.round(ih*d.value/max),rw=Math.min(46,bw*0.6),x=pl+i*bw+(bw-rw)/2,y=pt+ih-bh,cx=(x+rw/2).toFixed(1);
    return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${rw.toFixed(1)}" height="${bh}" rx="6" fill="${color}"/>`
      +(d.value?`<text x="${cx}" y="${(y-16).toFixed(1)}" text-anchor="middle" class="cval">${d.value}</text><text x="${cx}" y="${(y-5).toFixed(1)}" text-anchor="middle" class="cpct">${pct(d.value,total)}%</text>`:'')
      +`<text x="${cx}" y="${pt+ih+18}" text-anchor="middle" class="clbl">${d.label}</text>`; }).join('');
  return `<svg viewBox="0 0 ${w} ${h}" class="chart-svg" preserveAspectRatio="xMidYMid meet">${grid}${axis}${body}</svg>`;
}
function svgDonut(data,cap='รายการ'){
  const size=170,thick=32,r=(size-thick)/2,cx=size/2,cy=size/2,C=2*Math.PI*r,total=data.reduce((s,d)=>s+d.value,0);
  let off=0; const src=total?data:[{value:1,color:'#eee'}];
  const segs=src.map(d=>{ const len=C*(total?d.value:1)/(total||1),s=`<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${d.color}" stroke-opacity=".82" stroke-width="${thick}" stroke-dasharray="${len.toFixed(2)} ${(C-len).toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}" transform="rotate(-90 ${cx} ${cy})"/>`; off+=len; return s; }).join('');
  return `<svg viewBox="0 0 ${size} ${size}" class="donut-svg">${segs}<text x="${cx}" y="${cy-2}" text-anchor="middle" class="donut-num">${total}</text><text x="${cx}" y="${cy+16}" text-anchor="middle" class="donut-cap">${cap}</text></svg>`;
}
function chartLegend(data){ const total=sumVals(data); return `<div class="legend">${data.map(d=>`<div class="li"><span class="sw" style="background:${d.color}"></span><span>${esc(d.label)}</span><span class="lv">${d.value} <em>(${pct(d.value,total)}%)</em></span></div>`).join('')}</div>`; }
function chartHBars(data,color='#c8102e'){ if(!data.length)return '<p class="chart-empty">ไม่มีข้อมูล</p>'; const max=Math.max(1,...data.map(d=>d.value)),total=sumVals(data); return `<div class="hbars">${data.map(d=>`<div class="hbar"><span class="hbar-lbl" title="${esc(d.label)}">${esc(d.label)}</span><div class="hbar-track"><div class="hbar-fill" style="width:${Math.max(14,d.value/max*100)}%">${d.value} · ${pct(d.value,total)}%</div></div></div>`).join('')}</div>`; }
function renderCharts(){
  const box=$('#dashCharts'); if(!box)return; const items=allRecords();
  if(!items.length){ box.innerHTML='<div class="chart-card" style="grid-column:1/-1"><p class="chart-empty">ยังไม่มีข้อมูลสำหรับสรุปภาพรวม</p></div>'; return; }
  const now=new Date(), months=[];
  for(let i=5;i>=0;i--){ const d=new Date(now.getFullYear(),now.getMonth()-i,1); months.push({y:d.getFullYear(),m:d.getMonth(),label:THMON_SHORT[d.getMonth()],value:0}); }
  const expo=[['ของแหลมคม','แหลมคม'],['ผิวหนังมีบาดแผล','ผิวหนัง'],['เยื่อบุ/เนื้อเยื่ออ่อน','เยื่อบุ'],['อื่น ๆ','อื่น']].map(([label,kw],i)=>({label,kw,color:CAT_COLORS[i],value:0}));
  const deptMap={};
  items.forEach(r=>{
    if(r.incidentDate){ const d=new Date(r.incidentDate+'T00:00:00'); if(!isNaN(d)){ const mo=months.find(x=>x.y===d.getFullYear()&&x.m===d.getMonth()); if(mo)mo.value++; } }
    const arr=Array.isArray(r.exposureType)?r.exposureType:(r.exposureType?[r.exposureType]:[]); expo.forEach(e=>{ if(arr.some(a=>String(a).includes(e.kw))) e.value++; });
    const dep=((r.department||'').trim())||'ไม่ระบุ'; deptMap[dep]=(deptMap[dep]||0)+1;
  });
  const topDept=Object.entries(deptMap).sort((a,b)=>b[1]-a[1]).slice(0,5).map(([label,value])=>({label,value}));
  const done=items.filter(isComplete).length;
  const status=[{label:'ติดตามครบ',color:'#2e9e5b',value:done},{label:'รอติดตาม',color:'#f0a500',value:items.length-done}];
  box.innerHTML =
     `<div class="chart-card"><h3>แนวโน้มอุบัติเหตุรายเดือน (6 เดือน)</h3>${svgBars(months)}</div>`
    +`<div class="chart-card"><h3>ชนิดการสัมผัส</h3><div class="donut-wrap">${svgDonut(expo,'ครั้ง')}${chartLegend(expo)}</div></div>`
    +`<div class="chart-card"><h3>หน่วยงาน 5 อันดับ</h3>${chartHBars(topDept)}</div>`
    +`<div class="chart-card"><h3>สถานะการติดตาม</h3><div class="donut-wrap">${svgDonut(status)}${chartLegend(status)}</div></div>`;
}
// ---- วิเคราะห์ / สถิติ : ตัวกรอง + กราฟ + รายงาน (ใช้ข้อมูลจากทะเบียน+นำเข้า) ----
const STATS_F={fy:'',q:'',mo:'',fac:'',dept:'',type:'',gender:'',age:''};
function feYear(iso){ if(!iso)return ''; const d=new Date(iso+'T00:00:00'); if(isNaN(d))return ''; const be=d.getFullYear()+543; return String(d.getMonth()>=9?be+1:be); } // ปีงบไทย ต.ค.–ก.ย.
function currentFY(){ return feYear(new Date().toISOString().slice(0,10)); }
// ปีงบของเคส: เรคคอร์ดจากชีตใช้คอลัมน์ "ปีงบ" ตรงๆ (ว่าง = ไม่นับ) — เรคคอร์ดในเครื่องคำนวณจากวันที่เกิดเหตุ
function fyOf(r){ if(r&&r.imported) return String(r.budgetYear||'').trim(); return feYear(r&&r.incidentDate); }
// ค่าเริ่มต้น: ส่วน = โรงพยาบาลศรีสังวรสุโขทัย, ปีงบ = ปีงบปัจจุบัน (มิติอื่นล้าง)
function statsApplyDefaults(){ STATS_F.fac='โรงพยาบาลศรีสังวรสุโขทัย'; STATS_F.fy=currentFY(); STATS_F.q=''; STATS_F.mo=''; STATS_F.dept=''; STATS_F.type=''; STATS_F.gender=''; STATS_F.age=''; }
statsApplyDefaults();
function quarterOf(iso){ if(!iso)return ''; const d=new Date(iso+'T00:00:00'); if(isNaN(d))return ''; const m=d.getMonth(); return m>=9?'Q1':(m<=2?'Q2':(m<=5?'Q3':'Q4')); } // ไตรมาสปีงบ
function monthOf(iso){ if(!iso)return ''; const d=new Date(iso+'T00:00:00'); if(isNaN(d))return ''; return THMON_SHORT[d.getMonth()]; }
function ageBand(a){ a=parseInt(a,10); if(isNaN(a))return 'ไม่ระบุ'; if(a<=30)return '20-30'; if(a<=40)return '31-40'; if(a<=50)return '41-50'; if(a<=60)return '51-60'; return '60+'; }
const AGE_BANDS=['20-30','31-40','41-50','51-60','60+','ไม่ระบุ'];
const QUARTERS=['Q1','Q2','Q3','Q4'];
const FACILITIES=['โรงพยาบาลศรีสังวรสุโขทัย','รพ.สต.'];
// แบ่ง "ส่วน" (สังกัด): รพ.สต./สอ./สสอ. = รพ.สต. ; ที่เหลือ = โรงพยาบาลศรีสังวรสุโขทัย
function facilityOf(r){ return /รพ\.?\s*สต|รพสต|สสอ|สอ\./.test((r.department||'')+' '+(r.workGroup||''))?'รพ.สต.':'โรงพยาบาลศรีสังวรสุโขทัย'; }
// ฐานการนับ: 1 เคส = ต้องมี "ปีงบ" (จากคอลัมน์ปีงบในชีต) เป็นเงื่อนไขแรกก่อน แล้วจึงต้องมี "ตำแหน่ง"
function countable(r){ return !!fyOf(r) && !!(String(r.staffType||'').trim()); }
function statsPool(){ return allRecords().filter(countable); }
// พาเลทสีหลัก (ธีมแดง MOPH) สำหรับสีกราฟแบบหลายหมวด
function colorize(arr){ return arr.map((d,i)=>({...d,color:CAT_COLORS[i%CAT_COLORS.length]})); }
function countBy(recs,fn){ const m={}; recs.forEach(r=>{ const vs=fn(r); (Array.isArray(vs)?vs:[vs]).forEach(v=>{ if(v)m[v]=(m[v]||0)+1; }); }); return m; }
function topData(map,limit){ let e=Object.entries(map).sort((a,b)=>b[1]-a[1]); if(limit)e=e.slice(0,limit); return e.map(([label,value])=>({label,value})); }
function statsMonths(recs){ const m=THMON_SHORT.map(label=>({label,value:0})); recs.forEach(r=>{ if(r.incidentDate){ const d=new Date(r.incidentDate+'T00:00:00'); if(!isNaN(d))m[d.getMonth()].value++; } }); return m; }
function statsQuarters(recs){ return QUARTERS.map(q=>({label:q,value:recs.filter(r=>quarterOf(r.incidentDate)===q).length})); }
function statsExpoArr(r){ return Array.isArray(r.exposureType)?(r.exposureType.length?r.exposureType:['ไม่ระบุ']):(r.exposureType?[r.exposureType]:['ไม่ระบุ']); }
function statsAgeData(recs){ return AGE_BANDS.map(b=>({label:b,value:recs.filter(r=>ageBand(r.age)===b).length})).filter(d=>d.value); }
// นิ้ว: 0=โป้ง 1=ชี้ 2=กลาง 3=นาง 4=ก้อย → กราฟแท่งตามลำดับนิ้ว
const FINGER_NAMES=['โป้ง','ชี้','กลาง','นาง','ก้อย'];
function fingerIndex(v){ v=String(v==null?'':v).trim(); if(/^[0-4]$/.test(v))return +v; for(let i=0;i<FINGER_NAMES.length;i++){ if(v.includes(FINGER_NAMES[i]))return i; } return -1; }
function fingerBarData(recs){ const cnt=[0,0,0,0,0]; recs.forEach(r=>{ (Array.isArray(r.fingerSite)?r.fingerSite:[r.fingerSite]).forEach(v=>{ const i=fingerIndex(v); if(i>=0)cnt[i]++; }); }); return FINGER_NAMES.map((nm,i)=>({label:nm,value:cnt[i]})); }
// เวร (ลำดับ เช้า/บ่าย/ดึก) และ เวลา (ช่วงชั่วโมง)
const SHIFT_ORDER=['เช้า','บ่าย','ดึก'];
function statsShift(recs){ const m=countBy(recs,r=>r.shift||''); const out=SHIFT_ORDER.map(s=>({label:s,value:m[s]||0})); Object.keys(m).forEach(k=>{ if(!SHIFT_ORDER.includes(k))out.push({label:k,value:m[k]}); }); return out.filter(d=>d.value); }
const TIME_BANDS=[['00–06',0,6],['06–12',6,12],['12–18',12,18],['18–24',18,24]];
function hourOf(t){ const m=String(t||'').match(/(\d{1,2})/); return m?+m[1]:-1; }
function statsTime(recs){ const c=TIME_BANDS.map(()=>0); recs.forEach(r=>{ const h=hourOf(r.incidentTime); if(h>=0&&h<24){ const i=TIME_BANDS.findIndex(b=>h>=b[1]&&h<b[2]); if(i>=0)c[i]++; } }); return TIME_BANDS.map((b,i)=>({label:b[0],value:c[i]})); }
function distinctVals(fn){ const s=new Set(); statsPool().forEach(r=>{ const v=fn(r); if(v)s.add(v); }); return [...s]; }
// ค่าใช้จ่าย
function costOf(r){ return Number(r.cost)||0; }
function totalCost(recs){ return recs.reduce((s,r)=>s+costOf(r),0); }
function baht(n){ return (Number(n)||0).toLocaleString('th-TH'); }
function costByData(recs,keyFn,limit){ const m={}; recs.forEach(r=>{ const k=keyFn(r)||'ไม่ระบุ'; m[k]=(m[k]||0)+costOf(r); }); let e=Object.entries(m).filter(([,v])=>v>0).sort((a,b)=>b[1]-a[1]); if(limit)e=e.slice(0,limit); return e.map(([label,value])=>({label,value})); }
function costByLabData(recs,limit){ const m={}; recs.forEach(r=>{ Object.entries(r.labCosts||{}).forEach(([k,v])=>{ m[k]=(m[k]||0)+(Number(v)||0); }); }); let e=Object.entries(m).filter(([,v])=>v>0).sort((a,b)=>b[1]-a[1]); if(limit)e=e.slice(0,limit); return e.map(([label,value])=>({label,value})); }
// ค่าใช้จ่ายตรวจติดตามเจาะเลือด รวมทุกเคส แยกตามครั้ง (FU0-FU4 เท่านั้น ไม่รวม Lab พื้นฐาน)
function fuCostData(recs){ const keys=[['fu0Cost','FU0'],['fu1Cost','FU1'],['fu2Cost','FU2'],['fu3Cost','FU3'],['fu4Cost','FU4']]; return keys.map(([k,label])=>({label,value:recs.reduce((s,r)=>s+(Number(r[k])||0),0)})).filter(x=>x.value>0); }
function chartMoneyBars(data){ if(!data.length)return '<p class="chart-empty">ไม่มีข้อมูลค่าใช้จ่าย</p>'; const max=Math.max(1,...data.map(d=>d.value)); return `<div class="hbars">${data.map(d=>`<div class="hbar"><span class="hbar-lbl" title="${esc(d.label)}">${esc(d.label)}</span><div class="hbar-track"><div class="hbar-fill" style="width:${Math.max(14,d.value/max*100)}%">฿${baht(d.value)}</div></div></div>`).join('')}</div>`; }
// รายการที่ผ่านตัวกรองวิเคราะห์ (ใช้ร่วมกับตารางทะเบียนในหน้าเดียว)
function matchStatsF(r){ return (!STATS_F.fy||fyOf(r)===STATS_F.fy)
 &&(!STATS_F.q||quarterOf(r.incidentDate)===STATS_F.q)
 &&(!STATS_F.mo||monthOf(r.incidentDate)===STATS_F.mo)
 &&(!STATS_F.fac||facilityOf(r)===STATS_F.fac)
 &&(!STATS_F.dept||(r.department||'')===STATS_F.dept)
 &&(!STATS_F.type||posCode(r.staffType)===STATS_F.type)
 &&(!STATS_F.gender||(r.gender||'')===STATS_F.gender)
 &&(!STATS_F.age||ageBand(r.age)===STATS_F.age); }
function statsFiltered(){ return statsPool().filter(matchStatsF); }
function renderStatsFilters(){
  const box=$('#statsFilters'); if(!box)return;
  const years=distinctVals(r=>fyOf(r)).sort();
  const sel=(id,label,opts)=>`<label class="sf"><span>${label}</span><select data-sf="${id}"><option value="">ทั้งหมด</option>${opts.map(o=>`<option value="${esc(o)}"${o===STATS_F[id]?' selected':''}>${esc(o)}</option>`).join('')}</select></label>`;
  // ส่วน (สังกัด) ลำดับแรก, ตามด้วย ปีงบ · ไตรมาส · เดือน
  box.innerHTML=sel('fac','ส่วน (สังกัด)',FACILITIES)+sel('fy','ปีงบ',years)+sel('q','ไตรมาส',QUARTERS)+sel('mo','เดือน',THMON_SHORT);
}
function statsFilterLabel(){ const p=[]; if(STATS_F.fy)p.push('ปีงบ '+STATS_F.fy); if(STATS_F.q)p.push(STATS_F.q); if(STATS_F.mo)p.push(STATS_F.mo); if(STATS_F.fac)p.push(STATS_F.fac); if(STATS_F.dept)p.push(STATS_F.dept); if(STATS_F.type)p.push(STATS_F.type); if(STATS_F.gender)p.push(STATS_F.gender); if(STATS_F.age)p.push('อายุ '+STATS_F.age+' ปี'); return p.length?p.join(' · '):'ทั้งหมด'; }
function renderStatsCharts(){
  const recs=statsFiltered(), total=recs.length, cost=totalCost(recs);
  const fyTxt=STATS_F.fy?`ปีงบ ${STATS_F.fy}`:'ทุกปีงบ';
  const hl=$('#statsHeadline'); if(hl) hl.innerHTML='';   // ลบหัวข้อสรุปออก
  const box=$('#statsCharts'); if(!box)return;
  const list=$('#statsList'); if(list)list.innerHTML='';   // รวมทุกกราฟไว้เป็นหมวดหมู่ในที่เดียว
  if(!total){ box.innerHTML='<div class="chart-card" style="grid-column:1/-1"><p class="chart-empty">ไม่มีข้อมูลตามตัวกรองนี้</p></div>'; return; }
  // ตัวช่วยสร้างการ์ด — หัวข้ออยู่คอลัมน์ซ้าย กราฟอยู่ขวา
  const card=(t,inner,cls='')=>`<div class="chart-card ${cls}"><div class="cc-head"><h3>${t}</h3></div><div class="cc-body">${inner}</div></div>`;
  const donutC=(t,d)=>card(t,`<div class="donut-wrap">${svgDonut(d,'ราย')}${chartLegend(d)}</div>`);
  const barsC=(t,d)=>card(t,svgBars(d));
  const hbarsC=(t,d)=>card(t,chartHBars(d));
  const moneyC=(t,d)=>card(t,chartMoneyBars(d));
  const group=(icon,title,cards,meta)=>`<section class="stats-group"><h2 class="stats-group-head"><span class="sg-ico">${icon}</span>${title}${meta?`<span class="sg-meta">${meta}</span>`:''}</h2><div class="charts">${cards}</div></section>`;
  const cntMeta=`จำนวน ${total} ราย`, costMeta=`จำนวน ${baht(cost)} บาท`;
  // ข้อมูลแต่ละมิติ
  const type=colorize(topData(countBy(recs,r=>posCode(r.staffType)||'ไม่ระบุ')));
  const fac=colorize(topData(countBy(recs,facilityOf)));
  const dept=topData(countBy(recs,r=>r.department||'ไม่ระบุ'),8);
  const gender=colorize(topData(countBy(recs,r=>r.gender||'ไม่ระบุ')));
  const age=statsAgeData(recs);
  const nature=colorize(topData(countBy(recs,r=>r.sharpType||'ไม่ระบุ')));
  const expo=topData(countBy(recs,statsExpoArr),8);
  const body=colorize(topData(countBy(recs,r=>r.bodySite)));
  const hand=colorize(topData(countBy(recs,r=>r.hand||'ไม่ระบุ')));
  const event=topData(countBy(recs,r=>r.incidentDescription||'ไม่ระบุ'),8);
  const labs=topData(countBy(recs,r=>r.labsDrawn),10);
  const costDept=costByData(recs,r=>r.department||'ไม่ระบุ',8);
  const leadCard=card(`ตำแหน่ง · ${esc(fyTxt)} <span class="ch-sub">(ฐานการนับหลัก)</span>`,`<div class="donut-wrap">${svgDonut(type,'ราย')}${chartLegend(type)}</div>`,'lead');
  box.innerHTML=
     group('👤','บุคลากร',
        leadCard+donutC('ส่วน (สังกัด)',fac)+hbarsC('หน่วยงาน (สูงสุด 8)',dept)+donutC('เพศ',gender)+barsC('ช่วงอายุ',age),cntMeta)
    +group('📅','ช่วงเวลา',
        barsC('ไตรมาส (ปีงบ)',statsQuarters(recs))+barsC('อุบัติเหตุรายเดือน',statsMonths(recs))+barsC('เวร',statsShift(recs))+barsC('เวลา (ช่วงชั่วโมง)',statsTime(recs)),cntMeta)
    +group('🩹','ลักษณะการสัมผัส & เหตุการณ์',
        donutC('ลักษณะเหตุ',nature)+hbarsC('การสัมผัส (สูงสุด 8)',expo)+donutC('ตำแหน่งสัมผัส',body)+donutC('มือ',hand)+barsC('นิ้วที่สัมผัส',fingerBarData(recs))+hbarsC('เหตุการณ์ (สูงสุด 8)',event)+hbarsC('Lab ที่เจาะ (สูงสุด 10)',labs),cntMeta)
    +group('💰','ค่าใช้จ่าย',
        moneyC('ตามหน่วยงาน (บาท)',costDept)+moneyC('ตาม Lab (บาท)',costByLabData(recs,10))+moneyC('ค่าตรวจติดตาม FU (บาท)',fuCostData(recs)),`รวม ${baht(cost)} บาท · ติดตาม FU1–FU4 ${baht(recs.reduce((s,r)=>s+(Number(r.followCost)||0),0))} บาท`);
}
function pct(n,t){ return t?(n/t*100).toFixed(1):'0.0'; }
function statsRepTable(title,data,total){ if(!data.length)return ''; return `<table class="rep-tbl"><caption>${esc(title)}</caption><thead><tr><th>รายการ</th><th>จำนวน</th><th>ร้อยละ</th></tr></thead><tbody>${data.map(d=>`<tr><td>${esc(d.label)}</td><td>${d.value}</td><td>${pct(d.value,total)}</td></tr>`).join('')}<tr class="rep-sum"><td>รวม</td><td>${total}</td><td>100.0</td></tr></tbody></table>`; }
function statsReportHtml(){
  const recs=statsFiltered(), total=recs.length, today=new Date().toISOString().slice(0,10), cost=totalCost(recs);
  const fac=topData(countBy(recs,facilityOf));
  const dept=topData(countBy(recs,r=>r.department||'ไม่ระบุ'));
  const type=topData(countBy(recs,r=>posCode(r.staffType)||'ไม่ระบุ'));
  const gender=topData(countBy(recs,r=>r.gender||'ไม่ระบุ'));
  const age=statsAgeData(recs);
  const quarter=statsQuarters(recs).filter(d=>d.value);
  const nature=topData(countBy(recs,r=>r.sharpType||'ไม่ระบุ'));
  const expo=topData(countBy(recs,statsExpoArr));
  const costDept=costByData(recs,r=>r.department||'ไม่ระบุ');
  return `<div class="a4-page rep-doc">
    <div class="rep-head"><img src="assets/logo-sswh.png" alt=""><div><b>โรงพยาบาลศรีสังวรสุโขทัย</b><small>กลุ่มงานการพยาบาลด้านการควบคุมและป้องกันการติดเชื้อ (IC)</small></div></div>
    <h1 class="rep-title">รายงานสรุปอุบัติเหตุสัมผัสเชื้อจากการปฏิบัติงาน</h1>
    <div class="rep-meta">ฐานการนับ ตำแหน่ง × ปีงบ · ตัวกรอง: ${esc(statsFilterLabel())} · รวม <b>${total}</b> ราย · ค่าใช้จ่ายรวม <b>฿${baht(cost)}</b> · วันที่พิมพ์ ${thaiDate(today)}</div>
    ${total?`<div class="rep-charts"><div><h4>ตำแหน่ง (ฐานการนับหลัก)</h4>${(()=>{const t=colorize(type);return `<div class="donut-wrap">${svgDonut(t,'ราย')}${chartLegend(t)}</div>`;})()}</div><div><h4>หน่วยงาน</h4>${chartHBars(topData(countBy(recs,r=>r.department||'ไม่ระบุ'),8))}</div></div>
    <div class="rep-tables">${statsRepTable('แยกตามตำแหน่ง',type,total)}${statsRepTable('แยกตามส่วน (สังกัด)',fac,total)}${statsRepTable('แยกตามหน่วยงาน',dept,total)}${statsRepTable('แยกตามไตรมาส',quarter,total)}${statsRepTable('แยกตามเพศ',gender,total)}${statsRepTable('แยกตามช่วงอายุ',age,total)}${statsRepTable('ลักษณะเหตุ',nature,total)}${statsRepTable('การสัมผัส',expo,total)}</div>
    <div class="rep-cost"><h4>ค่าใช้จ่ายตามหน่วยงาน</h4><table class="rep-tbl"><thead><tr><th>หน่วยงาน</th><th>บาท</th></tr></thead><tbody>${costDept.map(d=>`<tr><td>${esc(d.label)}</td><td>${baht(d.value)}</td></tr>`).join('')}<tr class="rep-sum"><td>รวม</td><td>${baht(cost)}</td></tr></tbody></table></div>`:'<p class="chart-empty">ไม่มีข้อมูลตามตัวกรองนี้</p>'}
    <div class="rep-foot">ผู้รายงาน ............................................ / ผู้ตรวจสอบ ............................................</div>
  </div>`;
}
function renderDashboard(query='') {
  let items = allRecords().filter(r=>!isJunkRec(r) && !isDemoRec(r)).sort((a,b)=>(b.incidentDate||'').localeCompare(a.incidentDate||'')); // ซ่อนรายการว่าง/ข้อมูลตัวอย่าง ทุกเครื่อง
  if(dashMode==='icn') items = items.filter(r=>Math.abs(daysFromToday(r.incidentDate))<=ICN_WINDOW_DAYS); // ICN: แสดงทุกเคสในช่วง ±7 วัน (ทั้งกรอก/ยังไม่กรอกส่วน 4) — ดูสถานะที่คอลัมน์สถานะ
  // ตัวกรองวิเคราะห์ (ปีงบ/หน่วยงาน/ตำแหน่ง/เพศ/อายุ) ใช้กับตาราง+กราฟในหน้าทะเบียน/แอดมิน
  const statsOn = (dashMode==='records'||dashMode==='admin');
  const followable = dashMode==='records';
  const followSrc = items;   // ก่อนกรองปีงบ — เพราะนัดติดตามข้ามปีงบได้
  const overdueN = followable ? followSrc.filter(r=>{const fd=followDue(r);return fd&&fd.state==='overdue'&&inFollowWorklist(r);}).length : 0;
  const soonN = followable ? followSrc.filter(r=>{const fd=followDue(r);return fd&&fd.state==='soon'&&inFollowWorklist(r);}).length : 0;
  if(followable && followOnly){ items = followSrc.filter(inFollowWorklist).sort((a,b)=>followDue(a).days-followDue(b).days); }  // โหมดไล่นัด: ข้ามตัวกรองปีงบ
  // 🅰️ รายการทะเบียน/แอดมิน แสดง "ทุกรายการ" เสมอ (ไม่ผูกตัวกรองปีงบที่ซ่อนในแดชบอร์ด) — ตัวกรองมีผลเฉพาะกราฟสถิติ
  const ftg=$('#followToggle'); if(ftg){ ftg.classList.toggle('hidden',!followable); ftg.classList.toggle('active',followOnly); ftg.textContent = followOnly ? '📋 แสดงทั้งหมด' : `📅 ไล่นัดติดตาม${overdueN?` (เลยกำหนด ${overdueN})`:(soonN?` (ใกล้ถึง ${soonN})`:'')}`; }
  const q=query.trim().toLowerCase();
  const filtered=items.filter(r=>[r.staffName,r.staffHn,r.soundex,r.location,r.incidentDescription].join(' ').toLowerCase().includes(q));
  $('#statTotal').textContent=items.length;
  $('#statPending').textContent=items.filter(r=>!isComplete(r)).length;
  const ym=new Date().toISOString().slice(0,7); $('#statMonth').textContent=items.filter(r=>(r.createdAt||'').slice(0,7)===ym).length;
  const statusCell=r=>dashMode==='icn'
    ? (icnPending(r)?'<span class="status">รอบันทึก</span>':'<span class="status done">บันทึกแล้ว</span>')
    : dashMode==='vct'
    ? (hasVct(r)?'<span class="status done">แนบแล้ว</span>':'<span class="status">ยังไม่แนบ</span>')
    : (()=>{ if(isComplete(r)) return '<span class="status done">ติดตามครบ</span>'; const fd=followDue(r); return `<span class="status">รอติดตาม</span>${fd?`<small class="due-line">${fd.label} • ${followBadge(r)}</small>`:''}`; })();
  const actionLabel=r=>dashMode==='icn'?(icnPending(r)?'กรอกส่วนที่ 4 →':'แก้ไขส่วนที่ 4 →'):(dashMode==='vct'?(hasVct(r)?'แก้ไข VCT →':'กรอก VCT →'):'ดูรายละเอียด →');
  const ovEl=$('#statOverdue'); if(ovEl) ovEl.textContent=overdueN;
  $('#recordRows').innerHTML=filtered.map(r=>{ const v=pdpaView(r); const badge=r.imported?'<span class="reg-badge" title="นำเข้าจากชีตทะเบียนเดิม">ชีต</span>':''; return `<tr><td><b>${thaiDate(r.incidentDate)}</b><small>${esc(r.incidentTime||'')} น.</small></td><td><b>${esc(v.staffName||'ไม่ระบุชื่อ')}</b>${badge}<small>${esc(posLabel(v.staffType))} ${v.staffHn?'• HN '+esc(v.staffHn):''}</small></td><td>${esc(exposureLabel(r))}<small>${esc(v.location||'')}</small></td><td>${statusCell(r)}</td><td class="row-actions"><button data-view="${r.id}">${actionLabel(r)}</button></td></tr>`; }).join('');
  // มุมมองการ์ด (อ่านง่าย โดยเฉพาะมือถือ)
  const cards=$('#recordCards'); if(cards){ cards.innerHTML=filtered.map(r=>{ const v=pdpaView(r); const regb=r.imported?'<span class="reg-badge">ชีต</span>':''; return `<button type="button" class="rec-card" data-view="${r.id}"><div class="rc-top"><span class="rc-date">${thaiDate(r.incidentDate)} • ${esc(r.incidentTime||'')} น.</span>${regb}</div><div class="rc-name">${esc(v.staffName||'ไม่ระบุชื่อ')}</div><div class="rc-sub">${esc(posLabel(v.staffType)||'—')}${v.staffHn?' • HN '+esc(v.staffHn):''}</div><div class="rc-exp">${esc(exposureLabel(r))}${v.location?' • '+esc(v.location):''}</div><div class="rc-foot">${statusCell(r)}<span class="rc-go">${actionLabel(r)}</span></div></button>`; }).join(''); }
  const cardOn = cardView && dashMode!=='icn';   // ICN ใช้ตารางปฏิบัติงานเดิม
  cards&&cards.classList.toggle('hidden',!cardOn);
  const tw=$('#recordRows').closest('.table-wrap'); if(tw) tw.classList.toggle('hidden',cardOn);
  const vtg=$('#viewToggle'); if(vtg){ vtg.classList.toggle('hidden',dashMode==='icn'||dashMode==='vct'); vtg.textContent=cardView?'▤ ตาราง':'▦ การ์ด'; }
  $('#emptyState').innerHTML = dashMode==='icn'
    ? '<b>ไม่มีรายการในช่วง 7 วัน</b><span>หน้านี้แสดงอุบัติเหตุช่วง ±7 วันจากวันนี้ (ดูสถานะว่ากรอกส่วนที่ 4 แล้วหรือยังที่คอลัมน์สถานะ)</span>'
    : '<b>ยังไม่มีรายการ</b><span>เริ่มบันทึกเหตุการณ์แรกเพื่อสร้างทะเบียนติดตาม</span>';
  $('#emptyState').classList.toggle('show',filtered.length===0);
  $('#dashCharts').classList.add('hidden');           // กราฟภาพรวมเดิม ถูกแทนด้วยกราฟวิเคราะห์ที่กรองได้
  if(statsOn) renderStatsCharts();
}
function showView(name){ $$('.view').forEach(v=>v.classList.toggle('active',v.id===name)); const tb=$('#topBack'); if(tb) tb.classList.toggle('hidden', name==='home'); window.scrollTo({top:0}); }
// ปุ่มกลับรวมบน topbar — เลือกการทำงานตามหน้าปัจจุบัน (ฟอร์มบันทึก → editorBack, หน้าอื่น → หน้าหลัก)
function globalBack(){ if($('#editor')&&$('#editor').classList.contains('active')) editorBack(); else goHome(); }
const STAFF_PAGES=[0,1,2], ADMIN_PAGES=[0,1,2,3,4], ICN_PAGES=[3];
const PAGES_BY_MODE={staff:STAFF_PAGES,admin:ADMIN_PAGES,icn:ICN_PAGES};
let formMode='staff';
let formDirty=false;   // มีการแก้ไขฟอร์มที่ยังไม่บันทึก
form.addEventListener('input', ()=>{ formDirty=true; });
// ทำให้ช่องที่กรอกข้อมูลแล้วมีพื้นหลังเข้มขึ้น (ดูออกง่ายว่าช่องไหนกรอกแล้ว)
function markFilled(el){ if(!el||!el.classList)return; const tag=el.tagName; if(tag!=='INPUT'&&tag!=='SELECT'&&tag!=='TEXTAREA')return; if(el.type==='checkbox'||el.type==='radio'||el.type==='hidden')return; el.classList.toggle('has-value', String(el.value||'').trim()!==''); }
function refreshFilledState(){ try{ form.querySelectorAll('input,select,textarea').forEach(markFilled); }catch(e){} }
form.addEventListener('input', e=>markFilled(e.target));
form.addEventListener('change', e=>markFilled(e.target));
function applyMode(mode){ formMode=mode; const pages=PAGES_BY_MODE[mode]||STAFF_PAGES; $$('.form-page').forEach((p,i)=>p.classList.toggle('active',pages.includes(i))); ['#steps','#prevBtn','#nextBtn'].forEach(s=>$(s).classList.add('hidden')); $('#saveBtn').classList.remove('hidden'); $('#viewPrevDoc').classList.toggle('hidden',mode!=='icn'); const eyebrow={admin:'ส่วนแอดมิน • ทุกส่วน (1-5)',icn:'ICN / เวรตรวจการ • ส่วนที่ 4'}[mode]||'FORM IC 1 • เจ้าหน้าที่ • ขั้นตอน 1-3'; const label={admin:'แก้ไข/จัดการข้อมูลได้ทุกส่วน (แอดมิน)',icn:'การรักษาเพื่อป้องกัน (ICN / เวรตรวจการ)'}[mode]||'กรอกข้อมูลให้ครบแล้วกดบันทึก (เจ้าหน้าที่)'; $('#formEyebrow').textContent=eyebrow; $('#stepLabel').textContent=label; $('#attachBlock')?.classList.toggle('hidden', !(mode==='admin'||mode==='icn')); $('#aiBlock')?.classList.toggle('hidden', mode!=='admin'); $('#summaryBlock')?.classList.toggle('hidden', mode!=='admin'); window.scrollTo({top:0}); }
function resetForm(){ form.reset(); form.id.value='';$('#formTitle').textContent='บันทึกเหตุการณ์ใหม่'; $('#saveState').textContent='ยังไม่บันทึก'; applyMode('staff'); renderSourcePatients([]); updateAllOther(); updateSoundex(); refreshFilledState(); setEditAttach(null); formDirty=false; }
let MULTI_FIELDS = new Set(['exposureType', 'bodySite', 'follow1Lab', 'follow3Lab', 'follow6Lab', 'apptAdvice']); // fields whose value is an array (checkbox groups)
function formDataObject(){ const fd=new FormData(form), out={}; for(const [k,v] of fd){ if(MULTI_FIELDS.has(k)){ (out[k]??=[]).push(v); } else out[k]=v.trim?.()??v; } MULTI_FIELDS.forEach(k=>{ if(!out[k]) out[k]=[]; }); out.sourcePatients=collectSourcePatients(); const p0=out.sourcePatients[0]||{}; out.sourceName=p0.name||''; out.sourceHn=p0.hn||''; out.sourceHiv=p0.hiv||''; out.sourceHbsAg=p0.hbsAg||''; out.sourceHcv=p0.hcv||''; out.sourceRisk=p0.risk||''; out.sourceRiskDetail=p0.riskDetail||'';
  out.attachments=EDIT_ATTACH.filter(a=>a&&(a.url||a.uploaded)).map(a=>({attachId:a.attachId,url:a.url||'',uploaded:!!a.uploaded,localUrl:a.localUrl||'',name:a.name,mime:a.mime}));   // ลิงก์(ถ้ามี) + attachId (ให้เซิร์ฟเวอร์ผูกลิงก์ตอนบันทึก) + พรีวิวในเครื่อง
  return out; }
function fillForm(record){ resetForm(); Object.entries(record).forEach(([k,v])=>{ const els=$$(`[name="${CSS.escape(k)}"]`,form); if(!els.length)return; if(Array.isArray(v)){ els.forEach(e=>e.checked=v.includes(e.value)); } else if(els[0].type==='radio'){ els.forEach(e=>e.checked=e.value===v); } else if(els[0].type==='checkbox'){ els[0].checked=(v===true||v==='1'||v==='true'||v===els[0].value); } else { let vv=(els[0].name==='staffType')?posCode(v):v; if(els[0].tagName==='SELECT'&&vv&&![...els[0].options].some(o=>o.value===vv)) els[0].add(new Option(els[0].name==='staffType'?posLabel(vv):vv,vv)); els[0].value=vv??''; } }); $('#formTitle').textContent='แก้ไขบันทึกเหตุการณ์'; $('#saveState').textContent=`แก้ไขล่าสุด ${thaiDate((record.updatedAt||record.createdAt||'').slice(0,10))}`; renderSourcePatients((record.sourcePatients&&record.sourcePatients.length)?record.sourcePatients:[{name:record.sourceName,hn:record.sourceHn,hiv:record.sourceHiv,hbsAg:record.sourceHbsAg,hcv:record.sourceHcv,risk:record.sourceRisk,riskDetail:record.sourceRiskDetail}]); updateAllOther(); updateSoundex(); refreshFilledState(); }

// ---- Signature pad: sign with finger / mouse in section 3, stored as a PNG data URL in field "sign" ----
let signCtx=null, signDrawing=false, signHasInk=false, signLast=null;
function signCanvas(){ return $('#signPad'); }
function signPos(c,e){ const r=c.getBoundingClientRect(); return { x:e.clientX-r.left, y:e.clientY-r.top }; }
function signSave(){ const c=signCanvas(); if(c&&form.elements.sign) form.elements.sign.value = signHasInk ? c.toDataURL('image/png') : ''; }
function clearSignPad(){ const c=signCanvas(); if(!c||!signCtx) return; signCtx.clearRect(0,0,c.clientWidth,c.clientHeight); signHasInk=false; if(form.elements.sign) form.elements.sign.value=''; }
function initSignPad(){
  const c=signCanvas(); if(!c) return;
  const cssW=c.clientWidth, cssH=c.clientHeight||200;
  if(!cssW) return;                    // canvas not visible yet (e.g. admin mode) — keep stored value untouched
  const dpr=window.devicePixelRatio||1;
  c.width=Math.round(cssW*dpr); c.height=Math.round(cssH*dpr);
  signCtx=c.getContext('2d');
  signCtx.setTransform(dpr,0,0,dpr,0,0);
  signCtx.lineWidth=2.2; signCtx.lineJoin='round'; signCtx.lineCap='round'; signCtx.strokeStyle='#1a1a1a';
  signCtx.clearRect(0,0,cssW,cssH);
  signHasInk=false;
  const data=form.elements.sign&&form.elements.sign.value;
  if(data){ signHasInk=true; const img=new Image(); img.onload=()=>{ try{ signCtx.drawImage(img,0,0,cssW,cssH); }catch(e){} }; img.src=data; }
}
function setupSignPad(){
  const c=signCanvas(); if(!c) return;
  if(form.elements.sign) form.elements.sign.required=false;
  c.addEventListener('pointerdown', e=>{ if(!signCtx) initSignPad(); if(!signCtx) return; signDrawing=true; signLast=signPos(c,e); signHasInk=true; c.setPointerCapture?.(e.pointerId); e.preventDefault(); });
  c.addEventListener('pointermove', e=>{ if(!signDrawing||!signCtx) return; const p=signPos(c,e); signCtx.beginPath(); signCtx.moveTo(signLast.x,signLast.y); signCtx.lineTo(p.x,p.y); signCtx.stroke(); signLast=p; e.preventDefault(); });
  const stop=()=>{ if(!signDrawing) return; signDrawing=false; signSave(); };
  c.addEventListener('pointerup',stop); c.addEventListener('pointercancel',stop); c.addEventListener('pointerleave',stop);
  const btn=$('#signClear'); if(btn) btn.onclick=clearSignPad;
  let rt; window.addEventListener('resize', ()=>{ clearTimeout(rt); rt=setTimeout(()=>{ if($('#editor').classList.contains('active')&&formMode!=='admin') initSignPad(); },200); });
}

// Detail view for ICN / เวรตรวจการ — focuses on ส่วนที่ 4 (การรักษาเพื่อป้องกัน)
function icnDetailHtml(r){ const item=(label,value)=>`<div><b>${label}</b>${esc(value||'—')}</div>`; const labs=(pairs)=>pairs.map(([k,l])=>item(l,r[k])).join('');
  return `<span class="eyebrow">ICN / เวรตรวจการ • ส่วนที่ 4</span><h2 class="detail-title">${esc(r.staffName||'ไม่ระบุชื่อ')}</h2>`
    + `<div class="detail-meta">${thaiDate(r.incidentDate)} เวลา ${esc(r.incidentTime||'—')} น. • ${esc(r.location||'ไม่ระบุสถานที่')}</div>`
    + `<section class="detail-section"><h4>ข้อมูลบุคลากร</h4><div class="detail-grid">${item('HN soundex code',r.hn)}${item('HN บุคลากร',r.staffHn)}${item('Soundex',r.soundex)}${item('หน่วยงาน',r.department)}</div></section>`
    + `<section class="detail-section"><h4>ผลตรวจเลือดบุคลากรทันที (Day 0)</h4><div class="detail-grid">${labs(staffLabNames)}${item('ประวัติพฤติกรรมเสี่ยง',[r.staffRisk,r.staffRiskDetail].filter(Boolean).join(' — '))}</div></section>`
    + `<section class="detail-section"><h4>การรักษาป้องกันด้วยยา (PEP)</h4><div class="detail-grid">${item('สูตรยา',r.pepRegimen)}${item('ขนาดยา / สูตรอื่น',r.pepDose)}${item('วันที่เริ่มยา',thaiDate(r.pepStart))}${item('หลังเกิดเหตุ (ชม.)',r.pepHours)}${item('วันที่สิ้นสุด',thaiDate(r.pepEnd))}${item('ผลการรับประทาน',r.pepOutcome)}${item('จำนวนวันที่รับประทาน',r.pepDays)}${item('ผลข้างเคียง / เหตุผลที่หยุดยา',r.pepNote)}</div></section>`
    + `<section class="detail-section"><h4>การรักษาอื่น / กรณีไม่ได้รับยา</h4><div class="detail-grid">${item('การรักษาอื่น ๆ',r.otherTreatment)}${item('เหตุผลที่ไม่ได้รับการรักษา',r.noTreatmentReason)}</div></section>`
    + `<section class="detail-section"><h4>ผล CBC และการทำงานของตับ/ไต</h4><div class="detail-grid">${baselineNames.map(([k,l])=>item(l,r[k])).join('')}</div></section>`;
}
function detailHtml(r, imported){ const item=(label,value)=>`<div><b>${label}</b>${esc(value||'—')}</div>`; const labs=(pairs)=>pairs.map(([k,l])=>item(l,r[k])).join(''); const _full=AUTH&&(AUTH.role==='admin'||AUTH.role==='sup'); const banner=imported?`<div class="reg-note">📄 รายการจากทะเบียนกลาง (แท็บ ${esc(REGISTRY_SHEET)})${_full?' — กดปุ่มแก้ไขด้านล่างเพื่อแก้แล้วบันทึกกลับได้':' — อ่านอย่างเดียว'}</div>`:''; return banner+`<span class="eyebrow">INCIDENT RECORD</span><h2 class="detail-title">${esc(r.staffName||'ไม่ระบุชื่อ')}</h2><div class="detail-meta">${thaiDate(r.incidentDate)} เวลา ${esc(r.incidentTime||'—')} น. • ${esc(r.location||'ไม่ระบุสถานที่')}</div><section class="detail-section"><h4>ข้อมูลเหตุการณ์</h4><div class="detail-grid">${item('HN บุคลากร',r.staffHn)}${item('Soundex',r.soundex)}${item('หน่วยงาน',r.department)}${item('กลุ่มงาน',r.workGroup)}${item('ตำแหน่ง',posLabel(r.staffType))}${item('ระยะเวลาปฏิบัติงาน',(r.workYears||r.workMonths)?`${r.workYears||0} ปี ${r.workMonths||0} เดือน`:'')}${item('ลักษณะอุบัติเหตุ',exposureLabel(r))}${item('อวัยวะที่สัมผัส',r.bodySite)}${item('การปฐมพยาบาล',r.firstAid)}</div><p>${esc(r.incidentDescription||'')}</p></section>${(()=>{const pl=(r.sourcePatients&&r.sourcePatients.length)?r.sourcePatients:[{name:r.sourceName,hn:r.sourceHn,hiv:r.sourceHiv,hbsAg:r.sourceHbsAg,hcv:r.sourceHcv,risk:r.sourceRisk,riskDetail:r.sourceRiskDetail}];return `<section class="detail-section"><h4>ผู้ป่วยต้นเหตุ (${pl.length})</h4>${pl.map((p,i)=>`<div class="detail-grid">${item('คนที่ '+(i+1)+' • ชื่อ/HN',[p.name,p.hn].filter(Boolean).join(' / '))}${item('Anti HIV',p.hiv)}${item('HBs Ag',p.hbsAg)}${item('Anti HCV',p.hcv)}${item('พฤติกรรมเสี่ยง',[p.risk,p.riskDetail].filter(Boolean).join(' — '))}</div>`).join('')}</section>`;})()}<section class="detail-section"><h4>ผลบุคลากร Day 0</h4><div class="detail-grid">${labs(staffLabNames)}</div></section><section class="detail-section"><h4>การรักษา</h4><div class="detail-grid">${item('สูตรยา',r.pepRegimen)}${item('ขนาดยา',r.pepDose)}${item('เริ่มยา',thaiDate(r.pepStart))}${item('ผลการรับประทาน',r.pepOutcome)}</div></section><section class="detail-section"><h4>การติดตาม</h4><div class="detail-grid">${item('เดือนที่ 1',`${thaiDate(r.follow1Date)} • HIV ${r.follow1HIV||'—'} • HCV ${r.follow1HCV||'—'}`)}${item('เดือนที่ 3',`${thaiDate(r.follow3Date)} • HIV ${r.follow3HIV||'—'}`)}${item('เดือนที่ 6',`${thaiDate(r.follow6Date)} • HIV ${r.follow6HIV||'—'} • HBsAg ${r.follow6HbsAg||'—'} • HCV ${r.follow6HCV||'—'}`)}</div></section>${(r.labBaseCost||r.fu0Cost||r.fu1Cost||r.fu2Cost||r.fu3Cost||r.fu4Cost)?`<section class="detail-section"><h4>ค่าใช้จ่ายตรวจติดตามเจาะเลือด (FU)</h4><div class="detail-grid">${item('Lab พื้นฐาน',r.labBaseCost?baht(r.labBaseCost)+' บาท':'')}${item('FU0',r.fu0Cost?baht(r.fu0Cost)+' บาท':'')}${item('FU1',r.fu1Cost?baht(r.fu1Cost)+' บาท':'')}${item('FU2',r.fu2Cost?baht(r.fu2Cost)+' บาท':'')}${item('FU3',r.fu3Cost?baht(r.fu3Cost)+' บาท':'')}${item('FU4',r.fu4Cost?baht(r.fu4Cost)+' บาท':'')}</div><div class="fu-sum">รวมค่าตรวจติดตาม FU1–FU4: <b>${baht(r.followCost||0)} บาท</b> • รวมทั้งหมดของเคส <b>${baht(r.cost||0)} บาท</b></div></section>`:''}${detailExtraBlock(r)}${r.sign?`<section class="detail-section sign-detail"><h4>ลงชื่อผู้ให้ความยินยอม</h4><img class="sign-img" src="${r.sign}" alt="ลายเซ็น">${r.consentDate?`<div class="detail-meta" style="margin-top:8px">วันที่ ${thaiDate(r.consentDate)}</div>`:''}</section>`:''}`; }

// ---- Official A4 document (Form IC 1) — one continuous form: page 1 (items 1–10, staff) + page 2 (items 11–16, admin) ----
const THAI_MONTHS=['มกราคม','กุมภาพันธ์','มีนาคม','เมษายน','พฤษภาคม','มิถุนายน','กรกฎาคม','สิงหาคม','กันยายน','ตุลาคม','พฤศจิกายน','ธันวาคม'];
const rHas = x => x!=null && x!=='';
const rT = s => `<span class="t">${s}</span>`;
const rFx = (v,fill) => `<span class="fx${fill?' fill':''}">${rHas(v)?esc(String(v)):''}</span>`;
const rFxN = v => `<span class="fx num">${rHas(v)?esc(String(v)):''}</span>`;
const rCk = on => `<span class="ck">(${on?'✓':'&nbsp;&nbsp;'})</span>`;
const rEq = (v,o) => String(v||'').trim()===o;
const rOpt = (val,o) => `<span class="opt">${rCk(rEq(val,o))} ${o}</span>`;
const rLabRow = (no,label,val) => `<div class="lrow"><span class="llbl">${no} ${label}</span>${['บวก','ลบ','ไม่ทราบ','ไม่ได้ตรวจ'].map(o=>rOpt(val,o)).join('')}</div>`;
const cbcCell = (label,val,unit,cls='') => `<div class="cbc-cell ${cls}"><span class="cl">${label}</span>${rFx(val)}<span class="cu">${unit}</span></div>`;
const rDparts = v => { if(!rHas(v)) return {d:'',m:'',y:''}; const d=new Date(v+'T00:00:00'); if(isNaN(d)) return {d:'',m:'',y:''}; return {d:d.getDate(), m:THAI_MONTHS[d.getMonth()], y:d.getFullYear()+543}; };
// Keys already placed by hand in the official Form IC 1 layout. Any sheet key NOT here is a
// field the user added later — it is auto-appended to the preview so nothing gets lost (realtime).
const DOC_KEYS = new Set(['department','workGroup','staffName','staffName2','soundex','staffHn','phone','line','age','gender','workYears','workMonths','staffType','staffTypeOther','incidentDate','incidentTime','location','exposureType','sharpType','exposureOther','incidentDescription','bodySite','fingerSite','firstAid','sourceName','sourceHn','sourceHiv','sourceHbsAg','sourceHcv','sourceRisk','sourceRiskDetail','understandsTesting','consentBloodTest','consentHivPep','consentHbvPep','staffRisk','staffRiskDetail','anxietyLevel','consentDate','sign','hn','staffHiv','staffHbsAg','staffAntiHbs','staffHcv','pepRegimen','pepDose','pepStart','pepHours','pepEnd','pepOutcome','pepDays','pepNote','otherTreatment','noTreatmentReason','hemoglobin','hematocrit','redCellMorphology','plateletCount','wbc','neutrophil','lymphocyte','monocyte','basophil','eosinophil','bandForm','creatinine','sgpt','sgot','follow1Date','follow1Reason','follow1HIV','follow1HCV','follow3Date','follow3Reason','follow3HIV','follow6Date','follow6Reason','follow6HIV','follow6HbsAg','follow6HCV','notes','doctorName']);
function extraFieldsBlock(r){
  const rows = Object.entries(FIELD_CFG||{})
    .filter(([k,c]) => c && c.type!=='section' && !DOC_KEYS.has(k) && !SOURCE_KEYS.has(k) && !/Other$/.test(k))
    .map(([k,c]) => ({ key:k, label:c.label||k, section:c.section||'', order:parseFloat(c.order)||0 }))
    .filter(f => { const v=r[f.key]; return rHas(v) && !(Array.isArray(v)&&v.length===0); })
    .sort((a,b) => String(a.section).localeCompare(String(b.section)) || a.order-b.order);
  if(!rows.length) return '';
  return `<div class="ln sub" style="margin-top:6px">${rT('ข้อมูลเพิ่มเติม')}</div>`
    + rows.map(f => { const v=r[f.key]; return `<div class="ln in1">${rT(f.label)}${rFx(Array.isArray(v)?v.join(', '):v,true)}</div>`; }).join('');
}
// ฟิลด์ที่หน้า "ดูรายละเอียด" แสดงไว้แล้ว (เพื่อไม่ให้ catch-all ซ้ำ)
const DETAIL_SHOWN = new Set(['staffName','staffName2','incidentDate','incidentTime','location','staffHn','soundex','department','workGroup','staffType','workYears','workMonths','exposureType','sharpType','exposureOther','bodySite','firstAid','incidentDescription','staffHiv','staffHbsAg','staffAntiHbs','staffHcv','pepRegimen','pepDose','pepStart','pepOutcome','follow1Date','follow1HIV','follow1HCV','follow3Date','follow3HIV','follow6Date','follow6HIV','follow6HbsAg','follow6HCV','labBaseCost','fu0Cost','fu1Cost','fu2Cost','fu3Cost','fu4Cost','followCost','cost','sign','consentDate']);
// แผนที่ ชื่อฟิลด์ → ป้ายไทย จากฟอร์มจริง (ครอบคลุมทั้งฟิลด์ static ใน HTML และฟิลด์ที่เพิ่มจาก config)
function formLabelMap(){
  const m={};
  try{ form.querySelectorAll('[name]').forEach(el=>{ const n=el.name; if(!n||m[n]||el.type==='hidden')return; const lb=fieldLabelFor(el); if(lb && lb!=='ช่องนี้' && lb!==n) m[n]=lb; }); }catch(e){}
  return m;
}
// แสดงทุกฟิลด์ที่กรอกไว้แต่ยังไม่โชว์ในส่วนหลักของหน้าดูรายละเอียด (ให้เห็นครบไม่ว่ามีคอลัมน์ในชีตหรือไม่)
function detailExtraBlock(r){
  const labels=formLabelMap();
  const rows=Object.keys(labels)
    .filter(k=> !DETAIL_SHOWN.has(k) && !SOURCE_KEYS.has(k) && !/Other$/.test(k))
    .map(k=>({key:k,label:labels[k]}))
    .filter(f=>{ const v=r[f.key]; return rHas(v) && !(Array.isArray(v)&&v.length===0); });
  if(!rows.length) return '';
  const it=(l,v)=>`<div><b>${esc(l)}</b>${esc(Array.isArray(v)?v.filter(Boolean).join(', '):(v||'—'))}</div>`;
  return `<section class="detail-section"><h4>ข้อมูลที่กรอกทั้งหมด</h4><div class="detail-grid">${rows.map(f=>it(f.label,r[f.key])).join('')}</div></section>`;
}
// Official document uses the committed same-origin logo assets so both A4 pages render reliably
function docHead(sub){ const cont=!!sub; return `<div class="doc-head"><span class="doc-formno">Form IC 1</span>${cont?'':'<img class="doc-logo-top" src="assets/logo-sswh.png" alt="" loading="eager">'}</div><h1 class="doc-title${cont?' cont':''}">แบบบันทึกและรายงานอุบัติเหตุในการให้บริการทางการแพทย์และสาธารณสุข${sub?` <span class="doc-sub">(${sub})</span>`:''}</h1>`; }
function docFoot(){ return `<div class="doc-logo-bottom"><img src="assets/logo-ic.png" alt="" loading="eager"><div class="ic-caption">กลุ่มงานการพยาบาลด้านการควบคุมและป้องกันการติดเชื้อ</div></div><div class="doc-foot">Version 2.0 วันที่ 04 สิงหาคม 2568</div>`; }
// scope 'admin' -> page 2 (items 11–16); anything else -> page 1 (items 1–10)
function reportA4Html(r, scope){ return scope==='admin' ? docPage2(r) : docPage1(r); }
// whole continuous case (both pages) for printing
function hasVct(r){ return !!(r && r.vct && Object.keys(r.vct).length); }
function fullDocHtml(r){ return `<div class="a4-page">${docPage1(r)}</div><div class="a4-page">${docPage2(r)}</div>${hasVct(r)?vctPagesHtml(r):''}${attachPagesHtml(r)}`; }
// ---- เอกสารแนบรายเรคคอร์ด (JPG / PDF / ปรินต์สกรีน) เก็บไฟล์ใน Google Drive, เก็บเฉพาะลิงก์ในเรคคอร์ด ----
let EDIT_ATTACH = [];   // ไฟล์แนบของเรคคอร์ดที่กำลังเปิดแก้ไข [{id,url,name,mime}]
function attachListOf(r){ return Array.isArray(r&&r.attachments)?r.attachments.filter(a=>a&&a.url):[]; }
function setEditAttach(r){ EDIT_ATTACH = Array.isArray(r&&r.attachments) ? r.attachments.map(a=>Object.assign({},a)) : []; renderAttachList(); }
const ATTACH_MAX=10;
function renderAttachList(){ const box=$('#attachList'); if(!box) return;
  const addBtn=$('.attach-add'); if(addBtn) addBtn.classList.toggle('hidden', EDIT_ATTACH.length>=ATTACH_MAX);
  if(!EDIT_ATTACH.length){ box.innerHTML='<div class="attach-empty">ยังไม่มีเอกสารแนบ</div>'; return; }
  box.innerHTML=EDIT_ATTACH.map((a,i)=>{ const img=/^image\//.test(a.mime||''); const src=a.localUrl||a.url; const hasLink=!!a.url; const okUp=hasLink||!!a.uploaded; const up=!!a.uploading;
    const thumb = (img&&src)?`<img src="${esc(src)}" alt="">`:`<span class="attach-ic">${/pdf/.test(a.mime||'')?'📄':'📎'}</span>`;
    const okBadge = okUp ? '<span class="attach-ok" title="อัปโหลดแล้ว">✓</span>' : '';
    const name = hasLink ? `<a href="${esc(a.url)}" target="_blank" rel="noopener">${esc(a.name||'ไฟล์แนบ')}</a>` : `<span>${esc(a.name||'ไฟล์แนบ')}</span>`;
    let meta;
    if(up){ const pct=a.pct||0; const lbl=a.stage==='verify'?'กำลังยืนยันผล…':('กำลังส่งไฟล์ '+pct+'%'); meta=`<div class="attach-prog"><div class="attach-bar"><span style="width:${pct}%"></span></div><small>${lbl}</small></div>`; }
    else if(hasLink){ meta=`<small class="attach-done">✅ อัปโหลดสำเร็จ • อยู่ใน Google Drive แล้ว</small>`; }
    else if(a.uploaded){ meta=`<small class="attach-pending">⏳ ส่งไฟล์แล้ว • จะผูกกับรายงานเมื่อกดบันทึก</small>`; }
    else { meta=`<small class="attach-pending">⏳ รอดำเนินการ</small>`; }
    const del = up ? '' : `<button type="button" class="attach-del" data-i="${i}" title="ลบ">✕</button>`;
    return `<div class="attach-item${up?' is-uploading':(okUp?'':' is-pending')}"><div class="attach-thumb">${thumb}${okBadge}</div><div class="attach-info">${name}${meta}</div>${del}</div>`;
  }).join(''); }
function attachPagesHtml(r){ const list=(Array.isArray(r&&r.attachments)?r.attachments:[]).filter(a=>a&&(a.url||a.localUrl||a.name)); if(!list.length) return '';
  const imgs=list.filter(a=>/^image\//.test(a.mime||'')); const others=list.filter(a=>!/^image\//.test(a.mime||''));
  let body=`<div class="rep-head"><h3>เอกสารแนบ</h3><small>${list.length} รายการ</small></div>`;
  if(imgs.length) body+=`<div class="attach-grid">`+imgs.map(a=>`<figure><img src="${esc(a.url||a.localUrl)}" alt=""><figcaption>${esc(a.name||'')}</figcaption></figure>`).join('')+`</div>`;
  if(others.length) body+=`<ul class="attach-files">`+others.map(a=>`<li>📄 ${a.url?`<a href="${esc(a.url)}" target="_blank" rel="noopener">${esc(a.name||'ไฟล์แนบ')}</a>`:esc(a.name||'ไฟล์แนบ')}</li>`).join('')+`</ul>`;
  return `<div class="a4-page attach-page">${body}</div>`;
}
function fileToBase64(file){ return new Promise((res,rej)=>{ const fr=new FileReader(); fr.onload=()=>{ const s=String(fr.result||''); const c=s.indexOf(','); res(c>=0?s.slice(c+1):s); }; fr.onerror=()=>rej(fr.error); fr.readAsDataURL(file); }); }
function fileToDataUrl(file){ return new Promise((res,rej)=>{ const fr=new FileReader(); fr.onload=()=>res(String(fr.result||'')); fr.onerror=()=>rej(fr.error); fr.readAsDataURL(file); }); }
const sleepMs=ms=>new Promise(r=>setTimeout(r,ms));
const UPLOADS_SHEET='ไฟล์อัปโหลด';
const UPLOADS_CSV_URL=`https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(UPLOADS_SHEET)}`;
// POST ไฟล์ผ่าน XHR: มีเปอร์เซ็นต์ตอนส่ง — คืน true ถ้าส่งไฟล์ครบ (upload สำเร็จ)
// เครือข่ายผู้ใช้อ่าน response กลับจาก script.google.com ไม่ได้ (CORS) จึงยืนยันด้วย "ส่งครบ" แทน (ไฟล์ถึง Drive แน่นอน เหมือนการบันทึกปกติ)
function xhrPostProgress(url, body, onProgress){
  return new Promise(resolve=>{ let done=false, sent=false; const fin=()=>{ if(!done){ done=true; resolve(sent); } };
    try{ const x=new XMLHttpRequest(); x.open('POST',url); x.setRequestHeader('Content-Type','text/plain;charset=utf-8');
      x.upload.onprogress=e=>{ if(e.lengthComputable){ if(onProgress) onProgress(e.loaded/e.total); if(e.loaded>=e.total) sent=true; } };   // ส่งครบ 100% = เซิร์ฟเวอร์ได้รับไฟล์ (บางเครือข่าย onload ไม่ยิง)
      x.upload.onload=()=>{ sent=true; if(onProgress) onProgress(1); };   // ส่ง body ครบแล้ว = เซิร์ฟเวอร์ได้รับไฟล์
      x.onload=fin; x.onerror=fin; x.ontimeout=fin; x.timeout=180000; x.send(body);
    }catch(e){ fin(); } });
}
// ส่ง JSON หนึ่งก้อน ลองซ้ำสูงสุด 3 ครั้ง — คืน true ถ้าส่ง body ครบ
async function postJsonSent(url, obj){ const body=JSON.stringify(obj); for(let a=1;a<=3;a++){ const ok=await xhrPostProgress(url, body, null); if(ok) return true; await sleepMs(700*a); } return false; }
// อัปโหลดแบบแบ่งชิ้น (chunked) — แต่ละชิ้นเล็ก ผ่านเครือข่ายที่สะดุดง่ายได้ดีกว่าส่งก้อนใหญ่ครั้งเดียว
// เซิร์ฟเวอร์ประกอบชิ้นแล้วบันทึกไฟล์ + ผูก attachId ลงชีตไฟล์อัปโหลด (uploadDone)
async function uploadAttachChunked(url, info, onProgress){
  const data=info.data||''; const CH=60000; const total=Math.max(1,Math.ceil(data.length/CH));
  const uploadId='u'+Date.now()+Math.floor(Math.random()*1e6);
  for(let i=0;i<total;i++){
    const chunk=data.slice(i*CH,(i+1)*CH);
    const ok=await postJsonSent(url,{action:'uploadChunk',uploadId,idx:i,chunk});
    if(!ok) return false;
    if(onProgress) onProgress((i+1)/(total+1));
  }
  await sleepMs(800);   // ให้เซิร์ฟเวอร์เก็บชิ้นสุดท้ายลง cache ให้ครบก่อนสั่งประกอบ
  const done=await postJsonSent(url,{action:'uploadDone',uploadId,total,name:info.name,mime:info.mime,attachId:info.attachId});
  if(onProgress) onProgress(1);
  return done;
}
// อ่าน "ชีตไฟล์อัปโหลด" ผ่าน CSV (ช่องทางที่เครือข่าย รพ. อ่านได้จริง) → Map: attachId → {url,name,mime}
async function fetchUploadsMap(){
  try{
    const ctrl=new AbortController(); const timer=setTimeout(()=>ctrl.abort(),8000);
    const res=await fetch(UPLOADS_CSV_URL+'&_='+Date.now(),{signal:ctrl.signal,cache:'no-store'}); clearTimeout(timer);
    if(!res.ok) return null;
    const rows=parseCSV(await res.text()); if(!rows||!rows.length) return new Map();
    const head=rows[0].map(h=>String(h||'').trim());
    const ai=head.indexOf('attachId'), ui=head.indexOf('url'), ni=head.indexOf('name'), mi=head.indexOf('mime');
    if(ai<0) return new Map();
    const map=new Map();
    for(let r=1;r<rows.length;r++){ const id=String(rows[r][ai]||'').trim(); if(id&&!map.has(id)) map.set(id,{url:String(rows[r][ui]||'').trim(),name:String(rows[r][ni]||'').trim(),mime:String(rows[r][mi]||'').trim()}); }
    return map;
  }catch(e){ return null; }
}
// ยืนยันว่าไฟล์ถึง Drive จริง — วนอ่านชีตไฟล์อัปโหลดจนเจอ attachId (หรือหมดเวลา) คืนลิงก์จริง
async function confirmUpload(attachId, timeoutMs){
  const deadline=Date.now()+(timeoutMs||50000);
  while(Date.now()<deadline){
    await sleepMs(4000);
    const map=await fetchUploadsMap();
    if(map && map.has(attachId)){ const e=map.get(attachId); if(e.url) return e; }
  }
  return null;
}
// แนบไฟล์: (1) ส่งแบบแบ่งชิ้น (2) ยืนยันผลจริงจากชีต แล้วดึงลิงก์จริงมาเลย — ไม่มีป๊อปอัปหลอก
async function onAttachFiles(files){
  const hook=getSheetHook();
  if(!hook){ popup('ยังไม่ได้เชื่อมต่อทะเบียนกลาง — แนบไฟล์ไม่ได้','warn'); return; }
  for(const f of files){
    if(EDIT_ATTACH.length>=ATTACH_MAX){ popup('⚠️ แนบได้สูงสุด '+ATTACH_MAX+' ไฟล์','warn'); break; }
    if(f.size>12*1024*1024){ popup('⚠️ ไฟล์ "'+f.name+'" ใหญ่เกิน 12MB','warn'); continue; }
    let mime=f.type||'application/octet-stream', name=f.name||'ไฟล์แนบ', data;
    const localUrl=/^image\//.test(f.type)?URL.createObjectURL(f):'';
    const attachId='at'+Date.now()+Math.floor(Math.random()*1e6);
    const item={attachId, url:'', uploaded:false, confirmed:false, localUrl, name, mime, uploading:true, pct:0, stage:'send'}; EDIT_ATTACH.push(item); renderAttachList(); formDirty=true;
    try{
      if(/^image\//.test(mime) && !/gif/.test(mime)){   // ย่อรูป (กว้างสุด 1024px JPEG) — ส่งเร็ว/เสถียรขึ้น
        const du=await fileToDataUrl(f); const small=await shrinkImageDataUrl(du,1024,'image/jpeg',0.6); data=small.slice(small.indexOf(',')+1); mime='image/jpeg'; item.mime=mime; if(!/\.jpe?g$/i.test(name)){ name=name.replace(/\.[^.]+$/,'')+'.jpg'; item.name=name; }
      } else { data=await fileToBase64(f); }
      // (1) ส่งไฟล์แบบแบ่งชิ้น (ทนเครือข่ายสะดุด)
      item.stage='send'; item.pct=0; renderAttachList();
      await uploadAttachChunked(hook, {attachId, name, mime, data}, frac=>{ item.pct=Math.min(90, Math.round(frac*90)); renderAttachList(); });
      // (2) ยืนยันผลจริงจากชีตไฟล์อัปโหลด — ดึงลิงก์จริง
      item.stage='verify'; item.pct=95; renderAttachList();
      const info=await confirmUpload(attachId, 50000);
      if(info && info.url){ item.url=info.url; item.uploaded=true; item.confirmed=true; item.uploading=false; item.stage=''; item.pct=100; renderAttachList(); toast('✅ อัปโหลด "'+name+'" สำเร็จ'); }
      else {
        // ยืนยันไม่ทันเวลา — ไฟล์มักถึง Drive แล้ว (ชีตอาจยังไม่อัปเดตทัน) → เก็บไว้ ให้เซิร์ฟเวอร์ผูกลิงก์ตอนบันทึก
        item.uploaded=true; item.confirmed=false; item.uploading=false; item.stage=''; item.pct=100; renderAttachList();
      }
    }catch(e){ const i=EDIT_ATTACH.indexOf(item); if(i>=0) EDIT_ATTACH.splice(i,1); renderAttachList(); popup('⚠️ เตรียมไฟล์ไม่สำเร็จ: '+((e&&e.message)||e),'error'); }
  }
}
function docPage1(r){
  const t=rT, fx=rFx, ck=rCk, eq=rEq, has=rHas, opt=rOpt, labRow=rLabRow;
  const exposure = Array.isArray(r.exposureType) ? r.exposureType : (r.exposureType?[r.exposureType]:[]);
  const hasExp = s => exposure.some(e => String(e).includes(s));
  const body = Array.isArray(r.bodySite) ? r.bodySite.join(', ') : (r.bodySite||'');
  const finger = Array.isArray(r.fingerSite) ? r.fingerSite.join(', ') : (r.fingerSite||'');
  const sharp = r.sharpType||'';
  const inc = rDparts(r.incidentDate), cd = rDparts(r.consentDate);
  const fullName = ((r.staffName||'')+' '+(r.staffName2||'')).trim();
  const stdTypes = [['แพทย์',/แพทย์|นายแพทย์/],['พยาบาล',/พยาบาล/],['พนักงานช่วยเหลือคนไข้',/พนักงานช่วยเหลือคนไข้/],['พนักงานช่วยการพยาบาล',/พนักงานช่วยการพยาบาล/]];
  const typeMatch = stdTypes.find(([k,re]) => re.test(posThai(r.staffType)||''));
  const crow = (label,val) => `<div class="crow"><span class="clbl">${label}</span><span class="opt">${ck(eq(val,'ใช่'))} ใช่</span><span class="opt">${ck(eq(val,'ไม่ใช่'))} ไม่ใช่</span></div>`;
  return `<div class="doc">`
    + docHead('')
    + `<div class="doc-body">`
    + `<div class="ln">${t('1. ชื่อหน่วยงาน')}${fx(r.department,true)}${t('โรงพยาบาลศรีสังวรสุโขทัย')}</div>`
    + `<div class="ln">${t('2. ชื่อบุคลากร')}${fx(r.staffName,true)}${t('นามสกุล')}${fx(r.staffName2,true)}</div>`
    + `<div class="ln in1">${t('Soundex code')}${fx(r.soundex)}${t('HN บุคลากร (ถ้าทราบ)')}${fx(r.staffHn)}${t('HN soundex code')}${fx(r.hn)}</div>`
    + `<div class="ln in1">${t('อายุ')}${fx(r.age)}${t('ปี  เพศ')}${fx(r.gender)}${t('ระยะเวลาปฏิบัติงาน')}${fx(r.workYears)}${t('ปี')}${fx(r.workMonths)}${t('เดือน')}</div>`
    + `<div class="ln in1">${t('เบอร์โทรศัพท์')}${fx(r.phone)}${t('ID Line')}${fx(r.line,true)}</div>`
    + `<div class="ln">${t('3. ประเภทบุคลากร')}</div>`
    + `<div class="ln in1 nowrap">${stdTypes.map(([ty])=>`<span class="opt">${ck(!!typeMatch&&typeMatch[0]===ty)} ${ty}</span>`).join('')}</div>`
    + `<div class="ln in1">${ck(!typeMatch&&has(r.staffType))} ${t('อื่น ๆ (ระบุ)')}${fx(!typeMatch?posThai(r.staffType):'',true)}</div>`
    + `<div class="ln">${t('4. อุบัติเหตุฯ ที่เกิดขึ้น วันที่')}${fx(inc.d)}${t('เดือน')}${fx(inc.m)}${t('พ.ศ')}${fx(inc.y)}${t('เวลา')}${fx(r.incidentTime)}${t('น.')}</div>`
    + `<div class="ln in1">${t('สถานที่')}${fx(r.location,true)}</div>`
    + `<div class="ln">${t('5. ลักษณะอุบัติเหตุฯ')}</div>`
    + `<div class="ln in1">${ck(hasExp('ของแหลมคม'))} ${t('ของแหลมคมที่ปนเปื้อนเลือดหรือสารคัดหลั่งจากผู้ป่วย ทิ่ม ตำ หรือ บาด')}</div>`
    + `<div class="ln in2 nowrap">${t('ระบุ')}<span class="opt">${ck(eq(sharp,'มีด'))} มีด</span><span class="opt">${ck(eq(sharp,'แก้ว'))} แก้ว</span><span class="opt">${ck(/เข็ม/.test(sharp))} เข็ม</span><span class="opt">${ck(eq(sharp,'เข็มมีรู'))} มีรู</span><span class="opt">${ck(eq(sharp,'เข็มแบบตัน'))} แบบตัน</span><span class="opt">${ck(eq(sharp,'อื่น ๆ'))} อื่น ๆ</span></div>`
    + `<div class="ln in1">${ck(hasExp('ผิวหนัง'))} ${t('ผิวหนังที่มีบาดแผล สัมผัสถูกเลือดหรือสารคัดหลั่งจากผู้ป่วย')}</div>`
    + `<div class="ln in1">${ck(hasExp('เยื่อบุ')||hasExp('เนื้อเยื่อ'))} ${t('เยื่อบุตา เนื้อเยื่ออ่อน สัมผัสถูกเลือดหรือสารคัดหลั่งจากผู้ป่วย')}</div>`
    + `<div class="ln in1">${ck(hasExp('อื่น'))} ${t('อื่น ๆ ระบุ')}${fx(r.exposureOther,true)}</div>`
    + `<div class="ln">${t('6. บรรยายลักษณะงานที่ปฏิบัติและอุบัติเหตุฯ ที่เกิดขึ้น')}</div>`
    + `<div class="ln in1">${fx(r.incidentDescription,true)}</div>`
    + `<div class="ln">${t('7. ตำแหน่งอวัยวะที่เกิดอุบัติเหตุฯ')}</div>`
    + `<div class="ln in1">${fx(body,true)}</div>`
    + (rHas(finger) ? `<div class="ln in1">${t('ตำแหน่งนิ้ว')}${fx(finger,true)}</div>` : '')
    + `<div class="ln">${t('8. การปฐมพยาบาลที่ได้รับ คือ')}</div>`
    + `<div class="ln in1">${fx(r.firstAid,true)}</div>`
    + `<div class="ln">${t('9. ผู้ป่วย/ผู้รับบริการมีผลการตรวจเลือดและประวัติ หลังเกิดอุบัติเหตุ')}</div>`
    + ((r.sourcePatients&&r.sourcePatients.length)?r.sourcePatients:[{name:r.sourceName,hn:r.sourceHn,hiv:r.sourceHiv,hbsAg:r.sourceHbsAg,hcv:r.sourceHcv,risk:r.sourceRisk,riskDetail:r.sourceRiskDetail}]).map((p,idx,a)=>`<div class="ln in1">${t((a.length>1?`(คนที่ ${idx+1}) `:'')+'ชื่อผู้ป่วย')}${fx(p.name)}${t('HN')}${fx(p.hn)}</div><div class="labs">${labRow('9.1','Anti HIV',p.hiv)}${labRow('9.2','HBs Ag',p.hbsAg)}${labRow('9.3','Anti HCV',p.hcv)}</div><div class="ln in1">${t('9.4 ประวัติพฤติกรรมเสี่ยง')}<span class="opt">${ck(eq(p.risk,'มี'))} มี ระบุ</span>${fx(p.riskDetail,true)}<span class="opt">${ck(eq(p.risk,'ไม่มี'))} ไม่มี</span><span class="opt">${ck(eq(p.risk,'ไม่ทราบ'))} ไม่ทราบ</span><span class="opt">${ck(eq(p.risk,'ไม่ได้ถาม'))} ไม่ได้ถาม</span></div>`).join('')
    + `<div class="cst">`
    +   `<div class="crow"><span class="clbl">${t('10. บุคลากรฯ ทราบถึงข้อดี ข้อเสีย ของการตรวจเลือด')}</span><span class="opt">${ck(eq(r.understandsTesting,'ใช่'))} ใช่</span><span class="opt">${ck(eq(r.understandsTesting,'ไม่ใช่'))} ไม่ใช่</span></div>`
    +   crow('บุคลากรฯ ยินยอมที่จะให้ตรวจเลือด', r.consentBloodTest)
    +   crow('บุคลากรฯ ยินดีรับการรักษาเบื้องต้นเพื่อป้องกันเชื้อ HIV', r.consentHivPep)
    +   crow('บุคลากรฯ ยินดีรับการรักษาเบื้องต้นเพื่อป้องกันเชื้อ Hepatitis B', r.consentHbvPep)
    + `</div>`
    + `<div class="ln">${t('ความรู้สึกวิตกกังวลต่อสถานการณ์ของตนเองในขณะนี้')}</div>`
    + `<div class="ln in1 nowrap"><span class="opt">${ck(eq(r.anxietyLevel,'ไม่เลย'))} ไม่เลย</span><span class="opt">${ck(eq(r.anxietyLevel,'มีบ้าง'))} มีบ้าง</span><span class="opt">${ck(eq(r.anxietyLevel,'มีค่อนข้างมาก'))} มีค่อนข้างมาก</span><span class="opt">${ck(eq(r.anxietyLevel,'มากที่สุด'))} มากที่สุด</span></div>`
    + `<div class="sig-row">`
    +   `<div class="sig-col"><div class="sig-sign">${sigSrc(r.sign)?`<img src="${sigSrc(r.sign)}" alt="">`:''}</div><div class="sig-cap">ลงชื่อ ............................................. (บุคลากร)</div><div class="sig-cap">( ${has(fullName)?esc(fullName):'............................................'} )</div><div class="sig-cap">วันที่ ${cd.d||'.....'} / ${cd.m||'..........'} / ${cd.y||'........'}</div></div>`
    +   `<div class="sig-col"><div class="sig-sign"></div><div class="sig-cap">ลงชื่อ ............................................. (แพทย์ผู้ดูแล)</div><div class="sig-cap">( ${has(r.doctorName)?esc(r.doctorName):'............................................'} )</div><div class="sig-cap">&nbsp;</div></div>`
    + `</div>`
    + `<div class="doc-note"><b>หมายเหตุ</b> &nbsp; การให้ยาป้องกัน ควรได้รับยาเร็วที่สุด (1 – 4 ชั่วโมง หลังเกิดเหตุการณ์) อย่างช้าไม่ควรเกิน 48 – 72 ชั่วโมง หลังเกิดอุบัติเหตุ</div>`
    + docFoot()
    + `</div></div>`;
}
function docPage2(r){
  const t=rT, fx=rFx, ck=rCk, eq=rEq, has=rHas, opt=rOpt, labRow=rLabRow;
  const ps=rDparts(r.pepStart), pe=rDparts(r.pepEnd), f1=rDparts(r.follow1Date), f3=rDparts(r.follow3Date), f6=rDparts(r.follow6Date);
  const complete4=/ครบ 4 สัปดาห์/.test(r.pepOutcome||''), sideEffect=eq(r.pepOutcome,'ครบ 4 สัปดาห์ มีผลข้างเคียง'), notComplete=eq(r.pepOutcome,'รับประทานไม่ครบ');
  return `<div class="doc">`
    + docHead('ต่อ')
    + `<div class="doc-body">`
    + `<div class="ln">${t('11. บุคลากรฯ มีผลการตรวจเลือดและประวัติหลังเกิดอุบัติเหตุทันที (Day 0)')}</div>`
    + `<div class="labs">${labRow('11.1','Anti HIV',r.staffHiv)}${labRow('11.2','HBs Ag',r.staffHbsAg)}${labRow('11.3','Anti HBs',r.staffAntiHbs)}${labRow('11.4','Anti HCV',r.staffHcv)}</div>`
    + `<div class="ln in1">${t('11.5 ประวัติพฤติกรรมเสี่ยง')}<span class="opt">${ck(eq(r.staffRisk,'มี'))} มี ระบุ</span>${fx(r.staffRiskDetail,true)}<span class="opt">${ck(eq(r.staffRisk,'ไม่มี'))} ไม่มี</span><span class="opt">${ck(eq(r.staffRisk,'ไม่ทราบ'))} ไม่ทราบ</span><span class="opt">${ck(eq(r.staffRisk,'ไม่ได้ถาม'))} ไม่ได้ถาม</span></div>`
    + `<div class="ln">${t('12. บุคลากรได้รับการรักษาเพื่อป้องกันการติดเชื้อคือ')}</div>`
    + `<div class="ln in1">${t('12.1 ยาที่ได้รับ')}<span class="opt">${ck(eq(r.pepRegimen,'TDF/3TC/DTG'))} TDF/3TC/DTG</span><span class="opt">${ck(eq(r.pepRegimen,'AZT/3TC/DTG'))} AZT/3TC/DTG</span><span class="opt">${ck(eq(r.pepRegimen,'อื่น ๆ'))} อื่น ๆ</span>${t('ระบุขนาดยา')}${fx(r.pepDose,true)}</div>`
    + `<div class="ln in2 nowrap">${t('วันที่เริ่มรับประทานยา วันที่')}${rFxN(ps.d)}${t('เดือน')}${fx(ps.m)}${t('พ.ศ')}${rFxN(ps.y)}${t('หลังเกิดอุบัติเหตุ')}${rFxN(r.pepHours)}${t('ชม.')}</div>`
    + `<div class="ln in2 nowrap">${t('ถึง วันที่')}${rFxN(pe.d)}${t('เดือน')}${fx(pe.m)}${t('พ.ศ')}${rFxN(pe.y)}</div>`
    + `<div class="ln in1">${t('12.2 ผลการรับประทานยา')}<span class="opt">${ck(complete4)} รับประทานครบ 4 สัปดาห์</span><span class="opt">${ck(eq(r.pepOutcome,'ครบ 4 สัปดาห์ ไม่มีผลข้างเคียง'))} ไม่มีผลข้างเคียง</span><span class="opt">${ck(sideEffect)} มีผลข้างเคียง ระบุ</span>${fx(sideEffect?r.pepNote:'',true)}</div>`
    + `<div class="ln in2">${ck(notComplete)} ${t('ไม่ครบ รับประทานได้')}${fx(notComplete?r.pepDays:'')}${t('วัน เหตุผลที่หยุดยา')}${fx(notComplete?r.pepNote:'',true)}</div>`
    + `<div class="ln in1">${t('12.3 การรักษาอื่น ๆ ระบุ')}${fx(r.otherTreatment,true)}</div>`
    + `<div class="ln in1">${t('12.4 ไม่ได้รับการรักษาเพื่อการป้องกัน เพราะ')}${fx(r.noTreatmentReason,true)}</div>`
    + `<div class="ln">${t('13. ในกรณีให้ยา ผลการตรวจเลือด')}</div>`
    + `<div class="ln in1">${t('13.1 เมื่อเริ่มได้รับยา (Day 0)')}</div>`
    + `<div class="ln in2 sub">${t('ผล CBC')}</div>`
    + `<div class="cbc-grid">`
      + cbcCell('Hemoglobin',r.hemoglobin,'mg%') + cbcCell('Hematocrit',r.hematocrit,'vol%') + cbcCell('WBC Count',r.wbc,'/cu.mm.')
      + cbcCell('Neutrophil',r.neutrophil,'%') + cbcCell('Lymphocyte',r.lymphocyte,'%') + cbcCell('Monocyte',r.monocyte,'%')
      + cbcCell('Basophil',r.basophil,'%') + cbcCell('Eosinophil',r.eosinophil,'%') + cbcCell('Band form',r.bandForm,'%')
      + cbcCell('Red cell morphology',r.redCellMorphology,'','free') + cbcCell('Platelet count',r.plateletCount,'/cu.mm.') + cbcCell('Creatinine',r.creatinine,'mg/dl (0.5–1.2)','free span2')
    + `</div>`
    + `<div class="ln in2 sub">${t('Liver function test')}</div>`
    + `<div class="cbc-grid">`
      + cbcCell('SGPT (ALT)',r.sgpt,'U/L (0–41)') + cbcCell('SGOT (AST)',r.sgot,'U/L (0–38)') + `<div class="cbc-cell"></div>`
    + `</div>`
    + `<div class="ln">${t('14. ผลการตรวจเลือดบุคลากร ในเดือนที่ 1 หลังเกิดอุบัติเหตุ วันที่')}${fx(f1.d)}${t('เดือน')}${fx(f1.m)}${t('พ.ศ')}${fx(f1.y)}</div>`
    + `<div class="labs">${labRow('14.1','Anti HIV',r.follow1HIV)}${labRow('14.2','Anti HCV',r.follow1HCV)}</div>`
    + `<div class="ln">${t('15. ผลการตรวจเลือดบุคลากร ในเดือนที่ 3 หลังเกิดอุบัติเหตุ วันที่')}${fx(f3.d)}${t('เดือน')}${fx(f3.m)}${t('พ.ศ')}${fx(f3.y)}</div>`
    + `<div class="labs">${labRow('15.1','Anti HIV',r.follow3HIV)}</div>`
    + `<div class="ln">${t('16. ผลการตรวจเลือดบุคลากร ในเดือนที่ 6 หลังเกิดอุบัติเหตุ วันที่')}${fx(f6.d)}${t('เดือน')}${fx(f6.m)}${t('พ.ศ')}${fx(f6.y)}</div>`
    + `<div class="labs">${labRow('16.1','Anti HIV',r.follow6HIV)}${labRow('16.2','HBsAg',r.follow6HbsAg)}${labRow('16.3','Anti HCV',r.follow6HCV)}</div>`
    + extraFieldsBlock(r)
    + docFoot()
    + `</div></div>`;
}
let pendingSave = null;
const APPENDED_IDS = new Set();   // เรคคอร์ดที่เขียนลงชีตแล้วในเซสชันนี้ (กันเขียนซ้ำ)
// เขียนเรคคอร์ดใหม่ลงแท็บทะเบียนกลาง 1 ครั้ง + แจ้งผลเป็นป๊อปอัพเดียวที่ชัดเจน (แยกจากบันทึกในเครื่อง)
function pushNewToSheet(data){
  if (!data || !data.id || data.imported || APPENDED_IDS.has(data.id)) return;
  if (isJunkRec(data)) return;   // VCT/ฟอร์มเปล่า (ไม่มีชื่อ/HN/soundex) ยังไม่นับเป็นรายใหม่ → ไม่ดันแถวว่างขึ้นชีต
  APPENDED_IDS.add(data.id);
  toast('⏳ กำลังส่งขึ้นทะเบียนกลาง…');
  appendRecordToSheet(data).then(res=>{
    if (res.ok || res.unverified){ [4000,13000,26000].forEach(t=>setTimeout(loadRegistryFromSheet,t)); }   // ดึงกลับจากชีตเพื่อให้ทุกเครื่องเห็นตรงกัน + เลิกค้างสำเนาในเครื่อง
    if (res.ok) popup('✅ บันทึกเรียบร้อย', 'ok');
    else if (res.skipped) { APPENDED_IDS.delete(data.id); popup('⚠️ ยังไม่ได้เชื่อมต่อทะเบียนกลาง\n\nข้อมูลยังไม่ถูกบันทึกเข้าระบบ กรุณาตรวจการเชื่อมต่อแล้วบันทึกอีกครั้ง', 'error'); }
    else if (res.unverified) popup('✅ บันทึกเข้าทะเบียนกลางแล้ว', 'ok');
    else { APPENDED_IDS.delete(data.id); popup('⚠️ บันทึกไม่สำเร็จ\n\nกรุณาลองใหม่อีกครั้ง', 'error'); }
  }).catch(e=>{ APPENDED_IDS.delete(data.id); });
}
function commitSave(data){
  const list = records(), now = new Date().toISOString();
  let isNew = false;
  if (editorReturn==='icn') data.icnReviewed = now;   // บันทึกจากหน้า ICN = ตรวจ/กรอกส่วนที่ 4 แล้ว → ออกจากรายการรอ (ไม่ว่ากรอกช่องไหน)
  if (data.id) { const i = list.findIndex(r => r.id === data.id); const prev = i>=0?list[i]:null; data.createdAt = prev?.createdAt || now; data.updatedAt = now; if (data.vct===undefined && prev?.vct) data.vct = prev.vct; if (i >= 0) list[i] = data; else list.push(data); }
  else { isNew = true; data.id = crypto.randomUUID?.() || `${Date.now()}-${Math.random()}`; data.createdAt = now; data.updatedAt = now; list.push(data); }
  persist(list); formDirty=false;
  if (isNew) pushNewToSheet(data);   // เขียนลงชีตทันทีที่สร้างเรคคอร์ดใหม่ (ครอบคลุมทั้งเส้นทาง VCT และบันทึกปกติ)
  else if (String(data.id||'').indexOf('sheet-')===0) pushUpdateToSheet(data);   // แก้ไขเรคคอร์ดจากชีต → เขียนกลับแถวเดิม (เช่น ICN กรอกส่วนที่ 4)
  else if (!isJunkRec(data) && !APPENDED_IDS.has(data.id)) pushNewToSheet(data);   // เคส VCT ก่อน: เรคคอร์ดในเครื่องที่เพิ่งมีข้อมูลจริง → ดันขึ้นชีตเป็นรายใหม่ (แจ้งเตือนถูกต้อง)
}
// เขียนทับแถวเดิมในชีต (ตามเลขลำดับที่) เมื่อแก้ไขเรคคอร์ดที่มาจากชีต — เช่น ICN/เวรตรวจการ กรอกส่วนที่ 4
function pushUpdateToSheet(data){
  const row = String(data.id||'').slice(6);
  if (!/^\d+$/.test(row)) return;   // ไม่มีเลขแถวชัดเจน → ข้าม เขียนกลับไม่ได้
  const who = ((data.staffName||'')+' '+(data.staffName2||'')).trim()||('แถว '+row);
  toast('⏳ กำลังบันทึกกลับทะเบียนกลาง…');
  updateRecordInSheet(data).then(res=>{
    if (res.ok || res.unverified){ [4000,13000,26000].forEach(t=>setTimeout(loadRegistryFromSheet,t)); }   // ดึงกลับให้ทุกเครื่องเห็นการแก้ไขตรงกัน
    if (res.ok) popup('✅ บันทึกเข้าทะเบียนกลางแล้ว', 'ok');
    else if (res.skipped) popup('⚠️ ยังไม่ได้เชื่อมต่อทะเบียนกลาง\n\nข้อมูลยังไม่ถูกบันทึกเข้าระบบ กรุณาตรวจการเชื่อมต่อแล้วบันทึกอีกครั้ง', 'error');
    else if (res.unverified) popup('✅ บันทึกเข้าทะเบียนกลางแล้ว', 'ok');
    else popup('⚠️ บันทึกไม่สำเร็จ\n\nกรุณาลองใหม่อีกครั้ง', 'error');
  }).catch(()=>{});
}

function download(filename, content, type){ const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob(['\ufeff',content],{type})); a.download=filename; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),500); }
function csvExport(){ const items=records(); if(!items.length)return toast('ยังไม่มีข้อมูลสำหรับส่งออก'); const columns=['incidentDate','incidentTime','staffName','staffHn','soundex','department','workGroup','staffType','location','exposureType','bodySite','sourceHiv','sourceHbsAg','sourceHcv','staffHiv','staffHbsAg','staffAntiHbs','staffHcv','pepRegimen','pepStart','follow1HIV','follow1HCV','follow3HIV','follow6HIV','follow6HbsAg','follow6HCV']; const quote=v=>`"${String(Array.isArray(v)?v.join('|'):v??'').replaceAll('"','""')}"`; download(`occupational-exposure-${new Date().toISOString().slice(0,10)}.csv`,[columns.join(','),...items.map(r=>columns.map(c=>quote(r[c])).join(','))].join('\n'),'text/csv;charset=utf-8'); }

reconcileFieldStatus(); buildDynamicFields(); populateSelects(); populateChecks(); addDynamicFields(); reorderFieldsBySheet(); applyFieldConfig(); applySectionTitles(); setupOtherInputs(); updateDurationNote(); updateSoundex(); renderSourcePatients([]); setupSignPad(); applyLogos(loadCachedLogoMap()); renderDashboard(); loadOptionsFromSheet(); loadFieldsFromSheet(); loadSoundexFromSheet(); loadLogoFromSheet(); loadFlowFromSheet(); loadMenuFromSheet(); loadVctFromSheet(); loadDocsFromSheet(); loadRegistryFromSheet(); loadUsersFromSheet(); startSheetSync();
form.addEventListener('change', e => { if (e.target.matches('select,input[type=checkbox]')) updateOtherVisibility(e.target.name); });
form.addEventListener('input', e => { if (e.target.name === 'staffName' || e.target.name === 'staffName2') updateSoundex(); });
let editorReturn='home';     // where the editor's back/save should return to
function setTab(name){ $$('#tabbar button').forEach(b=>b.classList.toggle('active', b.dataset.tab===name)); }
// ---- เข้าสู่ระบบ + บทบาท (บันทึกเหตุการณ์ไม่ต้องล็อกอิน; ทะเบียน/ICN/แอดมิน ต้องล็อกอิน) ----
const AUTH_KEY='icsswh-auth-v1';
const DEFAULT_AUTH_USERS={ icn:{pass:'10725',role:'admin',name:'แอดมิน'}, sup:{pass:'10725',role:'sup',name:'เวรตรวจการ'} };
// บัญชีจากแท็บ "users" ในชีต (ชื่อผู้ใช้ | รหัสผ่าน | บทบาท | ชื่อ | สถานะ) — ไม่มี/โหลดไม่ได้ ใช้ค่าเริ่มต้น
const USERS_CSV_URL=`https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&sheet=users`;
const USERS_CACHE_KEY='icsswh-users-cache-v1';
function loadCachedUsers(){ try{ const v=JSON.parse(localStorage.getItem(USERS_CACHE_KEY)); return (v&&typeof v==='object'&&Object.keys(v).length)?v:null; }catch{ return null; } }
let AUTH_USERS = loadCachedUsers() || {...DEFAULT_AUTH_USERS};
const PUBLIC_PERMS=['new'];                                   // ไม่ล็อกอิน: บันทึกเหตุการณ์เท่านั้น
const ROLE_PERMS={ admin:['new','records','icn','admin','vct'], sup:['new','records','icn','vct'], records:['new','records'] };
const ROLE_LABEL={ admin:'แอดมิน', sup:'เวรตรวจการ', records:'ทะเบียน' };
function userRoleKey(v){ v=String(v||'').trim().toLowerCase(); if(/admin|แอดมิน|ผู้ดูแล/.test(v))return 'admin'; if(/record|ทะเบียน/.test(v))return 'records'; return 'sup'; } // sup=เวรตรวจการ (ค่าปริยาย)
function parseUsersRows(rows){
  if(!rows||rows.length<2)return null;
  const H=rows[0].map(h=>String(h).trim());
  const idx=(...n)=>{ for(const x of n){ const i=H.indexOf(x); if(i>=0)return i; } return -1; };
  const cu=idx('ชื่อผู้ใช้','username','user'), cp=idx('รหัสผ่าน','password','pass'), cr=idx('บทบาท','role','สิทธิ์'), cn=idx('ชื่อ','name'), cs=idx('สถานะ','status'), ct=idx('ตำแหน่ง','position','title');
  if(cu<0||cp<0)return null;
  const out={};
  for(let r=1;r<rows.length;r++){ const row=rows[r]||[]; const u=String(row[cu]||'').trim().toLowerCase(), p=String(row[cp]||'').trim(); if(!u||!p)continue;
    if(cs>=0){ const s=String(row[cs]||'').trim().toLowerCase(); const on=/เปิด|on|active|ใช้|yes|true/.test(s); const off=/ปิด|off|disable|inactive|ระงับ|ไม่ใช้|false/.test(s); if(off&&!on)continue; }
    const role=userRoleKey(cr>=0?row[cr]:''); const name=cn>=0?String(row[cn]||'').trim():''; const title=ct>=0?String(row[ct]||'').trim():'';
    out[u]={pass:p, role, name:name||ROLE_LABEL[role]||role, title}; }
  return Object.keys(out).length?out:null;
}
async function loadUsersFromSheet(){ try{ const ctrl=new AbortController(); const t=setTimeout(()=>ctrl.abort(),6000); const res=await fetch(USERS_CSV_URL,{signal:ctrl.signal}); clearTimeout(t); if(!res.ok)return; const u=parseUsersRows(parseCSV(await res.text())); if(u){ AUTH_USERS=u; try{localStorage.setItem(USERS_CACHE_KEY,JSON.stringify(u));}catch(e){} } }catch{ /* keep cache/defaults */ } }
var AUTH=(()=>{ try{ return JSON.parse(sessionStorage.getItem(AUTH_KEY)); }catch{ return null; } })();  // var: hoisted กัน pdpaView อ้างก่อนประกาศตอนโหลด (TDZ)
let pendingNav=null;
function can(go){ return (AUTH?(ROLE_PERMS[AUTH.role]||[]):PUBLIC_PERMS).includes(go); }
function applyAuthUI(){
  const authed=!!AUTH;
  $('#loginBtn')&&$('#loginBtn').classList.toggle('hidden',authed);
  $('#logoutBtn')&&$('#logoutBtn').classList.toggle('hidden',!authed);
  const badge=$('#userBadge'); if(badge){ badge.classList.toggle('hidden',!authed); if(authed) badge.textContent=`👤 ${ROLE_LABEL[AUTH.role]||AUTH.role}`; }
  // ปุ่ม "ใส่ข้อมูลตัวอย่าง" ให้เห็นเฉพาะแอดมิน (กันผู้ใช้ทั่วไปกดโดนแล้วได้ข้อมูลสมมติ)
  const demo=$('#fillDemo'); if(demo) demo.classList.toggle('hidden', !(AUTH&&AUTH.role==='admin'));
}
function openLogin(){ const err=$('#loginErr'); if(err)err.classList.add('hidden'); $('#loginView').classList.remove('hidden'); const u=$('#loginForm'); if(u){u.reset(); setTimeout(()=>{try{u.user.focus();}catch(e){}},50);} }
function closeLogin(){ $('#loginView').classList.add('hidden'); pendingNav=null; }
function runPendingNav(){ const n=pendingNav; pendingNav=null; if(n&&n.type==='dash') openDashboard(n.mode); else goHome(); }
function doLogin(u,p){ const key=(u||'').trim().toLowerCase(); const acc=AUTH_USERS[key]; if(acc&&acc.pass===p){ AUTH={user:key,role:acc.role,name:acc.name,title:acc.title||''}; try{sessionStorage.setItem(AUTH_KEY,JSON.stringify(AUTH));}catch(e){} applyAuthUI(); $('#loginView').classList.add('hidden'); runPendingNav(); return true; } return false; }
function logout(){ AUTH=null; try{sessionStorage.removeItem(AUTH_KEY);}catch(e){} applyAuthUI(); goHome(); }
function goHome(){ showView('home'); setTab('home'); }
function icnFlowHtml(){
  const steps=(FLOW_STEPS&&FLOW_STEPS.length?FLOW_STEPS:DEFAULT_FLOW).slice()
    .sort((a,b)=>((parseFloat(a.section)||0)-(parseFloat(b.section)||0))||(a.order-b.order));
  const cell=(n,item)=>{ const parts=String(item).split('|'); const t=(parts[0]||'').trim(), d=(parts[1]||'').trim(); return `<div class="flow-step"><span class="n">${n}</span><div><b>${esc(t)}</b>${d?`<small>${esc(d)}</small>`:''}</div></div>`; };
  const groups=[], idx={};
  steps.forEach(s=>{ const key=String(s.section); if(!(key in idx)){ idx[key]=groups.length; groups.push({section:s.section,items:[]}); } groups[idx[key]].items.push(s); });
  const single=groups.length<=1;
  const body=groups.map(g=>{
    const flow=`<div class="flow">${g.items.map((s,i)=>cell(i+1,s.item)).join('<span class="flow-arrow">→</span>')}</div>`;
    if(single) return flow;
    const head=/^\d+$/.test(String(g.section).trim())?`ส่วนที่ ${esc(g.section)}`:esc(g.section);
    return `<div class="flow-group"><div class="flow-sub">${head}</div>${flow}</div>`;
  }).join('');
  return `<div class="flow-title">ขั้นตอนการทำงาน ICN / เวรตรวจการ</div>${body}`;
}
// ตัวอย่างใบส่งตรวจ LAB (เจ้าหน้าที่ / ผู้ป่วยต้นทาง)
function labReqHtml(kind){
  const staff = kind==='staff';
  const title = staff ? 'ใบส่งตรวจทางห้องปฏิบัติการ — เจ้าหน้าที่ผู้สัมผัส' : 'ใบส่งตรวจทางห้องปฏิบัติการ — ผู้ป่วยต้นทาง (Source)';
  const line=l=>`<div class="lr-line"><span class="lr-lb">${l}</span><span class="lr-dot"></span></div>`;
  const chk=t=>`<label class="lr-chk"><span class="lr-box"></span>${esc(t)}</label>`;
  const tests = staff ? ['Anti-HIV (rapid/CLIA)','HBsAg','Anti-HBs','Anti-HCV','CBC','Creatinine (Cr)','SGOT / SGPT (LFT)'] : ['Anti-HIV (rapid)','HBsAg','Anti-HCV'];
  return `<div class="a4-page lab-doc">
    <div class="lr-head"><img src="assets/logo-sswh.png" alt=""><div class="lr-org"><b>โรงพยาบาลศรีสังวรสุโขทัย</b><small>กลุ่มงานการพยาบาลด้านการควบคุมและป้องกันการติดเชื้อ (IC)</small></div><span class="lr-badge">ตัวอย่าง</span></div>
    <div class="lr-title">${title}</div>
    <div class="lr-grid">${line('ชื่อ - สกุล')}${line('HN')}${line('อายุ / เพศ')}${line(staff?'หน่วยงาน / ตำแหน่ง':'สิทธิการรักษา')}${line('วันที่ส่งตรวจ')}${line('แพทย์ / ผู้สั่งตรวจ')}</div>
    <div class="lr-sec">รายการตรวจ (Occupational Exposure — Z114)</div>
    <div class="lr-tests">${tests.map(chk).join('')}${chk('อื่น ๆ .......................................')}</div>
    <div class="lr-note">${staff?'ตรวจพื้นฐานก่อนเริ่มยา PEP (Day 0) และติดตามผลเดือนที่ 1, 3, 6 ตามแนวทาง':'ตรวจหาสถานะการติดเชื้อของผู้ป่วยต้นทาง เพื่อประเมินความเสี่ยงของผู้สัมผัส'}</div>
    <div class="lr-sign"><div>ผู้ส่งตรวจ ...........................................</div><div>วันที่ ................ / ................ / ................</div></div>
  </div>`;
}
function scaleLabDoc(){ const wrap=$('#icnPane .lab-view'); if(!wrap)return; const pg=wrap.querySelector('.a4-page'); if(!pg)return; const avail=wrap.clientWidth-4; const s=Math.min(1,avail/794); pg.style.transformOrigin='top left'; pg.style.transform=`scale(${s})`; wrap.style.height=(pg.offsetHeight*s+6)+'px'; }
function icnRenderPane(k){
  const pane=$('#icnPane'), panel=$('#dashboard .panel'); if(!pane)return;
  const isRecords = k==='records';
  if(panel) panel.classList.toggle('hidden', !isRecords);
  pane.classList.toggle('hidden', isRecords);
  if(isRecords){ pane.innerHTML=''; return; }
  if(k==='flow'){ const docs=docsFor('flow').concat(docsFor('doc')); pane.innerHTML=`<div class="notice admin-hint icn-flow icn-flowpane">${icnFlowHtml()}</div>`+docViewerHtml(docs); return; }
  const kind = k==='lab-staff'?'staff':'patient';
  const docs=docsFor(k);
  if(docs.length){ pane.innerHTML=docViewerHtml(docs); return; }
  pane.innerHTML=`<div class="lab-wrap"><div class="lab-actions"><span class="lab-hint">ตัวอย่างแบบฟอร์ม — พิมพ์หรือบันทึก PDF ไปใช้ได้</span><button type="button" class="btn ghost dark" data-labprint="${kind}">🖨 พิมพ์แบบฟอร์ม</button></div><div class="a4-viewport lab-view">${labReqHtml(kind)}</div></div>`;
  requestAnimationFrame(scaleLabDoc);
}
function icnSelectTab(k){ $$('.icn-tab').forEach(t=>t.classList.toggle('active', t.dataset.icntab===k)); icnRenderPane(k); }
function openDashboard(mode){ const m=mode||'records'; if(!can(m)){ if(!AUTH){ pendingNav={type:'dash',mode:m}; openLogin(); } else popup('บทบาท “'+(ROLE_LABEL[AUTH.role]||AUTH.role)+'” ไม่มีสิทธิ์เข้าส่วนนี้','warn'); return; } dashMode=m; followOnly=false; const admin=dashMode==='admin', icn=dashMode==='icn', vct=dashMode==='vct';
  $('#adminBar').classList.toggle('hidden',!admin);
  const hint=$('#adminHint');
  hint.classList.toggle('hidden', dashMode==='records' || icn);
  hint.className = 'notice admin-hint'+((dashMode==='records'||icn)?' hidden':'');
  hint.innerHTML = admin ? '<b>โหมดแอดมิน</b><span>แสดงรายการทั้งหมด เลือกรายการเพื่อแก้ไข/จัดการข้อมูลได้ทุกส่วน (1-5)</span>' : (vct ? '<b>VCT / คัดกรอง Z114</b><span>เลือกผู้รับบริการเพื่อกรอกเอกสารแนบ VCT — ข้อมูลชื่อ/HN/อายุ/ผลตรวจจะดึงจากรายการอัตโนมัติ</span>' : '');
  $('#icnTabs').classList.toggle('hidden', !icn);
  if(icn){ icnSelectTab('records'); } else { const pn=$('#icnPane'); if(pn)pn.classList.add('hidden'); }
  const pnl=$('#dashboard .panel'); if(pnl)pnl.classList.remove('hidden');
  // ตัวกรอง+กราฟวิเคราะห์ ฝังอยู่ในหน้าทะเบียน/แอดมิน (หน้าเดียวกับตาราง)
  const showStats = dashMode==='records'||admin;
  $('#statsPane').classList.toggle('hidden',!showStats);
  if(showStats) renderStatsFilters();
  $('#dashEyebrow').textContent=admin?'ADMIN':(icn?'ICN':(vct?'VCT':'RECORDS'));
  $('#dashTitle').textContent=admin?'ส่วนแอดมิน — การรักษาและติดตามผล':(icn?'ICN / เวรตรวจการ — การรักษาเพื่อป้องกัน (ส่วนที่ 4)':(vct?'VCT / คัดกรอง Z114 — เอกสารแนบ':'ทะเบียนอุบัติเหตุ'));
  $('#panelEyebrow').textContent=icn?'ICN':(vct?'VCT':'RECORDS');
  $('#panelTitle').textContent=icn?'รายการอุบัติเหตุ (ส่วนที่ 4)':(vct?'เลือกผู้รับบริการ':'รายการอุบัติเหตุ');
  $('.stats').classList.toggle('hidden',icn||vct); // hide the overview stat tiles in ICN/VCT mode
  showView('dashboard'); renderDashboard($('#search').value); setTab(icn?'icn':(dashMode==='records'?'records':'')); }
function openStaffNew(){ editorReturn='home'; resetForm(); showView('editor'); initSignPad(); setTab('new'); }
function openStaffEdit(r){ editorReturn='records'; fillForm(r); applyMode('staff'); showView('editor'); initSignPad(); setEditAttach(r); }
function openAdminEdit(r){ editorReturn='admin'; fillForm(r); applyMode('admin'); $('#formTitle').textContent='แก้ไข/จัดการข้อมูลทั้งหมด'; showView('editor'); initSignPad(); setEditAttach(r); }
function openIcnEdit(r){ editorReturn='icn'; fillForm(r); applyMode('icn'); $('#formTitle').textContent='การรักษาเพื่อป้องกัน (ส่วนที่ 4)'; showView('editor'); setEditAttach(r); }
// แก้ไขเต็มทุกส่วน (1-5) — สำหรับแอดมิน/เวรตรวจการ; กลับไปหน้าเดิมที่มีสิทธิ์เข้า
function openFullEdit(r){ editorReturn=(dashMode==='admin'||dashMode==='icn'||dashMode==='records')?dashMode:'records'; fillForm(r); applyMode('admin'); $('#formTitle').textContent='แก้ไข/เติมข้อมูลทั้งหมด'; showView('editor'); initSignPad(); setEditAttach(r); }
// เลือกโหมดแก้ไขตามบทบาท: แอดมิน+เวรตรวจการ = เต็มทุกส่วน, อื่น ๆ = ตามหน้าที่อยู่
function chooseEdit(r){ const role=AUTH&&AUTH.role; if(role==='admin'||role==='sup'){ openFullEdit(r); return; } if(dashMode==='admin')openAdminEdit(r); else if(dashMode==='icn')openIcnEdit(r); else openStaffEdit(r); }
// ---- VCT / คัดกรอง Z114 (เอกสารแนบ) ----
const VCT_RISKS=['เสพยาเสพติดชนิดฉีดเข้าเส้น','ผู้ป่วยวัณโรค','คู่สมรส/คู่นอนติดเชื้อเอชไอวี','คลอดจากมารดาติดเชื้อ','เที่ยวหญิงบริการ','มีเพศสัมพันธ์ไม่ใช้ถุงยาง','ชายรักชาย','เข็มทิ่มตำ','อื่นๆ'];
const VCT_RIGHTS=['อนุเคราะห์','กรมบัญชีกลาง','บัตรทอง','ประกันสังคม','เบิกต้นสังกัด','ชำระเงินเอง'];
const VCT_ACKS=['อ่านด้วยตนเอง','ได้รับคำอธิบายจากแพทย์/เจ้าหน้าที่','มีผู้อ่านให้ฟัง','มีโอกาสซักถามและได้รับคำตอบที่พอใจ'];
const VCT_NOTIFY=['ข้าพเจ้าแต่เพียงผู้เดียว','คู่สมรสของข้าพเจ้า','อื่น ๆ'];
const VCT_MULTI=new Set(['riskTypes','ackMethods','notifyTo']);
// Built-in VCT field config (used until/unless a "vct" sheet tab overrides it). Same shape as FIELD_CFG.
function buildDefaultVctCfg(){
  const c={}; let o=0;
  const sec=(k,l,n)=>{ c[k]={label:l,type:'section',section:String(n),order:0}; };
  const f=(k,l,type,sect,opts)=>{ c[k]={label:l,type:type,section:String(sect),order:++o}; if(opts)c[k].options=opts.slice(); };
  o=0; sec('vsecA','ข้อมูลผู้รับบริการ',1);
  f('counselDate','วันที่ให้คำปรึกษา','date',1); f('unit','หน่วยงานที่ให้คำปรึกษา','text',1); f('unitType','ประเภทหน่วยงาน','select',1,['ด้านหน้า','ผู้ป่วยใน']);
  f('citizenId','เลขประจำตัวประชาชน','text',1); f('name','ชื่อ - สกุล','text',1); f('hn','H.N.','text',1); f('age','อายุ (ปี)','number',1);
  f('rights','สิทธิการรักษา','select',1,VCT_RIGHTS); f('marital','สถานภาพ','select',1,['โสด','สมรส','หม้าย','แยกกันอยู่']);
  o=0; sec('vsecB','ความเสี่ยงและการตรวจเลือด',2);
  f('riskTypes','ประเภทความเสี่ยง','checkbox',2,VCT_RISKS); f('riskOther','รายละเอียดความเสี่ยงอื่น ๆ','text',2);
  f('testHistory','ประวัติการส่งตรวจเลือด','select',2,['เคย','ไม่เคย']); f('testHistoryCount','เคย ครั้งที่','text',2);
  f('testOrder','การส่งตรวจเลือด','select',2,['ตรวจ','ไม่ตรวจ','ตรวจ Confirm']); f('testResult','ผลการตรวจ','select',2,['Positive','Negative','Inconclusive: แปลผลไม่ได้']);
  f('testDate','วันที่ตรวจเลือด','date',2); f('tester','ผู้ตรวจเลือด','text',2); f('counselor','ผู้ให้คำปรึกษา','text',2); f('vctRecorder','ผู้ลงข้อมูล VCT','text',2);
  o=0; sec('vsecC','ความยินยอมตรวจเอดส์',3);
  f('consentDate','วันที่ให้ความยินยอม','date',3); f('consentTime','เวลา','time',3);
  f('ackMethods','การรับทราบข้อควรรู้ก่อนตรวจ','checkbox',3,VCT_ACKS); f('wantTest','ความประสงค์ขอรับการตรวจเอดส์','select',3,['ประสงค์','ไม่ประสงค์']); f('minorName','ยินยอมแทนผู้เยาว์ (ระบุชื่อ ถ้ามี)','text',3);
  o=0; sec('vsecD','การแจ้งผลตรวจ',4);
  f('notifyTo','ยินยอมให้แจ้งผลแก่','checkbox',4,VCT_NOTIFY); f('notifySpouse','คู่สมรส (ระบุชื่อ)','text',4); f('notifyOther','อื่น ๆ (ระบุ)','text',4);
  f('finalResult','ผลการตรวจ (สรุป)','select',4,['Negative','Positive','อื่น ๆ']); f('finalOther','ผลอื่น ๆ (ระบุ)','text',4);
  return c;
}
const DEFAULT_VCT_CFG=buildDefaultVctCfg();
function loadCachedVct(){ try{ const v=JSON.parse(localStorage.getItem(VCT_CACHE_KEY)); return (v&&Object.keys(v).length)?v:null; }catch{ return null; } }
let VCT_CFG = loadCachedVct() || JSON.parse(JSON.stringify(DEFAULT_VCT_CFG));
const THAI_SEC_LETTERS=['ก','ข','ค','ง','จ','ฉ','ช','ซ','ฌ','ญ'];
async function loadVctFromSheet(){
  try{
    const ctrl=new AbortController(); const timer=setTimeout(()=>ctrl.abort(),6000);
    const res=await fetch(VCT_CSV_URL,{signal:ctrl.signal}); clearTimeout(timer);
    if(!res.ok) throw new Error('HTTP '+res.status);
    const cfg=parseFieldsRows(parseCSV(await res.text()));
    if(!cfg) return;
    VCT_CFG=cfg; localStorage.setItem(VCT_CACHE_KEY, JSON.stringify(cfg));
    if(dataMgrOpen()) renderDataMgr();
  }catch(e){ /* keep built-in / cached VCT config */ }
}
// default value pulled from the record for a known VCT field key
function vctDefault(key,r,today,full,resultDef){
  switch(key){
    case 'counselDate': return r.consentDate||r.incidentDate||today;
    case 'unit': return r.department||'งาน IC';
    case 'unitType': return 'ด้านหน้า';
    case 'name': return full;
    case 'hn': return r.staffHn||'';
    case 'age': return r.age||'';
    case 'consentDate': return r.consentDate||today;
    case 'wantTest': return 'ประสงค์';
    case 'testResult': case 'finalResult': return resultDef;
    default: return '';
  }
}
const vctIsMulti=key=>{ const c=VCT_CFG[key]; return c?c.type==='checkbox':VCT_MULTI.has(key); };
function vctSorted(){ return Object.entries(VCT_CFG).sort((a,b)=>{ const sa=Number(a[1].section)||0,sb=Number(b[1].section)||0; if(sa!==sb)return sa-sb; const oa=a[1].type==='section'?-1:(Number(a[1].order)||0),ob=b[1].type==='section'?-1:(Number(b[1].order)||0); return oa-ob; }); }
let vctRecordId=null;
function openVctFromEditor(){ const data=formDataObject(); commitSave(data); form.id.value=data.id; $('#saveState').textContent='บันทึกแล้ว'; openVct(records().find(x=>x.id===data.id)); }
function openVct(r){
  vctRecordId=r.id; const v=r.vct||{};
  const full=((r.staffName||'')+' '+(r.staffName2||'')).trim();
  const today=new Date().toISOString().slice(0,10);
  const resultDef=(v.finalResult!=null&&v.finalResult!=='')?v.finalResult:(r.staffHiv==='บวก'?'Positive':(r.staffHiv==='ลบ'?'Negative':''));
  const pullVal=key=>{ let pv=vctDefault(key,r,today,full,resultDef); if((pv==null||pv==='')&&r[key]!=null&&r[key]!=='') pv=r[key]; return pv; };
  const val=key=>{ const c=VCT_CFG[key]||{}; if(c.pull) return pullVal(key); if(v[key]!=null&&v[key]!=='') return v[key]; return vctDefault(key,r,today,full,resultDef); };
  const wrapCls=c=>(c.hidden?' field-hidden':'')+((c.locked||c.pull)?' field-locked':'');
  const fieldHtml=(key,c)=>{
    const t=c.type||'text', label=esc(c.label||key), opts=c.options||[];
    if(t==='checkbox'){ const arr=Array.isArray(v[key])?v[key]:[]; return `<fieldset class="wide${wrapCls(c)}"><legend>${label}</legend><div class="choice-grid">${opts.map(o=>`<label class="choice"><input type="checkbox" name="${key}" value="${esc(o)}"${arr.includes(o)?' checked':''}><span><b>${esc(o)}</b></span></label>`).join('')}</div></fieldset>`; }
    if(t==='radio'){ const cur=val(key); return `<fieldset class="wide${wrapCls(c)}"><legend>${label}</legend><div class="choice-grid">${opts.map(o=>`<label class="choice"><input type="radio" name="${key}" value="${esc(o)}"${o===cur?' checked':''}><span><b>${esc(o)}</b></span></label>`).join('')}</div></fieldset>`; }
    if(t==='select'){ const cur=val(key); return `<label class="${wrapCls(c).trim()}">${label}<select name="${key}"><option value="">เลือก</option>${opts.map(o=>`<option${o===cur?' selected':''}>${esc(o)}</option>`).join('')}</select></label>`; }
    if(t==='textarea'){ return `<label class="wide${wrapCls(c)}">${label}<textarea name="${key}">${esc(val(key))}</textarea></label>`; }
    const it=(t==='number'||t==='date'||t==='time')?t:'text';
    return `<label class="${wrapCls(c).trim()}">${label}<input name="${key}" type="${it}" value="${esc(val(key))}"></label>`;
  };
  let html='', open=false, letter=0;
  vctSorted().forEach(([key,c])=>{
    if(c.type==='section'){ if(open)html+='</div></div>'; letter++; html+=`<div class="form-page active"><div class="section-title"><span>${THAI_SEC_LETTERS[letter-1]||letter}</span><div><h2>${esc(c.label||key)}</h2></div></div><div class="grid cols-2">`; open=true; return; }
    if(!open){ html+=`<div class="form-page active"><div class="grid cols-2">`; open=true; }
    html+=fieldHtml(key,c);
  });
  if(open)html+='</div></div>';
  // signature & witnesses block (fixed UI, not from config)
  html+=`<div class="form-page active"><div class="section-title"><span>✎</span><div><h2>ลายเซ็นและพยาน</h2><p>ลายเซ็นผู้ขอรับการตรวจดึงจาก “ลงชื่อผู้ให้ความยินยอม” อัตโนมัติ</p></div></div>`
    + `<div class="grid cols-2"><label>จำนวนพยาน<input name="witnessCount" type="number" min="0" max="8" value="${esc(vWitnessCount(v))}"></label></div>`
    + `<div class="subsection sign-block"><h3>ลายเซ็นผู้ให้คำปรึกษา <span class="v-note">(นำไปแสดงที่ “แพทย์ / เจ้าหน้าที่ทางการแพทย์”)</span></h3><p class="sign-hint">เซ็นในกรอบด้วยนิ้วหรือเมาส์</p><div class="sign-pad"><canvas id="vctCounselPad"></canvas><button type="button" class="btn ghost dark sign-clear" id="vctSignClear">ล้างลายเซ็น</button></div><input type="hidden" name="counselorSign" value="${esc(v.counselorSign||'')}"></div>`
    + `<div class="subsection sign-block"><h3>ลายเซ็นพยาน <span class="v-note">(เพิ่มกรอบตามจำนวนพยานที่เลือก)</span></h3><p class="sign-hint">เซ็นในกรอบด้วยนิ้วหรือเมาส์</p><div id="vctWitnessPads" class="witness-pads"></div></div></div>`;
  $('#vctForm').innerHTML=html;
  $('#vctHint').textContent='แนบกับ: '+(full||'ไม่ระบุชื่อ')+(r.staffHn?(' • HN '+r.staffHn):'');
  const dlg=$('#vct'); if(dlg.open)dlg.close(); dlg.showModal(); dlg.querySelector('.vct-body').scrollTop=0;
  requestAnimationFrame(()=>{ vctRenderWitnessPads(vWitnessCount(v), v); bindVctForm(); vctPadSetupAll(); });
}
// ---- signature pads ในกล่อง VCT (ผู้ให้คำปรึกษา + พยาน) ----
let VCT_PADS=[];
function makeVctPad(canvasId, fieldName, clearId){
  const pad={ ctx:null, draw:false, ink:false, last:null };
  const el=()=>document.getElementById(canvasId);
  const field=()=>$('#vctForm').elements[fieldName];
  pad.save=()=>{ const c=el(), f=field(); if(c&&f) f.value = pad.ink ? c.toDataURL('image/png') : ''; };
  pad.clear=()=>{ const c=el(); if(!c||!pad.ctx)return; pad.ctx.clearRect(0,0,c.clientWidth,c.clientHeight); pad.ink=false; const f=field(); if(f)f.value=''; };
  pad.init=()=>{ const c=el(); if(!c)return; const w=c.clientWidth, h=c.clientHeight||150; if(!w)return; const dpr=window.devicePixelRatio||1; c.width=Math.round(w*dpr); c.height=Math.round(h*dpr); pad.ctx=c.getContext('2d'); pad.ctx.setTransform(dpr,0,0,dpr,0,0); pad.ctx.lineWidth=2.2; pad.ctx.lineJoin='round'; pad.ctx.lineCap='round'; pad.ctx.strokeStyle='#1a1a1a'; pad.ctx.clearRect(0,0,w,h); pad.ink=false; const f=field(), data=f&&f.value; if(data){ pad.ink=true; const img=new Image(); img.onload=()=>{try{pad.ctx.drawImage(img,0,0,w,h);}catch(e){}}; img.src=data; } };
  pad.setup=()=>{ const c=el(); if(!c)return; const pos=e=>{const r=c.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top};}; c.addEventListener('pointerdown',e=>{ if(!pad.ctx)pad.init(); if(!pad.ctx)return; pad.draw=true; pad.last=pos(e); pad.ink=true; c.setPointerCapture?.(e.pointerId); e.preventDefault(); }); c.addEventListener('pointermove',e=>{ if(!pad.draw||!pad.ctx)return; const p=pos(e); pad.ctx.beginPath(); pad.ctx.moveTo(pad.last.x,pad.last.y); pad.ctx.lineTo(p.x,p.y); pad.ctx.stroke(); pad.last=p; e.preventDefault(); }); const stop=()=>{ if(!pad.draw)return; pad.draw=false; pad.save(); }; c.addEventListener('pointerup',stop); c.addEventListener('pointercancel',stop); c.addEventListener('pointerleave',stop); const b=clearId&&document.getElementById(clearId); if(b)b.onclick=pad.clear; };
  return pad;
}
// สร้างกรอบลายเซ็นพยานตามจำนวนที่เลือก (เก็บค่าเดิมไว้)
function vctRenderWitnessPads(count, src){
  const box=$('#vctWitnessPads'); if(!box)return; src=src||{};
  count=Math.max(0,Math.min(8, parseInt(count,10)||0));
  const valOf=i=> (src['witnessSign'+i]!=null&&src['witnessSign'+i]!=='') ? src['witnessSign'+i] : (i===0&&src.witnessSign?src.witnessSign:'');
  let html='';
  for(let i=0;i<count;i++){ html+=`<div class="wit-pad"><div class="wit-cap">พยานคนที่ ${i+1}</div><div class="sign-pad"><canvas id="vctWitnessPad${i}"></canvas><button type="button" class="btn ghost dark sign-clear" id="vctWitnessClear${i}">ล้างลายเซ็น</button></div><input type="hidden" name="witnessSign${i}" value="${esc(valOf(i))}"></div>`; }
  box.innerHTML=html||'<p class="sign-hint">ตั้งจำนวนพยานมากกว่า 0 เพื่อเพิ่มกรอบลายเซ็น</p>';
}
function witnessSignsFromForm(){ const out={}; $$('#vctWitnessPads input[type=hidden]').forEach(inp=>{ out[inp.name]=inp.value; }); return out; }
function vctPadSetupAll(){
  VCT_PADS=[ makeVctPad('vctCounselPad','counselorSign','vctSignClear') ];
  $$('#vctWitnessPads .wit-pad').forEach((wp,i)=>{ VCT_PADS.push(makeVctPad('vctWitnessPad'+i,'witnessSign'+i,'vctWitnessClear'+i)); });
  VCT_PADS.forEach(p=>{ p.setup(); p.init(); });
}
let vctFormBound=false;
function bindVctForm(){ if(vctFormBound)return; const f=$('#vctForm'); if(!f)return; vctFormBound=true;
  f.addEventListener('input', e=>{ if(e.target&&e.target.name==='witnessCount'){ vctPadSave(); vctRenderWitnessPads(e.target.value, witnessSignsFromForm()); vctPadSetupAll(); } });
}
function vctPadSave(){ VCT_PADS.forEach(p=>{ try{p.save();}catch(e){} }); }
function collectVct(){ try{vctPadSave();}catch(e){} const fd=new FormData($('#vctForm')),out={}; for(const[k,val] of fd){ if(vctIsMulti(k)){(out[k]??=[]).push(val);} else out[k]=(val&&val.trim)?val.trim():val; } Object.keys(VCT_CFG).forEach(k=>{ if(vctIsMulti(k)&&!out[k])out[k]=[]; }); VCT_MULTI.forEach(k=>{if(!out[k])out[k]=[];}); return out; }
function vctIdBoxes(cid){ const s=String(cid||'').replace(/\D/g,'').slice(0,13); let o='<div class="v-id">'; for(let i=0;i<13;i++) o+=`<span>${s[i]||''}</span>`; return o+'</div>'; }
function vSig(cap,cap2,img){ const s=sigSrc(img); const sig=s?`<div class="v-signimg"><img src="${s}" alt=""></div>`:''; return `<div class="v-sigbox">${sig}<div class="v-sig"><span>ลงนาม</span><span class="v-line"></span></div><div class="v-cap"><span class="v-paren">(...............................................)</span> ${cap}</div>${cap2?`<div class="v-cap2">${cap2}</div>`:''}</div>`; }
function vWitnessCount(v){ const raw=(v&&v.witnessCount!=null&&v.witnessCount!=='')?v.witnessCount:2; const n=parseInt(raw,10); return Math.max(0,Math.min(8,isNaN(n)?2:n)); }
function vWitnesses(v){ const n=vWitnessCount(v); return Array.from({length:n},(_,i)=>{ const img=(v&&(v['witnessSign'+i]|| (i===0?v.witnessSign:''))); return vSig('พยาน','',img); }).join(''); }
function vctPage1(r){ const v=r.vct||{}, ck=rCk, fx=rFx, eq=rEq; const on=x=>Array.isArray(v.riskTypes)&&v.riskTypes.includes(x);
  const op=(c,l)=>`<span class="v-op">${ck(!!c)} ${l}</span>`;
  const cell=(lb,val)=>`<td><div class="v-lb">${lb}</div><div class="v-cellval">${esc(val||'')}</div></td>`;
  return `<div class="vct">`
    + `<div class="v-tt">แบบบันทึกการให้บริการตรวจคัดกรอง Z114 และการให้การปรึกษา<br><span>(Voluntary Counseling and Testing: VCT)</span></div>`
    + `<div class="v-r"><b>วันที่ให้คำปรึกษา</b>${fx(v.counselDate,true)}</div>`
    + `<div class="v-r"><b>หน่วยงานที่ให้คำปรึกษา</b></div>`
    + `<div class="v-r v-ind">${ck(eq(v.unitType,'ด่านหน้า'))} ด่านหน้า ระบุหน่วยงาน${fx(eq(v.unitType,'ด่านหน้า')?v.unit:'',true)}</div>`
    + `<div class="v-r v-ind">${ck(eq(v.unitType,'ผู้ป่วยใน'))} ผู้ป่วยใน ระบุหน่วยงาน${fx(eq(v.unitType,'ผู้ป่วยใน')?v.unit:'',true)}</div>`
    + `<div class="v-r"><b>เลขประจำตัวประชาชน</b></div>${vctIdBoxes(v.citizenId)}`
    + `<div class="v-r"><b>ชื่อ - สกุล</b>${fx(v.name,true)}<b>H.N.</b>${fx(v.hn)}<b>อายุ</b>${fx(v.age)}ปี</div>`
    + `<div class="v-r"><b>สิทธิ</b>${op(eq(v.rights,'อนุเคราะห์'),'อนุเคราะห์')}${op(eq(v.rights,'กรมบัญชีกลาง'),'กรมบัญชีกลาง')}${op(eq(v.rights,'บัตรทอง'),'บัตรทอง')}</div>`
    + `<div class="v-r v-ind">${op(eq(v.rights,'ประกันสังคม'),'ประกันสังคม')}${op(eq(v.rights,'เบิกต้นสังกัด'),'เบิกต้นสังกัด')}${op(eq(v.rights,'ชำระเงินเอง'),'ชำระเงินเอง')}</div>`
    + `<div class="v-r"><b>สถานภาพ</b>${['โสด','สมรส','หม้าย','แยกกันอยู่'].map(x=>op(eq(v.marital,x),x)).join('')}</div>`
    + `<div class="v-r"><b>ประเภทความเสี่ยง</b>${op(on(VCT_RISKS[0]),VCT_RISKS[0])}${op(on(VCT_RISKS[1]),VCT_RISKS[1])}</div>`
    + `<div class="v-r">${op(on(VCT_RISKS[2]),VCT_RISKS[2])}${op(on(VCT_RISKS[3]),VCT_RISKS[3])}${op(on(VCT_RISKS[4]),VCT_RISKS[4])}</div>`
    + `<div class="v-r">${op(on(VCT_RISKS[5]),VCT_RISKS[5])}${op(on(VCT_RISKS[6]),VCT_RISKS[6])}${op(on(VCT_RISKS[7]),VCT_RISKS[7])}${op(on(VCT_RISKS[8]),VCT_RISKS[8])}${fx(v.riskOther)}</div>`
    + `<div class="v-r"><b>ประวัติการส่งตรวจเลือด</b> <span class="v-note">(ถามผู้ป่วยว่าเคยตรวจหรือไม่)</span> ${op(eq(v.testHistory,'เคย'),'เคยครั้งที่')}${fx(v.testHistoryCount)}${op(eq(v.testHistory,'ไม่เคย'),'ไม่เคย')}</div>`
    + `<div class="v-r"><b>การส่งตรวจเลือด</b>${op(eq(v.testOrder,'ตรวจ'),'ตรวจ')}${op(eq(v.testOrder,'ไม่ตรวจ'),'ไม่ตรวจ')}${op(eq(v.testOrder,'ตรวจ Confirm'),'ตรวจ Confirm')}</div>`
    + `<div class="v-r"><b>ผลการตรวจ</b>${op(eq(v.testResult,'Positive'),'Positive')}${op(eq(v.testResult,'Negative'),'Negative')}${op(/Inconclusive/.test(v.testResult||''),'Inconclusive: แปลผลไม่ได้')}</div>`
    + `<table class="v-tbl"><tr>${cell('วันที่ตรวจเลือด',v.testDate)}${cell('ผู้ตรวจเลือด',v.tester)}</tr><tr>${cell('ผู้ให้คำปรึกษา',v.counselor)}${cell('ผู้ลงข้อมูล VCT',v.vctRecorder)}</tr></table>`
    + `</div>`;
}
function vctPage2(r){ const v=r.vct||{}, fx=rFx, eq=rEq; const ao=x=>Array.isArray(v.ackMethods)&&v.ackMethods.includes(x);
  const sq=on=>`<span class="v-sq">${on?'☑':'☐'}</span>`;
  return `<div class="vct">`
    + `<div class="v-r"><b>ชื่อ - สกุล</b>${fx(v.name,true)}<b>H.N.</b>${fx(v.hn)}<b>อายุ</b>${fx(v.age)}ปี</div>`
    + `<div class="v-hr"></div>`
    + `<div class="v-tt">หนังสือแสดงความยินยอมตรวจเอดส์</div>`
    + `<div class="v-r"><b>วันที่</b>${fx(v.consentDate,true)}<b>เวลา</b>${fx(v.consentTime)}น.</div>`
    + `<div class="v-r">ข้าพเจ้า (นาย/นาง/น.ส./อื่นๆ${fx(v.name,true)}) ได้รับทราบข้อควรรู้ก่อนรับการตรวจเอดส์ โดย</div>`
    + `<div class="v-two"><div class="v-r v-ind">${sq(ao('อ่านด้วยตนเอง'))} อ่านด้วยตนเอง</div><div class="v-r">${sq(ao('ได้รับคำอธิบายจากแพทย์/เจ้าหน้าที่'))} ได้รับคำอธิบายจากแพทย์หรือเจ้าหน้าที่ทางการแพทย์แล้ว</div></div>`
    + `<div class="v-two"><div class="v-r v-ind">${sq(ao('มีผู้อ่านให้ฟัง'))} มีผู้อ่านให้ฟังคือ${fx(v.readerName,true)}(อ่านให้ฟัง)</div><div class="v-r">${sq(ao('มีโอกาสซักถามและได้รับคำตอบที่พอใจ'))} มีโอกาสซักถามและได้รับคำตอบเป็นที่พอใจ</div></div>`
    + `<div class="v-r v-just">ข้าพเจ้าได้รับการยืนยันว่า ข้อมูลส่วนบุคคลของข้าพเจ้าในการตรวจเอดส์นี้ จะได้รับการเก็บไว้เป็นความลับ ไม่มีการเปิดเผยโดยปราศจากความยินยอมของข้าพเจ้า เว้นแต่เป็นการเปิดเผยตามที่กฎหมายกำหนด หรือมีข้อบ่งชี้และความจำเป็นในการวินิจฉัยรักษาโรคและฟื้นฟูสภาพของข้าพเจ้า</div>`
    + `<div class="v-r v-ind">ข้าพเจ้า ${sq(eq(v.wantTest,'ประสงค์'))} มีความประสงค์จะขอรับการตรวจเอดส์จากโรงพยาบาลศรีสังวรสุโขทัย</div>`
    + `<div class="v-r v-just v-ind">${sq(rHas(v.minorName))} ยินยอมให้ ( ด.ช. / ด.ญ. / นาย / น.ส. /${fx(v.minorName,true)}) ซึ่งเป็นเด็กอายุต่ำกว่าสิบแปดปีบริบูรณ์ หรือยังไม่บรรลุนิติภาวะด้วยการสมรส หรือเป็นผู้บกพร่องทางกายหรือจิต และเป็นผู้อยู่ในปกครองของข้าพเจ้าเข้ารับการตรวจเอดส์จากโรงพยาบาลศรีสังวรสุโขทัย</div>`
    + `<div class="v-r v-ind v-visits">${sq(false)} ครั้งที่ 1 วันที่${fx('')}${sq(false)} ครั้งที่ 2 วันที่${fx('')}${sq(false)} ครั้งที่ 3 วันที่${fx('')}${sq(false)} ครั้งที่ 4 วันที่${fx('')}</div>`
    + `<div class="v-r v-ind">ข้าพเจ้าทราบและเข้าใจดีถึงผลกระทบต่าง ๆ ที่อาจเกิดจากการตรวจเอดส์ครั้งนี้ดี จึงลงลายมือชื่อเป็นหลักฐาน</div>`
    + `<div class="v-two v-sigrow"><div>${vSig('ผู้ขอรับการตรวจ /','ผู้แทนโดยชอบธรรมตามกฎหมาย',r.sign)}${vSig('แพทย์ / เจ้าหน้าที่ทางการแพทย์','',v.counselorSign)}</div><div>${vWitnesses(v)}</div></div>`
    + `</div>`;
}
function vctPage3(r){ const v=r.vct||{}, fx=rFx, eq=rEq; const no=x=>Array.isArray(v.notifyTo)&&v.notifyTo.includes(x);
  const sq=on=>`<span class="v-sq">${on?'☑':'☐'}</span>`;
  return `<div class="vct">`
    + `<div class="v-tt">คำยินยอมให้แจ้งผลตรวจเอดส์</div>`
    + `<div class="v-r" style="margin-top:6px">ข้าพเจ้ายินยอมให้แจ้งผลการตรวจเลือดแก่</div>`
    + `<div class="v-two"><div><div class="v-r">${sq(no('ข้าพเจ้าแต่เพียงผู้เดียว'))} ข้าพเจ้าแต่เพียงผู้เดียว</div><div class="v-r">${sq(no('อื่น ๆ'))} อื่น ๆ (ระบุ)${fx(v.notifyOther,true)}</div></div><div><div class="v-r">${sq(no('คู่สมรสของข้าพเจ้า'))} คู่สมรสของข้าพเจ้าคือ${fx(v.notifySpouse,true)}</div></div></div>`
    + `<div class="v-two" style="margin-top:14px"><div class="v-res"><div class="v-r"><b>ผลการตรวจ</b></div><div class="v-r">${sq(eq(v.finalResult,'Negative'))} Negative</div><div class="v-r">${sq(eq(v.finalResult,'Positive'))} Positive</div><div class="v-r">${sq(eq(v.finalResult,'อื่น ๆ'))} อื่นๆ${fx(v.finalOther,true)}</div></div><div>${vSig('ผู้ขอรับการตรวจ /','ผู้แทนโดยชอบธรรมตามกฎหมาย',r.sign)}${vSig('แพทย์ / เจ้าหน้าที่ทางการแพทย์','ผู้ให้คำปรึกษาแนะนำ',v.counselorSign)}${vWitnesses(v)}</div></div>`
    + `</div>`;
}
function vctPagesHtml(r){ return `<div class="a5-page">${vctPage1(r)}</div><div class="a5-page land">${vctPage2(r)}</div><div class="a5-page land">${vctPage3(r)}</div>`; }
function editorLeave(){ formDirty=false; if(editorReturn==='home') goHome(); else openDashboard(editorReturn); }
async function editorBack(){ if(formDirty){ if(!await confirmDialog('มีข้อมูลที่ยังไม่ได้บันทึก หากออกตอนนี้ข้อมูลจะหาย ต้องการออกโดยไม่บันทึกใช่หรือไม่?',{kind:'warn',yes:'ออกโดยไม่บันทึก',no:'อยู่หน้านี้ต่อ'}))return; } editorLeave(); }
// ---- Sample-data filler (fills ONLY the sections active in the current mode) ----
function drawDemoSignature(){
  const c=signCanvas(); if(!c||!c.getContext) return; initSignPad(); if(!signCtx) return;
  const w=c.clientWidth||600, h=c.clientHeight||200;
  signCtx.beginPath(); signCtx.moveTo(w*0.14,h*0.62);
  signCtx.bezierCurveTo(w*0.26,h*0.15,w*0.34,h*0.9,w*0.46,h*0.5);
  signCtx.bezierCurveTo(w*0.56,h*0.18,w*0.62,h*0.85,w*0.74,h*0.52);
  signCtx.lineTo(w*0.84,h*0.4); signCtx.stroke();
  signCtx.beginPath(); signCtx.moveTo(w*0.2,h*0.8); signCtx.lineTo(w*0.72,h*0.8); signCtx.stroke();
  signHasInk=true; signSave();
}
function fillDemo(){
  const el=n=>form.elements[n];
  const setV=(n,v)=>{ const e=el(n); if(!e||!e.tagName)return; if(e.tagName==='SELECT'&&v&&![...e.options].some(o=>o.value===v))e.add(new Option(v,v)); e.value=v; };
  const setRadio=(n,v)=>{ const g=el(n); if(!g)return; [...(g.length?g:[g])].forEach(x=>{ if(x.type==='radio')x.checked=(x.value===v); }); };
  const setChecks=(n,vals)=>{ const g=el(n); if(!g)return; [...(g.length?g:[g])].forEach(x=>{ if(x.type==='checkbox')x.checked=vals.includes(x.value); }); };
  const today=new Date().toISOString().slice(0,10), plus=d=>{ const t=new Date(); t.setDate(t.getDate()+d); return t.toISOString().slice(0,10); };
  const pages=PAGES_BY_MODE[formMode]||STAFF_PAGES, has=pg=>pages.includes(pg);
  if(has(0)){
    setV('department','ห้องผ่าตัด'); setV('workGroup','กลุ่มงานการพยาบาล'); setV('staffName','สมหญิง'); setV('staffName2','ใจดี');
    setV('staffHn','456789'); setV('phone','081-234-5678'); setV('line','@somying'); setV('age','29'); setV('gender','หญิง');
    setV('workYears','5'); setV('workMonths','3'); setV('staffType','RN');
    setV('incidentDate',today); setV('incidentTime','14:20'); setV('location','ห้องผ่าตัดที่ 3');
  }
  if(has(1)){
    setChecks('exposureType',['ของแหลมคม']); setV('sharpType','เข็มมีรู');
    setV('incidentDescription','ถูกเข็มฉีดยาตำที่นิ้วหัวแม่มือขวาขณะปิดปลอกเข็มหลังทำหัตถการ');
    setChecks('bodySite',['มือขวา']); setChecks('fingerSite',['หัวแม่มือ']); setV('firstAid','บีบเลือดออก ล้างด้วยน้ำสะอาดและสบู่');
    renderSourcePatients([{name:'ผู้ป่วยชาย ตัวอย่าง',hn:'778899',hiv:'บวก',hbsAg:'ลบ',hcv:'ลบ',risk:'ไม่ทราบ',riskDetail:'ไม่มีข้อมูลประวัติ'}]);
  }
  if(has(2)){
    setRadio('understandsTesting','ใช่'); setRadio('consentBloodTest','ใช่'); setRadio('consentHivPep','ใช่'); setRadio('consentHbvPep','ใช่');
    setV('staffRisk','ไม่มี'); setV('staffRiskDetail','-'); setV('consentDate',today); drawDemoSignature();
  }
  if(has(3)){
    setV('hn','000456'); setRadio('staffHiv','ลบ'); setRadio('staffHbsAg','ลบ'); setRadio('staffAntiHbs','บวก'); setRadio('staffHcv','ลบ');
    setV('pepRegimen','TDF/3TC/DTG'); setV('pepDose','1x1 หลังอาหารเช้า'); setV('pepStart',today); setV('pepHours','2');
    setV('pepEnd',plus(28)); setV('pepOutcome','ครบ 4 สัปดาห์ ไม่มีผลข้างเคียง'); setV('pepDays','28'); setV('pepNote','ไม่มีผลข้างเคียง'); setV('otherTreatment','-');
    Object.entries({hemoglobin:'12.5',hematocrit:'38',redCellMorphology:'ปกติ',plateletCount:'250000',wbc:'7500',neutrophil:'60',lymphocyte:'32',monocyte:'5',basophil:'1',eosinophil:'2',bandForm:'0',creatinine:'0.8',sgpt:'22',sgot:'25'}).forEach(([k,v])=>setV(k,v));
  }
  if(has(4)){
    setV('follow1Date',plus(30)); setRadio('follow1HIV','ลบ'); setRadio('follow1HCV','ลบ');
    setV('follow3Date',plus(90)); setRadio('follow3HIV','ลบ');
    setV('follow6Date',plus(180)); setRadio('follow6HIV','ลบ'); setRadio('follow6HbsAg','ลบ'); setRadio('follow6HCV','ลบ');
    setV('notes','ข้อมูลตัวอย่างสำหรับทดสอบระบบ'); setV('doctorName','นพ.วิชัย รักษาดี');
  }
  updateAllOther(); updateSoundex();
  refreshFilledState();
  toast('กรอกข้อมูลตัวอย่างเฉพาะส่วนของโหมดนี้แล้ว');
}
$('#fillDemo').onclick=fillDemo;
$('#homeLink').onclick=goHome;
$('#homeLink').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();goHome();}};
$('#dashHome').onclick=goHome;
$('#topBack')&&($('#topBack').onclick=globalBack);
// ---- login wiring ----
$('#loginForm')&&($('#loginForm').onsubmit=e=>{ e.preventDefault(); const f=e.target, u=f.user.value, p=f.pass.value; const err=$('#loginErr'); if(!doLogin(u,p)){ err.textContent='ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง'; err.classList.remove('hidden'); } });
$('#passEye')&&($('#passEye').onclick=()=>{ const inp=$('#loginForm').pass; inp.type = inp.type==='password'?'text':'password'; });
$('#loginBtn')&&($('#loginBtn').onclick=()=>openLogin());
$('#loginClose')&&($('#loginClose').onclick=()=>closeLogin());
$('#logoutBtn')&&($('#logoutBtn').onclick=async()=>{ if(await confirmDialog('ต้องการออกจากระบบใช่หรือไม่?',{kind:'ask',yes:'ออกจากระบบ',no:'ยกเลิก'})) logout(); });
// แตะชื่อผู้ใช้ (บนมือถือปุ่มออกจากระบบถูกซ่อน) เพื่อออกจากระบบ
$('#userBadge')&&($('#userBadge').onclick=async()=>{ if(AUTH && await confirmDialog('ต้องการออกจากระบบใช่หรือไม่?',{kind:'ask',yes:'ออกจากระบบ',no:'ยกเลิก'})) logout(); });
applyAuthUI();
renderMenu();
$('.menu-grid').onclick=e=>{const card=e.target.closest('.menu-card'); if(!card)return; const go=card.dataset.go; if(go==='new'){openStaffNew();} else if(go==='records'){openDashboard('records');} else if(go==='admin'){openDashboard('admin');} else if(go==='icn'){openDashboard('icn');} else if(go==='vct'){openDashboard('vct');}};
// เปิดเอกสารอ้างอิง (แนวทาง/ตัวอย่างใบส่ง LAB) จากหน้าหลัก — ไม่ต้องล็อกอิน
function openReference(k){
  const dlg=$('#refDlg'), body=$('#refBody'), title=$('#refTitle'); if(!dlg||!body) return;
  let html='', t='อ้างอิง';
  if(k==='flow'){ t='🧭 แนวทางการปฏิบัติ'; const docs=docsFor('flow').concat(docsFor('doc')); html=`<div class="notice admin-hint icn-flow">${icnFlowHtml()}</div>`+docViewerHtml(docs); }
  else { const kind=k==='lab-staff'?'staff':'patient'; t=k==='lab-staff'?'🧾 ตัวอย่างใบส่ง LAB (เจ้าหน้าที่)':'🧾 ตัวอย่างใบส่ง LAB (ผู้ป่วย)'; const docs=docsFor(k);
    if(docs.length) html=docViewerHtml(docs);
    else html=`<div class="lab-wrap"><div class="lab-actions"><span class="lab-hint">ตัวอย่างแบบฟอร์ม — พิมพ์หรือบันทึก PDF ไปใช้ได้</span><button type="button" class="btn ghost dark" data-labprint="${kind}">🖨 พิมพ์แบบฟอร์ม</button></div><div class="a4-viewport lab-view">${labReqHtml(kind)}</div></div>`;
  }
  title.textContent=t; body.innerHTML=html; dlg.showModal();
  requestAnimationFrame(()=>{ const wrap=body.querySelector('.lab-view'); if(wrap){ const pg=wrap.querySelector('.a4-page'); if(pg){ const s=Math.min(1,(wrap.clientWidth-4)/794); pg.style.transformOrigin='top left'; pg.style.transform=`scale(${s})`; wrap.style.height=(pg.offsetHeight*s+6)+'px'; } } });
}
$('.ref-grid')?.addEventListener('click', e=>{ const c=e.target.closest('.ref-card'); if(c) openReference(c.dataset.ref); });
$('#refClose')?.addEventListener('click', ()=>$('#refDlg')?.close());
$('#refBody')?.addEventListener('click', e=>{ const b=e.target.closest('[data-labprint]'); if(b) openReportHtml(labReqHtml(b.dataset.labprint), null, 'a4'); });
$('#statsReset').onclick=()=>{ statsApplyDefaults(); renderStatsFilters(); renderDashboard($('#search').value); };
$('#statsPrint').onclick=()=>openReportHtml(statsReportHtml(), null, 'a4');
// ยุบ/ขยายแดชบอร์ดสถิติ — ค่าเริ่มต้นยุบไว้ จำสถานะไว้ในเครื่อง
const STATS_COLLAPSE_KEY='icsswh-stats-collapsed-v1';
(function(){ const pane=$('#statsPane'), t=$('#statsToggle'); if(!pane||!t)return;
  let collapsed=true; try{ if(localStorage.getItem(STATS_COLLAPSE_KEY)==='0') collapsed=false; }catch(e){}
  const apply=()=>{ pane.classList.toggle('collapsed',collapsed); t.setAttribute('aria-expanded',String(!collapsed)); };
  t.onclick=()=>{ collapsed=!collapsed; try{localStorage.setItem(STATS_COLLAPSE_KEY,collapsed?'1':'0');}catch(e){} apply(); };
  apply();
})();
$('#statsFilters').onchange=e=>{ const s=e.target.closest('[data-sf]'); if(!s)return; STATS_F[s.dataset.sf]=s.value; renderDashboard($('#search').value); };
$('#tabbar').onclick=e=>{const btn=e.target.closest('button'); if(!btn)return; const t=btn.dataset.tab; if(t==='home')goHome(); else if(t==='new')openStaffNew(); else if(t==='icn')openDashboard('icn'); else if(t==='records')openDashboard('records');};
$('#vctBack').onclick=()=>$('#vct').close();
$('#vctSave').onclick=async()=>{ const r=records().find(x=>x.id===vctRecordId); if(!r)return; r.vct=collectVct(); commitSave(r); toast('บันทึกเอกสารแนบ VCT แล้ว'); $('#vct').close();
  if(await confirmDialog('บันทึกเอกสารแนบ VCT แล้ว ✅\n\nต้องการพิมพ์ หรือบันทึกไฟล์เอกสารแนบ VCT หรือไม่?',{kind:'ask',yes:'พิมพ์ / บันทึกไฟล์',no:'ยังไม่ต้อง'})){
    reportRecord={...r}; openReportHtml(`<div class="a5-page">${vctPage1(r)}</div><div class="a5-page land">${vctPage2(r)}</div><div class="a5-page land">${vctPage3(r)}</div>`, ()=>openVct(r), 'a5');
  }
};
function vctDraft(){ const r=records().find(x=>x.id===vctRecordId); if(!r)return null; return {r, draft:{...r,vct:collectVct()}}; }
$('#vctPreview1').onclick=()=>{ const c=vctDraft(); if(!c)return; reportRecord=c.draft; openReportHtml(`<div class="a5-page">${vctPage1(c.draft)}</div>`, ()=>openVct(c.r), 'a5'); };
$('#vctPreview2').onclick=()=>{ const c=vctDraft(); if(!c)return; reportRecord=c.draft; openReportHtml(`<div class="a5-page land">${vctPage2(c.draft)}</div><div class="a5-page land">${vctPage3(c.draft)}</div>`, ()=>openVct(c.r), 'a5'); };
$('#newRecord').onclick=openStaffNew;
$('#backBtn').onclick=editorBack;
$('#search').oninput=e=>renderDashboard(e.target.value);
$('#followToggle')&&($('#followToggle').onclick=()=>{ followOnly=!followOnly; renderDashboard($('#search').value); });
$('#viewToggle')&&($('#viewToggle').onclick=()=>{ cardView=!cardView; renderDashboard($('#search').value); });
const goOverdue=()=>{ followOnly=true; renderDashboard($('#search').value); $('#followToggle')&&$('#followToggle').scrollIntoView({behavior:'smooth',block:'center'}); };
$('#cardOverdue')&&($('#cardOverdue').onclick=goOverdue);
$('#cardOverdue')&&($('#cardOverdue').onkeydown=e=>{ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); goOverdue(); } });
$('#addPatient').onclick=()=>{ const l=collectSourcePatients(); l.push({}); renderSourcePatients(l); };
$('#sourcePatients').onclick=e=>{ const btn=e.target.closest('.sp-remove'); if(!btn)return; const l=collectSourcePatients(); l.splice(+btn.closest('.patient-card').dataset.idx,1); renderSourcePatients(l); };
// ป้ายชื่อของช่องกรอก (จาก legend / span / ข้อความใน label)
function fieldLabelFor(el){ const w=el.closest('label,.lab-item,fieldset,.consent-row,.followup'); if(!w)return el.name||'ช่องนี้'; const lg=w.querySelector('legend'); if(lg&&lg.textContent.trim())return fieldLabelCleanup(lg.textContent); const sp=w.querySelector(':scope > span, :scope > b'); if(sp&&sp.textContent.trim())return fieldLabelCleanup(sp.textContent); const c=w.cloneNode(true); c.querySelectorAll('input,select,textarea,button,.seg,.choice,option,small').forEach(n=>n.remove()); const t=fieldLabelCleanup(c.textContent); if(t)return t; if(el.placeholder&&el.placeholder.trim())return fieldLabelCleanup(el.placeholder); const al=el.getAttribute&&el.getAttribute('aria-label'); if(al)return fieldLabelCleanup(al); return el.name||'ช่องนี้'; }
function fieldLabelCleanup(s){ return String(s||'').replace(/\s+/g,' ').replace(/[\s:：*•]+$/,'').trim(); }
// ตรวจช่องที่ "จำเป็น" (required) และมองเห็นอยู่ ว่ากรอกครบหรือไม่ — คืน {list, first}
function validateRequired(){ const list=[], seen=new Set(), seenLabel=new Set(); let first=null; form.querySelectorAll('[required]').forEach(el=>{ if(el.disabled)return; if(el.offsetParent===null)return; const nm=el.name||''; if(seen.has(nm)&&nm)return; let empty; if(el.type==='checkbox'||el.type==='radio'){ empty=!form.querySelectorAll(`[name="${CSS.escape(nm)}"]:checked`).length; } else empty=!String(el.value||'').trim(); if(empty){ if(nm)seen.add(nm); if(!first)first=el; const lb=fieldLabelFor(el); if(lb&&!seenLabel.has(lb)){ seenLabel.add(lb); list.push(lb); } } }); return {list,first}; }
form.onsubmit=async e=>{e.preventDefault();
  const miss=validateRequired();
  if(miss.list.length){ if(miss.first){ miss.first.scrollIntoView({block:'center',behavior:'smooth'}); miss.first.classList.add('field-missing'); setTimeout(()=>miss.first.classList.remove('field-missing'),2400); try{miss.first.focus({preventScroll:true});}catch(e){} } const shown=miss.list.slice(0,12); const more=miss.list.length-shown.length; popup('กรอกข้อมูลไม่ครบ กรุณากรอกให้ครบ:\n• '+shown.join('\n• ')+(more>0?`\n…และอีก ${more} รายการ`:''),'warn'); return; }
  const data=formDataObject(); pendingSave=data; $('#warnDialog').showModal();};
$('#warnCancel').onclick=()=>{ $('#warnDialog').close(); pendingSave=null; };
function fitPreview(){ const vp=$('.a4-viewport'); if(!vp)return; const avail=vp.clientWidth-20; vp.querySelectorAll('.a4-page,.a5-page').forEach(pg=>{ const w=pg.classList.contains('a5-page')?(pg.classList.contains('land')?794:559):794; const s=Math.min(1, avail/w); const h=pg.offsetHeight; pg.style.zoom=''; if(s>=1){ pg.style.transform=''; pg.style.margin='0 auto 18px'; return; } pg.style.transformOrigin='top left'; pg.style.transform=`scale(${s})`; const gap=18; pg.style.marginTop='0'; pg.style.marginRight=`${-(w*(1-s))}px`; pg.style.marginBottom=`${gap-(h*(1-s))}px`; pg.style.marginLeft=`${Math.max(0,(avail-w*s)/2)}px`; }); }
// preview dialog states: 'save' (edit + confirm), 'ref' (read-only close), 'report' (edit + print/PDF + close)
let previewState='save', reportRecord=null, reportEditFn=null, reportHtml='';
function setPreviewMode(state){ previewState=state; const report=state==='report', ref=state==='ref';
  $('#previewPrint').classList.toggle('hidden',!report); $('#previewPdf').classList.toggle('hidden',!report);
  $('#previewConfirm').classList.toggle('hidden',ref);
  $('#previewEdit').classList.toggle('hidden', report && !reportEditFn);
  $('#previewEdit').textContent = report ? '✎ แก้ไขข้อมูล' : (ref ? 'ปิด' : '← แก้ไข');
  $('#previewConfirm').textContent = report ? 'ปิด' : 'ยืนยันบันทึก';
}
let reportPaper='a4';
// margin:0 เพื่อให้เบราว์เซอร์ไม่แสดงหัว/ท้ายกระดาษ (URL/ชื่อเว็บ/วันที่); ระยะขอบจริงใช้ padding ในหน้า
const A4_PAGE_CSS='@page{size:A4;margin:0}';
const A5_PAGE_CSS='@page{size:148mm 210mm;margin:0}@page vctland{size:210mm 148mm;margin:0}#printArea .a5-page.land{page:vctland}';
const MIX_PAGE_CSS='@page{size:A4;margin:0}@page vctland{size:210mm 148mm;margin:0}#printArea .a5-page.land{page:vctland}';
function printPageCss(paper){ return paper==='a5'?A5_PAGE_CSS:(paper==='mix'?MIX_PAGE_CSS:A4_PAGE_CSS); }
function openReportHtml(html, editFn, paper){ reportEditFn=editFn||null; reportHtml=html; reportPaper=paper||'a4'; setPreviewMode('report'); $('#previewBody').innerHTML=html; $('#previewDialog').showModal(); requestAnimationFrame(fitPreview); const vp=$('.a4-viewport'); if(vp)vp.scrollTop=0; }
function openReport(r, editFn){ reportRecord=r; openReportHtml(fullDocHtml(r), editFn, hasVct(r)?'mix':'a4'); }
function printReport(){ if(!reportHtml)return; $('#pageStyle').textContent = printPageCss(reportPaper); $('#printArea').innerHTML=reportHtml; $('#previewDialog').close(); document.body.classList.add('printing'); setTimeout(()=>window.print(),60); }
// ---- ดาวน์โหลด PDF ลงอุปกรณ์ (html2canvas + jsPDF) ----
function pdfLibReady(){ return !!(window.html2canvas && window.jspdf && window.jspdf.jsPDF); }
function pageSizeMm(el){ if(el.classList.contains('a5-page')) return el.classList.contains('land')?{w:210,h:148}:{w:148,h:210}; return {w:210,h:297}; }
function pdfFileName(r,prefix){ const nm=(r&&(r.staffName||''))||'', d=(r&&r.incidentDate)||new Date().toISOString().slice(0,10); return `${prefix||'เอกสาร'}-${(nm||'record')}-${d}.pdf`.replace(/\s+/g,'_'); }
async function downloadPdfFromHtml(html, filename){
  if(!pdfLibReady()) throw new Error('no-lib');
  const wrap=document.createElement('div'); wrap.style.cssText='position:fixed;left:-10000px;top:0;background:#fff;z-index:-1';
  const st=document.createElement('style'); st.textContent='.pdf-src .a4-page{width:794px;min-height:1123px;padding:20px 34px;margin:0;box-shadow:none;background:#fff}.pdf-src .a5-page{width:559px;min-height:794px;margin:0;box-shadow:none;background:#fff}.pdf-src .a5-page.land{width:794px;min-height:559px}';
  wrap.innerHTML=`<div class="pdf-src">${html}</div>`; wrap.appendChild(st); document.body.appendChild(wrap);
  try{
    await (document.fonts&&document.fonts.ready?document.fonts.ready:Promise.resolve());
    await new Promise(r=>setTimeout(r,80));
    const pages=[...wrap.querySelectorAll('.a4-page,.a5-page')]; if(!pages.length)throw new Error('no-pages');
    const {jsPDF}=window.jspdf; let pdf=null;
    for(const el of pages){ const sz=pageSizeMm(el);
      const canvas=await window.html2canvas(el,{scale:2,backgroundColor:'#ffffff',useCORS:true,logging:false,windowWidth:el.scrollWidth});
      const land=sz.w>sz.h;
      if(!pdf) pdf=new jsPDF({unit:'mm',format:[sz.w,sz.h],orientation:land?'landscape':'portrait'});
      else pdf.addPage([sz.w,sz.h], land?'landscape':'portrait');
      let w=sz.w, h=sz.w*canvas.height/canvas.width; if(h>sz.h){ h=sz.h; w=sz.h*canvas.width/canvas.height; }
      pdf.addImage(canvas.toDataURL('image/jpeg',0.92),'JPEG',(sz.w-w)/2,(sz.h-h)/2,w,h);
    }
    pdf.save(filename||'เอกสาร.pdf');
  } finally { wrap.remove(); }
}
async function savePdf(html, filename, btn){
  const o=btn&&btn.textContent; if(btn){btn.disabled=true;btn.textContent='กำลังสร้าง PDF...';}
  try{ await downloadPdfFromHtml(html, filename); }
  catch(err){ const m=String(err&&err.message||err);
    if(m==='no-lib') popup('ตัวสร้าง PDF ยังโหลดไม่เสร็จ (หรือเครือข่ายบล็อก)\nใช้ปุ่ม "พิมพ์" แล้วเลือกปลายทางเป็น "Save as PDF" แทนได้','warn');
    else { console.error('savePdf:',err); popup('สร้าง PDF ไม่สำเร็จ ลองใหม่ หรือใช้ปุ่มพิมพ์','error'); }
  } finally { if(btn){btn.disabled=false;btn.textContent=o;} }
}
function savePdfReport(btn){ if(!reportHtml)return; savePdf(reportHtml, pdfFileName(reportRecord, reportPaper==='a5'?'VCT':'Form-IC'), btn); }
$('#warnOk').onclick=()=>{ if(!pendingSave){ $('#warnDialog').close(); return; } setPreviewMode('save'); $('#warnDialog').close(); $('#previewBody').innerHTML = formMode==='icn' ? fullDocHtml(pendingSave) : (reportA4Html(pendingSave, formMode==='admin'?'admin':'staff') + attachPagesHtml(pendingSave)); $('#previewDialog').showModal(); requestAnimationFrame(fitPreview); const vp=$('.a4-viewport'); if(vp)vp.scrollTop=0; };
$('#viewPrevDoc').onclick=()=>{ setPreviewMode('ref'); $('#previewBody').innerHTML=docPage1(formDataObject()); $('#previewDialog').showModal(); requestAnimationFrame(fitPreview); const vp=$('.a4-viewport'); if(vp)vp.scrollTop=0; };
$('#viewReport').onclick=()=>{ openReport(formDataObject(), null); };
$('#viewReportDetail').onclick=()=>{ const r=allRecords().find(x=>x.id===selectedId); if(!r)return; const rv=pdpaView(r); openReport(rv, r.imported?null:()=>{ $('#detailDialog').close(); chooseEdit(r); }); };
$('#previewPrint').onclick=()=>printReport();
$('#previewPdf').onclick=e=>savePdf(reportHtml, pdfFileName(reportRecord, reportPaper==='a5'?'VCT':'Form-IC'), e.currentTarget);   // ดาวน์โหลดไฟล์ PDF ลงอุปกรณ์
window.addEventListener('resize',()=>{ if($('#previewDialog').open) fitPreview(); });
$('#previewEdit').onclick=()=>{ $('#previewDialog').close(); if(previewState==='report'){ if(reportEditFn) reportEditFn(); } else if(previewState!=='ref'){ pendingSave=null; } };
$('#previewConfirm').onclick=async()=>{ if(previewState==='report'){ $('#previewDialog').close(); return; } if(!pendingSave)return; const wasNew=!pendingSave.id; const savedData=pendingSave; commitSave(savedData); pendingSave=null; $('#previewDialog').close(); if(!wasNew) toast('✏️ บันทึกการแก้ไขแล้ว'); await offerVctAfterSave(savedData); };
// หลังบันทึกเสร็จ — ถ้าบุคลากรยินยอมให้ตรวจเลือด ค่อยถามว่าจะกรอก/พิมพ์เอกสารแนบ VCT หรือไม่
async function offerVctAfterSave(data){
  if(formMode==='staff' && data && data.consentBloodTest==='ใช่'){
    const rec=records().find(x=>x.id===data.id);
    if(rec && await confirmDialog('บันทึกเรียบร้อย ✅\n\nบุคลากรยินยอมให้ตรวจเลือด — ต้องการกรอก/แก้ไข แล้วพิมพ์เอกสารแนบ VCT หรือไม่?',{kind:'ask',yes:'กรอก/พิมพ์ VCT',no:'ยังไม่ต้อง'})){
      openVct(rec); return;
    }
  }
  editorBack();
}   // เรคคอร์ดใหม่: commitSave เขียนลงชีต + เด้งป๊อปอัพผลเดียวชัดเจน (ไม่ต้อง toast ซ้ำ)
$('#warnDialog').addEventListener('cancel',()=>{ pendingSave=null; });
$('#previewDialog').addEventListener('cancel',()=>{ pendingSave=null; });
function openRecord(id){ selectedId=id; const r=allRecords().find(x=>x.id===selectedId); if(!r)return;
  const role=AUTH&&AUTH.role, full=(role==='admin'||role==='sup');
  // ICN/เวรตรวจการ: คลิกแล้วเปิดฟอร์มกรอกส่วนที่ 4 ได้ทันที (รวมรายการจากชีต — admin/sup บันทึกกลับชีตได้)
  if(dashMode==='icn'){ (full?openFullEdit:openIcnEdit)(r); return; }
  if(dashMode==='vct' && (!r.imported || full)){ openVct(r); return; }
  $('#detailContent').innerHTML=detailHtml(pdpaView(r), r.imported);$('#editRecord').textContent=dashMode==='admin'?'แก้ไข/จัดการทั้งหมด':'แก้ไข';
  const canEditAll=AUTH&&(AUTH.role==='admin'||AUTH.role==='sup');   // แอดมิน/เวรตรวจการ แก้ไขได้ทุกรายการ (รวมจากชีต) แล้วบันทึกกลับ
  $('#editRecord').classList.toggle('hidden', !!r.imported && !canEditAll); const del=$('#deleteRecord'); if(del)del.classList.toggle('hidden',!!r.imported);
  $('#detailDialog').showModal();}
const recClick=e=>{ const btn=e.target.closest('[data-view]'); if(!btn)return; openRecord(btn.dataset.view); };
$('#recordRows').onclick=recClick;
$('#recordCards')&&($('#recordCards').onclick=recClick);
$('.dialog-close').onclick=()=>$('#detailDialog').close();
$('#editRecord').onclick=()=>{const r=allRecords().find(x=>x.id===selectedId);if(r){$('#detailDialog').close(); chooseEdit(r);}};  // allRecords → หาเรคคอร์ดจากชีตเจอด้วย (แอดมินแก้ไข+บันทึกกลับได้)
$('#attachVctBtn').onclick=openVctFromEditor;
$('#attachInput')?.addEventListener('change', e=>{ const fs=[...e.target.files]; e.target.value=''; if(fs.length) onAttachFiles(fs); });
$('#followups')?.addEventListener('click', e=>{ if(e.target.closest('#runAppointBtn')) runFollowAppoints(); else if(e.target.closest('#printAppointBtn')) printAppointSlip(); });
$('#attachList')?.addEventListener('click', e=>{ const b=e.target.closest('.attach-del'); if(!b)return; const i=+b.dataset.i; if(i>=0 && i<EDIT_ATTACH.length){ EDIT_ATTACH.splice(i,1); renderAttachList(); formDirty=true; } });
let AI_BUSY=false;
$('#aiInput')?.addEventListener('change', e=>{ const f=e.target.files&&e.target.files[0]; e.target.value=''; if(f) onAiFile(f); });
// ส่งภาพ/เอกสารให้ AI (Gemini) อ่าน → เซิร์ฟเวอร์สร้าง "ร่าง" ในทะเบียน → เปิดร่างมาให้ตรวจ
async function onAiFile(file){
  if(AI_BUSY){ popup('⏳ กำลังอ่านไฟล์ก่อนหน้าอยู่ กรุณารอสักครู่','warn'); return; }
  const hook=getSheetHook(); if(!hook){ popup('ยังไม่ได้เชื่อมต่อทะเบียนกลาง','warn'); return; }
  if(file.size>12*1024*1024){ popup('⚠️ ไฟล์ใหญ่เกิน 12MB','warn'); return; }
  const setS=(h)=>{ const b=$('#aiStatus'); if(b) b.innerHTML=h; };
  let mime=file.type||''; const nm=(file.name||'').toLowerCase();
  if(!mime){ if(/\.(heic|heif)$/.test(nm)) mime='image/heic'; else if(/\.pdf$/.test(nm)) mime='application/pdf'; else if(/\.png$/.test(nm)) mime='image/png'; else mime='image/jpeg'; }
  AI_BUSY=true;
  setS('<div class="ai-run"><span class="ai-spin"></span> กำลังส่งไฟล์ให้ AI อ่าน…</div>');
  try{
    const data=await fileToBase64(file);
    const reqId='ai'+Date.now()+Math.floor(Math.random()*1e6);
    const payload=JSON.stringify({action:'aiExtract', sheet:REGISTRY_SHEET, reqId, name:file.name, mime, data});
    const sent=await xhrPostProgress(hook, payload, frac=>{ setS('<div class="ai-run"><span class="ai-spin"></span> กำลังส่งไฟล์… '+Math.round(frac*100)+'%</div>'); });
    if(!sent){ setS('<div class="ai-err">❌ ส่งไฟล์ไม่สำเร็จ ลองใหม่อีกครั้ง</div>'); AI_BUSY=false; return; }
    setS('<div class="ai-run"><span class="ai-spin"></span> 🤖 AI กำลังอ่านข้อมูลจากเอกสาร… (ปกติ 10–40 วินาที)</div>');
    const t0=Date.now();
    while(Date.now()-t0<180000){
      await sleepMs(5000);
      try{ await loadRegistryFromSheet(); }catch(e){}
      const rec=allRecords().find(r=>r && r.aiReqId===reqId);
      if(rec){ setS('<div class="ai-ok">✅ AI อ่านเสร็จแล้ว — เปิดร่างให้ตรวจสอบ ตรวจ/แก้ให้ถูกต้องแล้วกดบันทึก</div>'); AI_BUSY=false; openAdminEdit(rec); return; }
    }
    setS('<div class="ai-err">⏳ รอผลนานเกินไป — โปรดตรวจว่าตั้งค่า GEMINI_API_KEY แล้ว หรือกดรีเฟรชแล้วมองหา “(ร่าง AI รอตรวจ)” ในทะเบียน</div>');
  }catch(e){ setS('<div class="ai-err">❌ ผิดพลาด: '+((e&&e.message)||e)+'</div>'); }
  AI_BUSY=false;
}
// ===== สรุปรายงานแพทย์ (คัดลอกไป LINE) =====
function sumDate(v){ if(!v) return ''; try{ const d=new Date(v+'T00:00:00'); const m=['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.']; return d.getDate()+' '+m[d.getMonth()]+' '+(d.getFullYear()+543); }catch(e){ return String(v); } }
function labVal(v){ v=String(v==null?'':v).trim(); if(!v) return ''; if(v==='บวก'||/^pos/i.test(v)) return 'Positive'; if(v==='ลบ'||/^neg/i.test(v)) return 'Negative'; if(v==='ไม่ตรวจ'||v==='ยังไม่ได้ตรวจ') return 'ยังไม่ได้ตรวจ'; return v; }
function summaryReportText(r){
  const L=[]; const line=(s)=>L.push(s);
  const bullet=(label,val)=>{ const v=(val==null?'':String(val)).trim(); if(v) line('• '+label+' : '+v); };
  const labLine=(label,val)=>{ const v=labVal(val); if(v) line('• '+label+' : '+v); };
  const fullName=[r.staffName,r.staffName2].filter(x=>x&&String(x).trim()).join(' ').trim();
  const exposure=Array.isArray(r.exposureType)?r.exposureType.filter(Boolean).join(', '):(r.exposureType||'');
  const site=Array.isArray(r.bodySite)?r.bodySite.filter(Boolean).join(', '):(r.bodySite||'');
  line('🩺 รายงานอุบัติเหตุเจ้าหน้าที่สัมผัสเลือด/สารคัดหลั่ง');
  line('รพ.ศรีสังวรสุโขทัย');
  line('');
  line('1️⃣ ข้อมูลบุคลากรผู้สัมผัส');
  bullet('ชื่อ-สกุล', fullName);
  if(r.staffHn) bullet('HN', r.staffHn);
  { const g=String(r.gender||'').trim(), a=String(r.age||'').trim(); const s=[g, a?('อายุ '+a+' ปี'):''].filter(Boolean).join(' '); if(s) line('• เพศ/อายุ : '+s); }
  bullet('ตำแหน่ง', r.staffType?posLabel(r.staffType):'');
  bullet('หน่วยงาน', r.department);
  bullet('กลุ่มงาน', r.workGroup);
  { const y=Number(r.workYears||0), mo=Number(r.workMonths||0); if(y||mo) line('• อายุงาน : '+(y?y+' ปี ':'')+(mo?mo+' เดือน':'').trim()); }
  { const dt=sumDate(r.incidentDate), tm=String(r.incidentTime||'').trim(); const s=[dt, tm?('เวลา '+tm+' น.'):''].filter(Boolean).join(' '); if(s) line('• วัน/เวลาเกิดเหตุ : '+s); }
  bullet('สถานที่', r.location);
  { const s=[exposure, site].filter(Boolean).join(' · '); if(s) line('• ลักษณะการสัมผัส : '+s); }
  bullet('เหตุการณ์', r.incidentDescription);
  bullet('การปฐมพยาบาล', r.firstAid);
  if(labVal(r.staffHiv)||labVal(r.staffHbsAg)||labVal(r.staffAntiHbs)||labVal(r.staffHcv)){
    line(''); line('🔬 ผล LAB บุคลากร (Day 0)');
    labLine('Anti-HIV', r.staffHiv); labLine('HBsAg', r.staffHbsAg); labLine('Anti-HBs', r.staffAntiHbs); labLine('Anti-HCV', r.staffHcv);
  }
  const pl=(r.sourcePatients&&r.sourcePatients.length)?r.sourcePatients:[{name:r.sourceName,hn:r.sourceHn,hiv:r.sourceHiv,hbsAg:r.sourceHbsAg,hcv:r.sourceHcv,risk:r.sourceRisk,riskDetail:r.sourceRiskDetail}];
  const plReal=pl.filter(p=>p&&(p.name||p.hn||p.hiv||p.hbsAg||p.hcv||p.risk));
  if(plReal.length){
    line(''); line('😷 2️⃣ ข้อมูลผู้ป่วยต้นเหตุ');
    plReal.forEach((p,i)=>{
      const id=[p.name,p.hn].filter(Boolean).join(' / '); if(plReal.length>1) line('— คนที่ '+(i+1)+(id?(' : '+id):'')); else if(id) line('• ชื่อ/HN : '+id);
      const risk=[p.risk,p.riskDetail].filter(x=>x&&String(x).trim()).join(' — '); if(risk) line('• พฤติกรรมเสี่ยง : '+risk);
      const labs=[['Anti-HIV',p.hiv],['HBsAg',p.hbsAg],['Anti-HCV',p.hcv]].map(([k,v])=>{ const vv=labVal(v); return vv?(k+' '+vv):''; }).filter(Boolean).join(' · ');
      if(labs) line('🔬 ผล LAB : '+labs);
    });
  }
  if(r.pepRegimen||r.pepStart||r.pepOutcome||r.otherTreatment||r.noTreatmentReason){
    line(''); line('💊 3️⃣ การรักษา / PEP');
    if(r.pepRegimen==='ไม่ได้รับยา') line('• ไม่ได้รับยาป้องกัน (PEP)'); else bullet('สูตรยา', r.pepRegimen);
    bullet('ขนาดยา/สูตรอื่น', r.pepDose);
    { const s=[sumDate(r.pepStart), r.pepHours?('('+r.pepHours+' ชม.หลังเกิดเหตุ)'):''].filter(Boolean).join(' '); if(s) line('• เริ่มยา : '+s); }
    bullet('สิ้นสุดยา', sumDate(r.pepEnd)); bullet('ผลการรับประทาน', r.pepOutcome); bullet('ผลข้างเคียง/หยุดยา', r.pepNote);
    bullet('การรักษาอื่น', r.otherTreatment); bullet('เหตุผลที่ไม่ได้รับยา', r.noTreatmentReason);
  }
  const f1=(sumDate(r.follow1Date)||labVal(r.follow1HIV)||labVal(r.follow1HCV)), f3=(sumDate(r.follow3Date)||labVal(r.follow3HIV)), f6=(sumDate(r.follow6Date)||labVal(r.follow6HIV)||labVal(r.follow6HbsAg)||labVal(r.follow6HCV));
  if(f1||f3||f6){
    line(''); line('📅 4️⃣ การติดตามผลเลือด');
    if(f1){ const labs=[labVal(r.follow1HIV)?'HIV '+labVal(r.follow1HIV):'',labVal(r.follow1HCV)?'HCV '+labVal(r.follow1HCV):''].filter(Boolean).join(' · '); line('• เดือนที่ 1 '+(sumDate(r.follow1Date)?('('+sumDate(r.follow1Date)+')'):'')+(labs?' : '+labs:'')); }
    if(f3){ const labs=labVal(r.follow3HIV)?'HIV '+labVal(r.follow3HIV):''; line('• เดือนที่ 3 '+(sumDate(r.follow3Date)?('('+sumDate(r.follow3Date)+')'):'')+(labs?' : '+labs:'')); }
    if(f6){ const labs=[labVal(r.follow6HIV)?'HIV '+labVal(r.follow6HIV):'',labVal(r.follow6HbsAg)?'HBsAg '+labVal(r.follow6HbsAg):'',labVal(r.follow6HCV)?'HCV '+labVal(r.follow6HCV):''].filter(Boolean).join(' · '); line('• เดือนที่ 6 '+(sumDate(r.follow6Date)?('('+sumDate(r.follow6Date)+')'):'')+(labs?' : '+labs:'')); }
  }
  if(r.notes||r.doctorName){ line(''); if(String(r.notes||'').trim()) line('📝 หมายเหตุ : '+String(r.notes).trim()); if(String(r.doctorName||'').trim()) line('👨‍⚕️ แพทย์ผู้ดูแล : '+String(r.doctorName).trim()); }
  return L.join('\n').replace(/\n{3,}/g,'\n\n').trim();
}
$('#summaryBtn')?.addEventListener('click', ()=>{
  const r=formDataObject(); const txt=summaryReportText(r);
  const ta=$('#summaryText'); if(ta) ta.value=txt;
  const msg=$('#summaryCopyMsg'); if(msg) msg.textContent='';
  $('#summaryDlg')?.showModal();
});
$('#summaryClose')?.addEventListener('click', ()=>$('#summaryDlg')?.close());
$('#summaryCopy')?.addEventListener('click', async()=>{
  const ta=$('#summaryText'); if(!ta) return; const msg=$('#summaryCopyMsg');
  try{ await navigator.clipboard.writeText(ta.value); if(msg){ msg.textContent='✅ คัดลอกแล้ว — วางในไลน์ได้เลย'; msg.style.color='#1f9d55'; } toast('✅ คัดลอกข้อความสรุปแล้ว'); }
  catch(e){ try{ ta.removeAttribute('readonly'); ta.focus(); ta.select(); document.execCommand('copy'); ta.setAttribute('readonly','true'); if(msg){ msg.textContent='✅ คัดลอกแล้ว'; msg.style.color='#1f9d55'; } }catch(e2){ if(msg){ msg.textContent='⚠️ คัดลอกไม่สำเร็จ กดค้างที่ข้อความเพื่อคัดลอกเอง'; msg.style.color='#c0392b'; } } }
});
// (เอาการเด้งใบ VCT ตอนติ๊ก "ยินยอมให้ตรวจเลือด" ออก — ให้บันทึกก่อน แล้วค่อยถามเรื่อง VCT ภายหลัง)
$('#deleteRecord').onclick=async()=>{if(!await confirmDialog('ยืนยันการลบรายการนี้? ข้อมูลที่ลบไม่สามารถกู้คืนได้',{kind:'error',yes:'ลบรายการ',no:'ยกเลิก'}))return;persist(records().filter(r=>r.id!==selectedId));$('#detailDialog').close();renderDashboard();toast('ลบรายการแล้ว')};
function printSelectedRecord(){ const r=allRecords().find(x=>x.id===selectedId); if(!r)return; $('#pageStyle').textContent=printPageCss(hasVct(r)?'mix':'a4'); $('#printArea').innerHTML=fullDocHtml(pdpaView(r)); $('#detailDialog').close(); document.body.classList.add('printing'); setTimeout(()=>window.print(),60); }
const APPT_PAGE_CSS='@page{size:148mm 105mm;margin:0}';   // บัตรนัด A6 แนวนอน
function printApptCard(){ const r=allRecords().find(x=>x.id===selectedId); if(!r)return; $('#pageStyle').textContent=APPT_PAGE_CSS; $('#printArea').innerHTML=`<div class="appt-page">${apptCardHtml(r)}</div>`; $('#detailDialog').close(); document.body.classList.add('printing'); setTimeout(()=>window.print(),60); }
$('#printRecord').onclick=printSelectedRecord;
$('#apptCard')&&($('#apptCard').onclick=printApptCard);
$('#printRecordPdf').onclick=e=>{ const r=allRecords().find(x=>x.id===selectedId); if(!r)return; savePdf(fullDocHtml(pdpaView(r)), pdfFileName(r,'Form-IC'), e.currentTarget); };   // ดาวน์โหลดไฟล์ PDF ลงอุปกรณ์
window.addEventListener('afterprint',()=>{ document.body.classList.remove('printing'); $('#printArea').innerHTML=''; });
$('#exportJson').onclick=()=>{const data=records();if(!data.length)return toast('ยังไม่มีข้อมูลสำหรับสำรอง');download(`occupational-exposure-backup-${new Date().toISOString().slice(0,10)}.json`,JSON.stringify(data,null,2),'application/json')};
$('#exportCsv').onclick=csvExport;

// ---- การจัดการข้อมูล (admin: full editor for both the main form and VCT) ----
function dataMgrOpen(){ const d=$('#dataMgr'); return !!(d && d.open); }
const DM_TYPES=['text','textarea','number','date','time','select','radio','checkbox','picture','section'];
// working copies + deletion sets, per scope ('main' = fields sheet, 'vct' = vct sheet)
let DM_EDIT={}, DM_VEDIT={}, DM_DELETED=new Set(), DM_VDELETED=new Set(), DM_NEW=new Set(), DM_VNEW=new Set();
const dmScopeObj=s=>s==='vct'?DM_VEDIT:DM_EDIT;
const dmScopeDel=s=>s==='vct'?DM_VDELETED:DM_DELETED;
const dmScopeNew=s=>s==='vct'?DM_VNEW:DM_NEW;
function dmCloneOf(src){ const o={}; Object.entries(src).forEach(([k,c])=>{ o[k]={label:c.label||'',type:c.type||'text',options:(c.options||[]).join('|'),required:!!c.required,section:c.section!=null?String(c.section):'',order:c.order!=null?c.order:'',hidden:!!c.hidden,locked:!!c.locked,pull:!!c.pull}; }); return o; }
const dmStatusOf=e=>e.pull?'ดึงข้อมูล':(e.hidden?'ซ่อน':(e.locked?'ยังไม่กรอก':''));
const dmStatusCls=v=>v==='ซ่อน'?'hide':(v==='ยังไม่กรอก'?'lock':(v==='ดึงข้อมูล'?'pull':''));
function dmSetStatus(e,val){ e.hidden=(val==='ซ่อน'); e.locked=(val==='ยังไม่กรอก'); e.pull=(val==='ดึงข้อมูล'); }
function dmSegHtml(key,val,scope){ const opts=[['','ปกติ'],['ยังไม่กรอก','ยังไม่กรอก'],['ซ่อน','ซ่อน']]; if(scope==='vct')opts.push(['ดึงข้อมูล','ดึงข้อมูล']); return `<div class="dm-seg" data-key="${esc(key)}">`+opts.map(([v,l])=>`<button type="button" class="${val===v?'on '+dmStatusCls(v):''}" data-val="${esc(v)}">${l}</button>`).join('')+`</div>`; }
function dmSegSet(seg,val){ [...seg.children].forEach(x=>{ x.className = x.dataset.val===val ? ('on '+dmStatusCls(val)) : ''; }); }
function dmSortedOf(obj,newSet){ const isNew=k=>!!(newSet&&newSet.has(k)); return Object.entries(obj).sort((a,b)=>{ const na=isNew(a[0])?0:1, nb=isNew(b[0])?0:1; if(na!==nb)return na-nb; if(na===0)return 0; const sa=Number(a[1].section)||0, sb=Number(b[1].section)||0; if(sa!==sb)return sa-sb; const oa=a[1].type==='section'?-1:(Number(a[1].order)||0), ob=b[1].type==='section'?-1:(Number(b[1].order)||0); return oa-ob; }); }
function dmSecOptions(obj,cur){ const secs=Object.entries(obj).filter(([k,e])=>e.type==='section').sort((a,b)=>(Number(a[1].section)||0)-(Number(b[1].section)||0)); let html=`<option value=""${(cur??'')===''?' selected':''}>— เลือกส่วน —</option>`+secs.map(([k,e])=>`<option value="${esc(e.section)}"${String(e.section)===String(cur)?' selected':''}>${esc(e.section)} · ${esc(e.label||k)}</option>`).join(''); if((cur??'')!==''&&!secs.some(([k,e])=>String(e.section)===String(cur))) html+=`<option value="${esc(cur)}" selected>${esc(cur)}</option>`; return html; }
function dmEditorHtml(obj,scope){
  let html='';
  const newSet=dmScopeNew(scope);
  dmSortedOf(obj,newSet).forEach(([key,e])=>{
    const nu=newSet.has(key)?' dm-isnew':'';
    const st=e.hidden?' dm-c-hide':(e.locked?' dm-c-lock':'');
    if(e.type==='section'){ html+=`<div class="dm-sec dm-sec-edit${nu}" data-scope="${scope}"><input class="dm-secname" data-key="${esc(key)}" data-f="label" value="${esc(e.label)}"><code>${esc(key)}</code><button type="button" class="dm-del" data-key="${esc(key)}" title="ลบส่วนนี้">✕</button></div>`; return; }
    html+=`<div class="dm-card${nu}${st}" data-scope="${scope}" data-key="${esc(key)}">`+`
      <div class="dm-l1"><input class="dm-label" data-key="${esc(key)}" data-f="label" value="${esc(e.label)}" placeholder="คำถาม"><code class="dm-key">${esc(key)}</code><button type="button" class="dm-del" data-key="${esc(key)}" title="ลบคำถามนี้">✕</button></div>
      <div class="dm-l2">
        <label class="dm-mini">ส่วน<select data-key="${esc(key)}" data-f="section">${dmSecOptions(obj,e.section)}</select></label>
        <label class="dm-mini">ประเภท<select data-key="${esc(key)}" data-f="type">${DM_TYPES.map(t=>`<option${t===e.type?' selected':''}>${t}</option>`).join('')}</select></label>
        <label class="dm-mini dm-grow">ตัวเลือก (คั่นด้วย |)<input data-key="${esc(key)}" data-f="options" value="${esc(e.options)}" placeholder="—"></label>
        <label class="dm-mini dm-num">ลำดับ<input type="number" step="0.1" data-key="${esc(key)}" data-f="order" value="${esc(e.order)}"></label>
        <label class="dm-chk"><input type="checkbox" data-key="${esc(key)}" data-f="required"${e.required?' checked':''}> จำเป็น</label>
      </div>
      <div class="dm-l3"><span class="dm-stlbl">สถานะ</span>${dmSegHtml(key,dmStatusOf(e),scope)}</div>
    </div>`;
  });
  return html;
}
function renderDataMgr(){
  $('#dmList').innerHTML=dmEditorHtml(DM_EDIT,'main');
  $('#dmVct').innerHTML=dmEditorHtml(DM_VEDIT,'vct');
  $('#dmIntro').innerHTML='แก้ไขได้ทุกคอลัมน์ (คำถาม · ประเภท · ตัวเลือก · ลำดับ · จำเป็น · สถานะ) เพิ่ม/ลบ ส่วนและคำถามได้ทั้ง <b>ฟอร์มหลัก</b> และ <b>VCT / ใบยินยอม</b> แล้วกด <b>บันทึกลงชีต</b> เพื่อบันทึกถาวรและปรับใช้ทันที';
  $('#dmHint').textContent='แก้แล้วกด “บันทึกลงชีต” เพื่อยืนยัน';
}
function dmToCfg(obj){ const cfg={}; Object.entries(obj).forEach(([k,e])=>{ const c={label:e.label,type:e.type||'text'}; const opts=(e.options||'').split('|').map(s=>s.trim()).filter(Boolean); if(opts.length)c.options=opts; c.required=!!e.required; if(e.section!=='')c.section=e.section; if(e.order!=='')c.order=Number(e.order)||0; c.hidden=!!e.hidden; c.locked=!!e.locked; c.pull=!!e.pull; cfg[k]=c; }); return cfg; }
function dmApplyMain(){ FIELD_CFG=dmToCfg(DM_EDIT); localStorage.setItem(FIELDS_CACHE_KEY,JSON.stringify(FIELD_CFG)); reconcileFieldStatus(); refreshOptionUI(); }
function dmApplyVct(){ VCT_CFG=dmToCfg(DM_VEDIT); localStorage.setItem(VCT_CACHE_KEY,JSON.stringify(VCT_CFG)); if($('#vct').open){ const r=records().find(x=>x.id===vctRecordId); if(r)openVct(r); } }
function dmSelectTab(k){ $$('.dm-tab').forEach(t=>t.classList.toggle('active', t.dataset.dmtab===k)); $$('.dm-pane').forEach(pn=>pn.classList.toggle('hidden', pn.dataset.pane!==k)); const b=$('#dataMgr .vct-body'); if(b)b.scrollTop=0; }
$$('.dm-tab').forEach(t=>t.onclick=()=>dmSelectTab(t.dataset.dmtab));
function openDataMgr(){ $('#dmOpenSheet').href=`https://docs.google.com/spreadsheets/d/${SHEET_ID}/edit`; DM_EDIT=dmCloneOf(FIELD_CFG); DM_VEDIT=dmCloneOf(VCT_CFG); DM_DELETED=new Set(); DM_VDELETED=new Set(); DM_NEW=new Set(); DM_VNEW=new Set(); renderDataMgr(); dmSelectTab('main'); const d=$('#dataMgr'); if(d.open)d.close(); d.showModal(); d.querySelector('.vct-body').scrollTop=0; }
$('#openDataMgr').onclick=openDataMgr;
$$('.icn-tab').forEach(t=>t.onclick=()=>icnSelectTab(t.dataset.icntab));
$('#icnPane')&&$('#icnPane').addEventListener('click',e=>{ const b=e.target.closest('[data-labprint]'); if(b) openReportHtml(labReqHtml(b.dataset.labprint), null, 'a4'); });
window.addEventListener('resize',()=>{ if(dashMode==='icn'&&$('#dashboard').classList.contains('active')) scaleLabDoc(); });
$('#dmClose').onclick=()=>$('#dataMgr').close();
function dmOnInput(e){ const el=e.target, wrap=el.closest('[data-scope]'); if(!wrap)return; const scope=wrap.dataset.scope, obj=dmScopeObj(scope), key=el.dataset.key, f=el.dataset.f; if(!key||!f||!obj[key])return; if(f==='required')obj[key].required=el.checked; else obj[key][f]=el.value; if(f==='section'){ if(el.value!=='')dmScopeNew(scope).delete(key); renderDataMgr(); } }
async function dmOnClick(e){
  const del=e.target.closest('.dm-del');
  if(del){ const wrap=del.closest('[data-scope]'), scope=wrap.dataset.scope, obj=dmScopeObj(scope), key=del.dataset.key, en=obj[key]; if(!en)return; const what=en.type==='section'?'ส่วน':'คำถาม'; if(!await confirmDialog(`ลบ${what} “${en.label||key}” ? (จะมีผลเมื่อกดบันทึกลงชีต)`,{kind:'error',yes:'ลบ',no:'ยกเลิก'}))return; delete obj[key]; dmScopeDel(scope).add(key); renderDataMgr(); return; }
  const b=e.target.closest('.dm-seg button'); if(!b)return; const wrap=b.closest('[data-scope]'), obj=dmScopeObj(wrap.dataset.scope); const seg=b.closest('.dm-seg'), key=seg.dataset.key, val=b.dataset.val; if(!obj[key])return; dmSetStatus(obj[key],val); dmSegSet(seg,val);
}
$('#dmList').addEventListener('input',dmOnInput); $('#dmVct').addEventListener('input',dmOnInput);
$('#dmList').addEventListener('click',dmOnClick); $('#dmVct').addEventListener('click',dmOnClick);
function dmMaxSection(obj){ let mx=0; Object.values(obj).forEach(e=>{ if(e.type==='section'){ const n=Number(e.section)||0; if(n>mx)mx=n; } }); return mx; }
function dmMaxOrder(obj,sec){ let mx=0; Object.values(obj).forEach(e=>{ if(e.type!=='section'&&String(e.section)===String(sec)){ const n=Number(e.order)||0; if(n>mx)mx=n; } }); return mx; }
function dmAddSection(scope){ const obj=dmScopeObj(scope), n=dmMaxSection(obj)+1, key=(scope==='vct'?'vsec':'sec')+n; obj[key]={label:'ส่วนใหม่ '+n,type:'section',options:'',required:false,section:String(n),order:0,hidden:false,locked:false}; dmScopeNew(scope).add(key); renderDataMgr(); const el=$(`#${scope==='vct'?'dmVct':'dmList'} .dm-secname[data-key="${key}"]`); if(el){ el.scrollIntoView({block:'center'}); el.focus(); el.select&&el.select(); } toast('เพิ่มส่วนใหม่แล้ว — แก้ชื่อแล้วกดบันทึกลงชีต'); }
async function dmAddField(scope){ const obj=dmScopeObj(scope); let key=await promptDialog('ตั้งชื่อ key ของช่องใหม่ (อังกฤษ/ตัวเลข ไม่ซ้ำ) เช่น extraNote',{placeholder:'extraNote',validate:v=>{ if(!v)return 'กรุณากรอก key'; if(!/^[A-Za-z][A-Za-z0-9_]*$/.test(v))return 'key ต้องขึ้นต้นด้วยตัวอักษรอังกฤษ และใช้ได้เฉพาะ A-Z a-z 0-9 _'; if(obj[v])return 'key นี้มีอยู่แล้ว'; return ''; }}); if(key==null)return; key=key.trim(); if(!key)return; obj[key]={label:'',type:'text',options:'',required:false,section:'',order:'',hidden:false,locked:false}; dmScopeNew(scope).add(key); renderDataMgr(); const el=$(`#${scope==='vct'?'dmVct':'dmList'} .dm-card[data-key="${key}"] .dm-label`); if(el){ el.scrollIntoView({block:'center'}); el.focus(); } toast('เพิ่มคำถามใหม่แล้ว — เลือก “ส่วน” และกรอกรายละเอียด แล้วกดบันทึกลงชีต'); }
$('#dmAddSection').onclick=()=>dmAddSection('main');
$('#dmAddField').onclick=()=>dmAddField('main');
$('#dmVAddSection').onclick=()=>dmAddSection('vct');
$('#dmVAddField').onclick=()=>dmAddField('vct');
$('#dmReset').onclick=()=>{ DM_EDIT=dmCloneOf(FIELD_CFG); DM_VEDIT=dmCloneOf(VCT_CFG); DM_DELETED=new Set(); DM_VDELETED=new Set(); DM_NEW=new Set(); DM_VNEW=new Set(); renderDataMgr(); toast('คืนค่าตามที่บันทึกไว้แล้ว'); };
$('#dmCopy').onclick=async()=>{ const head=['ส่วน','ลำดับ','key','คำถาม','ประเภท','ตัวเลือก','จำเป็น','สถานะ']; const rows=Object.entries(DM_EDIT).map(([k,e])=>[e.section,e.order,k,e.label,e.type,e.options,e.required?'✓':'',dmStatusOf(e)].join('\t')); const tsv=[head.join('\t')].concat(rows).join('\n'); try{await navigator.clipboard.writeText(tsv);}catch{const ta=document.createElement('textarea');ta.value=tsv;document.body.appendChild(ta);ta.select();document.execCommand('copy');ta.remove();} toast('คัดลอกฟอร์มหลักแล้ว — วางที่ A1 ในแท็บ fields'); };

// ---- บันทึกลงชีตอัตโนมัติ ผ่าน Google Apps Script Web App ----
const SHEET_HOOK_KEY='icsswh-sheet-webhook-v1';
const DEFAULT_SHEET_HOOK='https://script.google.com/macros/s/AKfycbwwPev3D6Sthht2ky6bI3axBepL-Ljju-pSa0gsJlnAFAJ8zb3XcS7ruF1225GDyAC9IQ/exec';
const getSheetHook=()=>{ try{return localStorage.getItem(SHEET_HOOK_KEY)||DEFAULT_SHEET_HOOK;}catch{return DEFAULT_SHEET_HOOK;} };
// วันที่แบบทะเบียนเดิม: d/m/พ.ศ. (เช่น 11/10/2567)
function regThaiDate(iso){ if(!iso)return ''; const d=new Date(iso+'T00:00:00'); if(isNaN(d))return iso; return d.getDate()+'/'+(d.getMonth()+1)+'/'+(d.getFullYear()+543); }
// จับคู่ค่าจากฟอร์ม → หัวคอลัมน์ของแท็บ 01-บันชีรายชื่อ (เฉพาะคอลัมน์ที่ชื่อไม่ซ้ำ ปลอดภัยต่อการเรียงคอลัมน์)
function registryValuesOf(r){ const p0=(r.sourcePatients&&r.sourcePatients[0])||{}; const A=v=>Array.isArray(v)?v.filter(Boolean).join(', '):(v||''); const nm=String(p0.name||r.sourceName||'').trim().split(/\s+/).filter(Boolean);
  return {
    'หน่วยงาน':r.department||'', 'ตำแหน่ง':r.staffType||'', 'ประเภท':r.staffType||'',
    'ชื่อบุคลากร':r.staffName||'', 'นามสกุลบุคลากร':r.staffName2||'',
    'Soundex code':r.soundex||'', 'HN code':r.hn||'', 'HNบุคลากร':r.staffHn||'',
    'อายุ (ปี)':r.age||'', 'Tel':r.phone||'', 'เพศ':r.gender||'',
    'ปีงบ':feYear(r.incidentDate)||'', 'วันที่เกิดเหตุ':regThaiDate(r.incidentDate),
    'เวร':r.shift||'', 'เวลา':r.incidentTime||'',
    'ลักษณะเหตุ':r.sharpType||'', 'ตำแหน่งสัมผัส':A(r.bodySite), 'เลือด/สารคัดหลั่ง':A(r.exposureType),
    'เหตุการณ์':r.incidentDescription||'', 'มือ':r.hand||'', 'นิ้ว':A(r.fingerSite),
    'อายุการทำงาน จนท. (ปี)':r.workYears||'',
    'HN ผู้ป่วย':p0.hn||r.sourceHn||'', 'ชื่อผู้ป่วย':nm[0]||'', 'นามสกุลผู้ป่วย':nm.slice(1).join(' '),
    'Anti HIV CLIA':p0.hiv||r.sourceHiv||'', 'HBs Ag':p0.hbsAg||r.sourceHbsAg||'', 'Anti HCV':p0.hcv||r.sourceHcv||'',
    'พฤติกรรมเสี่ยง':p0.risk||r.sourceRisk||'', 'ยา 28 day':r.pepRegimen||''
  };
}
const THMON_FULL=['มกราคม','กุมภาพันธ์','มีนาคม','เมษายน','พฤษภาคม','มิถุนายน','กรกฎาคม','สิงหาคม','กันยายน','ตุลาคม','พฤศจิกายน','ธันวาคม'];
function thMonthFull(iso){ if(!iso)return ''; const d=new Date(iso+'T00:00:00'); return isNaN(d)?'':THMON_FULL[d.getMonth()]; }
// สร้างแถวข้อมูลตาม "ตำแหน่งคอลัมน์จริง" ของแท็บทะเบียน (รองรับหัวคอลัมน์ชื่อซ้ำ เช่น "HBs Ag", "วันที่เริ่มยา")
// → เขียนลงคอลัมน์แยกได้ครบ ไม่ชนช่องกัน (occ = ลำดับการพบหัวคอลัมน์ชื่อเดียวกัน 0-based)
function registryRowArray(r){
  const H=REGISTRY_HEADERS; if(!H||!H.length) return null;
  const p0=(r.sourcePatients&&r.sourcePatients[0])||{};
  const A=v=>Array.isArray(v)?v.filter(Boolean).join(', '):(v||'');
  const nm=String(p0.name||r.sourceName||'').trim().split(/\s+/).filter(Boolean);
  const arr=H.map(()=>'');
  const nth=(name,occ)=>{ let c=0; for(let i=0;i<H.length;i++){ if(String(H[i]).trim()===name){ if(c===(occ||0))return i; c++; } } return -1; };
  const set=(name,occ,val)=>{ const i=nth(name,occ); if(i>=0 && val!=null && String(val)!=='') arr[i]=val; };
  // ข้อมูลหลัก (คอลัมน์ชื่อไม่ซ้ำ)
  set('หน่วยงาน',0,r.department); set('ตำแหน่ง',0,posCode(r.staffType)); set('ประเภท',0,posCode(r.staffType));
  set('ชื่อบุคลากร',0,r.staffName); set('นามสกุลบุคลากร',0,r.staffName2);
  set('Soundex code',0,r.soundex); set('HN code',0,r.hn); set('HNบุคลากร',0,r.staffHn);
  set('อายุ (ปี)',0,r.age); set('Tel',0,r.phone); set('เพศ',0,r.gender);
  set('ปีงบ',0,feYear(r.incidentDate)); set('วันที่เกิดเหตุ',0,regThaiDate(r.incidentDate)); set('เดือน',0,thMonthFull(r.incidentDate));
  set('เวร',0,r.shift); set('เวลา',0,r.incidentTime);
  set('ลักษณะเหตุ',0,r.sharpType); set('ตำแหน่งสัมผัส',0,A(r.bodySite)); set('เลือด/สารคัดหลั่ง',0,A(r.exposureType));
  set('เหตุการณ์',0,r.incidentDescription); set('มือ',0,r.hand); set('นิ้ว',0,A(r.fingerSite));
  set('อายุการทำงาน จนท. (ปี)',0,r.workYears);
  // ผู้ป่วยต้นเหตุ
  set('HN ผู้ป่วย',0,p0.hn||r.sourceHn); set('ชื่อผู้ป่วย',0,nm[0]); set('นามสกุลผู้ป่วย',0,nm.slice(1).join(' '));
  set('สิทธิผู้ป่วย',0,p0.rights||r.sourceRights);
  set('Anti HIV CLIA',0,p0.hiv||r.sourceHiv); set('HBs Ag',0,p0.hbsAg||r.sourceHbsAg); set('Anti HCV',0,p0.hcv||r.sourceHcv);
  set('พฤติกรรมเสี่ยง',0,p0.risk||r.sourceRisk);
  // การรักษา PEP (ยา 28 วัน) — "วันที่เริ่มยา" ตัวที่ 2 (occ 1) คือของยา 28 วัน
  set('ยา 28 day',0,r.pepRegimen); set('วันที่เริ่มยา',1,regThaiDate(r.pepStart));
  if(r.pepOutcome==='ครบ') set('ครบ',0,'✓'); if(r.pepOutcome==='ไม่ครบ') set('ไม่ครบ',0,'✓');
  set('หยุดยาเนื่องจาก',0,r.pepNote);
  // ผลเลือดเจ้าหน้าที่ Day0 — "HBs Ag" ตัวที่ 2 (occ 1) คือของเจ้าหน้าที่
  set('HIV',0,r.staffHiv); set('Anti-HBs',0,r.staffAntiHbs); set('Anti-HCV',0,r.staffHcv); set('HBs Ag',1,r.staffHbsAg);
  set('Creatinine',0,r.creatinine); set('Bun',0,r.bun); set('SGPT',0,r.sgpt); set('SGOT',0,r.sgot);
  // สำรองข้อมูลเต็ม + ลายเซ็น (บีบแล้ว)
  set('JSON',0,fullRecordJson(r));
  if(sigSrc(r.sign)) set(SIGN_COL,0,r.sign);
  const vb={}; Object.keys(r).forEach(k=>{ if((k==='counselorSign'||/^witnessSign/.test(k)) && sigSrc(r[k])) vb[k]=r[k]; });
  if(Object.keys(vb).length) set(VCTSIGN_COL,0,JSON.stringify(vb));
  return arr;
}
// แนบคอลัมน์ระบบ (JSON + ลายเซ็น + ลายเซ็นVCT) เข้ากับ rowValues/headers เสมอ แม้ชีตยังไม่มีคอลัมน์
// เซิร์ฟเวอร์สร้างคอลัมน์ให้เองตอน append และจับคู่ตามชื่อ — กันลายเซ็น/JSON หลุดในเส้นทาง positional
function withSystemCols(rc, rowArr){
  const H=REGISTRY_HEADERS.slice(), rv=rowArr.slice();
  const put=(col,val)=>{ if(val==null||val==='')return; const i=H.indexOf(col); if(i>=0){ rv[i]=val; } else { H.push(col); rv.push(val); } };
  put('JSON', fullRecordJson(rc));
  if(sigSrc(rc.sign)) put(SIGN_COL, rc.sign);
  const vb={}; Object.keys(rc).forEach(k=>{ if((k==='counselorSign'||/^witnessSign/.test(k)) && sigSrc(rc[k])) vb[k]=rc[k]; });
  if(Object.keys(vb).length) put(VCTSIGN_COL, JSON.stringify(vb));
  const au=attachUrlList(rc); if(au.length) put(ATTACH_COL, JSON.stringify(au));
  return {rowValues:rv, headers:H};
}
// เฉพาะไฟล์แนบที่อัปโหลดแล้ว (มี url) — เก็บลงคอลัมน์ ไฟล์แนบ (ไม่เก็บ base64)
function attachUrlList(r){ return (Array.isArray(r&&r.attachments)?r.attachments:[]).filter(a=>a&&a.url).map(a=>({url:a.url,name:a.name,mime:a.mime})); }
// เรียก Apps Script แบบ JSONP GET (อ่านผลข้ามโดเมนได้จริง ไม่ติด CORS)
function jsonpGet(url, params, timeout){ return new Promise(res=>{ const cb='__ic_cb_'+Date.now()+'_'+Math.floor(Math.random()*1e6); const s=document.createElement('script'); let done=false; const fin=v=>{ if(done)return; done=true; try{delete window[cb];}catch(e){} s.remove(); res(v); }; window[cb]=d=>fin(d); s.onerror=()=>fin(null); const qs=Object.keys(params).map(k=>encodeURIComponent(k)+'='+encodeURIComponent(params[k])).join('&'); s.src=url+(url.includes('?')?'&':'?')+qs+'&callback='+cb+'&t='+Date.now(); document.body.appendChild(s); setTimeout(()=>fin(null), timeout||15000); }); }
// ชื่อคอลัมน์เก็บรูปลายเซ็นแยกต่างหาก (แต่ละเซลล์เก็บได้สูงสุด ~50,000 ตัวอักษร) — ไม่ถูกตัดแม้ JSON ใหญ่
const SIGN_COL='ลายเซ็น';        // ลายเซ็นบุคลากร (แสดงบนใบรายงาน IC + VCT)
const VCTSIGN_COL='ลายเซ็นVCT';   // ลายเซ็นผู้ให้คำปรึกษา + พยาน (รวมเป็น JSON ย่อย)
const ATTACH_COL='ไฟล์แนบ';       // รายการลิงก์ไฟล์แนบใน Drive (JSON array [{url,name,mime}])
// คีย์ที่เป็นรูปลายเซ็น base64
function isSignKey(k){ return k==='sign'||k==='counselorSign'||/^witnessSign/.test(k); }
// คืนค่า src เฉพาะเมื่อเป็น data URL รูปจริง (กันรูปเสียจาก placeholder '[image]')
function sigSrc(s){ s=String(s||''); return s.indexOf('data:image')===0 ? s : ''; }
// บีบอัดรูป data URL ให้กว้างไม่เกิน maxW (ลายเซ็น PNG line-art เล็กมาก) เพื่อไม่ให้เซลล์/JSON ล้น
function shrinkImageDataUrl(dataUrl, maxW, type, q){
  return new Promise(resolve=>{
    if(!dataUrl || String(dataUrl).indexOf('data:image')!==0){ resolve(dataUrl||''); return; }
    try{ const img=new Image();
      img.onload=()=>{ try{
        const scale=img.width>maxW ? maxW/img.width : 1;
        const w=Math.max(1,Math.round(img.width*scale)), h=Math.max(1,Math.round(img.height*scale));
        const cv=document.createElement('canvas'); cv.width=w; cv.height=h; const cx=cv.getContext('2d');
        if(type==='image/jpeg'){ cx.fillStyle='#fff'; cx.fillRect(0,0,w,h); }
        cx.drawImage(img,0,0,w,h);
        const out=cv.toDataURL(type||'image/png', q||0.85);
        resolve(out.length<dataUrl.length ? out : dataUrl);   // ใช้อันที่เล็กกว่า
      }catch(e){ resolve(dataUrl); } };
      img.onerror=()=>resolve(dataUrl); img.src=dataUrl;
    }catch(e){ resolve(dataUrl); }
  });
}
// JSON เต็มของเรคคอร์ด (เก็บทุกช่อง) — ถ้าใหญ่เกินขนาดเซลล์ (มีลายเซ็น base64) จะแทนรูปด้วย "[image]"
function fullRecordJson(r){
  const clone={}; Object.keys(r).forEach(k=>{ if(k!=='_appended') clone[k]=r[k]; });
  let s=JSON.stringify(clone);
  if(s.length<=45000) return s;
  const strip=o=>{ if(o==null)return o; if(typeof o==='string')return o.indexOf('data:image')===0?'[image]':o; if(Array.isArray(o))return o.map(strip); if(typeof o==='object'){ const n={}; Object.keys(o).forEach(k=>{ n[k]=strip(o[k]); }); return n; } return o; };
  s=JSON.stringify(strip(clone));
  return s.length>45000 ? s.slice(0,44990)+'…' : s;
}
// เขียนแถวใหม่ต่อท้ายแท็บทะเบียน — เล็กพอใช้ JSONP GET (อ่านผลได้), ใหญ่ใช้ POST
async function appendRecordToSheet(r){ const url=getSheetHook(); if(!url) return {skipped:true};
  const resolveIds=(Array.isArray(r&&r.attachments)?r.attachments:[]).filter(a=>a&&a.attachId&&!a.url).map(a=>a.attachId);   // ไฟล์ที่อัปโหลดแล้วแต่ยังไม่มีลิงก์ → ให้เซิร์ฟเวอร์ค้นลิงก์จาก attachId
  // บีบอัดรูปลายเซ็นทุกช่องก่อนบันทึก (กว้างสุด 340px) ลดขนาดไม่ให้เซลล์/JSON ล้น
  const rc=Object.assign({}, r); rc.attachments=attachUrlList(rc);   // เก็บเฉพาะลิงก์ที่อัปโหลดแล้ว (ตัด localUrl/pending ออกจาก JSON)
  for(const k of Object.keys(rc)){ if(isSignKey(k) && typeof rc[k]==='string' && rc[k].indexOf('data:image')===0){ try{ rc[k]=await shrinkImageDataUrl(rc[k],340,'image/png'); }catch(e){} } }
  // เขียนแบบอิงตำแหน่งคอลัมน์จริง (ครบทุกช่อง รองรับหัวคอลัมน์ซ้ำ) ถ้ารู้หัวคอลัมน์แล้ว
  const rowArr=registryRowArray(rc);
  let payloadObj;
  if(rowArr){ payloadObj=withSystemCols(rc, rowArr); }
  else {   // fallback: ยังไม่โหลดหัวคอลัมน์ → เขียนตามชื่อ (เฉพาะคอลัมน์ไม่ซ้ำ) เหมือนเดิม
    const vals=registryValuesOf(rc), slim={}; Object.keys(vals).forEach(k=>{ if(String(vals[k]).trim()!=='') slim[k]=vals[k]; });
    slim['JSON']=fullRecordJson(rc);
    if(sigSrc(rc.sign)) slim[SIGN_COL]=rc.sign;
    const vb={}; Object.keys(rc).forEach(k=>{ if((k==='counselorSign'||/^witnessSign/.test(k)) && sigSrc(rc[k])) vb[k]=rc[k]; });
    if(Object.keys(vb).length) slim[VCTSIGN_COL]=JSON.stringify(vb);
    const au=attachUrlList(rc); if(au.length) slim[ATTACH_COL]=JSON.stringify(au);
    payloadObj={values:slim};
  }
  if(resolveIds.length) payloadObj.attachResolve=resolveIds;   // ให้เซิร์ฟเวอร์ผูกลิงก์ไฟล์แนบจาก attachId
  // POST อย่างเดียว — ห้ามใช้ JSONP GET เพราะเซิร์ฟเวอร์จะ append+แจ้งเตือนจริง แต่เครือข่ายนี้อ่านผลกลับไม่ได้ → fall through แล้วเขียนซ้ำ (2 แถว/แจ้งเตือน 2 รอบ)
  try{ await fetch(url,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify(Object.assign({action:'appendRow', sheet:REGISTRY_SHEET}, payloadObj))}); return {unverified:true}; }
  catch(e){ return {unverified:true}; } }
// เขียนทับแถวเดิม (ตาม seq) สำหรับเรคคอร์ดจากชีตที่ถูกแก้ไข — ต้อง deploy Apps Script .10 ขึ้นไป
async function updateRecordInSheet(r){
  const url=getSheetHook(); if(!url) return {skipped:true};
  const resolveIds=(Array.isArray(r&&r.attachments)?r.attachments:[]).filter(a=>a&&a.attachId&&!a.url).map(a=>a.attachId);
  const row = String(r.id||'').indexOf('sheet-')===0 ? String(r.id).slice(6) : '';
  if(!/^\d+$/.test(row)) return {skipped:true};
  // รวมกับเรคคอร์ดต้นฉบับจากชีต เพื่อไม่ให้ช่องที่ฟอร์มไม่แสดง (เช่น ค่าใช้จ่าย) หายไปตอนเขียน JSON
  const orig=(IMPORTED_RECORDS||[]).find(x=>x.id===r.id)||{};
  const rc=Object.assign({}, orig, r); rc.attachments=attachUrlList(rc);   // ลิงก์ที่อัปโหลดแล้วเท่านั้น (ไฟล์ใหม่ส่งแยกผ่าน attachUploads)
  for(const k of Object.keys(rc)){ if(isSignKey(k) && typeof rc[k]==='string' && rc[k].indexOf('data:image')===0){ try{ rc[k]=await shrinkImageDataUrl(rc[k],340,'image/png'); }catch(e){} } }
  const rowArr=registryRowArray(rc);
  let payloadObj;
  if(rowArr){ payloadObj=withSystemCols(rc, rowArr); }
  else { const vals=registryValuesOf(rc), slim={}; Object.keys(vals).forEach(k=>{ if(String(vals[k]).trim()!=='') slim[k]=vals[k]; }); slim['JSON']=fullRecordJson(rc); if(sigSrc(rc.sign)) slim[SIGN_COL]=rc.sign; payloadObj={values:slim}; }
  payloadObj.row=Number(row);                         // อ้างอิงเลขแถวจริง (ไม่ซ้ำ)
  payloadObj.verifyName=String(orig.staffName||rc.staffName||'').trim();   // ตรวจชื่อแถวก่อนเขียน กันทับผิดคน
  if(resolveIds.length) payloadObj.attachResolve=resolveIds;
  // POST อย่างเดียว — ไม่ใช้ JSONP GET (ดูเหตุผลใน appendRecordToSheet: กันเขียน/แจ้งเตือนซ้ำ)
  try{ await fetch(url,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify(Object.assign({action:'updateRow', sheet:REGISTRY_SHEET}, payloadObj))}); return {unverified:true}; }
  catch(e){ return {unverified:true}; } }
const APPS_SCRIPT_CODE=`var IC_VERSION='2568-09-28.29';
var IC_SHEET_ID='${SHEET_ID}';   // เปิดชีตด้วย ID ตรง (ใช้ได้ทั้งสคริปต์แบบผูกชีตและสแตนด์อโลน)
var IC_ATTACH_FOLDER_ID='1d_xRJzP_HGldiCpTHqMWF_ErFO2ZsTuk';   // โฟลเดอร์ Drive สำหรับเก็บไฟล์แนบ (ปักหมุดด้วย ID)
var ATTACH_COL='ไฟล์แนบ';   // คอลัมน์เก็บรายการลิงก์ไฟล์แนบ (JSON array)
// อัปโหลดไฟล์แนบใหม่ (base64) ขึ้น Drive แล้วต่อท้ายลิงก์ลงเซลล์ ไฟล์แนบ ของแถวที่ระบุ
function icApplyAttachUploads(ss, name, sh, HH, rowNum, ups){
  if (!ups || !ups.length || !sh || rowNum<=0) return;
  var acIdx = icHcol(HH, ATTACH_COL);
  if (acIdx < 0){ var hiRow=1; try{ var rd=sh.getDataRange().getValues(); for(var z=0;z<Math.min(rd.length,8);z++){ if(icHcol(rd[z],'ชื่อบุคลากร')>=0){ hiRow=z+1; break; } } }catch(e){}
    sh.getRange(hiRow, HH.length+1).setValue(ATTACH_COL); acIdx=HH.length; HH.push(ATTACH_COL); }
  var cell = sh.getRange(rowNum, acIdx+1); var cur=[];
  try{ var cv=cell.getValue(); if(cv) cur=JSON.parse(cv); }catch(e){ cur=[]; }
  if (!Array.isArray(cur)) cur=[];
  for (var i=0;i<ups.length;i++){ var up=ups[i];
    try{ var rf=icSaveFile(ss, name, {name:up.name, mime:up.mime, data:up.data}); if(rf&&rf.url) cur.push({url:rf.url, name:up.name||'', mime:up.mime||''}); }catch(e){}
  }
  cell.setValue(JSON.stringify(cur)); SpreadsheetApp.flush();
}
// ผูกลิงก์ไฟล์แนบจาก attachId: อ่านแท็บพักไฟล์ตรงจากชีต (ไม่ผ่าน gviz) → ต่อท้ายลิงก์ลงเซลล์ ไฟล์แนบ ของแถว
function icResolveAttach(ss, name, sh, HH, rowNum, ids){
  if (!ids || !ids.length || !sh || rowNum<=0) return;
  var up = ss.getSheetByName(UPLOADS_SHEET); if (!up) return;
  var uv = up.getDataRange().getValues(); var mp = {};
  for (var i=1;i<uv.length;i++){ var id=String(uv[i][0]).trim(); if(id && !mp[id]) mp[id]={url:String(uv[i][1]||''),name:String(uv[i][2]||''),mime:String(uv[i][3]||'')}; }
  var acIdx = icHcol(HH, ATTACH_COL);
  if (acIdx < 0){ var hiRow=1; try{ var rd=sh.getDataRange().getValues(); for(var z=0;z<Math.min(rd.length,8);z++){ if(icHcol(rd[z],'ชื่อบุคลากร')>=0){ hiRow=z+1; break; } } }catch(e){}
    sh.getRange(hiRow, HH.length+1).setValue(ATTACH_COL); acIdx=HH.length; HH.push(ATTACH_COL); }
  var cell = sh.getRange(rowNum, acIdx+1); var cur=[];
  try{ var cv=cell.getValue(); if(cv) cur=JSON.parse(cv); }catch(e){ cur=[]; }
  if (!Array.isArray(cur)) cur=[];
  var seen={}; for (var k=0;k<cur.length;k++){ if(cur[k]&&cur[k].url) seen[cur[k].url]=1; }
  for (var j=0;j<ids.length;j++){ var m=mp[String(ids[j]).trim()]; if(m&&m.url&&!seen[m.url]){ cur.push({url:m.url, name:m.name, mime:m.mime}); seen[m.url]=1; } }
  cell.setValue(JSON.stringify(cur)); SpreadsheetApp.flush();
}
function getSS(){ try{ return SpreadsheetApp.openById(IC_SHEET_ID); }catch(e){ return SpreadsheetApp.getActive(); } }
// หาคอลัมน์จากชื่อหัวตาราง (ตัดช่องว่างหน้า-หลัง เผื่อหัวตารางมีเว้นวรรค)
function icHcol(HH, name){ for (var i=0;i<HH.length;i++){ if (String(HH[i]).trim()===name) return i; } return -1; }
// ค่านี้ผ่าน dropdown/validation ของช่องได้ไหม (ลิสต์/ช่วงเซลล์); ชนิดอื่นปล่อยผ่าน
function icDvAllows(dv, val){
  var crit, args;
  try { crit = String(dv.getCriteriaType()); args = dv.getCriteriaValues(); } catch(e){ return true; }
  if (crit === 'VALUE_IN_LIST'){ var list = args[0] || []; for (var i=0;i<list.length;i++){ if (String(list[i]).trim() === String(val).trim()) return true; } return false; }
  if (crit === 'VALUE_IN_RANGE'){ try { var vs = args[0].getValues(); for (var i=0;i<vs.length;i++){ for (var j=0;j<vs[i].length;j++){ if (String(vs[i][j]).trim() === String(val).trim()) return true; } } return false; }catch(e){ return true; } }
  return true;
}
// เขียนแถวใหม่ต่อท้ายแท็บทะเบียน — รองรับทั้งแบบอิงตำแหน่งคอลัมน์ (rowValues+headers) และแบบจับคู่ตามชื่อ (values)
function icAppend(ss, name, data){
  var sh = ss.getSheetByName(name);
  if (!sh) return {ok:false, error:'ไม่พบแท็บ '+name};
  var rdata = sh.getDataRange().getValues();
  var hi=-1; for (var i=0;i<Math.min(rdata.length,8);i++){ if (icHcol(rdata[i],'ชื่อบุคลากร')>=0){ hi=i; break; } }
  if (hi<0) return {ok:false, error:'ไม่พบหัวตาราง (ชื่อบุคลากร)'};
  var HH = rdata[hi];
  // สร้างคอลัมน์ระบบท้ายตารางอัตโนมัติถ้ายังไม่มี: JSON (ข้อมูลเต็ม) + ลายเซ็น/ลายเซ็นVCT (รูปลายเซ็นแยกเซลล์ ไม่ถูกตัด)
  ['JSON','${SIGN_COL}','${VCTSIGN_COL}', ATTACH_COL].forEach(function(k){ if (icHcol(HH,k) < 0){ sh.getRange(hi+1, HH.length+1).setValue(k); HH = HH.concat([k]); } });
  var newRow=[]; for (var c=0;c<HH.length;c++) newRow.push('');
  if (data && data.rowValues){
    var rv = data.rowValues, dh = data.headers || [];
    if (dh.length === HH.length){   // หัวคอลัมน์ตรงกัน → เขียนตามตำแหน่งตรงๆ
      for (var c=0;c<Math.min(rv.length,HH.length);c++){ if (rv[c]!=='' && rv[c]!=null) newRow[c]=rv[c]; }
    } else {                        // หัวคอลัมน์เลื่อน/เพิ่ม → จับคู่ตามชื่อ + ลำดับการพบ (occurrence)
      var occ={};
      for (var c=0;c<dh.length;c++){
        var nmH=String(dh[c]).trim(); var want=occ[nmH]||0; occ[nmH]=want+1;
        var seen=0, ti=-1;
        for (var j=0;j<HH.length;j++){ if (String(HH[j]).trim()===nmH){ if(seen===want){ti=j;break;} seen++; } }
        if (ti>=0 && rv[c]!=='' && rv[c]!=null) newRow[ti]=rv[c];
      }
    }
  } else {   // แบบเดิม: จับคู่ค่าตามชื่อหัวคอลัมน์ (คอลัมน์ไม่ซ้ำ)
    var vals = (data && data.values) ? data.values : (data || {});
    Object.keys(vals).forEach(function(k){ var ci=icHcol(HH,k); if (ci>=0 && newRow[ci]==='') newRow[ci]=vals[k]; });
  }
  var seqCol=icHcol(HH,'ลำดับที่'); if (seqCol<0) seqCol=icHcol(HH,'ลำดับ');
  if (seqCol>=0){ var mx=0; for (var r=hi+1;r<rdata.length;r++){ var n=parseInt(rdata[r][seqCol],10); if(!isNaN(n)&&n>mx) mx=n; } newRow[seqCol]=mx+1; }
  var nameCol=icHcol(HH,'ชื่อบุคลากร');
  var lastRow=hi+1; for (var r=hi+1;r<rdata.length;r++){ if (String(rdata[r][nameCol]||'').trim()!=='' || (seqCol>=0 && String(rdata[r][seqCol]||'').trim()!=='')) lastRow=r+1; }
  var rng = sh.getRange(lastRow+1, 1, 1, newRow.length);
  var skipped=[];
  // อ่าน validation ของแถวใหม่ครั้งเดียว → ล้างเฉพาะช่องที่ค่าไม่ตรง (เช่น หน่วยงาน) ให้เขียนค่าจริงได้ ช่องอื่น dropdown คงเดิม
  var dvs; try { dvs = rng.getDataValidations()[0]; } catch(e){ dvs = null; }
  if (dvs){ var cleared=false;
    for (var c=0;c<newRow.length;c++){ if (newRow[c]==='') continue; if (dvs[c] && !icDvAllows(dvs[c], newRow[c])){ sh.getRange(lastRow+1, c+1).clearDataValidations(); cleared=true; } }
    if (cleared) SpreadsheetApp.flush();   // commit การล้างก่อนเขียน
  }
  try { rng.setValues([newRow]); SpreadsheetApp.flush(); }
  catch(e){
    // ถ้ายังถูกปฏิเสธ (ล้างไม่ติด) → ข้ามเฉพาะช่องที่ยังไม่ผ่าน แล้วเขียนรวดเดียว (เร็ว ไม่วนทีละเซลล์)
    var dvs2; try { dvs2 = rng.getDataValidations()[0]; } catch(e3){ dvs2 = null; }
    for (var c2=0;c2<newRow.length;c2++){ if (newRow[c2]==='') continue; if (dvs2 && dvs2[c2] && !icDvAllows(dvs2[c2], newRow[c2])){ skipped.push(String(HH[c2]).trim()); newRow[c2]=''; } }
    try { rng.setValues([newRow]); SpreadsheetApp.flush(); }
    catch(e2){ return {ok:false, error:'เขียนไม่สำเร็จ: '+String(e2)}; }
  }
  try{ if (data && data.attachUploads) icApplyAttachUploads(ss, name, sh, HH, lastRow+1, data.attachUploads); }catch(e){}
  try{ if (data && data.attachResolve) icResolveAttach(ss, name, sh, HH, lastRow+1, data.attachResolve); }catch(e){}
  return {ok:true, version:IC_VERSION, sheet:name, seq:(seqCol>=0?newRow[seqCol]:''), row:lastRow+1, skipped:skipped};
}
// หาหัวตาราง + แถวตามเลขลำดับที่ (seq) — คืน {hi, HH, row(1-based) หรือ -1}
function icLocate(ss, name, seq){
  var sh = ss.getSheetByName(name); if (!sh) return {sh:null};
  var rdata = sh.getDataRange().getValues();
  var hi=-1; for (var i=0;i<Math.min(rdata.length,8);i++){ if (icHcol(rdata[i],'ชื่อบุคลากร')>=0){ hi=i; break; } }
  if (hi<0) return {sh:sh, hi:-1};
  var HH=rdata[hi];
  var seqCol=icHcol(HH,'ลำดับที่'); if (seqCol<0) seqCol=icHcol(HH,'ลำดับ');
  var row=-1; if (seqCol>=0 && seq!=null && String(seq)!==''){ for (var r=hi+1;r<rdata.length;r++){ if (String(rdata[r][seqCol]).trim()===String(seq).trim()){ row=r+1; break; } } }
  return {sh:sh, hi:hi, HH:HH, row:row};
}
// อัปเดตแถวที่มีอยู่ — อ้างอิง "เลขแถวจริง" (body.row) + ตรวจชื่อก่อนเขียน กันทับผิดคน; รองรับ seq แบบเดิมด้วย
function icUpdate(ss, name, body){
  var sh = ss.getSheetByName(name); if (!sh) return {ok:false, error:'ไม่พบแท็บ '+name};
  var rdata = sh.getDataRange().getValues();
  var hi=-1; for (var i=0;i<Math.min(rdata.length,8);i++){ if (icHcol(rdata[i],'ชื่อบุคลากร')>=0){ hi=i; break; } }
  if (hi<0) return {ok:false, error:'ไม่พบหัวตาราง'};
  var HH=rdata[hi], targetRow=-1;
  if (body.row){   // เลขแถวจริง (ไม่ซ้ำ) + ตรวจชื่อก่อนเขียน
    var rr=parseInt(body.row,10);
    if (!(rr>hi+1 && rr<=rdata.length)) return {ok:false, error:'เลขแถวไม่ถูกต้อง ('+body.row+')'};
    var nameCol=icHcol(HH,'ชื่อบุคลากร'), curName=String(rdata[rr-1][nameCol]||'').trim();
    if (body.verifyName && curName!==String(body.verifyName).trim()) return {ok:false, error:'ชื่อแถว '+rr+' ไม่ตรง ('+curName+' ≠ '+body.verifyName+') — ยกเลิกกันเขียนผิดคน'};
    targetRow=rr;
  } else {   // เดิม: หาแถวตามลำดับที่
    var L=icLocate(ss, name, body.seq);
    if (L.row<0) return {ok:false, error:'ไม่พบลำดับที่ '+body.seq};
    targetRow=L.row;
  }
  var updates=[];
  if (body.rowValues){ var rv=body.rowValues, dh=body.headers||[];
    if (dh.length===HH.length){ for (var c=0;c<Math.min(rv.length,HH.length);c++){ if (rv[c]!=='' && rv[c]!=null) updates.push([c, rv[c]]); } }
    else { var occ={}; for (var c=0;c<dh.length;c++){ var nmH=String(dh[c]).trim(); var want=occ[nmH]||0; occ[nmH]=want+1; var seen=0,ti=-1; for (var j=0;j<HH.length;j++){ if (String(HH[j]).trim()===nmH){ if(seen===want){ti=j;break;} seen++; } } if (ti>=0 && rv[c]!=='' && rv[c]!=null) updates.push([ti, rv[c]]); } }
  } else { var vals=body.values||{}; Object.keys(vals).forEach(function(k){ var ci=icHcol(HH,k); if (ci>=0 && String(vals[k])!=='') updates.push([ci, vals[k]]); }); }
  updates.forEach(function(u){ var cell=sh.getRange(targetRow, u[0]+1); try{ var dv=cell.getDataValidation(); if (dv && !icDvAllows(dv, u[1])) cell.clearDataValidations(); }catch(e){} cell.setValue(u[1]); });
  SpreadsheetApp.flush();
  try{ if (body.attachUploads) icApplyAttachUploads(ss, name, sh, HH, targetRow, body.attachUploads); }catch(e){}
  try{ if (body.attachResolve) icResolveAttach(ss, name, sh, HH, targetRow, body.attachResolve); }catch(e){}
  return {ok:true, version:IC_VERSION, row:targetRow, updated:updates.length};
}
// อ่านภาพ/เอกสาร (base64) ด้วย Gemini แล้วสร้าง "ร่าง" ลงทะเบียนให้แอดมินเปิดมาตรวจ (คืนผลผ่านทะเบียนที่เผยแพร่ไว้)
function icAiExtract(ss, body){
  var key = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
  if (!key) return {ok:false, error:'ยังไม่ได้ตั้งค่า GEMINI_API_KEY ใน Script Properties'};
  var schema = '{'
    + '"department":"ชื่อหน่วยงาน/หอผู้ป่วย","workGroup":"กลุ่มงาน","staffName":"ชื่อ(ไม่รวมสกุล)","staffName2":"นามสกุล",'
    + '"staffHn":"HN บุคลากร","phone":"เบอร์โทร","age":"อายุปี(ตัวเลข)","gender":"หญิง|ชาย|ไม่ระบุ","staffType":"ตำแหน่ง",'
    + '"workYears":"ปีที่ทำงาน(ตัวเลข)","workMonths":"เดือน(ตัวเลข)","incidentDate":"YYYY-MM-DD","incidentTime":"HH:MM","location":"สถานที่เกิดเหตุ",'
    + '"exposureType":["เลือกจาก: ของแหลมคม, ผิวหนังมีบาดแผล, เยื่อบุตาหรือเนื้อเยื่ออ่อน, อื่น ๆ"],'
    + '"sharpType":"มีด|แก้ว|เข็มมีรู|เข็มแบบตัน|อื่น ๆ","exposureOther":"รายละเอียดอื่น","bodySite":["ตำแหน่งอวัยวะ"],'
    + '"incidentDescription":"ลักษณะงานและเหตุการณ์","firstAid":"การปฐมพยาบาล",'
    + '"sourcePatients":[{"name":"ชื่อผู้ป่วยต้นเหตุ","hn":"HN","hiv":"ผล HIV","hbsAg":"HBsAg","hcv":"Anti-HCV","risk":"ความเสี่ยง"}],'
    + '"staffRisk":"มี|ไม่มี|ไม่ทราบ|ไม่ได้ถาม","staffRiskDetail":"รายละเอียดเสี่ยง","consentDate":"YYYY-MM-DD","anxietyLevel":"ไม่เลย|มีบ้าง|มีค่อนข้างมาก|มากที่สุด",'
    + '"pepRegimen":"สูตรยา","pepDose":"ขนาดยา","pepStart":"YYYY-MM-DD","pepHours":"ชม.หลังเกิดเหตุ","pepEnd":"YYYY-MM-DD","pepOutcome":"ผลการรับประทาน","pepDays":"จำนวนวัน","pepNote":"ผลข้างเคียง",'
    + '"otherTreatment":"การรักษาอื่น","noTreatmentReason":"เหตุผลไม่ได้รักษา","notes":"หมายเหตุ","doctorName":"ชื่อแพทย์ผู้ดูแล"}';
  var prompt = 'คุณเป็นผู้ช่วยกรอกแบบบันทึกอุบัติเหตุสัมผัสเลือด/สารคัดหลั่งของบุคลากร (IC form) โรงพยาบาลศรีสังวรสุโขทัย.\\n'
    + 'อ่านข้อความทั้งหมดจากรูป/เอกสารที่แนบ (ลายมือหรือพิมพ์) แล้วสกัดข้อมูลตอบกลับเป็น JSON เท่านั้น ตาม schema นี้:\\n' + schema + '\\n'
    + 'กติกา: ตอบเป็น JSON ล้วน ไม่ต้องมีคำอธิบาย. ช่องที่อ่านไม่ได้/ไม่มีข้อมูลให้ใส่ค่าว่าง "" หรือ [] . '
    + 'วันที่ให้เป็น YYYY-MM-DD (แปลง พ.ศ. เป็น ค.ศ. โดยลบ 543). เวลาเป็น HH:MM แบบ 24 ชม. '
    + 'ตัวเลขให้เป็นตัวเลขอารบิก. exposureType/bodySite ให้เลือกเฉพาะที่มีจริงในเอกสาร. ห้ามเดาข้อมูลที่ไม่ปรากฏ.';
  var req = { contents:[{ role:'user', parts:[ {text:prompt}, {inline_data:{mime_type:(body.mime||'image/jpeg'), data:(body.data||'')}} ] }], generationConfig:{ temperature:0, response_mime_type:'application/json', maxOutputTokens:2048 } };
  var resp;
  try{ resp = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=' + encodeURIComponent(key), { method:'post', contentType:'application/json', payload:JSON.stringify(req), muteHttpExceptions:true }); }
  catch(e){ return {ok:false, error:'เรียก Gemini ไม่สำเร็จ: ' + String(e)}; }
  if (resp.getResponseCode() !== 200) return {ok:false, error:'Gemini HTTP ' + resp.getResponseCode() + ': ' + resp.getContentText().slice(0,200)};
  var text='';
  try{ var jj = JSON.parse(resp.getContentText()); text = jj.candidates[0].content.parts[0].text || ''; }catch(e){ return {ok:false, error:'อ่านผลลัพธ์ AI ไม่ได้'}; }
  var fields={};
  try{ fields = JSON.parse(text); }catch(e){ var m = text.match(/\\{[\\s\\S]*\\}/); try{ fields = m ? JSON.parse(m[0]) : {}; }catch(e2){ fields={}; } }
  if (!fields || typeof fields !== 'object') fields={};
  fields.aiReqId = String(body.reqId || '');
  fields.aiDraft = true;
  var staffName = String(fields.staffName || '').trim() || '(ร่าง AI รอตรวจ)';
  var outA = icAppend(ss, body.sheet || '01-บันชีรายชื่อ', { values: { 'ชื่อบุคลากร': staffName, 'JSON': JSON.stringify(fields) } });
  return {ok:true, version:IC_VERSION, reqId:body.reqId, row:(outA && outA.row) || 0, appended:!!(outA && outA.ok)};
}
// บันทึกไฟล์ (base64) ลงโฟลเดอร์ Drive แล้วคืน URL — ถ้าระบุ seq+column จะเขียน URL ลงเซลล์ของแถวนั้นให้ด้วย
function icSaveFile(ss, name, body){
  var folderName = body.folder || 'IC-อุบัติเหตุ-ไฟล์แนบ';
  var folder = null;
  try{ if (IC_ATTACH_FOLDER_ID) folder = DriveApp.getFolderById(IC_ATTACH_FOLDER_ID); }catch(e){ folder = null; }
  if (!folder){ var it = DriveApp.getFoldersByName(folderName); folder = it.hasNext()? it.next() : DriveApp.createFolder(folderName); }
  var bytes = Utilities.base64Decode(body.data || '');
  var blob = Utilities.newBlob(bytes, body.mime || 'application/octet-stream', body.name || 'file');
  var file = folder.createFile(blob);
  try{ file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); }catch(e){}
  var id = file.getId();
  var isImg = /^image\\//.test(body.mime || '');
  var url = isImg ? ('https://drive.google.com/thumbnail?id=' + id + '&sz=w1000') : file.getUrl();
  // เขียน URL ลงคอลัมน์ของแถว (ตาม seq) ถ้าระบุ — สร้างคอลัมน์ถ้ายังไม่มี
  if (body.seq && body.column && name){
    var L=icLocate(ss, name, body.seq);
    if (L.sh && L.hi>=0){ var HH=L.HH; if (icHcol(HH, body.column) < 0){ L.sh.getRange(L.hi+1, HH.length+1).setValue(body.column); HH=HH.concat([body.column]); }
      var cc=icHcol(HH, body.column); if (L.row>0 && cc>=0) L.sh.getRange(L.row, cc+1).setValue(url); }
  }
  return {ok:true, version:IC_VERSION, id:id, url:url};
}
var UPLOADS_SHEET='ไฟล์อัปโหลด';   // แท็บพักลิงก์ไฟล์แนบ (client อ่านกลับผ่าน CSV เพื่อรับ url ทันที)
// อัปโหลดไฟล์แนบขึ้น Drive ทันที แล้วบันทึกลิงก์ลงแท็บพักไฟล์ (คีย์ด้วย attachId) ให้ client อ่านกลับผ่าน CSV
function icUploadAttach(ss, body){
  var rf = icSaveFile(ss, '01-บันชีรายชื่อ', {name:body.name, mime:body.mime, data:body.data});
  var sh = ss.getSheetByName(UPLOADS_SHEET);
  if (!sh){ sh = ss.insertSheet(UPLOADS_SHEET); sh.getRange(1,1,1,5).setValues([['attachId','url','name','mime','ts']]); }
  sh.appendRow([String(body.attachId||''), rf.url||'', String(body.name||''), String(body.mime||''), new Date()]);
  SpreadsheetApp.flush();
  return {ok:true, version:IC_VERSION, id:rf.id, url:rf.url, attachId:body.attachId};
}
// รันฟังก์ชันนี้ครั้งเดียวในตัวแก้ไข Apps Script เพื่ออนุมัติสิทธิ์เข้าถึง Google Drive (จำเป็นสำหรับเก็บไฟล์แนบ)
function authorizeDrive(){
  var it = DriveApp.getFoldersByName('IC-อุบัติเหตุ-ไฟล์แนบ');
  var folder = it.hasNext() ? it.next() : DriveApp.createFolder('IC-อุบัติเหตุ-ไฟล์แนบ');
  return 'OK: ' + folder.getName() + ' (' + folder.getId() + ')';
}
// แจ้งเตือน Telegram เมื่อมีรายงานใหม่ — หุ้ม try/catch ทั้งก้อน ส่งไม่สำเร็จก็ไม่กระทบการเขียนชีต
// โทเค็นอ่านจาก Script Properties (TELEGRAM_BOT_TOKEN) เท่านั้น ไม่ฝังในโค้ด
function icTgNotify(ss, name, rowNum){
  try{
    var props = PropertiesService.getScriptProperties();
    var token = props.getProperty('TELEGRAM_BOT_TOKEN');
    if (!token) return;
    var chat='-5071211924'; var pc=props.getProperty('TELEGRAM_CHAT_ID'); if (pc && String(pc).charAt(0)==='-') chat=pc;
    var sh = ss.getSheetByName(name); if (!sh) return;
    var rdata = sh.getDataRange().getValues();
    var hi=-1; for (var i=0;i<Math.min(rdata.length,8);i++){ if (icHcol(rdata[i],'ชื่อบุคลากร')>=0){ hi=i; break; } }
    if (hi<0 || rowNum-1 < 0 || rowNum-1 >= rdata.length) return;
    var HH=rdata[hi], row=rdata[rowNum-1];
    function pick(h){ var c=icHcol(HH,h); return c>=0 ? String(row[c]||'') : ''; }
    var rec={}; var ji=icHcol(HH,'JSON'); if (ji>=0 && row[ji]){ try{ rec=JSON.parse(row[ji])||{}; }catch(e){} }
    function g(k,h){ var v=rec[k]; if (v==null || v===''){ v = h?pick(h):''; } if (Array.isArray(v)) v=v.filter(String).join(', '); return String(v||'')||'-'; }
    function esc(s){ return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }
    var posMap={RN:'พยาบาลวิชาชีพ',PN:'ผู้ช่วยพยาบาล',NA:'พนักงานช่วยเหลือคนไข้',DR:'นายแพทย์',SN:'นักศึกษาพยาบาล',LA:'พนักงานช่วยการพยาบาล',Worker:'พนักงาน/คนงาน'};
    var posRaw = rec.staffType || pick('ตำแหน่ง'); var pos = posMap[posRaw] || posRaw || '-';
    var fn=g('staffName','ชื่อบุคลากร'), ln=g('staffName2','นามสกุลบุคลากร');
    // VCT เป็นเอกสารแนบ ไม่ใช่การบันทึกรายใหม่ — ถ้าไม่มีชื่อบุคลากร (แถวว่าง) ไม่ต้องแจ้งเตือน
    if (fn==='-' || String(fn).trim()==='') return;
    var nm=(fn==='-'?'':fn)+((ln && ln!=='-')?(' '+ln):''); if (!nm) nm='-';
    // วันที่แบบไทย: "21 ธ.ค. 2569" (พ.ศ.) — รองรับทั้ง Date object, สตริง GMT และ ISO
    var THMON=['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'];
    function fmtD(v){ if (v==null || v==='') return '';
      var d=null;
      if (Object.prototype.toString.call(v)==='[object Date]') d=v;
      else { var s=String(v);
        if (s.indexOf('GMT')>=0 || s.indexOf('(')>=0 || s.indexOf('T')>=0 || (s.length>=10 && s.charAt(4)==='-' && s.charAt(7)==='-')){ var dd=new Date(s); if (!isNaN(dd.getTime())) d=dd; }
        if (!d) return s; }
      try{ var day=Utilities.formatDate(d,'Asia/Bangkok','d');
        var mon=parseInt(Utilities.formatDate(d,'Asia/Bangkok','M'),10)-1;
        var yr=parseInt(Utilities.formatDate(d,'Asia/Bangkok','yyyy'),10); if (yr<2500) yr+=543;
        return day+' '+(THMON[mon]||'')+' '+yr;
      }catch(e){ return String(v); } }
    var di=icHcol(HH,'วันที่เกิดเหตุ'); var dateStr = fmtD(di>=0?row[di]:'') || fmtD(rec.incidentDate) || '-';
    var timeStr=g('incidentTime','เวลา');
    function okv(x){ return x && x!=='-' && String(x).trim()!==''; }
    var L=[];
    L.push('🆘 <b>รายงานอุบัติเหตุสัมผัสเชื้อ (รายใหม่)</b>');
    L.push('👤 '+esc(nm)+' · '+esc(pos)+' · '+esc(g('department','หน่วยงาน')));
    L.push('🕐 '+esc(dateStr)+(okv(timeStr)?(' เวลา '+esc(timeStr)+' น.'):''));
    if (okv(g('location'))) L.push('📍 สถานที่: '+esc(g('location')));
    var mech=[g('sharpType','ลักษณะเหตุ'), g('bodySite','อวัยวะที่สัมผัส'), g('exposureType','เลือด/สารคัดหลั่ง')].filter(okv).join(' · ');
    if (mech) L.push('🩹 ลักษณะ: '+esc(mech));
    if (okv(g('incidentDescription'))) L.push('📝 เหตุการณ์: '+esc(g('incidentDescription')));
    var srcId=[g('sourceName'), g('sourceHn')].filter(okv).join(' / ');
    L.push('🧪 ผู้ป่วยต้นเหตุ'+(srcId?(' ('+esc(srcId)+')'):'')+' — HIV: '+esc(g('sourceHiv','Anti HIV CLIA'))+' · HBsAg: '+esc(g('sourceHbsAg','HBs Ag'))+' · HCV: '+esc(g('sourceHcv','Anti HCV')));
    var srcRisk=g('sourceRisk'), srcRd=rec.sourceRiskDetail;
    if (okv(srcRisk)) L.push('⚠️ พฤติกรรมเสี่ยง: '+esc(srcRisk)+((srcRd&&String(srcRd).trim())?(' — '+esc(srcRd)):''));
    if (okv(g('consentBloodTest'))) L.push('✅ ยินยอมเจาะเลือด: '+esc(g('consentBloodTest')));
    if (okv(g('anxietyLevel'))) L.push('😟 ความวิตกกังวลต่อสถานการณ์ในขณะนี้: '+esc(g('anxietyLevel')));
    var pepR=g('pepRegimen'); if (okv(pepR)) L.push('💉 การป้องกัน (PEP): '+esc(pepR)+(okv(g('pepOutcome'))?(' · '+esc(g('pepOutcome'))):''));
    L.push('⏰ ให้ยาป้องกัน (PEP) เร็วที่สุด 1–4 ชม. หลังเกิดเหตุ');
    L.push('🔗 <a href="https://icsswh2024-netizen.github.io/bbfe-ipc-sswh/">เปิดระบบเพื่อจัดการต่อ</a>');
    var payload={chat_id:chat, text:L.join(String.fromCharCode(10)), parse_mode:'HTML', disable_web_page_preview:true};
    UrlFetchApp.fetch('https://api.telegram.org/bot'+token+'/sendMessage', {method:'post', contentType:'application/json', payload:JSON.stringify(payload), muteHttpExceptions:true});
  }catch(e){}
}
// ทดสอบส่งข้อความเข้ากลุ่มทันที (รันในเอดิเตอร์)
function testTelegram(){
  var props = PropertiesService.getScriptProperties();
  var token = props.getProperty('TELEGRAM_BOT_TOKEN'); var chat = props.getProperty('TELEGRAM_CHAT_ID') || '-5071211924';
  UrlFetchApp.fetch('https://api.telegram.org/bot'+token+'/sendMessage', {method:'post', contentType:'application/json', payload:JSON.stringify({chat_id:chat, text:'🆘 ทดสอบระบบแจ้งเตือน — เชื่อมต่อสำเร็จ', parse_mode:'HTML'}), muteHttpExceptions:true});
}
// เปิด URL นี้ในเบราว์เซอร์เพื่อทดสอบ: จะเห็นชื่อชีต + รายชื่อแท็บ + เวอร์ชันโค้ด / รองรับ appendRow ผ่าน JSONP ด้วย
function doGet(e){
  var p = (e && e.parameter) || {};
  var out;
  if (p.action === 'appendRow'){
    try{ var vals = JSON.parse(p.payload || '{}'); var ssG=getSS(); out = icAppend(ssG, p.sheet || '01-บันชีรายชื่อ', vals); if (out && out.ok) icTgNotify(ssG, p.sheet || '01-บันชีรายชื่อ', out.row); }
    catch(err){ out = {ok:false, error:String(err)}; }
  } else if (p.action === 'updateRow'){
    try{ var bu = JSON.parse(p.payload || '{}'); if (p.seq) bu.seq = p.seq; out = icUpdate(getSS(), p.sheet || '01-บันชีรายชื่อ', bu); }
    catch(err){ out = {ok:false, error:String(err)}; }
  } else if (p.action === 'saveFile'){
    try{ var bf = JSON.parse(p.payload || '{}'); out = icSaveFile(getSS(), p.sheet || '01-บันชีรายชื่อ', bf); if (bf.uploadId){ try{ CacheService.getScriptCache().put('up_'+bf.uploadId, JSON.stringify(out), 300); }catch(e){} } }
    catch(err){ out = {ok:false, error:String(err)}; }
  } else if (p.action === 'fileResult'){
    try{ var fr = CacheService.getScriptCache().get('up_'+(p.uploadId||'')); out = fr ? JSON.parse(fr) : {pending:true}; }
    catch(err){ out = {ok:false, error:String(err)}; }
  } else if (p.action === 'uploadChunk'){
    try{ CacheService.getScriptCache().put('uc_'+p.uploadId+'_'+p.idx, p.chunk || '', 600); out = {ok:true}; }
    catch(err){ out = {ok:false, error:String(err)}; }
  } else if (p.action === 'uploadDone'){
    try{
      var total = parseInt(p.total,10) || 0; var keys = [];
      for (var ci=0; ci<total; ci++) keys.push('uc_'+p.uploadId+'_'+ci);
      var cache = CacheService.getScriptCache(); var got = cache.getAll(keys); var b64=''; var missing=0;
      for (var cj=0; cj<total; cj++){ var kk='uc_'+p.uploadId+'_'+cj; if (got[kk]==null) missing++; else b64+=got[kk]; }
      if (missing>0){ out = {ok:false, error:'ชิ้นส่วนขาด '+missing+' ส่วน กรุณาลองใหม่'}; }
      else { var ssd = getSS(); out = icSaveFile(ssd, p.sheet || '01-บันชีรายชื่อ', {folder:p.folder, name:p.name, mime:p.mime, data:b64});
        if (p.attachId){ try{ var ush=ssd.getSheetByName(UPLOADS_SHEET); if(!ush){ ush=ssd.insertSheet(UPLOADS_SHEET); ush.getRange(1,1,1,5).setValues([['attachId','url','name','mime','ts']]); } ush.appendRow([String(p.attachId), (out&&out.url)||'', String(p.name||''), String(p.mime||''), new Date()]); SpreadsheetApp.flush(); }catch(e){} }
        try{ cache.removeAll(keys); }catch(e){} }
    }catch(err){ out = {ok:false, error:String(err)}; }
  } else if (p.action === 'tgTest'){
    try{
      var tp=PropertiesService.getScriptProperties(); var tk=tp.getProperty('TELEGRAM_BOT_TOKEN');
      var tc='-5071211924'; var tpc=tp.getProperty('TELEGRAM_CHAT_ID'); if (tpc && String(tpc).charAt(0)==='-') tc=tpc;
      if (!tk){ out={ok:false, hasToken:false, chatIdProp:(tpc||'(ไม่ได้ตั้ง)'), chatUsed:tc, error:'ไม่พบ TELEGRAM_BOT_TOKEN ใน Script Properties'}; }
      else {
        var rsp=UrlFetchApp.fetch('https://api.telegram.org/bot'+tk+'/sendMessage',{method:'post',contentType:'application/json',payload:JSON.stringify({chat_id:tc,text:'🆘 ทดสอบระบบแจ้งเตือน (tgTest)'}),muteHttpExceptions:true});
        out={ok:true, hasToken:true, chatIdProp:(tpc||'(ไม่ได้ตั้ง)'), chatUsed:tc, httpCode:rsp.getResponseCode(), tgResponse:rsp.getContentText()};
      }
    }catch(err){ out={ok:false, error:String(err)}; }
  } else {
    out = { ok:true, version:IC_VERSION };
    try{ var ss = getSS(); out.spreadsheet = ss.getName(); out.sheets = ss.getSheets().map(function(s){ return s.getName(); }); }
    catch(err){ out.ok=false; out.error=String(err); }
  }
  var js = JSON.stringify(out);
  var cb = p.callback;   // JSONP: อ่านผลข้ามโดเมนได้ (ไม่ติด CORS)
  if (cb) return ContentService.createTextOutput(cb + '(' + js + ')').setMimeType(ContentService.MimeType.JAVASCRIPT);
  return ContentService.createTextOutput(js).setMimeType(ContentService.MimeType.JSON);
}
function doPost(e){
  try{
    var body = JSON.parse(e.postData.contents);
    var ss = getSS();
    var name = body.sheet || 'fields';
    var sh = ss.getSheetByName(name);

    // append a new incident row to the registry — handled first so it never touches the fields-style header logic below
    if (body.action === 'appendRow'){
      var outA = icAppend(ss, name, body);
      if (outA && outA.ok) icTgNotify(ss, name, outA.row);
      return ContentService.createTextOutput(JSON.stringify(outA)).setMimeType(ContentService.MimeType.JSON);
    }
    if (body.action === 'updateRow'){
      var outU = icUpdate(ss, name, body);
      return ContentService.createTextOutput(JSON.stringify(outU)).setMimeType(ContentService.MimeType.JSON);
    }
    if (body.action === 'saveFile'){
      var outF = icSaveFile(ss, name, body);
      if (body.uploadId){ try{ CacheService.getScriptCache().put('up_'+body.uploadId, JSON.stringify(outF), 300); }catch(e){} }
      return ContentService.createTextOutput(JSON.stringify(outF)).setMimeType(ContentService.MimeType.JSON);
    }
    if (body.action === 'uploadAttach'){
      var outUA = icUploadAttach(ss, body);
      return ContentService.createTextOutput(JSON.stringify(outUA)).setMimeType(ContentService.MimeType.JSON);
    }
    if (body.action === 'aiExtract'){
      var outAI = icAiExtract(ss, body);
      return ContentService.createTextOutput(JSON.stringify(outAI)).setMimeType(ContentService.MimeType.JSON);
    }

    if (!sh){ sh = ss.insertSheet(name); sh.getRange(1,1,1,8).setValues([['ส่วน','ลำดับ','key','คำถาม','ประเภท','ตัวเลือก','จำเป็น','สถานะ']]); }
    var data = sh.getDataRange().getValues();
    var head = data[0];
    function col(name){ var i = head.indexOf(name); if(i<0){ i = head.length; head.push(name); sh.getRange(1, i+1).setValue(name); } return i; }
    var keyCol = head.indexOf('key');
    if (keyCol < 0){ keyCol = col('key'); }

    // 1) update only the สถานะ column (matched by key)
    if (body.action === 'setFieldStatus'){
      var stCol = col('สถานะ'), st = body.statuses || {};
      for (var r=1; r<data.length; r++){
        var k = data[r][keyCol];
        if (k && st.hasOwnProperty(k)) sh.getRange(r+1, stCol+1).setValue(st[k]||'');
      }
      return ContentService.createTextOutput(JSON.stringify({ok:true}))
        .setMimeType(ContentService.MimeType.JSON);
    }

    // 2) upsert every column for each field (matched by key; new keys appended)
    if (body.action === 'saveFields'){
      var cSec=col('ส่วน'), cOrd=col('ลำดับ'), cQ=col('คำถาม'), cType=col('ประเภท'), cOpt=col('ตัวเลือก'), cReq=col('จำเป็น'), cSt=col('สถานะ');
      var idx = {};
      for (var r=1; r<data.length; r++){ var kk=data[r][keyCol]; if(kk) idx[kk]=r+1; }
      var fields = body.fields || [];
      fields.forEach(function(f){
        var row = idx[f.key];
        if (!row){ row = sh.getLastRow()+1; sh.getRange(row, keyCol+1).setValue(f.key); }
        sh.getRange(row, cSec+1).setValue(f.section==null?'':f.section);
        sh.getRange(row, cOrd+1).setValue(f.order==null?'':f.order);
        sh.getRange(row, cQ+1).setValue(f.label||'');
        sh.getRange(row, cType+1).setValue(f.type||'');
        sh.getRange(row, cOpt+1).setValue(f.options||'');
        sh.getRange(row, cReq+1).setValue(f.required?'✓':'');
        sh.getRange(row, cSt+1).setValue(f.status||'');
      });
      // delete rows whose key was removed in the app
      var del = body.deleteKeys || [];
      if (del.length){
        var d2 = sh.getDataRange().getValues();
        for (var r=d2.length-1; r>=1; r--){ var dk=d2[r][keyCol]; if (dk && del.indexOf(dk)>=0) sh.deleteRow(r+1); }
      }
      return ContentService.createTextOutput(JSON.stringify({ok:true, version:IC_VERSION, sheet:name, updated:fields.length, deleted:del.length}))
        .setMimeType(ContentService.MimeType.JSON);
    }

    return ContentService.createTextOutput(JSON.stringify({ok:false, error:'unknown action'}))
      .setMimeType(ContentService.MimeType.JSON);
  } catch(err){
    return ContentService.createTextOutput(JSON.stringify({ok:false, error:String(err)}))
      .setMimeType(ContentService.MimeType.JSON);
  }
}`;
function openDmSetup(){ $('#dmScript').textContent=APPS_SCRIPT_CODE; $('#dmUrl').value=getSheetHook(); const d=$('#dmSetup'); if(d.open)d.close(); d.showModal(); }
$('#dmSetupBtn').onclick=openDmSetup;
$('#dmCopyCode').onclick=async()=>{ try{await navigator.clipboard.writeText(APPS_SCRIPT_CODE);}catch{const ta=document.createElement('textarea');ta.value=APPS_SCRIPT_CODE;document.body.appendChild(ta);ta.select();document.execCommand('copy');ta.remove();} toast('คัดลอกโค้ดแล้ว — ไปวางใน Apps Script'); };
$('#dmSetupCancel').onclick=()=>$('#dmSetup').close();
// ทดสอบการเชื่อมต่อ: เปิด URL ในแท็บใหม่ (อ่านผลได้ ไม่ติด CORS) เห็นชื่อชีต+แท็บ+เวอร์ชัน
$('#dmTest').onclick=async()=>{ const u=($('#dmUrl').value.trim()||getSheetHook()); if(!u){ popup('ยังไม่ได้ใส่ Web app URL','warn'); return; } const btn=$('#dmTest'),o=btn.textContent; btn.disabled=true; btn.textContent='กำลังทดสอบ...'; const ping=await jsonpPing(u); btn.disabled=false; btn.textContent=o; if(ping&&ping.ok&&ping.version){ popup('เชื่อมต่อสำเร็จ ✓\nชีต: '+(ping.spreadsheet||'-')+'\nเวอร์ชันโค้ด: '+ping.version+'\nแท็บ: '+((ping.sheets||[]).join(', ')||'-'),'ok'); } else { window.open(u,'_blank','noopener'); popup('การตรวจอัตโนมัติถูกเบราว์เซอร์นี้บล็อก (JSONP) — ไม่กระทบการบันทึก\nเปิดหน้าผลการเชื่อมต่อในแท็บใหม่ให้แล้ว: ถ้าเห็น JSON ที่มี "version" และชื่อชีตของคุณ = เชื่อมต่อได้ปกติ ใช้ "บันทึกลงชีต" ได้เลย','info'); } };
$('#dmSetupClear').onclick=()=>{ localStorage.removeItem(SHEET_HOOK_KEY); $('#dmUrl').value=''; toast('ลบการเชื่อมต่อแล้ว'); };
$('#dmSetupSave').onclick=async()=>{ const u=$('#dmUrl').value.trim(); if(u && !/^https:\/\/script\.google\.com\/macros\/s\/.+\/exec/.test(u)){ if(!await confirmDialog('URL ไม่ตรงรูปแบบ Web App ปกติ ต้องการบันทึกต่อหรือไม่?',{kind:'warn',yes:'บันทึกต่อ',no:'ยกเลิก'}))return; } if(u)localStorage.setItem(SHEET_HOOK_KEY,u); else localStorage.removeItem(SHEET_HOOK_KEY); $('#dmSetup').close(); toast(u?'บันทึกการเชื่อมต่อแล้ว':'ลบการเชื่อมต่อแล้ว'); };
function dmFieldsPayload(obj){ return Object.entries(obj).map(([k,e])=>({key:k,section:e.section,order:e.order,label:e.label,type:e.type,options:e.options,required:!!e.required,status:dmStatusOf(e)})); }
// JSONP ping — อ่านผลข้ามโดเมนได้จริง (ไม่ติด CORS) ใช้ยืนยันว่า deploy โค้ดล่าสุด+ผูกชีตถูก
function jsonpPing(url,timeout=9000){
  return new Promise(resolve=>{
    const cb='icping'+Math.random().toString(36).slice(2,8); let done=false;
    const s=document.createElement('script');
    const fin=(v)=>{ if(done)return; done=true; try{delete window[cb];}catch(e){window[cb]=undefined;} s.remove(); resolve(v); };
    window[cb]=(d)=>fin(d||{ok:true});
    s.onerror=()=>fin(null);
    s.src=url+(url.includes('?')?'&':'?')+'action=ping&callback='+cb+'&t='+Date.now();
    document.body.appendChild(s);
    setTimeout(()=>fin(null),timeout);
  });
}
async function dmPost(url,sheet,fields,deleteKeys){
  const body=JSON.stringify({action:'saveFields',sheet,fields,deleteKeys});
  try{
    const res=await fetch(url,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body});
    const data=await res.json().catch(()=>null);
    if(data&&data.ok===false) throw new Error(data.error||'sheet error');   // real error from the script
    return (data&&data.ok===true)?'ok':'unverified';                        // opaque/unreadable but request went out
  }catch(err){
    const m=String(err&&err.message||err);
    // network/CORS: the request very likely executed on the server; the browser just can't read the reply
    if(/Failed to fetch|NetworkError|Load failed|CORS|Type ?Error/i.test(m)) return 'unverified';
    throw err;                                                              // genuine script error → surface it
  }
}
async function dmSaveToSheet(){
  const url=getSheetHook();
  const mainFields=dmFieldsPayload(DM_EDIT), mainDel=[...DM_DELETED];
  const vctFields=dmFieldsPayload(DM_VEDIT), vctDel=[...DM_VDELETED];
  const btn=$('#dmSave'), orig=btn.textContent; btn.disabled=true; btn.textContent='กำลังบันทึก...';
  dmApplyMain(); dmApplyVct();   // apply to this device immediately (survives even if the sheet write fails)
  try{
    if(!url) throw new Error('no-url');
    const r1=await dmPost(url,'fields',mainFields,mainDel);
    const r2=await dmPost(url,'vct',vctFields,vctDel);
    DM_DELETED=new Set(); DM_VDELETED=new Set(); DM_NEW=new Set(); DM_VNEW=new Set(); renderDataMgr();
    if(r1==='ok'&&r2==='ok'){ popup('บันทึกลงชีตเรียบร้อย และปรับใช้กับฟอร์มแล้ว','ok'); }
    else {
      // อ่านผล POST ไม่ได้ (CORS) → ลองยืนยันด้วย JSONP ping
      const ping=await jsonpPing(url);
      if(ping&&ping.ok&&ping.version) popup('บันทึกลงชีตแล้ว ✓\nชีต: '+(ping.spreadsheet||'-')+' · เวอร์ชันโค้ด '+ping.version+'\nโปรดตรวจแท็บ fields / vct','ok');
      else popup('ส่งคำสั่งบันทึกแล้ว แต่ยืนยันผลอัตโนมัติไม่ได้\n• เปิดแท็บ fields ในชีต ตรวจคอลัมน์ "สถานะ" ว่ามีค่าหรือไม่\n• ถ้ายังไม่เข้า: คัดลอก "โค้ดล่าสุด" ไปวางใหม่ทั้งหมด → Deploy → Manage deployments → ✎ → New version → Deploy → ตั้ง Who has access: Anyone\n(ปรับใช้บนเครื่องนี้แล้ว)','info');
    }
  }catch(err){
    if(err.message==='no-url'){ popup('ปรับใช้บนเครื่องนี้แล้ว — ยังไม่ได้ตั้งค่าการเชื่อมต่อชีต','warn'); openDmSetup(); }
    else { const m=String(err&&err.message||err); const hint=/Failed to fetch|NetworkError|Load failed|CORS/i.test(m) ? 'เชื่อมต่อ Apps Script ไม่ได้\nตรวจ deploy เป็น Web app · Who has access: Anyone · redeploy เวอร์ชันใหม่' : ('สคริปต์แจ้ง: '+m.slice(0,140)); popup('ปรับใช้บนเครื่องนี้แล้ว แต่บันทึกลงชีตไม่สำเร็จ\n'+hint,'error'); console.error('saveToSheet error:', err); }
  }finally{ btn.disabled=false; btn.textContent=orig; }
}
$('#dmSave').onclick=dmSaveToSheet;
