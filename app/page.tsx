import Link from 'next/link';
import CopyEmail from '@/components/CopyEmail';
import Edge from '@/components/Edge';
import { HalfMountains, Idle, Matches } from '@/components/Figures';
import Header from '@/components/Header';
import Rooms from '@/components/Rooms';
import Scene from '@/components/Scene';
import ShaderLab from '@/components/ShaderLab';
import Sheets from '@/components/Sheets';
import TicTacToe from '@/components/TicTacToe';
import { DELAYGRAM, DIORAMA, EARLIER, EMAIL, GITHUB, INTRO, LINKEDIN, SITE, TOOLS } from '@/lib/content';
import { getStats } from '@/lib/github';

export const revalidate = 86400;

const person = {
  '@context': 'https://schema.org',
  '@type': 'Person',
  name: 'Karmanya Veer Sharma',
  url: SITE,
  jobTitle: 'Developer',
  sameAs: [GITHUB, LINKEDIN],
};

export default async function Home() {
  const { activity, installs, version } = await getStats();

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(person) }} />
      <a className="skip" href="#diorama">Skip to the work</a>
      <Scene activity={activity} />
      <Header />
      <main>
        <section className="hero" data-window="name">
          <h1>Karmanya</h1>
          <div className="intro">
            <p>{INTRO}</p>
            <p className="actions">
              <a className="btn main" href="#diorama">Take it apart</a>
              <a className="btn" href={GITHUB}>GitHub</a>
              <Link className="btn" href="/short">Short version</Link>
            </p>
          </div>
        </section>

        <section id="diorama" className="story" data-window="name" aria-label="Diorama">
          <div className="step">
            <div className="card">
              <h2>Nine sheets of paper</h2>
              <p>
                That is all the scene is: nine flat sheets, drawn from the back to the front every frame. No 3D library,
                no image files. Scroll or drag to turn it. Switch a sheet off to see what it was doing.
              </p>
              <Sheets />
            </div>
          </div>
          <div className="step">
            <div className="card">
              <h2>Diorama</h2>
              <p>
                My main project does this behind your desktop icons. It plays the scenes, videos and web pages people
                already own for Wallpaper Engine, and has an editor for making new ones. Windows is stable; Linux is a
                preview.
              </p>
              <dl className="facts">
                <div><dt>lines of Rust</dt><dd>51,000</dd></div>
                <div><dt>installers downloaded</dt><dd>{installs.toLocaleString('en')}</dd></div>
                <div><dt>latest release</dt><dd>{version}</dd></div>
              </dl>
              <video src="/paper-valley.mp4" autoPlay muted loop playsInline preload="none" aria-label="Paper Valley, an example wallpaper: hills at night with fireflies" />
              <p className="actions">
                <a className="btn main" href={DIORAMA}>Source</a>
                <a className="btn" href={`${DIORAMA}/releases/latest`}>Download</a>
              </p>
              <p className="small">Or <code>winget install karmanya007.Diorama</code></p>
            </div>
          </div>
        </section>

        <section className="stratum s1" aria-labelledby="hard">
          <Edge seed={1} />
          <div className="wrap">
            <h2 id="hard">The parts that were hard</h2>

            <article>
              <div>
                <h3>Compiling shaders I didn’t write</h3>
                <p>
                  Wallpaper Engine’s shaders look like GLSL but are compiled as HLSL, and authors lean on what HLSL lets
                  them get away with. I tried both routes on all 336 vertex and fragment pairs I could find.
                </p>
                <p>
                  Rewriting to GLSL needed a second HLSL compiler to get right. So Diorama rewrites to HLSL, lets
                  Microsoft’s DXC turn that into SPIR-V, and loads the result with naga.
                </p>
              </div>
              <figure className="bars">
                <div style={{ '--v': 0.89 } as React.CSSProperties}><span>Through GLSL</span><b>89.0%</b></div>
                <div style={{ '--v': 0.982 } as React.CSSProperties} className="best"><span>Through HLSL and DXC</span><b>98.2%</b></div>
                <figcaption>Shader pairs that compiled and validated, default options.</figcaption>
              </figure>
            </article>

            <article>
              <div>
                <h3>Knowing when it looks right</h3>
                <p>
                  “Looks fine” hides a lot. I captured frames from the original with RenderDoc, worked out how it builds a
                  picture, and compare Diorama’s output with it frame by frame.
                </p>
                <p>Every dot is one of the 55 scenes I test with. The hollow ones are the to-do list.</p>
              </div>
              <Matches />
            </article>

            <article>
              <div>
                <h3>The mountains were half as tall</h3>
                <p>
                  One scene drew its mountains at half height, on Windows only. Its shader adds values up in a loop, and the
                  translator for DirectX 12 wrote the loop’s variables back in the wrong order. Later sums read a value
                  that had already moved on.
                </p>
                <p>Diorama now rewrites those loops through temporaries before the translator sees them.</p>
              </div>
              <HalfMountains />
            </article>

            <article>
              <div>
                <h3>Doing nothing, well</h3>
                <p>
                  A wallpaper that costs you frames gets uninstalled. Diorama pauses each monitor on its own behind
                  fullscreen and maximised windows, and stops drawing scenes in which nothing moves.
                </p>
                <p>This page follows the same rule.</p>
              </div>
              <Idle />
            </article>
          </div>
        </section>

        <section id="work" className="stratum s2" aria-labelledby="huddle">
          <Edge seed={4} />
          <div className="wrap">
            <article>
              <div>
                <h2 id="huddle">Huddle</h2>
                <p>
                  A social app for small groups, in the repository called Delaygram, which I build with two other
                  people. You can post to everyone, or to a room that only its members can open.
                </p>
                <p>
                  Next.js and PostgreSQL, with the server split into queries, services and repositories so the rules about
                  who may read what live in one place and can be tested there.
                </p>
                <p className="actions">
                  <a className="btn main" href="https://delaygram-iota.vercel.app">Open it</a>
                  <a className="btn" href={DELAYGRAM}>Source</a>
                </p>
              </div>
              <Rooms />
            </article>
          </div>
        </section>

        <section className="stratum s3" aria-labelledby="earlier">
          <Edge seed={8} />
          <div className="wrap">
            <h2 id="earlier">Further down</h2>
            <article className="wide">
              <ul className="earlier">
                {EARLIER.map((p) => (
                  <li key={p.name}>
                    <a href={p.href}>{p.name}</a>
                    <p>{p.what}</p>
                    <span>{p.made}</span>
                  </li>
                ))}
              </ul>
              <div>
                <h3>Try beating this!</h3>
                <p>That is how I described my tic-tac-toe on GitHub in 2020. The offer stands. It plays every game to the end before it moves.</p>
                <TicTacToe />
              </div>
            </article>
            <h3>What I used, and where</h3>
            <dl className="tools">
              {TOOLS.map((t) => (
                <div key={t.where}><dt>{t.where}</dt><dd>{t.what}</dd></div>
              ))}
            </dl>
          </div>
          <div className="mouth" aria-hidden="true"><Edge seed={12} /></div>
        </section>

        <section id="lab" className="labs" data-window="lab" aria-labelledby="lab-title">
          <div className="labwrap">
            <div className="card">
              <h2 id="lab-title">Now rewrite it</h2>
              <p>
                Diorama’s editor takes shaders you write yourself, so this page does too. Change the code, or pull a slider.
                Loops are bounded: you can’t hang your graphics card, and you’re welcome to try.
              </p>
              <ShaderLab />
            </div>
          </div>
        </section>

        <section id="contact" className="hero contact" data-window="hello" aria-labelledby="hello">
          <h2 id="hello">Say hello</h2>
          <div className="intro">
            <p>
              If you’re building something that has to be fast, look right, or both, I’d like to hear about it. Click the
              sky to send up a lantern first.
            </p>
            <p className="actions">
              <a className="btn main" href={`mailto:${EMAIL}`}>{EMAIL}</a>
              <CopyEmail email={EMAIL} />
              <a className="btn" href={LINKEDIN}>LinkedIn</a>
              <a className="btn" href={GITHUB}>GitHub</a>
            </p>
          </div>
        </section>
      </main>
    </>
  );
}
