const byId = (id) => document.getElementById(id);
const countFormat = new Intl.NumberFormat('ko-KR');
const dateFormat = new Intl.DateTimeFormat('ko-KR', {
  year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Asia/Seoul',
});
const timeFormat = new Intl.DateTimeFormat('ko-KR', {
  year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Seoul',
});
const metricSpecs = [
  ['posts', 'ico-post', '작성글', '공개 게시글'],
  ['likes', 'ico-heart', '받은 좋아요', '공개 글 좋아요 합계'],
  ['comments', 'ico-comment', '받은 댓글', '공개 글 댓글 합계'],
];
const pageSize = 10;
const accountKey = 'velog-insights.last-account';
const snapshotAccount = document.querySelector('meta[name="velog-snapshot-account"]')?.content;
let dashboard = null;
let currentPage = 1;
let busy = false;
let activeRequest;
let historyRequest;
let viewHistory;

function element(tag, className, content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content !== undefined) node.textContent = content;
  return node;
}

function icon(id) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  const use = document.createElementNS(svg.namespaceURI, 'use');
  use.setAttribute('href', '#' + id);
  svg.append(use);
  return svg;
}

function parseUsername(input) {
  const raw = input.trim();
  const profile = /^(?:https?:\/\/)?velog\.io\/@([\w-]+)(?:\/posts)?\/?(?:[?#].*)?$/i.exec(raw);
  const name = profile ? profile[1] : raw.replace(/^@/, '');
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(name)) {
    throw new Error('벨로그 ID 또는 velog.io/@아이디 형식의 주소를 입력하세요.');
  }
  return name;
}

function initialAccount() {
  try {
    return parseUsername(localStorage.getItem(accountKey) || 'bm1201');
  } catch {
    return 'bm1201';
  }
}

function dataUrl(kind, name) {
  if (snapshotAccount) return './data/' + kind + '.json';
  return '/api/' + kind + '?' + new URLSearchParams({ username: name });
}

function velogLink(raw, name) {
  try {
    const url = new URL(raw);
    const owner = url.pathname.split('/')[1]?.toLowerCase();
    if (url.origin === 'https://velog.io' && !url.username && !url.password &&
        owner === '@' + name.toLowerCase()) return url.href;
  } catch { /* A missing or invalid permalink is rendered as plain text. */ }
  return null;
}

function numeric(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

function formatDate(value, formatter) {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? formatter.format(date) : '—';
}

function clearHistory(message) {
  viewHistory = null;
  byId('trend-picker').hidden = true;
  byId('trend-data').hidden = true;
  byId('trend-status').hidden = false;
  byId('trend-status').textContent = message;
}

const kstDay = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
});

function dailyViewChanges(history, postId) {
  const { dates, totals, posts } = history;
  const published = new Map();
  if (dashboard?.username.toLowerCase() === history.username.toLowerCase()) {
    for (const post of dashboard.posts) {
      if (typeof post.publishedAt !== 'string' || !/(?:Z|[+-]\d{2}:\d{2})$/i.test(post.publishedAt)) continue;
      const timestamp = Date.parse(post.publishedAt);
      if (Number.isFinite(timestamp)) published.set(post.id, kstDay.format(timestamp));
    }
  }
  const selected = posts.find(post => post.id === postId);

  return dates.map((date, i) => {
    if (i === 0 || Date.parse(date) - Date.parse(dates[i - 1]) !== 86_400_000) return null;
    function changeFor(post) {
      const current = post.views[i];
      const previous = post.views[i - 1];
      if (!numeric(current)) return null;
      if (numeric(previous)) return current >= previous ? current - previous : null;
      // A dated new publication has a zero baseline only after a complete prior snapshot.
      return numeric(totals[i - 1]) && published.get(post.id) === date && post.views.findIndex(numeric) === i
        ? current : null;
    }
    if (selected) return changeFor(selected);
    if (!numeric(totals[i]) || !numeric(totals[i - 1])) return null;
    let change = 0;
    for (const post of posts) {
      if (post.views[i] === null && post.views[i - 1] === null) continue;
      const delta = changeFor(post);
      if (delta === null) return null;
      change += delta;
    }
    return change === totals[i] - totals[i - 1] ? change : null;
  });
}

