import { useEffect } from 'react';
import './App.css';
import photo from './assets/profile.jpeg';
import Shortcuts from './Shortcuts';

const EMAIL = 'bhanni01@luther.edu';
const ESC_COMMIT = 'https://github.com/driceroland/Search/commit/ec00d49';
const RESUME = `${process.env.PUBLIC_URL}/nischalbhandari.pdf`;

const sections = [
  { id: 'what-i-do', title: 'what i do' },
  { id: 'projects', title: 'projects' },
  { id: 'contact', title: 'contact' },
];

const projectGroups = [
  {
    featured: true,
    items: [
      {
        name: 'antenna',
        meta: 'ios',
        note: 'live radio from around the world, for ios. you never know what a frequency is playing until you hear it, and it learns what you care about just from how you listen. built at almadata, coming to the app store.',
      },
      {
        name: 'untold want',
        url: 'https://untoldwant.com',
        note: "site for a private members' travel collective. i led it alone, from design and product strategy through launch and handoff, with a cms the client runs without me.",
      },
    ],
  },
  {
    label: 'you can use these',
    tone: 'green',
    items: [
      {
        name: 'boston area bestie',
        url: 'https://bostonareabestie.com',
        note: 'friend matching in boston, with an intro every thursday.',
      },
      {
        name: 'kuonix',
        url: 'https://kuonix.bhanni01.workers.dev/',
        note: 'sorts raw photo sets by what needs correcting, before batch editing. senior capstone, team of three.',
      },
      {
        name: 'merochoice',
        url: 'https://merochoice.com',
        note: 'decision help for nepal in nepali and english: elections, banking, careers, education, stocks.',
      },
      {
        name: 'rewritekit',
        url: 'https://rewritekit.vercel.app/',
        note: 'turns rough text into usable posts, emails, summaries, and tables.',
      },
      {
        name: 'alfred_',
        url: 'https://alfred-hazel.vercel.app/',
        note: 'decides whether an ai agent should execute, confirm, clarify, or refuse, and shows every step of that decision.',
      },
      {
        name: 'activity diagram creator',
        url: 'https://bhanni01.github.io/activity_diagram/',
        note: 'draw uml activity diagrams in the browser, then export a pdf or a prompt for coding agents.',
      },
    ],
  },
  {
    label: 'you can read the code',
    tone: 'blue',
    items: [
      {
        name: 'search',
        url: 'https://github.com/driceroland/Search/commits?author=bhanni01',
        note: "three features that landed in office commun's small macos browser, including the esc one above.",
      },
      {
        name: 'eduagent nepal',
        url: 'https://github.com/bhanni01/eduagent',
        note: 'ai tutor for grades 4 to 7 that only answers from the syllabus, with a parent dashboard and prompt injection defenses.',
      },
      {
        name: 'coolant formulation copilot',
        url: 'https://github.com/bhanni01/coolantai',
        note: 'five agents that turn a spec for a pfas-free data center coolant into ranked formulations and a lab plan.',
      },
      {
        name: 'project tracker',
        url: 'https://github.com/bhanni01/project_manager',
        note: 'roads and bridges tracking for a nepal government engineering office, with nepali calendar dates and fiscal-year rollover.',
      },
      {
        name: 'finance tracker',
        url: 'https://github.com/bhanni01/financecs330',
        note: 'a flask app from class, taken to aws eks with terraform, docker, and ci/cd.',
      },
      {
        name: 'fillflow',
        url: 'https://github.com/bhanni01/FillFlow',
        note: 'word add-in that merges excel data into templated documents, including repeating tables.',
      },
      {
        name: 'pair strategy lab',
        url: 'https://github.com/bhanni01/almatrade',
        note: 'etf pair-trading research: signal screener, stress tests, and backtests.',
      },
      {
        name: 'gassplit',
        url: 'https://github.com/bhanni01/gassplit',
        note: 'splits gas costs on shared rides, with qr friend codes, real epa mpg data, and live chat. in progress.',
      },
    ],
  },
  {
    label: 'no public link',
    tone: 'neutral',
    items: [
      {
        name: 'mayo medical imaging portal',
        note: 'joined three imaging services into one multi-tenant portal at mayo clinic, with patient data stripped in the browser before upload.',
      },
      {
        name: 'kaamcha nepal',
        note: "co-founded nepal's largest freelancing platform and built its app. 1,000+ registered freelancers.",
      },
      {
        name: 'swiftshift',
        note: 'product exploration: moves old websites to next.js without losing their seo signals.',
      },
      {
        name: 'ai engineering fundamentals',
        note: 'an 8-hour hands-on curriculum i built on prompts, embeddings, rag, and agents.',
      },
      {
        name: 'kind roots',
        note: 'brand, website, ad video, and social content for a plant-based food brand built on nepali sattu.',
      },
      {
        name: 'passwordlocker',
        note: 'backend for a password manager, with express, prisma, bcrypt, and jwt. in progress.',
      },
      {
        name: 'trading_systems',
        note: 'market making and time-series momentum strategies in python.',
      },
      {
        name: 'stock_tracker',
        note: 'design for a trading simulator driven by reddit sentiment.',
      },
    ],
  },
];

