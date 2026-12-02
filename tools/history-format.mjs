export function measurePosts(posts) {
  return posts.map(({ id, title, views }) => ({
    id, title, views: Number.isSafeInteger(views) && views >= 0 ? views : null,
  }));
}

// Rows must be ordered by their KST date, first measurement per day.
export function formatHistory(username, rows) {
  const dates = [];
  const totals = [];
  const posts = new Map();
  if (rows.length) {
    const first = Date.parse(rows[0].date + 'T00:00:00Z');
    const last = Date.parse(rows.at(-1).date + 'T00:00:00Z');
    const dayMs = 86_400_000;
    for (let day = first; day <= last; day += dayMs) {
      dates.push(new Date(day).toISOString().slice(0, 10));
      totals.push(null);
    }
    for (const row of rows) {
      const index = (Date.parse(row.date + 'T00:00:00Z') - first) / dayMs;
      let sum = 0;
      for (const { id, title, views } of row.posts) {
        if (!posts.has(id)) posts.set(id, { id, title, views: Array(dates.length).fill(null) });
        const post = posts.get(id);
        post.title = title;
        post.views[index] = views;
        sum = views === null || sum === null ? null : sum + views;
      }
      totals[index] = Number.isSafeInteger(sum) ? sum : null;
    }
  }
  return { username, dates, totals, posts: Array.from(posts.values()) };
}
