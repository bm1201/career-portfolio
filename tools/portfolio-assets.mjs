import { constants } from 'node:fs';
import { lstat, open, realpath } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const publicDirectory = fileURLToPath(new URL('../public/', import.meta.url));

export const portfolioAssets = [
  ['home.html', 'index.html', 'text/html; charset=utf-8'],
  ['activities.html', 'activities/index.html', 'text/html; charset=utf-8'],
  ['favicon.svg', 'favicon.svg', 'image/svg+xml'],
  ['favicon.png', 'favicon.png', 'image/png'],
  ['portfolio.css', 'portfolio.css', 'text/css; charset=utf-8'],
  ['portfolio.js', 'portfolio.js', 'text/javascript; charset=utf-8'],
  ['portfolio-cover.webp', 'portfolio-cover.webp', 'image/webp'],
  ['trylog-screen.webp', 'trylog-screen.webp', 'image/webp'],
  ['viewer.html', 'viewer.html', 'text/html; charset=utf-8'],
  ['viewer.css', 'viewer.css', 'text/css; charset=utf-8'],
  ['viewer.js', 'viewer.js', 'text/javascript; charset=utf-8'],
  ['projects/traffic.webp', 'projects/traffic.webp', 'image/webp'],
  ['projects/aws.webp', 'projects/aws.webp', 'image/webp'],
];

for (const [document, pageCount] of [['resume', 5], ['portfolio', 16]]) {
  const directory = `documents/${document}`;
  const metadata = `${directory}/pages.json`;
  portfolioAssets.push([metadata, metadata, 'application/json; charset=utf-8']);
  for (let page = 1; page <= pageCount; page++) {
    const image = `${directory}/${page}.webp`;
    portfolioAssets.push([image, image, 'image/webp']);
  }
}

function isMaterial(name) {
  if (typeof name !== 'string' || !name.startsWith('materials/')) return false;
  const basename = name.slice('materials/'.length);
  return !basename.startsWith('.') && !/[\\/:%?#\u0000-\u001f\u007f]/u.test(basename)
    && /\.pdf$/i.test(basename);
}

// Read an exact published asset. Resolved-path equality excludes linked ancestors
// such as materials/ -> ../private, and O_NOFOLLOW guards the final open.
export async function readPublicAsset(publicDir, name) {
  if (!(await lstat(path.resolve(publicDir))).isDirectory()) throw new Error('공개 폴더는 실제 디렉터리여야 합니다.');
  const root = await realpath(publicDir);
  const filename = path.join(root, name);
  const relative = path.relative(root, filename);
  if (!relative || relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative)
      || await realpath(filename) !== filename) {
    throw new Error('공개 자료 경로에는 심볼릭 링크나 상위 경로를 사용할 수 없습니다.');
  }
  const file = await open(filename, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    if (!(await file.stat()).isFile()) throw new Error('공개 자료는 일반 파일이어야 합니다.');
    return await file.readFile();
  } finally {
    await file.close();
  }
}

export async function readPortfolio(publicDir = publicDirectory) {
  const manifest = JSON.parse(await readPublicAsset(publicDir, 'portfolio.json'));
  if (!Array.isArray(manifest.projects)) throw new Error('portfolio.json에 projects 배열이 필요합니다.');
  const files = new Set();
  function include(filename) {
    if (!isMaterial(filename)) throw new Error('공개 PDF 경로는 materials/파일명.pdf 형식이어야 합니다.');
    files.add(filename);
  }
  if (manifest.resume != null) include(manifest.resume.file);
  for (const project of manifest.projects) {
    if (project.file != null) include(project.file);
  }
  const activities = manifest.activities ?? [];
  if (!Array.isArray(activities)) throw new Error('portfolio.json의 activities는 배열이어야 합니다.');
  for (const activity of activities) include(activity?.file);
  return { manifest, files };
}

export async function readMaterial(publicDir, filename) {
  if (!isMaterial(filename)) throw new Error('공개 PDF 파일명이 올바르지 않습니다.');
  return readPublicAsset(publicDir, filename);
}