function renderHistory() {
  const { dates } = viewHistory;
  const values = dailyViewChanges(viewHistory, byId('trend-series').value);
  const rows = document.createDocumentFragment();
  for (let i = dates.length - 1; i >= 0; i--) {
    rows.append(element('dt', '', dates[i]), element('dd', '',
      numeric(values[i]) ? countFormat.format(values[i]) + '회' : '비교 불가'));
  }
  byId('trend-values').replaceChildren(rows);

  const visible = values.slice(-14);
  const start = dates.length - visible.length;
  const measured = visible.filter(numeric);
  const tip = byId('trend-tip');
  tip.hidden = true;
  byId('trend-period').textContent = dates[start] + (visible.length > 1 ? ' – ' + dates.at(-1) : '');
  byId('trend-graph').hidden = !measured.length;
  byId('trend-no-comparison').hidden = measured.length > 0;
  if (!measured.length) return;

  const high = Math.max(1, ...measured);
  byId('trend-high').textContent = countFormat.format(high);
  const hits = document.createDocumentFragment();
  const path = [];
  const ticks = document.createDocumentFragment();
  visible.forEach((value, i) => {
    const date = dates[start + i];
    const known = numeric(value);
    const label = known ? countFormat.format(value) + '회' : '비교 불가';
    const x = (i + 0.5) * 100 / visible.length;
    const y = known ? 100 - value * 100 / high : 100;
    if (known) path.push((numeric(visible[i - 1]) ? 'L' : 'M') + x + ' ' + y);

    const hit = element('button', 'trend-hit');
    hit.type = 'button';
    hit.setAttribute('aria-label', date + ' · ' + label);
    const marker = element('span', known ? 'trend-point' : 'trend-gap', known ? '' : '—');
    marker.setAttribute('aria-hidden', 'true');
    marker.style.top = y + '%';
    hit.append(marker);

    function showTip() {
      byId('trend-tip-date').textContent = date;
      byId('trend-tip-value').textContent = label;
      tip.style.setProperty('--tip-x', x + '%');
      tip.style.top = y + '%';
      tip.classList.toggle('below', y < 45);
      tip.hidden = false;
    }
    hit.onpointerenter = hit.onfocus = hit.onclick = showTip;
    hit.onpointerleave = () => { if (!hit.matches(':focus-visible')) tip.hidden = true; };
    hit.onblur = () => { tip.hidden = true; };
    hit.onkeydown = event => { if (event.key === 'Escape') tip.hidden = true; };
    hits.append(hit);
    const showDate = visible.length <= 7 || i === 0 || i === Math.floor(visible.length / 2) || i === visible.length - 1;
    ticks.append(element('span', '', showDate ? date.slice(5).replace('-', '.') : ''));
  });
  byId('trend-line').setAttribute('d', path.join(' '));
  byId('trend-hits').replaceChildren(hits);
  byId('trend-dates').replaceChildren(ticks);
}

async function loadHistory(name) {
  const previousId = viewHistory?.username.toLowerCase() === name.toLowerCase() ? byId('trend-series').value : '';
  historyRequest?.abort();
  const controller = new AbortController();
  historyRequest = controller;
  clearHistory('조회 기록을 불러오고 있습니다.');
  byId('trend-owner').textContent = '@' + name + ' · 한국 시간 기준';
  try {
    const response = await fetch(dataUrl('history', name), {
      cache: 'no-store', signal: controller.signal,
    });
    if (!response.ok) throw new Error('history unavailable');
    const data = await response.json();
    if (controller.signal.aborted) return;
    const seriesValid = values => Array.isArray(values) && values.length === data.dates.length &&
      values.every(value => value === null || numeric(value));
    if (data.username.toLowerCase() !== name.toLowerCase() || !Array.isArray(data.dates) ||
        !seriesValid(data.totals) || !Array.isArray(data.posts) || !data.posts.every(post =>
          typeof post.id === 'string' && post.id && typeof post.title === 'string' && seriesValid(post.views))) {
      throw new Error('invalid history');
    }
    if (!data.dates.length) {
      clearHistory('아직 수집된 조회 기록이 없습니다.');
      return;
    }
    viewHistory = data;
    const selector = byId('trend-series');
    selector.replaceChildren(new Option('전체 글 합계', ''));
    for (const post of data.posts) selector.add(new Option(post.title || '제목 없음', post.id));
    if (previousId && data.posts.some(post => post.id === previousId)) selector.value = previousId;
    byId('trend-picker').hidden = false;
    byId('trend-status').hidden = true;
    byId('trend-data').hidden = false;
    renderHistory();
  } catch {
    if (!controller.signal.aborted) clearHistory('조회 기록을 불러오지 못했습니다.');
  }
}

