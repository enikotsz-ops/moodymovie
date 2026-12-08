/**
 * Moody Movie beta list: saves signups into this Google Sheet.
 *
 * Setup (once):
 *   1. In the spreadsheet: Extensions > Apps Script. Delete what is there and paste this whole file. Save.
 *   2. Deploy > New deployment > Select type: Web app.
 *      Execute as: Me. Who has access: Anyone. Click Deploy and allow access when Google asks.
 *   3. Copy the Web app URL (it ends in /exec) into SIGNUP.action at the top of app.js.
 *
 * The website sends one field, "email". Rows are added to the first sheet:
 *   Signed up | Email | Consent
 * Signing up twice does not add a second row.
 */
var CONSENT_TEXT = 'Ticked: Email me about Moody Movie. I can unsubscribe at any time.';

function doPost(e) {
  var p = (e && e.parameter) || {};
  if (p.website) return reply_('ok'); // hidden field that only bots fill in
  var email = String(p.email || '').trim().toLowerCase();
  // Basic check, and refuse anything a spreadsheet could treat as a formula.
  if (email.length > 254 || /^[=+\-@]/.test(email) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return reply_('invalid');

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
    if (sheet.getLastRow() === 0) sheet.appendRow(['Signed up', 'Email', 'Consent']);
    var last = sheet.getLastRow();
    var known = last > 1 ? sheet.getRange(2, 2, last - 1, 1).getValues().map(function (r) { return String(r[0]).toLowerCase(); }) : [];
    if (known.indexOf(email) === -1) sheet.appendRow([new Date(), email, CONSENT_TEXT]);
  } finally {
    lock.releaseLock();
  }
  return reply_('ok');
}

function reply_(text) {
  return ContentService.createTextOutput(text);
}
