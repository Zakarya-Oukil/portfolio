import React, { useEffect, useRef, useState } from 'react';
import '@fontsource/anton/400.css';
import '@fontsource/mr-dafoe/400.css';
import '@fontsource-variable/geist';
import './v8.css';
import { CASE_STUDIES, PROFILE, REPOS, ROLES, RolePath } from '../content';
import { mailtoFor, useLiveContent } from '../live';
import { Link, navigate, usePath } from '../router';
import { parseRoute, titleFor } from '../routes';
import { CaseView, IndexView, MissingView, usePageChrome } from '../shared/InnerPages';
import { Gate } from './Gate';
import { MaskHero } from './MaskHero';
import { calm, useMotion } from './motion';
import { likelyLook, useAppearance } from '../themes/appearance';
import { prepareStage } from '../hero/stage';
import type { MaskOption, Theme } from '../themes/types';

// The mask takes a moment to make: begin before the page has even been drawn.
if (parseRoute(window.location.pathname).name === 'home') { const { theme, mask } = likelyLook(); prepareStage(theme.id, mask.id); }

const GITHUB = 'https://github.com/Zakarya-Oukil';
const LINKEDIN = 'https://www.linkedin.com/in/zakaryaoukil/';
const SUBJECT = 'Opportunity for Zakarya Oukil';

const PROCESS = [
  ['Recon', 'Map what is exposed: hosts, names, certificates, headers.'],
  ['Exploit', 'Prove the path in an authorized lab, never on a guess.'],
  ['Detect', 'Turn the trace it left into a rule a SIEM can run.'],
  ['Harden', 'Close the hole and check that it stays closed.'],
  ['Report', 'Write it so an engineer can repeat it and a manager can act.']
];
const QUOTE = 'Assume breach. Minimize trust. Make every defensive decision observable, testable and reversible.';
const SKILLS = ['Kali Linux', 'Active Directory', 'Web and API testing', 'Wazuh', 'TheHive', 'MISP', 'Sigma', 'Suricata', 'Python', 'TypeScript', 'React', 'Node.js', 'FastAPI', 'Docker', 'Kubernetes', 'Linux'];

function Head() {
  return <header className="rl-head">
    <Link to="/" className="rl-brand"><b>Zakarya</b> Oukil<small>Cybersecurity · Software</small></Link>
    <nav aria-label="Primary">
      <Link to="/#work">Work</Link><Link to="/#lens">Roles</Link><Link to="/#creds">Credentials</Link><Link to="/lab">Lab</Link>
    </nav>
    <Link to="/#contact" className="rl-btn">Contact</Link>
  </header>;
}

function Hero({ theme, mask, unmasked, setUnmasked }: { theme: Theme; mask: MaskOption; unmasked: boolean; setUnmasked: (v: boolean) => void }) {
  const area = useRef<HTMLElement>(null);
  return <section className="rl-hero" ref={area} aria-label="Introduction">
    <div className="rl-grid" aria-hidden="true"><i /><i /></div>
    <p className="rl-word" aria-hidden="true" key={theme.word} data-long={theme.word.length > 7 || undefined}>{theme.word}</p>
    <MaskHero theme={theme} mask={mask} unmasked={unmasked} area={area} />
    <div className="rl-id">
      <p className="rl-hello">Hello, I’m</p>
      <h1>Zakarya<br />Oukil</h1>
      <p className="rl-role">Junior penetration tester<br />and software engineer</p>
      <p className="rl-bio">Master’s student in cybersecurity in Algiers, eJPT and BTL1 certified. I break things in the lab, then build what catches it.</p>
      <div className="rl-actions">
        <Link to="/#work" className="rl-btn rl-btn-red">See the work</Link>
        <Link to="/lab" className="rl-btn">Open the lab</Link>
      </div>
    </div>
    <ul className="rl-stats">
      <li><b>2</b><span>security certifications</span></li>
      <li><b>130</b><span>commands in Zak’s Spider</span></li>
      <li><b>{REPOS.length}</b><span>public projects listed</span></li>
    </ul>
    <button type="button" className="rl-unmask" aria-pressed={unmasked} onClick={() => setUnmasked(!unmasked)}>
      <i aria-hidden="true" />{unmasked ? 'Put the mask back' : 'Unmask'}
      <small>or sweep your pointer across the face</small>
    </button>
  </section>;
}

function Ticker({ words }: { words: string[] }) {
  const row = [...words, ...words];
  return <div className="rl-ticker" aria-hidden="true">
    <div>{[0, 1].map(n => <ul key={n}>{row.map((word, i) => <li key={i}>{word}<em>◄ ►</em></li>)}</ul>)}</div>
  </div>;
}