function renderWeeklyPosts() {
  byId('weekly').hidden = !dashboard;
  if (!dashboard) return;
  const { posts, fetchedAt } = dashboard;
  const asOf = Date.parse(fetchedAt);
  const list = byId('weekly-counts');
  const context = byId('weekly-context');
  list.replaceChildren();
  if (!Number.isFinite(asOf)) {
    context.textContent = '수집 시각을 확인할 수 없어 집계 주를 정할 수 없습니다.';
    return;
  }

  const dayMs = 86_400_000;
  const weekMs = 7 * dayMs;
  const kstOffset = 9 * 60 * 60 * 1000;
  const monday = new Date(asOf + kstOffset);
  monday.setUTCHours(0, 0, 0, 0);
  monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay() + 6) % 7);
  const latestWeek = monday.getTime() - kstOffset;
  const counts = [0, 0, 0, 0];
  let missing = 0;
  for (const post of posts) {
    const published = Date.parse(post.publishedAt);
    if (!Number.isFinite(published)) {
      missing++;
      continue;
    }
    if (published > asOf) continue;
    const weeksAgo = -Math.floor((published - latestWeek) / weekMs);
    if (weeksAgo >= 0 && weeksAgo < counts.length) counts[weeksAgo]++;
  }
  context.textContent = timeFormat.format(asOf) + ' KST 수집 기준 · 월요일–일요일';
  if (!posts.length) context.textContent += ' · 공개 글 없음';
  if (missing) context.textContent += ' · 발행일 미확인 ' + countFormat.format(missing) + '편 제외';
  const range = new Intl.DateTimeFormat('ko-KR', { month: 'short', day: 'numeric', timeZone: 'Asia/Seoul' });
  counts.forEach((count, index) => {
    const start = latestWeek - index * weekMs;
    const item = element('div');
    item.append(element('dt', '', range.formatRange(start, start + 6 * dayMs)),
      element('dd', '', posts.length && missing === posts.length ? '집계 불가' : countFormat.format(count) + '편'));
    list.append(item);
  });
}

function renderMetrics() {
  const total = byId('headline-views');
  const note = byId('headline-note');
  let views = 0;
  let measured = 0;
  for (const post of dashboard?.posts || []) {
    if (numeric(post.views)) {
      measured++;
      views += post.views;
    }
  }
  const complete = dashboard && measured === dashboard.posts.length && Number.isSafeInteger(views);
  total.textContent = complete ? countFormat.format(views) : '—';
  byId('headline-unit').hidden = !complete;
  if (complete) {
    note.textContent = '공개 글 ' + countFormat.format(measured) + '개의 조회수 합계';
  } else if (dashboard) {
    note.textContent = '조회수 확인 가능 · ' + countFormat.format(measured) + ' / ' +
      countFormat.format(dashboard.posts.length) + '개 글';
  } else {
    note.textContent = busy ? '조회수를 불러오는 중입니다.' : '조회수를 확인할 수 없습니다.';
  }
  const cards = metricSpecs.map(([field, iconId, title, note]) => {
    const card = element('div', 'metric');
    const heading = element('div', 'metric-heading');
    const badge = element('span', 'metric-icon');
    badge.append(icon(iconId));
    heading.append(badge, element('span', '', title));
    let value = '—';
    let detail = busy ? '불러오는 중' : '자료 없음';
    if (dashboard) {
      const posts = dashboard.posts;
      if (field === 'posts' || posts.length === 0) {
        value = countFormat.format(posts.length);
        detail = note;
      } else {
        const available = posts.filter((post) => numeric(post[field]));
        if (available.length > 0) {
          value = countFormat.format(available.reduce((sum, post) => sum + post[field], 0));
          detail = available.length === posts.length ? note :
            '확인된 ' + countFormat.format(available.length) + ' / ' + countFormat.format(posts.length) + '개 글 합계';
        } else {
          detail = '제공된 값 없음';
        }
      }
    }
    card.append(heading, element('strong', 'metric-value', value), element('small', 'metric-note', detail));
    return card;
  });
  byId('metrics').replaceChildren(...cards);
  renderWeeklyPosts();
}

