'use strict';
const byId = id => document.getElementById(id);
let token = sessionStorage.getItem('monitorToken');
let urls = [];
let busy = false;
function message(text, error = false) {
  byId('message').textContent = text;
  byId('message').classList.toggle('error', error);
}
function showSession() {
  byId('auth').hidden = Boolean(token);
  byId('dashboard').hidden = !token;
  byId('logout').hidden = !token;
}
function logout() {
  token = null;
  sessionStorage.removeItem('monitorToken');
  urls = [];
  for (const id of ['urls', 'selected', 'stats', 'alerts', 'count']) byId(id).replaceChildren();
  showSession();
}
async function request(path, method = 'GET', body, authenticated = true) {
  const headers = { Accept: 'application/json' };
  if (authenticated) headers.Authorization = 'Bearer ' + token;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  let response;
  try {
    response = await fetch(window.API_BASE_URL.replace(/\/$/, '') + path, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body)
    });
  } catch {
    throw new Error('Network error: check the server address and connection.');
  }
  if (authenticated && response.status === 401) {
    logout();
    throw new Error('Session expired. Please log in again.');
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const errors = { url_limit_reached: 'Maximum 20 URLs per user.', conflict: 'Username already exists.', not_found: 'URL not found.' };
    throw new Error(errors[data?.code] || data?.message || 'HTTP error ' + response.status);
  }
  if (data === null) throw new Error('Invalid server response.');
  return data;
}
// Serialize user actions so responses cannot overwrite a newer selection.
async function run(action) {
  if (busy) return;
  busy = true;
  document.querySelectorAll('button, select').forEach(e => e.disabled = true);
  message('Loading...');
  try { message(await action() || 'Request completed.'); }
  catch (error) { message(error.message, true); }
  finally {
    busy = false;
    document.querySelectorAll('button, select').forEach(e => e.disabled = false);
  }
}
function bindForm(id, action) {
  byId(id).addEventListener('submit', event => {
    event.preventDefault();
    run(() => action(event.currentTarget || byId(id)));
  });
}
function credentials(form) {
  const data = Object.fromEntries(new FormData(form));
  if (!/^[a-zA-Z0-9_]{3,32}$/.test(data.username) || data.password.length < 8 || data.password.length > 64)
    throw new Error('Invalid username or password length.');
  return data;
}
function settings(form) {
  const data = new FormData(form);
  const interval_seconds = Number(data.get('interval_seconds'));
  const failure_threshold = Number(data.get('failure_threshold'));
  if (!Number.isInteger(interval_seconds) || interval_seconds < 30 || interval_seconds > 300 ||
      !Number.isInteger(failure_threshold) || failure_threshold < 0 || failure_threshold > 100)
    throw new Error('Invalid monitoring settings.');
  return { interval_seconds, failure_threshold };
}
function element(tag, text, className) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}
function renderURLs() {
  const previous = byId('selected').value;
  byId('urls').replaceChildren();
  byId('selected').replaceChildren();
  byId('count').textContent = urls.length + ' / 20 URLs';
  if (!urls.length) byId('urls').textContent = 'No registered URLs.';
  for (const item of urls) {
    const card = element('article', '', 'url-card');
    card.append(element('h4', item.url), element('span', item.status, 'status ' + item.status));
    card.append(element('p', 'Interval: ' + item.interval_seconds + ' s | Threshold: ' + item.failure_threshold));
    card.append(element('p', 'Last check: ' + (item.last_checked_at ?? 'Not checked yet') +
      ' | HTTP status: ' + (item.last_status_code ?? '—') + ' | Consecutive failures: ' + item.consecutive_failures));
    const form = document.createElement('form');
    for (const [name, title, min, max] of [
      ['interval_seconds', 'Interval (seconds)', 30, 300],
      ['failure_threshold', 'Failure threshold', 0, 100]
    ]) {
      const label = element('label', title);
      const input = document.createElement('input');
      Object.assign(input, { name, type: 'number', min, max, step: 1, required: true, value: item[name] });
      label.append(input);
      form.append(label);
    }
    form.append(element('button', 'Save settings'));
    form.addEventListener('submit', event => {
      event.preventDefault();
      run(async () => {
        const updated = await request('/urls/' + item.id, 'PATCH', settings(form));
        urls = urls.map(u => u.id === item.id ? updated : u);
        renderURLs();
        return 'Settings saved: ' + updated.url + ' | ' + updated.interval_seconds + ' s | threshold ' + updated.failure_threshold;
      });
    });
    card.append(form);
    byId('urls').append(card);
    const option = element('option', item.url + ' (#' + item.id + ')');
    option.value = item.id;
    byId('selected').append(option);
  }
  if (urls.some(u => String(u.id) === previous)) byId('selected').value = previous;
}
async function loadURLs() {
  urls = await request('/urls');
  renderURLs();
  byId('stats').replaceChildren();
  await loadAlerts();
}
function selectedPath() {
  const id = byId('selected').value;
  if (!id) throw new Error('Select a registered URL first.');
  return '/urls/' + encodeURIComponent(id);
}
async function loadAlerts() {
  const target = byId('alerts');
  target.replaceChildren();
  if (!byId('selected').value) { target.textContent = 'No URL selected.'; return; }
  const alerts = await request(selectedPath() + '/alerts');
  if (!alerts.length) target.textContent = 'No alerts for this URL.';
  for (const alert of alerts) {
    target.append(element('p', alert.created_at + ' | Failures: ' + alert.failure_count + ' | Threshold: ' + alert.failure_threshold));
  }
}
bindForm('register', async form => {
  const user = await request('/users', 'POST', credentials(form), false);
  form.reset();
  return 'Registered successfully: ' + user.username + '. You can now log in.';
});
bindForm('login', async form => {
  const data = await request('/login', 'POST', credentials(form), false);
  token = data.access_token;
  sessionStorage.setItem('monitorToken', token);
  form.reset();
  showSession();
  await loadURLs();
  return 'Logged in successfully.';
});
bindForm('add', async form => {
  if (urls.length >= 20) throw new Error('Maximum 20 URLs per user.');
  const url = form.elements.url.value.trim();
  if (!/^https?:\/\//.test(url) || url.length > 2048) throw new Error('Use an HTTP or HTTPS URL.');
  try { new URL(url); } catch { throw new Error('Invalid URL.'); }
  const created = await request('/urls', 'POST', { url, ...settings(form) });
  urls = [...urls.filter(u => u.id !== created.id), created];
  renderURLs();
  form.reset();
  return 'Registered: ' + created.url + ' | Status: ' + created.status;
});
bindForm('statistics', async () => {
  const date = byId('date').value;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Select a valid UTC date.');
  const target = byId('stats');
  target.replaceChildren();
  const stats = await request(selectedPath() + '/statistics?date=' + encodeURIComponent(date));
  target.append(element('p', 'UTC date: ' + stats.date + ' | Total checks: ' + stats.total_checks));
  if (!stats.total_checks) target.append(element('p', 'No checks recorded for this day.'));
  for (const [name, count, css] of [['Successful', stats.successful_checks, 'success'], ['Failed', stats.failed_checks, 'failure']]) {
    target.append(element('p', name + ': ' + count));
    const bar = element('div', '', 'bar');
    const fill = element('span', '', css);
    fill.style.width = (stats.total_checks ? Math.min(100, 100 * count / stats.total_checks) : 0) + '%';
    bar.append(fill);
    target.append(bar);
  }
});
byId('logout').addEventListener('click', () => { logout(); message('Logged out.'); });
byId('refresh').addEventListener('click', () => run(loadURLs));
byId('alertsRefresh').addEventListener('click', () => run(loadAlerts));
byId('selected').addEventListener('change', () => {
  byId('stats').replaceChildren();
  run(loadAlerts);
});
byId('date').value = new Date().toISOString().slice(0, 10);
showSession();
if (token) run(loadURLs);
