// Live numbers from GitHub, refreshed once a day. Every request has a
// snapshot to fall back on, so the page never depends on the API.

const USER = 'karmanya007';
const DAY = 86_400;

export interface Activity {
  /** Contributions per week, oldest first. */
  counts: number[];
  /** The Sunday the first of them starts on, YYYY-MM-DD. */
  from: string;
}

const SNAPSHOT = {
  activity: {
    from: '2025-12-28',
    counts: [
      0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3, 4, 0, 0, 4, 0, 0, 0, 1, 0, 2, 0, 0, 0, 0, 1, 14, 23, 3, 6, 1, 1, 3, 6, 0, 0, 1,
      98, 92, 110, 24, 0, 20, 34, 13, 0, 3, 0, 0,
    ],
  } satisfies Activity,
  installs: 460,
  version: '1.4.0',
};

const headers = (): HeadersInit => (process.env.GH_TOKEN ? { Authorization: `Bearer ${process.env.GH_TOKEN}` } : {});

async function activity(): Promise<Activity> {
  if (!process.env.GH_TOKEN) return SNAPSHOT.activity;
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({
      query: `{user(login:"${USER}"){contributionsCollection{contributionCalendar{weeks{firstDay contributionDays{contributionCount}}}}}}`,
    }),
    next: { revalidate: DAY },
  });
  const weeks: { firstDay: string; contributionDays: { contributionCount: number }[] }[] =
    (await res.json()).data.user.contributionsCollection.contributionCalendar.weeks;
  if (weeks.length < 26) return SNAPSHOT.activity;
  return {
    from: weeks[0].firstDay,
    counts: weeks.map((w) => w.contributionDays.reduce((n, d) => n + d.contributionCount, 0)),
  };
}

async function releases() {
  const res = await fetch(`https://api.github.com/repos/${USER}/Diorama/releases?per_page=100`, {
    headers: headers(),
    next: { revalidate: DAY },
  });
  const list: { tag_name: string; prerelease: boolean; assets: { name: string; download_count: number }[] }[] = await res.json();
  const installs = list
    .flatMap((r) => r.assets)
    .filter((a) => /\.(exe|deb|AppImage)$/.test(a.name))
    .reduce((n, a) => n + a.download_count, 0);
  const version = list.find((r) => !r.prerelease)!.tag_name.replace(/^v/, '');
  return { installs: Math.max(installs, SNAPSHOT.installs), version };
}

export async function getStats() {
  const [a, r] = await Promise.all([
    activity().catch(() => SNAPSHOT.activity),
    releases().catch(() => ({ installs: SNAPSHOT.installs, version: SNAPSHOT.version })),
  ]);
  return { activity: a, ...r };
}