// "trading_systems" -> "project-trading-systems"
const projectId = (name) =>
  'project-' +
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

// one entry per lettered item, (a) to (x), for the keyboard shortcuts
const projects = projectGroups
  .flatMap((group) => group.items)
  .map((project) => ({ id: projectId(project.name) }));

// "https://www.untoldwant.com/" -> "untoldwant.com"
const host = (url) => new URL(url).hostname.replace(/^www\./, '');

function ArrowIcon() {
  return (
    <svg
      className="arrow"
      viewBox="0 0 16 16"
      width="14"
      height="14"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M5 11 11 5M6 5h5v5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function External({ href, children, className }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className={className}>
      {children}
    </a>
  );
}

function Section({ number, children }) {
  const { id, title } = sections[number - 1];
  return (
    <section
      id={id}
      className="section"
      aria-labelledby={`${id}-title`}
      tabIndex={-1}
    >
      <header className="section-label" data-reveal>
        <span className="section-number" aria-hidden="true">
          {String(number).padStart(2, '0')}
        </span>
        <h2 id={`${id}-title`}>{title}</h2>
      </header>
      <div className="section-body">{children}</div>
    </section>
  );
}

function ProjectName({ project }) {
  return project.url ? (
    <External href={project.url} className="project-link">
      {project.name}
    </External>
  ) : (
    project.name
  );
}

// the hidden comma keeps "name, note" reading as one sentence for screen
// readers and in plain text; on screen the name and note are laid out apart
function Project({ project, index }) {
  return (
    <li
      id={projectId(project.name)}
      className={project.url ? 'project has-link' : 'project'}
      tabIndex={-1}
      style={{ '--i': index }}
      data-reveal
    >
      <span className="project-name">
        <ProjectName project={project} />
      </span>
      <span className="visually-hidden">, </span>
      <span className="project-note">{project.note}</span>
      {project.url && <ArrowIcon />}
    </li>
  );
}

function FeaturedProject({ project, index }) {
  return (
    <li
      id={projectId(project.name)}
      className={project.url ? 'card has-link' : 'card'}
      tabIndex={-1}
      style={{ '--i': index }}
      data-reveal
    >
      <span className="card-name">
        <ProjectName project={project} />
      </span>
      <span className="visually-hidden">, </span>
      <span className="card-note">{project.note}</span>
      <span className="card-meta" aria-hidden="true">
        {' '}
        {project.url ? host(project.url) : project.meta}
        {project.url && <ArrowIcon />}
      </span>
    </li>
  );
}

// fade blocks in as they scroll into view. without IntersectionObserver
// (old browsers, tests) or with reduced motion, everything just shows.
function useReveal() {
  useEffect(() => {
    const reduce = window.matchMedia?.(
      '(prefers-reduced-motion: reduce)'
    ).matches;
    if (!('IntersectionObserver' in window) || reduce) return;

    const root = document.documentElement;
    root.classList.add('reveal-ready');
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        });
      },
      { rootMargin: '0px 0px -6% 0px' }
    );
    document
      .querySelectorAll('[data-reveal]')
      .forEach((el) => observer.observe(el));
    return () => {
      observer.disconnect();
      root.classList.remove('reveal-ready');
    };
  }, []);
}

