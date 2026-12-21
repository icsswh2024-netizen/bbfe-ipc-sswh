/**
 * แจ้งเตือน Telegram เมื่อมี "รายงานอุบัติเหตุใหม่" — สคริปต์แยกต่างหาก (standalone)
 * แยกจาก Web App ที่เขียนชีต → ถ้าตัวนี้มีปัญหา การบันทึกชีตจะไม่พังเด็ดขาด
 *
 * วิธีติดตั้ง (ครั้งเดียว):
 *  1) เปิด https://script.new → วางโค้ดนี้ทั้งหมด → ตั้งชื่อโปรเจกต์ เช่น "IC แจ้งเตือน Telegram"
 *  2) ⚙ Project Settings → Script Properties → เพิ่ม 2 ตัว:
 *        TELEGRAM_BOT_TOKEN = <token จาก BotFather>
 *        TELEGRAM_CHAT_ID   = -5071211924   (กลุ่ม IPC ICN SSWH)
 *  3) เลือกฟังก์ชัน initMarkExisting → ▶ Run → Allow (ติ๊กว่าแถวเก่า "แจ้งแล้ว" กันสแปมย้อนหลัง)
 *  4) เลือกฟังก์ชัน createTrigger → ▶ Run  (ตั้งให้เช็กทุก 1 นาทีอัตโนมัติ)
 *  5) ทดสอบ: บันทึกเหตุการณ์ใหม่ 1 รายการในแอป → ภายใน ~1 นาที ข้อความจะเด้งเข้ากลุ่ม
 */
var IC_SHEET_ID = '1MREAXB4CB5LMKc5LliTep45iUahomoYnid3JABh-bxM';
var IC_TAB = '01-บันชีรายชื่อ';
var NOTIFY_COL = 'แจ้งเตือนแล้ว';   // คอลัมน์ติ๊กว่าแจ้งแล้ว (สร้างอัตโนมัติท้ายตาราง)

function _header(sh){
  var data = sh.getDataRange().getValues();
  var hi = -1;
  for (var i=0;i<Math.min(data.length,8);i++){ if (data[i].indexOf('ชื่อบุคลากร')>=0){ hi=i; break; } }
  return {data:data, hi:hi, HH: hi>=0?data[hi]:null};
}
function _col(HH, name){ for (var i=0;i<HH.length;i++){ if (String(HH[i]).trim()===name) return i; } return -1; }
function _ensureNotifyCol(sh, hi, HH){
  var nc = _col(HH, NOTIFY_COL);
  if (nc < 0){ nc = HH.length; sh.getRange(hi+1, nc+1).setValue(NOTIFY_COL); HH.push(NOTIFY_COL); }
  return nc;
}

// เช็กแถวที่ยังไม่แจ้ง → ส่ง Telegram → ติ๊กว่าแจ้งแล้ว  (รันโดย trigger ทุก 1 นาที)
function notifyNewRows(){
  var props = PropertiesService.getScriptProperties();
  var token = props.getProperty('TELEGRAM_BOT_TOKEN'), chat = props.getProperty('TELEGRAM_CHAT_ID');
  if (!token || !chat) return;
  var ss = SpreadsheetApp.openById(IC_SHEET_ID), sh = ss.getSheetByName(IC_TAB);
  if (!sh) return;
  var h = _header(sh); if (h.hi < 0) return;
  var HH = h.HH, data = h.data, nc = _ensureNotifyCol(sh, h.hi, HH);
  var nameCol = _col(HH,'ชื่อบุคลากร'), jsonCol = _col(HH,'JSON');
  for (var r=h.hi+1; r<data.length; r++){
    if (String(data[r][nameCol]||'').trim()==='') continue;          // แถวว่าง
    if (String(data[r][nc]||'').trim()!=='') continue;               // แจ้งไปแล้ว
    try { _sendTelegram(token, chat, _buildMessage(HH, data[r], jsonCol, r+1)); } catch(e){}
    sh.getRange(r+1, nc+1).setValue('✓');                            // ติ๊กกันแจ้งซ้ำ
  }
}

