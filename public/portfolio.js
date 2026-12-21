const list = document.getElementById('project-list');
const status = document.getElementById('project-status');
const resources = document.getElementById('resources');

function node(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text) el.textContent = text;
  return el;
}

function materialUrl(file) {
  if (typeof file !== 'string' || !file.startsWith('materials/')) return null;
  const name = file.slice('materials/'.length);
  if (!name || name.startsWith('.') || !/\.pdf$/i.test(name) ||
      /[/\\%?#:\u0000-\u001f\u007f]/u.test(name)) return null;
  return './materials/' + encodeURIComponent(name);
}

function projectUrl(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  try {
    const url = new URL(raw, document.baseURI);
    if (url.username || url.password) return null;
    if (url.protocol === 'https:' || url.protocol === 'http:' && url.origin === location.origin) return url;
  } catch { /* An invalid link is omitted from the project card. */ }
  return null;
}

function pdfResource(title, href) {
  const item = node('li');
  const link = node('a');
  link.href = href;
  const icon = node('span', 'resource-icon', 'PDF');
  icon.setAttribute('aria-hidden', 'true');
  const arrow = node('span', 'arrow', '→');
  arrow.setAttribute('aria-hidden', 'true');
  link.append(icon, node('span', 'resource-label', title), arrow);
  link.setAttribute('aria-label', title + ' PDF 열기');
  item.append(link);
  return item;
}

function projectCard(project) {
  const card = node('article', 'project-card');
  const url = projectUrl(project.url);
  const dashboard = url?.href === new URL('./velog/', document.baseURI).href;
  if (dashboard) {
    card.classList.add('featured');
    card.append(document.getElementById('velog-art').content.cloneNode(true));
  } else if (['aws', 'traffic'].includes(project.image)) {
    const preview = node('div', 'project-preview ' + project.image);
    const image = node('img');
    image.src = './projects/' + project.image + '.webp';
    image.alt = project.alt || '';
    image.loading = 'lazy';
    preview.append(image);
    card.append(preview);
  }
  const copy = node('div', 'project-copy');
  copy.append(node('h3', '', project.title));
  if (typeof project.description === 'string' && project.description) copy.append(node('p', '', project.description));
  if (Array.isArray(project.tags) && project.tags.length) {
    const tags = node('ul', 'tags');
    tags.setAttribute('aria-label', '사용 기술');
    for (const tag of project.tags) {
      if (typeof tag === 'string' && tag.trim()) tags.append(node('li', '', tag));
    }
    if (tags.childElementCount) copy.append(tags);
  }
  if (url) {
    const link = node('a', 'project-action', dashboard ? '대시보드 열기' : '프로젝트 보기');
    link.href = url.href;
    link.setAttribute('aria-label', project.title + ' 열기');
    const arrow = node('span', '', '→');
    arrow.setAttribute('aria-hidden', 'true');
    link.append(arrow);
    copy.append(link);
  }
  card.append(copy);
  return card;
}

async function loadPortfolio() {
  try {
    const response = await fetch('./portfolio.json');
    if (!response.ok) throw new Error('manifest unavailable');
    const { resume, projects } = await response.json();
    if (!Array.isArray(projects)) throw new Error('invalid project list');
    const files = document.createDocumentFragment();
    const resumeFile = materialUrl(resume?.file);
    if (resumeFile && typeof resume.title === 'string' && resume.title.trim()) {
      files.append(pdfResource(resume.title, resumeFile));
    }
    for (const project of projects) {
      if (typeof project?.title !== 'string' || !project.title.trim()) continue;
      list.append(projectCard(project));
      const file = materialUrl(project.file);
      if (file) files.append(pdfResource(project.title + ' 프로젝트 자료', file));
    }
    resources.prepend(files);
    status.hidden = list.childElementCount > 0;
    if (!status.hidden) status.textContent = '공개된 프로젝트가 없습니다.';
  } catch {
    status.textContent = '프로젝트 목록을 불러오지 못했습니다. 페이지를 새로고침해 주세요.';
  }
}

loadPortfolio().then(() => {
  // The project cards can shift the sections below them after the browser follows a fragment.
  document.querySelector('#activities:target, #resume:target')?.scrollIntoView({ behavior: 'instant' });
});
