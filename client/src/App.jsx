import { ArrowDown, ArrowRight, ArrowUpRight, Check, Code2, GitBranch, GitPullRequest, Menu, ShieldCheck, Sparkles, Star, Users, X } from 'lucide-react'
import { useState } from 'react'
import './App.css'

const features = [
  { icon: GitBranch, title: 'Keep every idea moving', text: 'Organize work into repositories, branches, and projects that make sense to your team.' },
  { icon: GitPullRequest, title: 'Build better, together', text: 'Review changes, share context, and bring good ideas into the codebase with confidence.' },
  { icon: ShieldCheck, title: 'Ship with confidence', text: 'Keep your work protected with clear permissions and a secure foundation.' },
]

function Mark({ small = false }) {
  return <span className={`brand-mark${small ? ' brand-mark-small' : ''}`} aria-hidden="true"><Code2 size={small ? 17 : 20} strokeWidth={2.5} /></span>
}

function App() {
  const [menuOpen, setMenuOpen] = useState(false)

  return (
    <div className="site-shell">
      <header className="topbar">
        <a className="brand" href="#home" aria-label="Devspace home"><Mark /><span>devspace</span></a>
        <button className="menu-toggle" type="button" onClick={() => setMenuOpen(!menuOpen)} aria-label={menuOpen ? 'Close navigation' : 'Open navigation'} aria-expanded={menuOpen}>
          {menuOpen ? <X size={21} /> : <Menu size={21} />}
        </button>
        <nav className={`nav-links${menuOpen ? ' nav-open' : ''}`} aria-label="Main navigation">
          <a href="#platform" onClick={() => setMenuOpen(false)}>Platform</a>
          <a href="#features" onClick={() => setMenuOpen(false)}>Features</a>
          <a href="#community" onClick={() => setMenuOpen(false)}>Community</a>
          <div className="nav-actions">
            <button className="button button-quiet" type="button">Sign in</button>
            <button className="button button-light" type="button">Sign up <ArrowRight size={15} /></button>
          </div>
        </nav>
      </header>

      <main id="home">
        <section className="hero" id="platform">
          <div className="hero-copy">
            <a href="#features" className="announcement"><span className="announcement-dot" /> A better place to build together <ArrowUpRight size={14} /></a>
            <h1>Your next great<br /><span>idea starts here.</span></h1>
            <p className="hero-description">A home for the people and projects shaping what comes next. Plan, build, and share your work with a community that gets it.</p>
            <div className="hero-actions">
              <button className="button button-primary" type="button">Start building <ArrowRight size={16} /></button>
              <a className="text-link" href="#features">Explore the platform <ArrowDown size={15} /></a>
            </div>
            <div className="hero-note"><span className="avatar-stack"><i>A</i><i>M</i><i>J</i></span><span>Made for makers, by makers</span></div>
          </div>
          <div className="hero-visual" aria-label="Preview of a shared code project">
            <div className="orbit orbit-one" /><div className="orbit orbit-two" />
            <div className="code-card">
              <div className="code-top"><div className="window-dots"><i /><i /><i /></div><span>hello-world</span><Star size={15} /></div>
              <div className="repo-heading"><div className="repo-icon"><Code2 size={21} /></div><div><strong>hello-world</strong><span>your-first-project</span></div><span className="public-tag">PUBLIC</span></div>
              <div className="repo-stats"><span><GitBranch size={14} /> main</span><span><GitPullRequest size={14} /> 8 commits</span><span><Users size={14} /> 3 contributors</span></div>
              <div className="code-window"><div className="code-line"><span>1</span><code><em>const</em> dream = <b>'something great'</b></code></div><div className="code-line"><span>2</span><code><em>const</em> team = <b>'you + us'</b></code></div><div className="code-line"><span>3</span><code /></div><div className="code-line"><span>4</span><code><em>function</em> <strong>makeItReal</strong>() {'{'}</code></div><div className="code-line"><span>5</span><code>  <i>return</i> dream + <b>' ✨'</b></code></div><div className="code-line"><span>6</span><code>{'}'}</code></div><div className="code-line"><span>7</span><code /></div><div className="code-line"><span>8</span><code><strong>makeItReal</strong>() <span className="cursor">|</span></code></div></div>
              <div className="code-footer"><span><span className="language-dot" /> JavaScript</span><span><Check size={13} /> All systems go</span></div>
            </div>
            <div className="floating-card floating-top"><span className="floating-icon"><Sparkles size={16} /></span><span><strong>Ideas grow here</strong><small>One commit at a time</small></span></div>
            <div className="floating-card floating-bottom"><div className="mini-avatars"><i>A</i><i>M</i><i>J</i></div><span><strong>Better together</strong><small>Your people are here</small></span></div>
          </div>
          <a href="#features" className="scroll-cue" aria-label="Scroll to discover"><span /> Scroll to discover</a>
        </section>

        <section className="community-strip" id="community"><div className="strip-sparkle"><Sparkles size={17} /></div><p><strong>Good things happen when people build together.</strong> Find your people. Make something meaningful.</p><a href="#features" aria-label="Explore the features"><ArrowRight size={18} /></a></section>

        <section className="features-section" id="features">
          <div className="section-heading"><span className="eyebrow">A little less friction. A lot more making.</span><h2>Everything you need<br />to <span>make it happen.</span></h2><p>From first sketch to final release, find your flow and keep your best work moving forward.</p></div>
          <div className="feature-grid">{features.map(({ icon: Icon, title, text }, index) => <article className="feature-card" key={title}><div className={`feature-icon feature-icon-${index}`}><Icon size={21} /></div><span className="feature-number">0{index + 1}</span><h3>{title}</h3><p>{text}</p><a href="#home" aria-label={`Learn about ${title}`}><ArrowUpRight size={17} /></a></article>)}</div>
        </section>

        <section className="closing-cta"><div className="closing-orb" /><div className="closing-content"><span className="eyebrow">Your next chapter starts with a first step</span><h2>Got something<br />in mind?</h2><p>Bring the idea. We’ll bring the space to build it.</p><button className="button button-primary" type="button">Join the community <ArrowRight size={16} /></button></div><div className="closing-stamp"><Mark small /><span>MAKE<br />GOOD<br />THINGS</span></div></section>
      </main>

      <footer className="footer"><a className="brand footer-brand" href="#home"><Mark small /><span>devspace</span></a><p>A good place to make good things.</p><div className="footer-links"><a href="#platform">Platform</a><a href="#features">Features</a><a href="#community">Community</a><button type="button">Sign in</button></div><span className="copyright">© 2026 Devspace</span></footer>
    </div>
  )
}

export default App