function Work() {
  return <section className="rl-sec" id="work">
    <header className="rl-sec-head" data-reveal="decode"><h2>Selected projects</h2><Link to="/work">View all projects →</Link></header>
    <ul className="rl-work">{CASE_STUDIES.map((study, i) => <li key={study.slug} data-reveal="slats" style={{ '--n': i } as React.CSSProperties}>
      <Link to={`/work/${study.slug}`} className="rl-card">
        <span className="rl-shot">
          <span className="rl-pan"><img src={study.imageColor || study.image.src} alt="" loading="lazy" width={1600} height={1000} /></span>
          <span className="rl-slats" aria-hidden="true"><i /><i /><i /><i /><i /><b /></span>
        </span>
        <span className="rl-card-row">
          <b>0{i + 1}</b>
          <span><strong>{study.title}</strong><small>{study.kind}{study.imageColor ? '' : ' · illustrative photo'}</small></span>
          <em aria-hidden="true">→</em>
        </span>
      </Link>
    </li>)}</ul>
  </section>;
}

function Lens() {
  const [id, setId] = useState<RolePath['id']>('pentest');
  const live = useLiveContent();
  const role = ROLES.find(r => r.id === id)!;
  const cv = live.cv[role.id] || live.cv.general;
  return <section className="rl-red" id="lens">
    <div className="rl-grid" aria-hidden="true"><i /><i /></div>
    <div className="rl-lens">
      <div>
        <h2>Pick the side<br />you’re hiring for</h2>
        <div className="rl-tabs" role="group" aria-label="Role">
          {ROLES.map(r => <button key={r.id} type="button" aria-pressed={r.id === id} onClick={() => setId(r.id)}>{r.title}</button>)}
        </div>
      </div>
      <div className="rl-panel" key={id}>
        <p>{role.line}</p>
        <ul>{role.competencies.map(c => <li key={c}>{c}</li>)}</ul>
        <div className="rl-actions">
          <Link to={`/work/${role.caseSlug}`} className="rl-btn rl-btn-light">Read the matching case study</Link>
          {cv && <a className="rl-btn" href={cv.href} download={cv.filename}>Download CV</a>}
        </div>
      </div>
    </div>
    <div className="rl-leaves" aria-hidden="true"><i className="rl-leaf-a" /><i className="rl-leaf-b" /></div>
  </section>;
}

function Credentials() {
  const live = useLiveContent();
  return <section className="rl-cols" id="creds">
    <div>
      <h2>Credentials and skills</h2>
      <ul className="rl-certs">{PROFILE.credentials.map((c, i) => <li key={c.name} data-status={c.status} data-reveal="stamp" style={{ '--n': i } as React.CSSProperties}>
        <strong>{c.name}</strong><span>{c.status}</span>
        {c.name === 'eJPT' && live.ejptVerify && <a href={live.ejptVerify} target="_blank" rel="noreferrer noopener">Verify</a>}
      </li>)}</ul>
      <ul className="rl-chips">{SKILLS.map(s => <li key={s}>{s}</li>)}</ul>
    </div>
    <div>
      <h2>How I work</h2>
      <div className="rl-steps"><i className="rl-wire" aria-hidden="true" /><ol className="rl-process">{PROCESS.map(([name, text], i) => <li key={name} data-reveal="step"><b>0{i + 1}</b><div><strong>{name}</strong><p>{text}</p></div></li>)}</ol></div>
    </div>
    <blockquote>
      <p className="rl-words">{QUOTE.split(' ').map((word, i) => <span key={i}>{word} </span>)}</p>
      <cite>Zakarya</cite>
    </blockquote>
  </section>;
}

type Line = { text: string; own?: boolean };

