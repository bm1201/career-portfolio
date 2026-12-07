import { randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, open, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { loadDashboard } from '../velog.mjs';
import { formatHistory, measurePosts } from './history-format.mjs';
import { portfolioAssets, publicDirectory, readMaterial, readPortfolio, readPublicAsset } from './portfolio-assets.mjs';

const kstDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
});

async function readState(stateDir, username) {
  let state;
  try {
    state = JSON.parse(await readFile(path.join(stateDir, 'state.json'), 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
  if (state.dashboard?.username?.toLowerCase() !== username.toLowerCase()) {
    throw new Error('저장된 계정이 요청한 벨로그 ID와 다릅니다. 계정별로 상태 폴더를 분리하세요.');
  }
  if (!Array.isArray(state.snapshots) || !state.snapshots.length) throw new Error('일별 기록 형식이 잘못되었습니다.');
  return state;
}

async function record(stateDir, username, dashboard) {
  if (dashboard.username?.toLowerCase() !== username.toLowerCase() || !Array.isArray(dashboard.posts)) {
    throw new Error('수집 결과에서 요청한 계정의 공개 글 목록을 확인할 수 없습니다.');
  }
  const fetchedAt = Date.parse(dashboard.fetchedAt);
  const date = kstDate.format(fetchedAt);
  await mkdir(stateDir, { recursive: true });
  // Workflow runs are serialized. An exclusive writer also guards local overlapping runs.
  const lock = path.join(stateDir, '.collect.lock');
  const handle = await open(lock, 'wx');
  const tmp = path.join(stateDir, '.state-' + randomUUID() + '.tmp');
  try {
    const state = await readState(stateDir, username) ?? { dashboard, snapshots: [] };
    if (!state.snapshots.some(row => row.date === date)) {
      state.snapshots.push({ date, posts: measurePosts(dashboard.posts) });
      state.snapshots.sort((a, b) => a.date.localeCompare(b.date));
    }
    if (fetchedAt >= Date.parse(state.dashboard.fetchedAt)) state.dashboard = dashboard;
    await writeFile(tmp, JSON.stringify(state) + '\n', { flag: 'wx' });
    await rename(tmp, path.join(stateDir, 'state.json'));
    return state;
  } finally {
    await rm(tmp, { force: true });
    await handle.close();
    await rm(lock);
  }
}

async function render(state, outDir, publicDir) {
  const parent = path.dirname(outDir);
  await mkdir(parent, { recursive: true });
  const staging = await mkdtemp(path.join(parent, '.velog-pages-'));
  try {
    const { dashboard, snapshots } = state;
    const history = formatHistory(dashboard.username, snapshots);
    const { manifest, files } = await readPortfolio(publicDir);
    for (const [source, output] of portfolioAssets) {
      const destination = path.join(staging, output);
      await mkdir(path.dirname(destination), { recursive: true });
      await writeFile(destination, await readPublicAsset(publicDir, source));
    }
    await writeFile(path.join(staging, 'portfolio.json'), JSON.stringify(manifest) + '\n');
    if (files.size) await mkdir(path.join(staging, 'materials'));
    for (const file of files) {
      await writeFile(path.join(staging, file), await readMaterial(publicDir, file));
    }
    const velogDir = path.join(staging, 'velog');
    await mkdir(path.join(velogDir, 'data'), { recursive: true });
    const html = (await readPublicAsset(publicDir, 'index.html')).toString('utf8');
    await writeFile(path.join(velogDir, 'index.html'), html.replace('<head>',
      '<head>\n  <meta name="velog-snapshot-account" content="' + dashboard.username + '">'));
    for (const file of ['app.js', 'styles.css']) {
      await writeFile(path.join(velogDir, file), await readPublicAsset(publicDir, file));
    }
    await writeFile(path.join(staging, '.nojekyll'), '');
    await writeFile(path.join(velogDir, 'data/dashboard.json'), JSON.stringify(dashboard) + '\n');
    await writeFile(path.join(velogDir, 'data/history.json'), JSON.stringify(history) + '\n');
    // Refuse to mix a deployment with pre-existing files in a nonempty directory.
    await rename(staging, outDir);
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
}

export async function buildPages({
  stateDir, outDir, username = 'bm1201', offline = false, fetchDashboard = loadDashboard, publicDir = publicDirectory,
}) {
  if (!stateDir || !outDir) throw new Error('--state-dir 및 --out-dir 경로를 지정하세요.');
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(username)) throw new Error('벨로그 ID 형식이 올바르지 않습니다.');
  stateDir = path.resolve(stateDir);
  outDir = path.resolve(outDir);
  if (stateDir === outDir || stateDir.startsWith(outDir + path.sep) || outDir.startsWith(stateDir + path.sep)) {
    throw new Error('상태 폴더와 출력 폴더는 서로 분리하세요.');
  }
  const state = offline
    ? await readState(stateDir, username)
    : await record(stateDir, username, await fetchDashboard(username));
  if (!state) throw new Error('오프라인 빌드에 필요한 수집 기록이 없습니다.');
  await render(state, outDir, publicDir);
  return { username: state.dashboard.username, dates: state.snapshots.length, posts: state.dashboard.posts.length };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const { values } = parseArgs({ options: {
      'state-dir': { type: 'string' }, 'out-dir': { type: 'string' },
      username: { type: 'string', default: process.env.VELOG_USERNAME || 'bm1201' },
      offline: { type: 'boolean' },
    } });
    const { username, dates, posts } = await buildPages({
      stateDir: values['state-dir'], outDir: values['out-dir'], username: values.username, offline: values.offline,
    });
    console.log(`@${username} 공개 글 ${posts}개와 ${dates}일의 기록을 빌드했습니다.`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