function _buildMessage(HH, row, jsonCol, rowNum){
  var rec = {};
  if (jsonCol>=0 && row[jsonCol]){ try { rec = JSON.parse(row[jsonCol]) || {}; } catch(e){} }
  function pick(h){ var i=_col(HH,h); return i>=0 ? String(row[i]||'') : ''; }
  function g(k, h){ var v=rec[k]; if (v==null||v===''){ v = h?pick(h):''; } if (Object.prototype.toString.call(v)==='[object Array]') v=v.filter(String).join(', '); return String(v||'') || '-'; }
  function esc(s){ return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }
  var posMap={RN:'พยาบาลวิชาชีพ',PN:'ผู้ช่วยพยาบาล',NA:'พนักงานช่วยเหลือคนไข้',DR:'นายแพทย์',SN:'นักศึกษาพยาบาล',LA:'พนักงานช่วยการพยาบาล',Worker:'พนักงาน/คนงาน'};
  var posRaw = rec.staffType || pick('ตำแหน่ง'); var pos = posMap[posRaw] || posRaw || '-';
  var nm = ((g('staffName','ชื่อบุคลากร')+' '+g('staffName2','นามสกุลบุคลากร')).replace(/\s+/g,' ')).replace(/(^| )-( |$)/g,'$1$2').trim() || '-';
  var L = [];
  L.push('🆘 <b>รายงานอุบัติเหตุสัมผัสเชื้อ (รายใหม่)</b>');
  L.push('👤 '+esc(nm)+' · '+esc(pos)+' · '+esc(g('department','หน่วยงาน')));
  L.push('🕐 เกิดเหตุ: '+esc(pick('วันที่เกิดเหตุ')||g('incidentDate'))+' '+esc(g('incidentTime','เวลา')));
  L.push('🩹 ลักษณะ: '+esc(g('sharpType','ลักษณะเหตุ'))+' · '+esc(g('bodySite','ตำแหน่งสัมผัส'))+' · '+esc(g('exposureType','เลือด/สารคัดหลั่ง')));
  L.push('🧪 ผู้ป่วยต้นเหตุ — HIV: '+esc(g('sourceHiv','Anti HIV CLIA'))+' · HBsAg: '+esc(g('sourceHbsAg','HBs Ag'))+' · HCV: '+esc(g('sourceHcv','Anti HCV')));
  L.push('⚠️ พฤติกรรมเสี่ยง: '+esc(g('sourceRisk','พฤติกรรมเสี่ยง')));
  L.push('✅ ยินยอมเจาะเลือด: '+esc(g('consentBloodTest')));
  L.push('⏰ ให้ยาป้องกัน (PEP) เร็วที่สุด 1–4 ชม. หลังเกิดเหตุ');
  L.push('🔗 แถว '+rowNum+' · <a href="https://docs.google.com/spreadsheets/d/'+IC_SHEET_ID+'/edit">เปิดชีต</a>');
  return L.join('\n');
}

function _sendTelegram(token, chat, text){
  UrlFetchApp.fetch('https://api.telegram.org/bot'+token+'/sendMessage', {
    method:'post', contentType:'application/json',
    payload: JSON.stringify({ chat_id: chat, text: text, parse_mode: 'HTML', disable_web_page_preview: true }),
    muteHttpExceptions: true
  });
}

// ▶ รันครั้งเดียวตอนติดตั้ง: ติ๊กแถวเก่าทั้งหมดว่า "แจ้งแล้ว" (กันสแปมย้อนหลัง) — แล้วแจ้งเฉพาะรายใหม่ต่อจากนี้
function initMarkExisting(){
  var ss = SpreadsheetApp.openById(IC_SHEET_ID), sh = ss.getSheetByName(IC_TAB);
  var h = _header(sh); if (h.hi < 0) return;
  var nc = _ensureNotifyCol(sh, h.hi, h.HH), nameCol = _col(h.HH,'ชื่อบุคลากร');
  for (var r=h.hi+1; r<h.data.length; r++){
    if (String(h.data[r][nameCol]||'').trim()!=='' && String(h.data[r][nc]||'').trim()==='') sh.getRange(r+1, nc+1).setValue('✓');
  }
}

// ▶ รันครั้งเดียวตอนติดตั้ง: ตั้ง trigger ให้ notifyNewRows ทำงานทุก 1 นาที
function createTrigger(){
  ScriptApp.getProjectTriggers().forEach(function(t){ if (t.getHandlerFunction()==='notifyNewRows') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('notifyNewRows').timeBased().everyMinutes(1).create();
}

// ▶ ทดสอบส่งข้อความเข้ากลุ่มทันที (ไม่แตะชีต)
function testNotify(){
  var props = PropertiesService.getScriptProperties();
  _sendTelegram(props.getProperty('TELEGRAM_BOT_TOKEN'), props.getProperty('TELEGRAM_CHAT_ID'),
    '🆘 <b>ทดสอบระบบแจ้งเตือน</b>\n👤 ทดสอบระบบ (ไม่ใช่เคสจริง)\n✅ ถ้าเห็นข้อความนี้ = เชื่อมต่อสำเร็จ');
}
