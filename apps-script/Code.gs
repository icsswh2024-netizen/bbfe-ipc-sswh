var IC_VERSION='2568-09-28.12';
var IC_SHEET_ID='1MREAXB4CB5LMKc5LliTep45iUahomoYnid3JABh-bxM';   // เปิดชีตด้วย ID ตรง (ใช้ได้ทั้งสคริปต์แบบผูกชีตและสแตนด์อโลน)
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
// แจ้งเตือน Telegram เมื่อมีรายงานใหม่ — token/chat id เก็บใน Script Properties (ไม่ฝังในโค้ด)
// ตั้งค่า: Apps Script > Project Settings > Script Properties: TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID
function icTgNotify(rec, seq){
  try{
    var props=PropertiesService.getScriptProperties();
    var token=props.getProperty('TELEGRAM_BOT_TOKEN'), chat=props.getProperty('TELEGRAM_CHAT_ID');
    if(!token || !chat) return;   // ยังไม่ตั้งค่า → ข้าม (ไม่กระทบการบันทึก)
    var esc=function(s){ s=(s==null?'':String(s)); return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); };
    var g=function(k){ var v=rec&&rec[k]; if(v==null||v==='') return '-'; if(Object.prototype.toString.call(v)==='[object Array]'){ var a=v.filter(String); return a.length?a.join(', '):'-'; } return String(v); };
    var posMap={RN:'พยาบาลวิชาชีพ',PN:'ผู้ช่วยพยาบาล',NA:'พนักงานช่วยเหลือคนไข้',DR:'นายแพทย์',SN:'นักศึกษาพยาบาล',LA:'พนักงานช่วยการพยาบาล',Worker:'พนักงาน/คนงาน'};
    var pos=(rec&&rec.staffType)?(posMap[rec.staffType]||rec.staffType):'-';
    var nm=((((rec&&rec.staffName)||'')+' '+((rec&&rec.staffName2)||'')).replace(/\s+/g,' ')).trim()||'-';
    var L=[];
    L.push('🆘 <b>รายงานอุบัติเหตุสัมผัสเชื้อ (รายใหม่)</b>');
    L.push('👤 '+esc(nm)+' · '+esc(pos)+' · '+esc(g('department')));
    L.push('🕐 เกิดเหตุ: '+esc(g('incidentDate'))+' '+esc(g('incidentTime')));
    L.push('🩹 ลักษณะ: '+esc(g('sharpType'))+' · '+esc(g('bodySite'))+' · '+esc(g('exposureType')));
    L.push('🧪 ผู้ป่วยต้นเหตุ — HIV: '+esc(g('sourceHiv'))+' · HBsAg: '+esc(g('sourceHbsAg'))+' · HCV: '+esc(g('sourceHcv')));
    L.push('⚠️ พฤติกรรมเสี่ยง: '+esc(g('sourceRisk')));
    L.push('✅ ยินยอมเจาะเลือด: '+esc(g('consentBloodTest')));
    L.push('⏰ ให้ยาป้องกัน (PEP) เร็วที่สุด 1–4 ชม. หลังเกิดเหตุ');
    L.push('🔗 ลำดับที่ '+esc(seq||'-')+' · <a href="https://docs.google.com/spreadsheets/d/'+IC_SHEET_ID+'/edit">เปิดชีต</a>');
    var payload={ chat_id:chat, text:L.join('\n'), parse_mode:'HTML', disable_web_page_preview:true };
    UrlFetchApp.fetch('https://api.telegram.org/bot'+token+'/sendMessage', { method:'post', contentType:'application/json', payload:JSON.stringify(payload), muteHttpExceptions:true });
  }catch(e){ /* แจ้งเตือนล้มเหลวไม่กระทบการบันทึก */ }
}
// ▶ ทดสอบแจ้งเตือน: ใน Editor เลือกฟังก์ชันนี้ แล้วกด Run (ครั้งแรกจะขออนุญาตสิทธิ์ให้) → ส่งข้อความทดสอบเข้ากลุ่ม
function testTelegram(){
  return icTgNotify({ staffName:'ทดสอบระบบ', staffName2:'(ไม่ใช่เคสจริง)', staffType:'RN', department:'ทดสอบ', incidentDate:'วันนี้', incidentTime:'ตอนนี้', sharpType:'เข็มมีรู', bodySite:'มือขวา', exposureType:'เลือด', sourceHiv:'บวก', sourceHbsAg:'ลบ', sourceHcv:'ลบ', sourceRisk:'ไม่ทราบ', consentBloodTest:'ใช่' }, 'TEST');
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
  ['JSON','ลายเซ็น','ลายเซ็นVCT'].forEach(function(k){ if (icHcol(HH,k) < 0){ sh.getRange(hi+1, HH.length+1).setValue(k); HH = HH.concat([k]); } });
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
  // แจ้งเตือน Telegram (รายงานใหม่) — ไม่กระทบการบันทึกถ้าล้มเหลว
  try{
    var ji=icHcol(HH,'JSON'); var recObj=null; if(ji>=0 && newRow[ji]){ try{ recObj=JSON.parse(newRow[ji]); }catch(e2){} }
    if(!recObj) recObj={};
    var pick=function(h){ var ci=icHcol(HH,h); return ci>=0?String(newRow[ci]||''):''; };
    if(pick('วันที่เกิดเหตุ')) recObj.incidentDate=pick('วันที่เกิดเหตุ');   // วันที่แบบไทยอ่านง่าย
    recObj.staffName=recObj.staffName||pick('ชื่อบุคลากร'); recObj.staffName2=recObj.staffName2||pick('นามสกุลบุคลากร');
    recObj.department=recObj.department||pick('หน่วยงาน'); recObj.staffType=recObj.staffType||pick('ตำแหน่ง');
    recObj.incidentTime=recObj.incidentTime||pick('เวลา'); recObj.sharpType=recObj.sharpType||pick('ลักษณะเหตุ');
    recObj.bodySite=recObj.bodySite||pick('ตำแหน่งสัมผัส'); recObj.exposureType=recObj.exposureType||pick('เลือด/สารคัดหลั่ง');
    recObj.sourceHiv=recObj.sourceHiv||pick('Anti HIV CLIA'); recObj.sourceHbsAg=recObj.sourceHbsAg||pick('HBs Ag'); recObj.sourceHcv=recObj.sourceHcv||pick('Anti HCV');
    recObj.sourceRisk=recObj.sourceRisk||pick('พฤติกรรมเสี่ยง');
    icTgNotify(recObj, seqCol>=0?newRow[seqCol]:'');
  }catch(e){}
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
// อัปเดตแถวที่มีอยู่ (ตาม seq) — เขียนเฉพาะช่องที่ส่งมาและไม่ว่าง (ไม่ลบค่าช่องอื่น) รองรับ positional + by name
function icUpdate(ss, name, body){
  var L=icLocate(ss, name, body.seq);
  if (!L.sh) return {ok:false, error:'ไม่พบแท็บ '+name};
  if (L.hi<0) return {ok:false, error:'ไม่พบหัวตาราง'};
  if (L.row<0) return {ok:false, error:'ไม่พบลำดับที่ '+body.seq};
  var HH=L.HH, sh=L.sh, updates=[];
  if (body.rowValues){ var rv=body.rowValues, dh=body.headers||[];
    if (dh.length===HH.length){ for (var c=0;c<Math.min(rv.length,HH.length);c++){ if (rv[c]!=='' && rv[c]!=null) updates.push([c, rv[c]]); } }
    else { var occ={}; for (var c=0;c<dh.length;c++){ var nmH=String(dh[c]).trim(); var want=occ[nmH]||0; occ[nmH]=want+1; var seen=0,ti=-1; for (var j=0;j<HH.length;j++){ if (String(HH[j]).trim()===nmH){ if(seen===want){ti=j;break;} seen++; } } if (ti>=0 && rv[c]!=='' && rv[c]!=null) updates.push([ti, rv[c]]); } }
  } else { var vals=body.values||{}; Object.keys(vals).forEach(function(k){ var ci=icHcol(HH,k); if (ci>=0 && String(vals[k])!=='') updates.push([ci, vals[k]]); }); }
  updates.forEach(function(u){ var cell=sh.getRange(L.row, u[0]+1); try{ var dv=cell.getDataValidation(); if (dv && !icDvAllows(dv, u[1])) cell.clearDataValidations(); }catch(e){} cell.setValue(u[1]); });
  SpreadsheetApp.flush();
  return {ok:true, version:IC_VERSION, row:L.row, updated:updates.length};
}
// บันทึกไฟล์ (base64) ลงโฟลเดอร์ Drive แล้วคืน URL — ถ้าระบุ seq+column จะเขียน URL ลงเซลล์ของแถวนั้นให้ด้วย
function icSaveFile(ss, name, body){
  var folderName = body.folder || 'IC-อุบัติเหตุ-ไฟล์แนบ';
  var it = DriveApp.getFoldersByName(folderName); var folder = it.hasNext()? it.next() : DriveApp.createFolder(folderName);
  var bytes = Utilities.base64Decode(body.data || '');
  var blob = Utilities.newBlob(bytes, body.mime || 'application/octet-stream', body.name || 'file');
  var file = folder.createFile(blob);
  try{ file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); }catch(e){}
  var id = file.getId();
  var isImg = /^image\//.test(body.mime || '');
  var url = isImg ? ('https://drive.google.com/thumbnail?id=' + id + '&sz=w1000') : file.getUrl();
  // เขียน URL ลงคอลัมน์ของแถว (ตาม seq) ถ้าระบุ — สร้างคอลัมน์ถ้ายังไม่มี
  if (body.seq && body.column && name){
    var L=icLocate(ss, name, body.seq);
    if (L.sh && L.hi>=0){ var HH=L.HH; if (icHcol(HH, body.column) < 0){ L.sh.getRange(L.hi+1, HH.length+1).setValue(body.column); HH=HH.concat([body.column]); }
      var cc=icHcol(HH, body.column); if (L.row>0 && cc>=0) L.sh.getRange(L.row, cc+1).setValue(url); }
  }
  return {ok:true, version:IC_VERSION, id:id, url:url};
}
// เปิด URL นี้ในเบราว์เซอร์เพื่อทดสอบ: จะเห็นชื่อชีต + รายชื่อแท็บ + เวอร์ชันโค้ด / รองรับ appendRow ผ่าน JSONP ด้วย
function doGet(e){
  var p = (e && e.parameter) || {};
  var out;
  if (p.action === 'appendRow'){
    try{ var vals = JSON.parse(p.payload || '{}'); out = icAppend(getSS(), p.sheet || '01-บันชีรายชื่อ', vals); }
    catch(err){ out = {ok:false, error:String(err)}; }
  } else if (p.action === 'updateRow'){
    try{ var bu = JSON.parse(p.payload || '{}'); if (p.seq) bu.seq = p.seq; out = icUpdate(getSS(), p.sheet || '01-บันชีรายชื่อ', bu); }
    catch(err){ out = {ok:false, error:String(err)}; }
  } else if (p.action === 'saveFile'){
    try{ var bf = JSON.parse(p.payload || '{}'); out = icSaveFile(getSS(), p.sheet || '01-บันชีรายชื่อ', bf); }
    catch(err){ out = {ok:false, error:String(err)}; }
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
      return ContentService.createTextOutput(JSON.stringify(outA)).setMimeType(ContentService.MimeType.JSON);
    }
    if (body.action === 'updateRow'){
      var outU = icUpdate(ss, name, body);
      return ContentService.createTextOutput(JSON.stringify(outU)).setMimeType(ContentService.MimeType.JSON);
    }
    if (body.action === 'saveFile'){
      var outF = icSaveFile(ss, name, body);
      return ContentService.createTextOutput(JSON.stringify(outF)).setMimeType(ContentService.MimeType.JSON);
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
}