function postRow(post) {
  const row = element('tr');
  const article = element('td');
  const url = velogLink(post.url, dashboard.username);
  const title = element(url ? 'a' : 'span', 'post-title', post.title || '제목 없음');
  if (url) {
    title.href = url;
    title.target = '_blank';
    title.rel = 'noopener noreferrer';
  }
  article.append(title);
  if (post.tags?.length) {
    const group = element('div', 'tags');
    for (const tag of post.tags) group.append(element('span', 'tag', '#' + tag));
    article.append(group);
  }
  row.append(article, element('td', '', formatDate(post.publishedAt, dateFormat)));
  for (const [key, label] of [['views', '조회'], ['likes', '좋아요'], ['comments', '댓글']]) {
    const available = numeric(post[key]);
    const cell = element('td', '', available ? countFormat.format(post[key]) : '—');
    cell.dataset.label = label;
    if (!available) {
      cell.title = '제공된 값 없음';
      cell.setAttribute('aria-label', label + ' 자료 없음');
    }
    row.append(cell);
  }
  return row;
}

function renderList() {
  const hasData = Boolean(dashboard);
  byId('search').disabled = !hasData;
  byId('sort').disabled = !hasData;
  const total = dashboard?.posts.length || 0;
  const needle = byId('search').value.trim().toLocaleLowerCase();
  const posts = (dashboard?.posts || []).filter((post) =>
    [post.title, ...(post.tags || [])].some((part) => String(part).toLocaleLowerCase().includes(needle))
  );
  const key = byId('sort').value;
  const sortValue = (post) => key === 'publishedAt' ? (Date.parse(post.publishedAt) || 0) :
    (numeric(post[key]) ? post[key] : -1);
  posts.sort((a, b) => sortValue(b) - sortValue(a) || (Date.parse(b.publishedAt) || 0) - (Date.parse(a.publishedAt) || 0));
  const pages = Math.max(1, Math.ceil(posts.length / pageSize));
  currentPage = Math.min(currentPage, pages);
  const start = (currentPage - 1) * pageSize;
  const end = Math.min(start + pageSize, posts.length);
  byId('post-list').replaceChildren(...posts.slice(start, end).map(postRow));
  byId('post-count').hidden = !hasData;
  byId('post-count').textContent = countFormat.format(total);
  byId('list-footer').hidden = posts.length === 0;
  byId('range').textContent = '총 ' + countFormat.format(posts.length) + '개 중 ' + (start + 1) + '–' + end;
  byId('page').textContent = currentPage + ' / ' + pages;
  byId('previous').disabled = currentPage === 1;
  byId('next').disabled = currentPage === pages;
  byId('empty').hidden = posts.length > 0;
  const emptyMessage = busy ? '작성글을 불러오고 있습니다.' : '작성글을 불러오지 못했습니다.';
  byId('empty').textContent = hasData ? (total ? '검색 결과가 없습니다.' : '공개된 작성글이 없습니다.') : emptyMessage;
}

function validateDashboard(data, name) {
  if (typeof data?.username !== 'string' || data.username.toLowerCase() !== name.toLowerCase() ||
      !Array.isArray(data.posts) || !data.posts.every((p) => p && typeof p.title === 'string' &&
        (p.tags == null || (Array.isArray(p.tags) && p.tags.every((t) => typeof t === 'string'))))) {
    throw new Error('벨로그에서 받은 글 목록을 확인할 수 없습니다.');
  }
}

