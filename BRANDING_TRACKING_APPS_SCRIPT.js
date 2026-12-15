/**
 * ============================================================================
 * BHAMINI-P1198 — PRIVATE BRANDING TRACKING APPS SCRIPT (STANDALONE)
 * ============================================================================
 *
 * Use this in a BRAND-NEW Google Sheet (keep sheet sharing set to "Restricted"
 * and DO NOT use "Publish to web"). All reads and writes go securely through
 * your backend server via authenticated POST requests only.
 *
 * ----------------------------------------------------------------------------
 * SETUP STEPS
 * ----------------------------------------------------------------------------
 * 1. Create a new Google Sheet (keep it Private / Restricted).
 * 2. Rename the first tab to: Branding
 *    (Optional: Row 1 headers are also auto-created automatically if blank.)
 * 3. Open Extensions -> Apps Script, delete any default code in Code.gs,
 *    and paste this entire file.
 * 4. Set your private API secret:
 *    - Click Project Settings (gear icon) -> Script Properties -> Add property
 *    - Property: BRANDING_SCRIPT_SECRET
 *    - Value:    <create a strong random secret, e.g. 32+ characters>
 * 5. Deploy -> New deployment -> Select type: Web app
 *    - Execute as: Me (your Google account)
 *    - Who has access: Anyone
 *      (Required so your backend server can call the URL; data stays protected
 *       because every request MUST pass BRANDING_SCRIPT_SECRET via POST.)
 * 6. Copy the Web App URL and set these 2 server environment variables:
 *    - BRANDING_APPS_SCRIPT_URL=<your Web App URL>
 *    - BRANDING_APPS_SCRIPT_SECRET=<exact same secret from Step 4>
 * ============================================================================
 */

var BRANDING_SHEET_NAME = 'Branding';
var BRANDING_HEADERS = [
  'Beneficiary ID',
  'HH ID',
  'Beneficiary Name',
  'Activity',
  'Cluster',
  'GP',
  'Village',
  'Branding Status',
  'Branding Type',
  'Updated By',
  'Updated At',
];

var BRANDING_ALLOWED_STATUSES = { Covered: true, Pending: true };
var BRANDING_ALLOWED_TYPES = {
  Board: true,
  'Wall Painting': true,
  Sticker: true,
  Banner: true,
};

function getOrCreateBrandingSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(BRANDING_SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(BRANDING_SHEET_NAME);
  }

  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, BRANDING_HEADERS.length).setValues([BRANDING_HEADERS]);
    sheet.getRange(1, 1, 1, BRANDING_HEADERS.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function brandingJsonResponse_(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function verifyBrandingSecret_(providedSecret) {
  var expected = PropertiesService.getScriptProperties().getProperty('BRANDING_SCRIPT_SECRET');
  // Fail closed: require BRANDING_SCRIPT_SECRET to be configured so sheet data is never public
  if (!expected) {
    return { ok: false, error: 'BRANDING_SCRIPT_SECRET is not set in Apps Script Project Settings -> Script Properties.' };
  }
  var a = String(providedSecret || '');
  var b = String(expected || '');
  if (a.length !== b.length) {
    return { ok: false, error: 'Unauthorized request secret.' };
  }
  var diff = 0;
  for (var i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  if (diff !== 0) {
    return { ok: false, error: 'Unauthorized request secret.' };
  }
  return { ok: true };
}

function normalizeBrandingRowForSheet_(rec) {
  var beneficiaryId = String(rec.beneficiaryId || '').trim();
  if (!beneficiaryId) {
    throw new Error('Beneficiary ID is required.');
  }
  var status = String(rec.brandingStatus || '').trim();
  if (!BRANDING_ALLOWED_STATUSES[status]) {
    throw new Error('Invalid Branding Status: ' + status);
  }
  var brandingType = status === 'Covered' ? String(rec.brandingType || '').trim() : '';
  if (status === 'Covered' && !BRANDING_ALLOWED_TYPES[brandingType]) {
    throw new Error('Invalid Branding Type: ' + brandingType);
  }

  return [
    beneficiaryId,
    String(rec.hhId || '').trim(),
    String(rec.name || '').trim(),
    String(rec.activity || '').trim(),
    String(rec.cluster || '').trim(),
    String(rec.gp || '').trim(),
    String(rec.village || '').trim(),
    status,
    brandingType,
    String(rec.updatedBy || '').trim(),
    String(rec.updatedAt || new Date().toISOString()).trim(),
  ];
}

function handleListBranding_() {
  var sheet = getOrCreateBrandingSheet_();
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) {
    return brandingJsonResponse_({ success: true, rows: [] });
  }

  var lastCol = Math.max(sheet.getLastColumn(), BRANDING_HEADERS.length);
  var headerRow = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var colMap = {};
  for (var c = 0; c < headerRow.length; c++) {
    var norm = String(headerRow[c] || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
    if (norm && colMap[norm] === undefined) {
      colMap[norm] = c;
    }
  }
  var pick = function (row, keys, fallbackIdx) {
    for (var k = 0; k < keys.length; k++) {
      var idx = colMap[keys[k]];
      if (idx !== undefined && idx < row.length) {
        return String(row[idx] || '').trim();
      }
    }
    return fallbackIdx < row.length ? String(row[fallbackIdx] || '').trim() : '';
  };

  var values = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
  var rows = [];
  for (var i = 0; i < values.length; i++) {
    var row = values[i];
    var benId = pick(row, ['beneficiaryid'], 0);
    if (!benId) continue;
    rows.push({
      beneficiaryId: benId,
      hhId: pick(row, ['hhid'], 1),
      name: pick(row, ['beneficiaryname', 'name'], 2),
      activity: pick(row, ['activity'], 3),
      cluster: pick(row, ['cluster'], 4),
      gp: pick(row, ['gp', 'grampanchayat'], 5),
      village: pick(row, ['village'], 6),
      brandingStatus: pick(row, ['brandingstatus', 'status'], 7) || 'Pending',
      brandingType: pick(row, ['brandingtype', 'type'], 8),
      updatedBy: pick(row, ['updatedby'], 9),
      updatedAt: pick(row, ['updatedat'], 10),
    });
  }
  return brandingJsonResponse_({ success: true, rows: rows });
}

function handleUpsertBrandingBatch_(records) {
  if (!records || !records.length) {
    return brandingJsonResponse_({ success: false, error: 'No branding records supplied.' });
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var sheet = getOrCreateBrandingSheet_();
    var lastRow = sheet.getLastRow();
    var rowIndexByBenId = {};

    if (lastRow > 1) {
      var existingIds = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
      for (var i = 0; i < existingIds.length; i++) {
        var key = String(existingIds[i][0] || '').trim().toLowerCase();
        if (key) {
          rowIndexByBenId[key] = i + 2;
        }
      }
    }

    var toAppend = [];
    var updatedCount = 0;

    for (var j = 0; j < records.length; j++) {
      var formatted = normalizeBrandingRowForSheet_(records[j]);
      var benKey = formatted[0].toLowerCase();
      var existingRowNum = rowIndexByBenId[benKey];

      if (existingRowNum) {
        sheet.getRange(existingRowNum, 1, 1, BRANDING_HEADERS.length).setValues([formatted]);
      } else {
        toAppend.push(formatted);
        rowIndexByBenId[benKey] = lastRow + toAppend.length;
      }
      updatedCount++;
    }

    if (toAppend.length > 0) {
      sheet.getRange(lastRow + 1, 1, toAppend.length, BRANDING_HEADERS.length).setValues(toAppend);
    }

    return brandingJsonResponse_({ success: true, updatedCount: updatedCount });
  } finally {
    lock.releaseLock();
  }
}

function handleBrandingRequest(request) {
  try {
    var authCheck = verifyBrandingSecret_(request && request.secret);
    if (!authCheck.ok) {
      return brandingJsonResponse_({ success: false, error: authCheck.error });
    }

    var action = String((request && request.action) || '').trim();
    if (action === 'listBranding') {
      return handleListBranding_();
    }
    if (action === 'upsertBranding') {
      return handleUpsertBrandingBatch_(request.record ? [request.record] : []);
    }
    if (action === 'bulkUpsertBranding') {
      return handleUpsertBrandingBatch_(Array.isArray(request.records) ? request.records : []);
    }

    return brandingJsonResponse_({ success: false, error: 'Unknown branding action: ' + action });
  } catch (err) {
    return brandingJsonResponse_({ success: false, error: String(err && err.message ? err.message : err) });
  }
}

/**
 * Authenticated POST entry point (called only by your backend server)
 */
function doPost(e) {
  var body = {};
  try {
    body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return brandingJsonResponse_({ success: false, error: 'Invalid JSON body.' });
  }
  return handleBrandingRequest(body);
}

/**
 * Safe GET handler: NEVER returns sheet data to browser/public visits
 */
function doGet() {
  return brandingJsonResponse_({
    success: true,
    message: 'Bhamini Branding API is active. Data is only accessible via authenticated POST requests.',
  });
}
