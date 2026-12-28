import type { Metadata } from 'next';
import Link from 'next/link';
import { DELAYGRAM, DIORAMA, EARLIER, EMAIL, GITHUB, LINKEDIN, TOOLS } from '@/lib/content';
import { getStats } from '@/lib/github';

export const revalidate = 86400;
export const metadata: Metadata = { title: 'Short version', description: 'Karmanya Veer Sharma’s work on one plain, printable page.' };

export default async function Short() {
  const { installs, version } = await getStats();
  return (
    <main className="short">
      <p className="back"><Link href="/">Back to the scene</Link></p>
      <h1>Karmanya Veer Sharma</h1>
      <p>
        Developer, India. <a href={`mailto:${EMAIL}`}>{EMAIL}</a>, <a href={GITHUB}>github.com/karmanya007</a>,{' '}
        <a href={LINKEDIN}>LinkedIn</a>
      </p>

      <h2><a href={DIORAMA}>Diorama</a></h2>
      <p>Open-source live wallpaper engine for Windows, with a Linux preview. Sole author. Version {version}, on winget.</p>
      <ul>
        <li>About 51,000 lines of Rust on wgpu: renderer, video, particles, scripting, desktop integration and an editor.</li>
        <li>{installs.toLocaleString('en')} installer downloads from GitHub.</li>
        <li>Imports all 55 Wallpaper Engine scenes in my test set; 49 match the original at SSIM 0.90 or better, frame by frame.</li>
        <li>Shader pipeline compiles 98.2% of 336 third-party shader pairs, up from 89.0% with the first approach.</li>
        <li>Treats downloaded content as hostile: fuzzed parsers, sandboxed scripts, one process per web wallpaper.</li>
      </ul>

      <h2><a href={DELAYGRAM}>Huddle (Delaygram)</a></h2>
      <p>Social app with private rooms. Next.js, PostgreSQL and Prisma. Built with two collaborators; most of the commits are mine. <a href="https://delaygram-iota.vercel.app">Live</a>.</p>

      <h2>This site</h2>
      <p>A WebGL 2 scene written without a graphics library, with a live shader editor. <a href={`${GITHUB}/Portfolio`}>Source</a>.</p>

      <h2>Earlier</h2>
      <ul>
        {EARLIER.map((p) => (
          <li key={p.name}><a href={p.href}>{p.name}</a>: {p.what} {p.made}.</li>
        ))}
      </ul>

      <h2>Tools, by where I used them</h2>
      <dl>
        {TOOLS.map((t) => (
          <div key={t.where}><dt>{t.where}</dt><dd>{t.what}</dd></div>
        ))}
      </dl>
    </main>
  );
}
