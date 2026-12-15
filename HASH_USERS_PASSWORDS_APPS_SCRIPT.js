/**
 * Bhamini-P1198 — Safe Add-On Script for Existing Master Spreadsheet
 *
 * SAFE TO ADD AS A SECOND FILE (e.g. `PasswordHashing.gs`) ALONGSIDE YOUR EXISTING `Code.gs`:
 * - Does NOT define `doPost`, so it will NEVER conflict with or break your existing Attendance/Photos/MIS script.
 *
 * HOW TO USE:
 * 1. Open your Master Google Sheet -> Extensions -> Apps Script.
 * 2. Click "+" next to Files -> Script -> name it `PasswordHashing` (creates `PasswordHashing.gs`).
 * 3. Paste this entire file and set `USERS_SHEET_NAME` below to your exact Users tab name (e.g. 'Users').
 * 4. Save and reload the Google Sheet -> click menu "Security -> Hash Plain Passwords".
 *    Every plain-text password in the PASSWORD column will be converted into
 *    a salted PBKDF2-HMAC-SHA256 hash (`pbkdf2$10000$<saltHex>$<hashHex>`).
 *    Already-hashed rows are skipped automatically.
 *
 * OPTIONAL (Only if you also want to unpublish the public Users CSV later):
 * - In Apps Script: Project Settings -> Script Properties -> add `AUTH_SCRIPT_SECRET` (any strong random string).
 * - In your existing `Code.gs` inside `switch (action) { ... }`, add this ONE line:
 *       case "listUsers": return handleListUsersAuth(request);
 * - Redeploy your existing Web App, set `AUTH_APPS_SCRIPT_URL` + `AUTH_SCRIPT_SECRET` in your hosting env vars,
 *   then unpublish the Users tab from "Publish to web".
 */

var USERS_SHEET_NAME = 'Users'; // Change to your exact Users tab name (or '' to use whichever tab is currently open)
var PBKDF2_ITERATIONS = 10000;

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Security')
    .addItem('Hash Plain Passwords', 'hashPlainPasswordsInSheet')
    .addToUi();
}

function getUsersSheetForAuth_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (USERS_SHEET_NAME) {
    var byName = ss.getSheetByName(USERS_SHEET_NAME);
    if (byName) return byName;
  }
  return ss.getActiveSheet();
}

function authBytesToHex_(bytes) {
  return bytes
    .map(function (b) {
      return ('0' + (b & 0xff).toString(16)).slice(-2);
    })
    .join('');
}

function authRandomSaltBytes_(length) {
  var seed = Utilities.getUuid() + ':' + new Date().getTime() + ':' + Math.random();
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, seed);
  return digest.slice(0, length);
}

// RFC 2898 PBKDF2-HMAC-SHA256 (32-byte key) — matches Node.js crypto.pbkdf2Sync(..., 'sha256') byte-for-byte
function authPbkdf2Sha256Hex_(password, saltBytes, iterations) {
  var passBytes = Utilities.newBlob(password).getBytes();
  var block1 = saltBytes.concat([0, 0, 0, 1]);
  var u = Utilities.computeHmacSha256Signature(block1, passBytes);
  var dk = u.slice();

  for (var c = 2; c <= iterations; c++) {
    u = Utilities.computeHmacSha256Signature(u, passBytes);
    for (var i = 0; i < dk.length; i++) {
      dk[i] = dk[i] ^ u[i];
    }
  }
  return authBytesToHex_(dk);
}

function authHashPasswordValue_(plainPassword) {
  var saltBytes = authRandomSaltBytes_(16);
  var saltHex = authBytesToHex_(saltBytes);
  var hashHex = authPbkdf2Sha256Hex_(plainPassword, saltBytes, PBKDF2_ITERATIONS);
  return 'pbkdf2$' + PBKDF2_ITERATIONS + '$' + saltHex + '$' + hashHex;
}

function hashPlainPasswordsInSheet() {
  var sheet = getUsersSheetForAuth_();
  var data = sheet.getDataRange().getValues();
  if (data.length < 2) return;

  var headers = data[0].map(function (h) {
    return String(h || '').toUpperCase().replace(/\s+/g, '');
  });
  var passCol = headers.indexOf('PASSWORD');
  if (passCol === -1) passCol = headers.indexOf('PASSWORDHASH');
  if (passCol === -1) {
    SpreadsheetApp.getUi().alert('Could not find a PASSWORD column in row 1 of tab "' + sheet.getName() + '".');
    return;
  }

  var updated = 0;
  for (var r = 1; r < data.length; r++) {
    var val = String(data[r][passCol] || '').trim();
    if (!val) continue;
    if (val.indexOf('pbkdf2$') === 0 || val.indexOf('scrypt$') === 0) continue; // already hashed
    var hashed = authHashPasswordValue_(val);
    sheet.getRange(r + 1, passCol + 1).setValue(hashed);
    updated++;
  }

  SpreadsheetApp.getUi().alert(
    'Done! Hashed ' + updated + ' password(s) in tab "' + sheet.getName() + '". Already-hashed rows were skipped.'
  );
}

// Safe helper called from your existing Code.gs switch(action):
//   case "listUsers": return handleListUsersAuth(request);
function handleListUsersAuth(request) {
  var expectedSecret = PropertiesService.getScriptProperties().getProperty('AUTH_SCRIPT_SECRET') || '';
  if (!expectedSecret || !request || !request.secret || request.secret !== expectedSecret) {
    return ContentService.createTextOutput(JSON.stringify({ success: false, error: 'Unauthorized' }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  var sheet = getUsersSheetForAuth_();
  var data = sheet.getDataRange().getValues();
  if (data.length < 2) {
    return ContentService.createTextOutput(JSON.stringify({ success: true, users: [] }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  var headers = data[0].map(function (h) {
    return String(h || '').toUpperCase().replace(/\s+/g, '');
  });
  var userCol = headers.indexOf('USERNAME');
  var passCol = headers.indexOf('PASSWORD') !== -1 ? headers.indexOf('PASSWORD') : headers.indexOf('PASSWORDHASH');
  var roleCol = headers.indexOf('ROLE');
  var projCol = headers.indexOf('PROJECT');

  var users = [];
  for (var r = 1; r < data.length; r++) {
    var u = userCol >= 0 ? String(data[r][userCol] || '').trim() : '';
    if (!u) continue;
    users.push({
      username: u,
      password: passCol >= 0 ? String(data[r][passCol] || '').trim() : '',
      role: roleCol >= 0 ? String(data[r][roleCol] || 'field').trim() : 'field',
      project: projCol >= 0 ? String(data[r][projCol] || '').trim() : '',
    });
  }

  return ContentService.createTextOutput(JSON.stringify({ success: true, users: users }))
    .setMimeType(ContentService.MimeType.JSON);
}
