const byId = id => document.getElementById(id);
const kind = new URLSearchParams(location.search).get('doc') === 'resume' ? 'resume' : 'portfolio';
const continuous = kind === 'resume';
const directory = './documents/' + kind + '/';
const picker = byId('page-picker');
const viewport = byId('viewport');
const sheet = byId('sheet');
const status = byId('status');
const scales = [1, 1.25, 1.5, 2, 2.5, 3, 4];
let currentPage = 1;
let zoom = 0;
let pages;

function setZoom(index) {
  // Keep the same part of the résumé in view as the entire document changes size.
  const position = continuous && sheet.offsetHeight
    ? Math.max(viewport.scrollTop, sheet.children[currentPage - 1].offsetTop) / sheet.offsetHeight
    : 0;
  zoom = Math.max(0, Math.min(scales.length - 1, index));
  sheet.style.setProperty('--scale', scales[zoom]);
  if (continuous) viewport.scrollTop = position * sheet.offsetHeight;
  byId('fit').textContent = zoom === 0 ? '맞춤' : Math.round(scales[zoom] * 100) + '%';
  byId('smaller').disabled = zoom === 0;
  byId('larger').disabled = zoom === scales.length - 1;
}

function pageLink({ href, label, box }) {
  const link = document.createElement('a');
  link.href = href;
  link.setAttribute('aria-label', label);
  if (link.origin !== location.origin && link.protocol === 'https:') {
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
  }
  const [left, top, width, height] = box;
  link.style.left = left + '%';
  link.style.top = top + '%';
  link.style.width = width + '%';
  link.style.height = height + '%';
  return link;
}

function selectPage(number) {
  currentPage = number;
  const page = pages[currentPage - 1];
  picker.value = String(currentPage);
  byId('previous').disabled = currentPage === 1;
  byId('next').disabled = currentPage === pages.length;
  document.title = page.title + ' | 박병민 ' + byId(kind).textContent;
}

function renderPage(page, index) {
  const part = document.createElement('div');
  const image = new Image();
  image.alt = continuous ? page.title : page.title + ' · ' + (index + 1) + '쪽';
  image.draggable = false;
  image.width = continuous ? 1750 : 2070;
  image.height = page.height ?? (continuous ? 2477 : 1166);
  image.onerror = () => {
    if (!image.isConnected) return;
    part.textContent = '문서를 불러오지 못했습니다. 새로고침해 주세요.';
  };
  image.src = directory + (index + 1) + '.webp';
  part.append(image, ...page.links.map(pageLink));
  return part;
}

function showPage() {
  const requested = Number(new URLSearchParams(location.hash.slice(1)).get('page'));
  selectPage(Number.isInteger(requested) && requested > 0 && requested <= pages.length ? requested : 1);
  if (!continuous) sheet.replaceChildren(renderPage(pages[currentPage - 1], currentPage - 1));
  viewport.scrollTo(0, continuous ? sheet.children[currentPage - 1].offsetTop : 0);
  window.scrollTo(0, 0);
}

function trackResumeSection() {
  const atEnd = viewport.scrollTop + viewport.clientHeight >= viewport.scrollHeight - 1;
  let number = pages.length;
  while (!atEnd && number > 1 && sheet.children[number - 1].offsetTop > viewport.scrollTop + 1) number--;
  if (number === currentPage) return;
  selectPage(number);
  // Scrolling should not add an entry to the Back button history for every section.
  history.replaceState(null, '', '#page=' + number);
}

function goTo(number) {
  if (number >= 1 && number <= pages.length) location.hash = 'page=' + number;
}

async function openDocument() {
  const response = await fetch(directory + 'pages.json');
  if (!response.ok) throw new Error('Missing page index');
  pages = await response.json();
  byId(kind).setAttribute('aria-current', 'page');
  sheet.className = kind;
  if (continuous) {
    byId('previous').setAttribute('aria-label', '이전 항목');
    byId('next').setAttribute('aria-label', '다음 항목');
    picker.setAttribute('aria-label', '이력서 목차');
    sheet.replaceChildren(...pages.map(renderPage));
    viewport.addEventListener('scroll', trackResumeSection);
  }
  pages.forEach(({ title }, index) => {
    const number = index + 1;
    picker.add(new Option(continuous ? title : number + ' / ' + pages.length + ' · ' + title, number));
  });
  byId('previous').onclick = () => goTo(currentPage - 1);
  byId('next').onclick = () => goTo(currentPage + 1);
  picker.onchange = () => goTo(Number(picker.value));
  byId('larger').onclick = () => setZoom(zoom + 1);
  byId('smaller').onclick = () => setZoom(zoom - 1);
  byId('fit').onclick = () => setZoom(0);
  window.addEventListener('hashchange', showPage);
  window.addEventListener('keydown', event => {
    if (event.target === picker || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.target === viewport && viewport.scrollWidth > viewport.clientWidth) return;
    if (event.key === 'ArrowLeft') goTo(currentPage - 1);
    if (event.key === 'ArrowRight') goTo(currentPage + 1);
  });
  setZoom(0);
  status.hidden = true;
  byId('reader').hidden = false;
  showPage();
}

openDocument().catch(() => {
  status.hidden = false;
  status.textContent = '문서를 열 수 없습니다. 페이지를 새로고침해 주세요.';
});