function syncLabel() {
  const time = formatDate(dashboard.fetchedAt, timeFormat);
  return (snapshotAccount || dashboard.snapshot ? '최근 저장본 · ' : '갱신 · ') + time + ' KST';
}

async function loadAccount(name) {
  if (activeRequest?.name === name) return;
  activeRequest?.controller.abort();
  const controller = new AbortController();
  activeRequest = { name, controller };
  loadHistory(name);
  busy = true;
  byId('refresh').disabled = true;
  byId('sync-time').textContent = '@' + name + ' 불러오는 중…';
  byId('alert').hidden = true;
  if (!dashboard) {
    renderMetrics();
    renderList();
  }
  try {
    const response = await fetch(dataUrl('dashboard', name), {
      cache: 'no-store', signal: controller.signal,
    });
    const data = await response.json();
    if (controller.signal.aborted) return;
    if (!response.ok) throw new Error(data.error || '통계를 불러오지 못했습니다.');
    validateDashboard(data, name);
    if (dashboard?.username !== data.username) {
      byId('search').value = '';
      byId('sort').value = 'publishedAt';
      currentPage = 1;
    }
    dashboard = data;
    if (viewHistory) renderHistory();
    const profile = byId('profile-link');
    profile.href = velogLink(data.profileUrl, name) || 'https://velog.io/@' + encodeURIComponent(name);
    profile.hidden = false;
    byId('profile-name').textContent = data.displayName && data.displayName !== data.username
      ? data.displayName + ' · @' + data.username : '@' + data.username;
    try {
      if (!snapshotAccount) localStorage.setItem(accountKey, data.username);
    } catch { /* The dashboard can still switch accounts when storage is unavailable. */ }
    byId('sync-time').textContent = syncLabel();
  } catch (error) {
    if (controller.signal.aborted) return;
    const reason = error instanceof TypeError || error instanceof SyntaxError
      ? '서버 연결을 확인한 뒤 새로고침하세요.' : error.message;
    byId('alert').textContent = '@' + name + ' 통계를 불러오지 못했습니다. ' + reason +
      (dashboard ? ' @' + dashboard.username + '의 마지막 성공 결과를 표시합니다.' : '');
    byId('alert').hidden = false;
    byId('sync-time').textContent = dashboard ? '마지막 성공 · ' + formatDate(dashboard.fetchedAt, timeFormat) + ' KST' : '연결 실패';
  } finally {
    if (!controller.signal.aborted) {
      activeRequest = null;
      busy = false;
      byId('refresh').disabled = !dashboard && !snapshotAccount;
      renderMetrics();
      renderList();
    }
  }
}

byId('account-form').addEventListener('submit', (event) => {
  event.preventDefault();
  let name;
  try {
    name = parseUsername(byId('account-input').value);
  } catch (error) {
    byId('input-error').textContent = error.message;
    byId('account-input').focus();
    return;
  }
  byId('input-error').textContent = '';
  loadAccount(name);
});
byId('account-input').addEventListener('input', () => {
  byId('input-error').textContent = '';
});
byId('refresh').addEventListener('click', () => {
  if (snapshotAccount || dashboard) loadAccount(snapshotAccount || dashboard.username);
});
byId('search').addEventListener('input', () => { currentPage = 1; renderList(); });
byId('trend-series').addEventListener('change', renderHistory);
byId('sort').addEventListener('change', () => { currentPage = 1; renderList(); });
byId('previous').addEventListener('click', () => { currentPage--; renderList(); });
byId('next').addEventListener('click', () => { currentPage++; renderList(); });
if (snapshotAccount) {
  byId('account-form').hidden = true;
  byId('snapshot-account').textContent = '게시된 계정 · @' + snapshotAccount;
  byId('snapshot-account').hidden = false;
  byId('refresh').querySelector('span').textContent = '저장본 다시 읽기';
}
const firstAccount = snapshotAccount || initialAccount();
byId('account-input').value = firstAccount;
loadAccount(firstAccount);
