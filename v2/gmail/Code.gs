// Runs in your own Google account. Once an hour it finds Land.com emails and sends only those to Ranch Tycoon.
// Before running setup: Project Settings > Script Properties > add APP_URL and EMAIL_KEY.

const QUERY = 'from:land.com {subject:"property saved" subject:"favorite property alert"}';

function setup() {
  ScriptApp.getProjectTriggers().forEach((t) => ScriptApp.deleteTrigger(t));
  PropertiesService.getScriptProperties().deleteProperty('LAST_RUN');
  sync(); // the first run brings in every past Land.com email
  ScriptApp.newTrigger('sync').timeBased().everyHours(1).create();
}

function sync() {
  const props = PropertiesService.getScriptProperties();
  const started = Date.now();
  const last = Number(props.getProperty('LAST_RUN') || 0);
  // Look back two extra days. The app ignores anything it has already seen.
  const q = QUERY + (last ? ' after:' + Math.floor(last / 1000 - 172800) : '');
  const ids = [];
  let pageToken;
  do {
    const page = Gmail.Users.Messages.list('me', { q: q, maxResults: 100, pageToken: pageToken });
    (page.messages || []).forEach((m) => ids.push(m.id));
    pageToken = page.nextPageToken;
  } while (pageToken);

  for (let i = 0; i === 0 || i < ids.length; i += 10) send_(props, ids.slice(i, i + 10).map(read_));
  props.setProperty('LAST_RUN', String(started)); // only reached if everything was saved
}

function read_(id) {
  const m = Gmail.Users.Messages.get('me', id, { format: 'full' });
  const header = (name) => (m.payload.headers.find((h) => h.name.toLowerCase() === name) || {}).value || '';
  return {
    id: id, from: header('from'), subject: header('subject'), authResults: header('authentication-results'),
    date: new Date(Number(m.internalDate)).toISOString(), html: html_(m.payload),
  };
}

function html_(part) {
  if (part.mimeType === 'text/html' && part.body && part.body.data) {
    const data = part.body.data;
    const bytes = typeof data === 'string' ? Utilities.base64DecodeWebSafe(data) : data;
    return Utilities.newBlob(bytes).getDataAsString('UTF-8');
  }
  for (const p of part.parts || []) { const found = html_(p); if (found) return found; }
  return '';
}

function send_(props, emails) {
  const res = UrlFetchApp.fetch(props.getProperty('APP_URL').replace(/\/$/, '') + '/api/ingest', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true, followRedirects: false,
    headers: { Authorization: 'Bearer ' + props.getProperty('EMAIL_KEY') },
    payload: JSON.stringify({ emails: emails }),
  });
  if (res.getResponseCode() !== 200) throw new Error('Ranch Tycoon answered ' + res.getResponseCode() + ': ' + res.getContentText().slice(0, 200));
  console.log(res.getContentText());
}