/** A small shell: every command does something real on this page. */
function Terminal({ setUnmasked }: { setUnmasked: (v: boolean) => void }) {
  const [lines, setLines] = useState<Line[]>([{ text: 'Type "help", or pick a command below.' }]);
  const [value, setValue] = useState('');
  const out = useRef<HTMLDivElement>(null);
  useEffect(() => { out.current?.scrollTo({ top: out.current.scrollHeight }); }, [lines]);

  // The first time it comes into view it introduces itself, unless the visitor got there first.
  const box = useRef<HTMLDivElement>(null), touched = useRef(false), start = useRef<(raw: string) => void>(() => {});
  useEffect(() => {
    if (calm() || !box.current) return;
    let timer = 0;
    const type = (n: number) => { if (touched.current) return; setValue('whoami'.slice(0, n)); timer = window.setTimeout(() => (n < 6 ? type(n + 1) : start.current('whoami')), n < 6 ? 70 + Math.random() * 60 : 380); };
    const observer = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) { observer.disconnect(); timer = window.setTimeout(() => type(1), 500); } }, { threshold: .6 });
    observer.observe(box.current);
    return () => { observer.disconnect(); clearTimeout(timer); };
  }, []);

  const run = (raw: string) => {
    const command = raw.trim().toLowerCase();
    if (!command) return;
    if (command === 'clear') { setLines([]); setValue(''); return; }
    const answers: Record<string, string> = {
      help: 'whoami · certs · projects · unmask · mask · lab · clear',
      whoami: PROFILE.line,
      certs: PROFILE.credentials.map(c => `${c.name}: ${c.status}`).join('\n'),
      projects: CASE_STUDIES.map(c => `${c.slug}  ${c.kind}`).join('\n'),
      unmask: 'Identity decrypted.',
      mask: 'Mask restored.',
      lab: 'Opening the lab…',
      'sudo su': 'Nice try. This attempt has been logged.'
    };
    setLines(prev => [...prev, { text: command, own: true }, { text: answers[command] ?? `command not found: ${command}` }]);
    setValue('');
    if (command === 'unmask' || command === 'mask') { setUnmasked(command === 'unmask'); window.scrollTo({ top: 0, behavior: 'smooth' }); }
    if (command === 'lab') navigate('/lab');
  };

  start.current = run;

  return <div className="rl-term" ref={box} onPointerDown={() => { touched.current = true; }} onKeyDown={() => { touched.current = true; }}>
    <div className="rl-term-out" ref={out} role="log" aria-live="polite">
      {lines.map((l, i) => <p key={i} className={l.own ? 'own' : undefined}>{l.text}</p>)}
    </div>
    <form onSubmit={e => { e.preventDefault(); run(value); }}>
      <label htmlFor="rl-cmd">visitor@zak:~$</label>
      <input id="rl-cmd" value={value} onChange={e => setValue(e.target.value)} autoComplete="off" autoCapitalize="off" spellCheck={false} />
    </form>
    <div className="rl-term-keys">{['whoami', 'certs', 'projects', 'unmask'].map(c => <button key={c} type="button" onClick={() => run(c)}>{c}</button>)}</div>
  </div>;
}

function Contact({ setUnmasked }: { setUnmasked: (v: boolean) => void }) {
  const live = useLiveContent();
  const email = mailtoFor(live.email, SUBJECT);
  const channels = [
    email && ['Email', live.email, email],
    ['LinkedIn', 'in/zakaryaoukil', live.linkedin || LINKEDIN],
    ['GitHub', 'Zakarya-Oukil', live.github || GITHUB],
    live.bookingUrl && ['Calendar', 'Book a call', live.bookingUrl]
  ].filter(Boolean) as [string, string, string][];
  return <footer className="rl-contact" id="contact">
    <div data-reveal="decode">
      <h2>Let’s work<br />together</h2>
      <p>Open to junior security and engineering roles, internships and freelance work. Available immediately or within two weeks, remote, hybrid or relocation.</p>
      <ul>{channels.map(([label, text, href]) => <li key={label}>
        <a href={href} target={href.startsWith('mailto:') ? undefined : '_blank'} rel="noreferrer noopener"><span>{label}</span>{text}<em aria-hidden="true">↗</em></a>
      </li>)}</ul>
    </div>
    <div data-reveal><Terminal setUnmasked={setUnmasked} /></div>
  </footer>;
}

export default function V8() {
  const path = usePath();
  const route = parseRoute(path);
  const [unmasked, setUnmasked] = useState(false);
  const { theme, mask } = useAppearance();
  usePageChrome('#08080a', 'dark');
  const page = useRef<HTMLDivElement>(null);
  useMotion(page, path);
  useEffect(() => { document.title = titleFor(route); }, [path]);
  // Arriving with a hash (from another page or a shared link) lands on that section.
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id) requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ behavior: 'instant' }));
  }, [path]);

  return <div className="rl" ref={page} data-theme={theme.id} style={theme.vars as React.CSSProperties}>
    <a className="rl-skip" href="#main">Skip to content</a>
    <Head />
    <main id="main">
      {route.name === 'home' ? <>
        <div className="rl-open"><Hero theme={theme} mask={mask} unmasked={unmasked} setUnmasked={setUnmasked} /></div>
        <div className="rl-after">
          <Ticker words={theme.ticker} />
          <Work />
          <Lens />
          <Credentials />
          <Contact setUnmasked={setUnmasked} />
        </div>
      </> : <div className="rl-inner">
        {route.name === 'case' ? <CaseView key={route.slug} slug={route.slug} imageKey="color" /> : route.name === 'work' ? <IndexView /> : <MissingView />}
      </div>}
    </main>
    <Gate />
  </div>;
}
