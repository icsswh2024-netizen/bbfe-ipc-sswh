# Apps Script (ตัวเขียนข้อมูลลงชีต)

`Code.gs` คือโค้ด Google Apps Script Web App ที่แอปใช้เขียนข้อมูลลงชีต
`IC-รายงาน-อุบัติเหตุเจ้าหน้าที่` แท็บ `01-บันชีรายชื่อ`

ต้นฉบับฝังอยู่ใน `app.js` (ตัวแปร `APPS_SCRIPT_CODE`) — ไฟล์นี้คือเวอร์ชันที่
แทนค่า `SHEET_ID` และชื่อคอลัมน์เรียบร้อยแล้ว พร้อมวางใน Apps Script ได้เลย

## วิธี Deploy
1. เปิดโปรเจกต์ Apps Script **IC-รายงาน-อุบัติเหตุเจ้าหน้าที่**
2. ลบโค้ดเดิมทั้งหมด แล้ววางเนื้อหาจาก `Code.gs` ทับ
3. Deploy → Manage deployments → ✏️ แก้ไข → Version: **New version** → Deploy
4. กลับมาที่แอป กด "ทดสอบการเชื่อมต่อ" ควรขึ้นเวอร์ชันตรงกับ `IC_VERSION`

## เวอร์ชันปัจจุบัน: 2568-09-28.10
- สร้างคอลัมน์ `JSON` / `ลายเซ็น` / `ลายเซ็นVCT` อัตโนมัติถ้ายังไม่มี
- เก็บลายเซ็นแยกเซลล์ ไม่ถูกตัดแม้ข้อมูลใหญ่
- ข้ามช่อง dropdown/validation ที่ค่าไม่ตรงโดยอัตโนมัติ (เช่น หน่วยงาน)

---

## Auto-deploy ด้วย clasp + GitHub Actions

Workflow: `.github/workflows/deploy-apps-script.yml`
ทุกครั้งที่ push แก้ `apps-script/Code.gs`, `apps-script/appsscript.json` หรือ `index.html` ขึ้น `main`
→ `clasp push` + `clasp deploy -i <DEPLOYMENT_ID>` (redeploy deployment เดิม **URL /exec ไม่เปลี่ยน**)

### ต้องเตรียมก่อนใช้งาน (ครั้งเดียว)
1. ใส่ `appsscript.json` ตัวจริงไว้ที่ `apps-script/appsscript.json` (ดู `appsscript.json.example`)
2. ตั้ง GitHub Secrets 3 ตัว (ดูวิธีด้านล่าง)
3. ยืนยันว่าไฟล์โค้ดในโปรเจกต์ Apps Script ชื่อ **Code** (ให้ตรงกับ `Code.gs`)

### GitHub Secrets (Settings → Secrets and variables → Actions → New repository secret)

| Secret | เอามาจากไหน |
|---|---|
| `CLASPRC_JSON` | รัน `clasp login` บนเครื่อง (clasp เวอร์ชันเดียวกับใน workflow) แล้ว `cat ~/.clasprc.json` → คัดลอกทั้งไฟล์มาวางเป็นค่า Secret |
| `SCRIPT_ID` | Apps Script Editor → **Project Settings (⚙)** → **IDs → Script ID** |
| `DEPLOYMENT_ID` | Apps Script Editor → **Deploy → Manage deployments** → เลือก Web App เดิม → คัดลอก **Deployment ID** (ขึ้นต้น `AKfyc...`) ของตัวที่ URL `/exec` เป็นตัวที่ใช้อยู่ |

> clasp เวอร์ชันใน workflow ปักไว้ที่ `@google/clasp@3.4.1` — ถ้าเครื่องที่ login ใช้เวอร์ชันอื่น ให้แก้เลขใน workflow ให้ตรง (กัน format `.clasprc.json` ไม่เข้ากัน)

### หมายเหตุ
- `index.html` (root) ถูก copy เข้า `apps-script/` ตอน CI แล้ว push เป็นไฟล์ HTML ชื่อ `index` ในโปรเจกต์ (ไฟล์ copy ไม่ commit — อยู่ใน `.gitignore`)
- `.claspignore` บังคับ push เฉพาะ `Code.gs`, `index.html`, `appsscript.json`
- ยังไม่ตั้ง Secrets → workflow จะข้ามแบบไม่ error (ไม่ขึ้นกากบาทแดง)
