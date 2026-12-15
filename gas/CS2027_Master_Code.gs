/**
 * ============================================================================
 * CS2027 Master Google Apps Script Database Backend for GitHub Pages
 * ครอบคลุมทุกเว็บแอปในโฟลเดอร์ CS2027:
 *   - Blockly_Algo_Game_UG (BlocklyProgress, BlocklySolutions)
 *   - CT_Lab04_Algorithm_Flowchart_Web (CTLab04Submissions)
 *   - CT_Lab_v4_Web (CTLabV4Submissions)
 *   - Method05_3D_OBE_STEAM_Game (Method05Scores)
 *   - Shared Student Roster (Students)
 * ============================================================================
 * Setup (ใช้บัญชี @gmail.com ส่วนตัว เพื่อป้องกัน HTTP 403 จากนโยบายองค์กร):
 * 1. สร้าง Google Sheet ใหม่ด้วย @gmail.com -> Extensions > Apps Script
 * 2. วางโค้ดนี้แทนที่ Code.gs แล้วกด Save
 * 3. กด Deploy > New deployment > Type: Web app
 *    - Execute as: Me (ฉัน)
 *    - Who has access: Anyone (ทุกคน)
 * 4. คัดลอก URL (/exec) มาวางใน CS2027/data/cloud-config.json ช่อง "gas_webapp_url"
 * 5. ทดสอบเปิด <URL>?action=ping ใน Incognito ต้องได้ {"ok":true,...}
 * ============================================================================
 */

const SPREADSHEET_ID = ''; // ปล่อยว่างเพื่อผูกกับ Google Sheet ปัจจุบันอัตโนมัติ
const ADMIN_KEY = 'physicss';
const DRIVE_FOLDER_NAME = 'CS2027_GSheets_JSON_DB';
const DRIVE_JSON_FILENAME = 'cs2027_master_snapshot.json';

const TABLES_SCHEMA = {
  Students: ['student_id', 'full_name', 'section', 'created_at'],
  BlocklyProgress: ['student_id', 'full_name', 'section', 'rank_title', 'total_xp', 'total_stars', 'passed_count', 'progress_json', 'updated_at'],
  BlocklySolutions: ['level_id', 'teaching_note', 'solution_xml', 'updated_by', 'updated_at'],
  CTLab04Submissions: ['id', 'student_id', 'full_name', 'section', 'module_id', 'completed_count', 'total_modules', 'auto_score', 'ai_score', 'status', 'payload_json', 'student_note', 'submitted_at'],
  CTLabV4Submissions: ['id', 'student_id', 'full_name', 'section', 'module_id', 'completed_count', 'total_modules', 'auto_score', 'ai_score', 'status', 'payload_json', 'student_note', 'submitted_at'],
  Method05Scores: ['student_id', 'full_name', 'section', 'score', 'stars', 'level_reached', 'payload_json', 'updated_at'],
  Certificates: ['cert_id', 'learner_id', 'full_name', 'affiliation', 'track', 'score_summary', 'issued_at']
};

function getSpreadsheet_() {
  return SPREADSHEET_ID ? SpreadsheetApp.openById(SPREADSHEET_ID) : SpreadsheetApp.getActiveSpreadsheet();
}

function nowIso_() {
  return Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM-dd HH:mm:ss');
}

function jsonOut_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function ensureTable_(ss, tableName) {
  if (!TABLES_SCHEMA[tableName]) {
    throw new Error('Unknown table: ' + tableName);
  }
  let sh = ss.getSheetByName(tableName);
  if (!sh) {
    sh = ss.insertSheet(tableName);
    sh.appendRow(TABLES_SCHEMA[tableName]);
    sh.setFrozenRows(1);
  }
  return sh;
}

function ensureAllTables_(ss) {
  const out = {};
  Object.keys(TABLES_SCHEMA).forEach(function (name) {
    out[name] = ensureTable_(ss, name);
  });
  return out;
}

function readTable_(sheet) {
  const vals = sheet.getDataRange().getValues();
  if (vals.length < 2) return [];
  const headers = vals[0].map(function (h) { return String(h).trim(); });
  const rows = [];
  for (let i = 1; i < vals.length; i++) {
    const obj = {};
    let empty = true;
    for (let c = 0; c < headers.length; c++) {
      const v = vals[i][c];
      if (v !== '' && v !== null && v !== undefined) empty = false;
      obj[headers[c]] = v;
    }
    if (!empty) rows.push(obj);
  }
  return rows;
}

function buildSnapshot_(ss) {
  const sheets = ensureAllTables_(ss);
  const tables = {};
  Object.keys(sheets).forEach(function (name) {
    tables[name] = readTable_(sheets[name]);
  });
  return {
    exported_at: nowIso_(),
    spreadsheet_id: ss.getId(),
    tables: tables
  };
}

function saveSnapshotToDrive_(ss) {
  try {
    const snap = buildSnapshot_(ss);
    const folders = DriveApp.getFoldersByName(DRIVE_FOLDER_NAME);
    const folder = folders.hasNext() ? folders.next() : DriveApp.createFolder(DRIVE_FOLDER_NAME);
    const files = folder.getFilesByName(DRIVE_JSON_FILENAME);
    const content = JSON.stringify(snap, null, 2);
    const file = files.hasNext()
      ? (function () { const f = files.next(); f.setContent(content); return f; })()
      : folder.createFile(DRIVE_JSON_FILENAME, content, MimeType.PLAIN_TEXT);
    return { ok: true, file_id: file.getId(), file_url: file.getUrl(), updated_at: snap.exported_at };
  } catch (err) {
    return { ok: false, error: String(err) };
  }
}