function App() {
  useReveal();
  let letter = 0;

  return (
    <>
      <div className="page" id="top">
        <header className="topbar">
          <div className="topbar-inner">
            <a className="wordmark" href="#top">
              nischal bhandari
            </a>
            <nav className="outline" aria-label="Outline">
              <ol>
                {sections.map((section, index) => (
                  <li key={section.id}>
                    <a href={`#${section.id}`}>
                      <span className="outline-number" aria-hidden="true">
                        {index + 1}
                      </span>
                      <span>{section.title}</span>
                    </a>
                  </li>
                ))}
              </ol>
            </nav>
          </div>
        </header>

        <main className="main">
          <div className="hero">
            <div className="hero-text">
              <span className="status">
                <span className="status-dot" aria-hidden="true" />
                open to full-time roles
              </span>
              <h1>nischal bhandari</h1>
              <p className="lede">
                i'm a software engineer and co-founder of{' '}
                <External href="https://almadata.io">almadata</External>, based
                in cambridge, ma.
              </p>
              <div className="actions">
                <a className="button" href={`mailto:${EMAIL}`}>
                  email me
                </a>
                <External href={RESUME} className="button button-quiet">
                  résumé
                </External>
                <External
                  href="https://github.com/bhanni01"
                  className="button button-quiet"
                >
                  github
                </External>
              </div>
            </div>
            <figure className="portrait">
              <img
                src={photo}
                width="800"
                height="800"
                alt="Nischal Bhandari in a navy t-shirt with arms crossed, standing in front of green trees"
              />
            </figure>
          </div>

          <Section number={1}>
            <div className="prose" data-reveal>
              <p>
                i like quiet software. i keep cutting until what's left feels
                curated, then i fix the small things, like making{' '}
                <External href={ESC_COMMIT}>
                  esc close a new tab you never used
                </External>
                .
              </p>
              <p>
                what i care about is how it feels to use: good, unhurried, with
                room for your own thoughts.
              </p>
              <p>
                before this i was a software engineer intern at mayo clinic, and
                before that i spent a little over two years on
                financial-services data at kingland systems, part-time during
                school. i studied computer science at luther college, class of
                2026.
              </p>
            </div>
          </Section>

          <Section number={2}>
            <div className="projects">
              {projectGroups.map((group) => {
                const start = letter;
                letter += group.items.length;
                const Item = group.featured ? FeaturedProject : Project;
                return (
                  <div
                    className={
                      group.featured
                        ? 'project-group is-featured'
                        : 'project-group'
                    }
                    key={group.items[0].name}
                  >
                    {group.label && (
                      <div className="group-head" data-reveal>
                        <h3 className={`tag tag-${group.tone}`}>
                          {group.label}
                        </h3>
                        <span className="group-count" aria-hidden="true">
                          {group.items.length}
                        </span>
                      </div>
                    )}
                    <ol
                      className={group.featured ? 'cards' : 'index'}
                      style={{ counterReset: `project ${start}` }}
                    >
                      {group.items.map((project, index) => (
                        <Item
                          key={project.name}
                          project={project}
                          index={index}
                        />
                      ))}
                    </ol>
                  </div>
                );
              })}
            </div>
          </Section>

          <Section number={3}>
            <p className="contact-line" data-reveal>
              i'm open to full-time roles right now. the easiest way to reach me
              is email.
            </p>
            <ul className="contact-links" data-reveal>
              <li data-label="email">
                <a href={`mailto:${EMAIL}`}>{EMAIL}</a>
              </li>
              <li data-label="github">
                <External href="https://github.com/bhanni01">
                  github.com/bhanni01
                </External>
              </li>
              <li data-label="linkedin">
                <External href="https://linkedin.com/in/bhanni01/">
                  linkedin.com/in/bhanni01
                </External>
              </li>
            </ul>
          </Section>
        </main>

        <footer className="footer">
          <span>nischal bhandari</span>
          <span>cambridge, ma</span>
        </footer>
      </div>
      <Shortcuts sections={sections} projects={projects} />
    </>
  );
}

export default App;
