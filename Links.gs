/**
 * Links.gs: saves a Spotify playlist link into the "Links" tab of the worship Google Sheet.
 *
 * SETUP (one time)
 * 1. Go to script.google.com and choose New project. (Make it a separate project, not part of your booking script.)
 * 2. Paste this whole file. Change PIN below to your own secret.
 * 3. Click Deploy > New deployment > type Web app.
 *    Execute as: Me.   Who has access: Anyone.
 * 4. Allow the permissions when asked, then copy the Web app URL.
 * 5. Paste that URL into LINKS_SCRIPT_URL in index.html and deploy the page.
 * Whenever you change this file, use Deploy > Manage deployments > Edit > New version.
 */
const SHEET_ID = '16w_Q_p5nbqkgKu75P6p5nUOl6HGxOmzf5JID2g9TwkU';
const LINKS_TAB = 'Links';
const PIN = 'CHANGE-THIS-PIN';
const SPOTIFY = /^https:\/\/(open\.spotify\.com|spotify\.link)\//;

function doGet(e) {
  const p = (e && e.parameter) || {};
  let result;
  try { result = handle_(p); } catch (err) { result = { ok: false, error: String(err.message || err) }; }
  const body = JSON.stringify(result);
  const cb = /^[\w.$]+$/.test(p.callback || '') ? p.callback : '';
  return ContentService.createTextOutput(cb ? cb + '(' + body + ')' : body)
    .setMimeType(cb ? ContentService.MimeType.JAVASCRIPT : ContentService.MimeType.JSON);
}

function handle_(p) {
  if (p.action !== 'setlink') throw new Error('Unknown action');
  const cache = CacheService.getScriptCache();
  const fails = Number(cache.get('fails') || 0);
  if (fails >= 10) throw new Error('Too many wrong PINs. Try again in 10 minutes.');
  if (String(p.pin || '') !== PIN) { cache.put('fails', String(fails + 1), 600); throw new Error('Wrong PIN'); }
  const url = String(p.url || '').trim();
  if (!SPOTIFY.test(url)) throw new Error('That is not a Spotify link');
  const date = String(p.date || '').trim(); // '' = the team playlist, otherwise yyyy-mm-dd for one Sunday
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Bad date');

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const ss = SpreadsheetApp.openById(SHEET_ID);
    const sh = ss.getSheetByName(LINKS_TAB) || ss.insertSheet(LINKS_TAB);
    if (sh.getLastRow() === 0) sh.getRange(1, 1, 1, 2).setValues([['Date', 'Spotify link']]);
    const tz = ss.getSpreadsheetTimeZone();
    const vals = sh.getRange(1, 1, Math.max(sh.getLastRow(), 1), 2).getValues();
    let row = 0;
    for (let i = 1; i < vals.length; i++) {
      const c = vals[i][0];
      const d = c instanceof Date ? Utilities.formatDate(c, tz, 'yyyy-MM-dd') : String(c).trim();
      if (d === date) { row = i + 1; break; }
    }
    if (!row) row = sh.getLastRow() + 1;
    sh.getRange(row, 1).setNumberFormat('@').setValue(date);
    sh.getRange(row, 2).setValue(url);
    return { ok: true, row: row, date: date || 'team' };
  } finally {
    lock.releaseLock();
  }
}
