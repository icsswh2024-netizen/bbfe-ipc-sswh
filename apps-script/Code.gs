var IC_VERSION='2568-09-28.29';
var IC_SHEET_ID='1MREAXB4CB5LMKc5LliTep45iUahomoYnid3JABh-bxM';   // เปิดชีตด้วย ID ตรง (ใช้ได้ทั้งสคริปต์แบบผูกชีตและสแตนด์อโลน)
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
  ['JSON','ลายเซ็น','ลายเซ็นVCT', ATTACH_COL].forEach(function(k){ if (icHcol(HH,k) < 0){ sh.getRange(hi+1, HH.length+1).setValue(k); HH = HH.concat([k]); } });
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
  var prompt = 'คุณเป็นผู้ช่วยกรอกแบบบันทึกอุบัติเหตุสัมผัสเลือด/สารคัดหลั่งของบุคลากร (IC form) โรงพยาบาลศรีสังวรสุโขทัย.\n'
    + 'อ่านข้อความทั้งหมดจากรูป/เอกสารที่แนบ (ลายมือหรือพิมพ์) แล้วสกัดข้อมูลตอบกลับเป็น JSON เท่านั้น ตาม schema นี้:\n' + schema + '\n'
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
  try{ fields = JSON.parse(text); }catch(e){ var m = text.match(/\{[\s\S]*\}/); try{ fields = m ? JSON.parse(m[0]) : {}; }catch(e2){ fields={}; } }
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
}