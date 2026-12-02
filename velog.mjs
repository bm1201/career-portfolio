const ENDPOINT = 'https://v3.velog.io/graphql';
const PAGE_SIZE = 50;
const OPTIONAL_COUNTS = new Set(['likes', 'comments_count', 'views']);

const PROFILE_QUERY = `query Profile($username: String!) {
  user(input: {username: $username}) { username profile { display_name } }
}`;

const POSTS_QUERY = `query PublicPosts($username: String!, $cursor: ID, $limit: Int!) {
  posts(input: {username: $username, cursor: $cursor, limit: $limit}) {
    id title url_slug released_at tags likes comments_count views
  }
}`;

function upstreamError(message, status = 502) {
  return Object.assign(new Error(message), { status });
}

async function request(query, variables) {
  let payload;
  try {
    const response = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query, variables }),
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) {
      throw upstreamError('벨로그가 요청을 처리하지 못했습니다.', response.status === 429 ? 429 : 502);
    }
    payload = await response.json();
  } catch (error) {
    if (error.status) throw error;
    const timedOut = error.name === 'TimeoutError' || error.name === 'AbortError';
    throw upstreamError('벨로그와 통신할 수 없습니다.', timedOut ? 504 : 502);
  }
  if (!payload?.data && !payload?.errors?.length) {
    throw upstreamError('벨로그 응답 형식을 확인할 수 없습니다.');
  }
  return payload;
}

function count(value) {
  return Number.isSafeInteger(value) && value >= 0 ? value : null;
}

async function getPosts(username, profileUrl) {
  const posts = new Map();
  const cursors = new Set();
  let cursor = null;
  while (true) {
    const { data, errors } = await request(POSTS_QUERY, { username, cursor, limit: PAGE_SIZE });
    const hasListError = errors?.some(({ path }) =>
      path?.length !== 3 || path[0] !== 'posts' || !OPTIONAL_COUNTS.has(path[2])
    );
    if (hasListError || !Array.isArray(data?.posts)) {
      throw upstreamError('공개 글 목록을 끝까지 불러오지 못했습니다.');
    }
    for (const row of data.posts) {
      if (!row?.id || !row.url_slug) throw upstreamError('글 식별자가 누락되었습니다.');
      posts.set(row.id, {
        id: row.id,
        title: row.title ?? '제목 없음',
        url: `${profileUrl}/${encodeURIComponent(row.url_slug)}`,
        publishedAt: row.released_at,
        tags: Array.isArray(row.tags) ? row.tags.filter(tag => typeof tag === 'string') : [],
        likes: count(row.likes),
        comments: count(row.comments_count),
        views: count(row.views),
      });
    }
    if (data.posts.length < PAGE_SIZE) break;
    cursor = data.posts.at(-1).id;
    if (cursors.has(cursor)) throw upstreamError('글 목록의 다음 페이지를 확인할 수 없습니다.');
    cursors.add(cursor);
  }
  return Array.from(posts.values());
}

export async function loadDashboard(username) {
  const { data, errors } = await request(PROFILE_QUERY, { username });
  if (errors?.length) {
    const notFound = errors.every(error => error.extensions?.code === 'NOT_FOUND');
    throw upstreamError('벨로그 계정을 확인할 수 없습니다.', notFound ? 404 : 502);
  }
  if (data?.user === null) throw upstreamError('벨로그 계정을 찾을 수 없습니다.', 404);
  if (!data?.user?.username) throw upstreamError('벨로그 프로필을 읽을 수 없습니다.');
  const profileUrl = `https://velog.io/@${encodeURIComponent(data.user.username)}`;
  const posts = await getPosts(data.user.username, profileUrl);
  return {
    username: data.user.username,
    displayName: data.user.profile?.display_name || data.user.username,
    profileUrl,
    fetchedAt: new Date().toISOString(),
    posts,
  };
}