function doGet(e) {
  try {
    const params = (e && e.parameter) ? e.parameter : {};
    const action = String(params.action || 'ping').trim();
    const ss = getSpreadsheet_();

    if (action === 'ping') {
      ensureAllTables_(ss);
      return jsonOut_({ ok: true, service: 'CS2027 Master GSheets DB', tables: Object.keys(TABLES_SCHEMA), timestamp: nowIso_() });
    }

    if (action === 'list') {
      const table = String(params.table || 'BlocklyProgress').trim();
      if (table === 'BlocklySolutions' && String(params.admin_key || '') !== ADMIN_KEY) {
        return jsonOut_({ ok: false, error: 'Unauthorized admin_key' });
      }
      const sh = ensureTable_(ss, table);
      let rows = readTable_(sh);
      if (params.filter_col && params.filter_val !== undefined) {
        const col = String(params.filter_col);
        const val = String(params.filter_val);
        rows = rows.filter(function (r) { return String(r[col]) === val; });
      }
      return jsonOut_({ ok: true, table: table, count: rows.length, rows: rows });
    }

    if (action === 'export_json') {
      if (String(params.admin_key || '') !== ADMIN_KEY) {
        return jsonOut_({ ok: false, error: 'Unauthorized admin_key' });
      }
      const snap = buildSnapshot_(ss);
      const drive = saveSnapshotToDrive_(ss);
      return jsonOut_({ ok: true, drive: drive, snapshot: snap });
    }

    return jsonOut_({ ok: false, error: 'Unknown GET action: ' + action });
  } catch (err) {
    return jsonOut_({ ok: false, error: String(err) });
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    const body = JSON.parse((e && e.postData && e.postData.contents) ? e.postData.contents : '{}');
    const action = String(body.action || 'insert').trim();

    if (action === 'verify_pin') {
      const ok = String(body.admin_key || '') === ADMIN_KEY;
      return jsonOut_(ok ? { ok: true, message: 'Authenticated' } : { ok: false, error: 'รหัสผ่านอาจารย์ไม่ถูกต้อง' });
    }

    const table = String(body.table || 'CTLab04Submissions').trim();
    if (table === 'BlocklySolutions' && String(body.admin_key || '') !== ADMIN_KEY) {
      return jsonOut_({ ok: false, error: 'Unauthorized admin_key' });
    }

    const ss = getSpreadsheet_();
    const sh = ensureTable_(ss, table);
    const cols = TABLES_SCHEMA[table];
    const stamp = nowIso_();

    if (action === 'insert') {
      const data = body.row || {};
      const nextId = sh.getLastRow();
      const rowArr = cols.map(function (c) {
        if (c === 'id' && (data[c] === undefined || data[c] === '')) return nextId;
        if ((c === 'created_at' || c === 'updated_at' || c === 'submitted_at') && !data[c]) return stamp;
        const v = data[c];
        return typeof v === 'object' && v !== null ? JSON.stringify(v) : (v !== undefined ? v : '');
      });
      sh.appendRow(rowArr);
      const drive = body.sync_drive === false ? null : saveSnapshotToDrive_(ss);
      return jsonOut_({ ok: true, action: 'insert', table: table, id: rowArr[0], drive: drive, timestamp: stamp });
    }

    if (action === 'upsert') {
      const keyCol = String(body.key_col || cols[0]);
      const data = body.row || {};
      const keyVal = String(data[keyCol] || '');
      if (!keyVal) return jsonOut_({ ok: false, error: 'Missing key value for ' + keyCol });
      const keyIdx = cols.indexOf(keyCol);
      if (keyIdx === -1) return jsonOut_({ ok: false, error: 'Invalid key_col: ' + keyCol });

      const vals = sh.getDataRange().getValues();
      let foundRow = -1;
      for (let r = 1; r < vals.length; r++) {
        if (String(vals[r][keyIdx]) === keyVal) { foundRow = r + 1; break; }
      }
      const rowArr = cols.map(function (c, i) {
        if ((c === 'updated_at' || c === 'submitted_at' || (c === 'created_at' && foundRow === -1)) && !data[c]) return stamp;
        if (data[c] === undefined && foundRow !== -1) return vals[foundRow - 1][i];
        const v = data[c];
        return typeof v === 'object' && v !== null ? JSON.stringify(v) : (v !== undefined ? v : '');
      });
      if (foundRow !== -1) {
        sh.getRange(foundRow, 1, 1, cols.length).setValues([rowArr]);
      } else {
        sh.appendRow(rowArr);
      }
      const drive = body.sync_drive === false ? null : saveSnapshotToDrive_(ss);
      return jsonOut_({ ok: true, action: 'upsert', table: table, updated: foundRow !== -1, drive: drive, timestamp: stamp });
    }

    if (action === 'delete') {
      if (String(body.admin_key || '') !== ADMIN_KEY) {
        return jsonOut_({ ok: false, error: 'Unauthorized admin_key' });
      }
      const keyCol = String(body.key_col || cols[0]);
      const keyVal = String(body.key_val || '');
      const keyIdx = cols.indexOf(keyCol);
      if (keyIdx === -1 || !keyVal) return jsonOut_({ ok: false, error: 'Invalid delete key' });
      const vals = sh.getDataRange().getValues();
      for (let r = vals.length - 1; r >= 1; r--) {
        if (String(vals[r][keyIdx]) === keyVal) {
          sh.deleteRow(r + 1);
          saveSnapshotToDrive_(ss);
          return jsonOut_({ ok: true, deleted: keyVal });
        }
      }
      return jsonOut_({ ok: false, error: 'Row not found' });
    }

    return jsonOut_({ ok: false, error: 'Unknown POST action: ' + action });
  } catch (err) {
    return jsonOut_({ ok: false, error: String(err) });
  } finally {
    try { lock.releaseLock(); } catch (_) {}
  }
}
