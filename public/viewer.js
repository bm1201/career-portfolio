const byId = id => document.getElementById(id);
const kind = new URLSearchParams(location.search).get('doc') === 'resume' ? 'resume' : 'portfolio';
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
  zoom = Math.max(0, Math.min(scales.length - 1, index));
  sheet.style.setProperty('--scale', scales[zoom]);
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

function showPage() {
  const requested = Number(new URLSearchParams(location.hash.slice(1)).get('page'));
  currentPage = Number.isInteger(requested) && requested > 0 && requested <= pages.length ? requested : 1;
  const page = pages[currentPage - 1];
  picker.value = String(currentPage);
  byId('previous').disabled = currentPage === 1;
  byId('next').disabled = currentPage === pages.length;
  byId('chapter').textContent = page.title;
  byId('summary').textContent = page.summary;
  document.title = page.title + ' | 박병민 ' + byId(kind).textContent;
  const image = new Image();
  image.alt = page.title + ' · ' + currentPage + '쪽';
  image.draggable = false;
  image.width = kind === 'resume' ? 1750 : 2070;
  image.height = kind === 'resume' ? 2477 : 1166;
  status.hidden = true;
  image.onerror = () => {
    if (!image.isConnected) return;
    status.textContent = '페이지를 불러오지 못했습니다. 새로고침해 주세요.';
    status.hidden = false;
    sheet.replaceChildren();
  };
  image.src = directory + currentPage + '.webp';
  sheet.replaceChildren(image, ...page.links.map(pageLink));
  viewport.scrollTo(0, 0);
  window.scrollTo(0, 0);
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
  pages.forEach(({ title }, index) => {
    const number = index + 1;
    picker.add(new Option(number + ' / ' + pages.length + ' · ' + title, number));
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
  showPage();
  byId('reader').hidden = false;
}

openDocument().catch(() => {
  status.hidden = false;
  status.textContent = '문서를 열 수 없습니다. 페이지를 새로고침해 주세요.';
});
