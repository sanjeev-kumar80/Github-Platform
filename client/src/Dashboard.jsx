import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { Activity, ArrowDownToLine, ArrowRight, Bell, BookOpen, Code2, GitBranch, GitCommitHorizontal, GitFork, LayoutDashboard, LogOut, Plus, Search, ShieldCheck, Star } from 'lucide-react'
import api, { getApiError } from './api.js'
import './Dashboard.css'

const emptyData = { stats: { repositories: 0, stars: 0, forks: 0, commits: 0 }, repositories: [], activity: [], contributions: [], contributionTotal: 0 }

function DashboardRoute() {
  const [session, setSession] = useState('checking')
  useEffect(() => { api.get('/auth/me').then(() => setSession('ready')).catch(() => setSession('signed-out')) }, [])
  if (session === 'checking') return <div className="dashboard-loading"><span className="loading-orb" /> Loading your workspace…</div>
  if (session === 'signed-out') return <Navigate to="/login" replace state={{ protected: true, from: '/dashboard' }} />
  return <DashboardHome />
}

function DashboardHome() {
  const [data, setData] = useState(emptyData)
  const [error, setError] = useState('')
  const [user, setUser] = useState(null)
  const [menuOpen, setMenuOpen] = useState(false)
  useEffect(() => {
    Promise.all([api.get('/dashboard/overview'), api.get('/auth/me')])
      .then(([overview, session]) => { setData(overview.data); setUser(session.data.user) })
      .catch((requestError) => setError(getApiError(requestError)))
  }, [])

  const logout = async () => { await api.post('/auth/logout').catch(() => {}); window.location.assign('/login') }
  const stats = [
    { label: 'Repositories', value: data.stats.repositories, icon: BookOpen, tint: 'green' },
    { label: 'Commits', value: data.stats.commits, icon: GitCommitHorizontal, tint: 'blue' },
    { label: 'Stars earned', value: data.stats.stars, icon: Star, tint: 'gold' },
    { label: 'Forks', value: data.stats.forks, icon: GitFork, tint: 'purple' },
  ]

  return <div className="dashboard-app">
    <aside className={`dashboard-sidebar${menuOpen ? ' sidebar-open' : ''}`}>
      <Link to="/dashboard" className="dashboard-brand"><span><Code2 size={20} /></span> devspace</Link>
      <div className="sidebar-caption">WORKSPACE</div>
      <nav className="dashboard-nav" aria-label="Workspace navigation">
        <Link className="nav-current" to="/dashboard"><LayoutDashboard size={17} /> Overview</Link>
        <Link to="/repositories"><BookOpen size={17} /> Repositories <span>{data.stats.repositories}</span></Link>
        <Link to="/issues"><Activity size={17} /> Issues</Link>
        <Link to="/pull-requests"><GitBranch size={17} /> Pull requests</Link>
        <Link to="/organizations"><GitFork size={17} /> Organizations</Link>
        <Link to="/notifications"><Bell size={17} /> Notifications</Link>
        <Link to="/profile"><Code2 size={17} /> Developer profile</Link>
        <Link to="/search"><Search size={17} /> Global search</Link>
        <Link to="/settings/security"><ShieldCheck size={17} /> Settings & security</Link>
        <Link to="/admin"><LayoutDashboard size={17} /> Admin dashboard</Link>
        <a href="#activity"><Activity size={17} /> Activity</a>
      </nav>
      <div className="sidebar-bottom"><div className="sidebar-help"><ShieldCheck size={17} /><span><b>Your work, protected</b><small>Private repos stay yours.</small></span></div><button className="sidebar-signout" type="button" onClick={logout}><LogOut size={16} /> Sign out</button></div>
    </aside>

    <main className="dashboard-main">
      <header className="dashboard-topbar"><button className="dashboard-menu-toggle" onClick={() => setMenuOpen(!menuOpen)} aria-label="Toggle navigation"><span /><span /><span /></button><div className="dashboard-breadcrumb">Workspace <span>/</span> Overview</div><div className="dashboard-top-actions"><Link to="/search" className="top-search"><Search size={15} /><span>Find across DevSpace</span><kbd>/</kbd></Link><Link className="icon-button" to="/notifications" aria-label="Notifications"><Bell size={17} /></Link><Link to="/profile" className="user-avatar" aria-label="Your profile">{user?.name?.slice(0, 1).toUpperCase() || 'D'}</Link></div></header>
      <div className="dashboard-content">
        <section className="dashboard-welcome"><div><span className="dashboard-overline"><span /> YOUR DEVELOPER SPACE</span><h1>Good to see you, {user?.name?.split(' ')[0] || 'developer'}.</h1><p>Here’s what’s happening across your projects.</p></div><Link className="dashboard-primary-button" to="/repositories/new"><Plus size={17} /> New repository</Link></section>
        {error && <div className="dashboard-alert" role="alert">{error}. Start the server and refresh to load your workspace data.</div>}
        <section className="dashboard-stats" aria-label="Developer statistics">{stats.map(({ label, value, icon: Icon, tint }) => <article className="stat-card" key={label}><div className={`stat-icon stat-${tint}`}><Icon size={18} /></div><div className="stat-number">{Number(value || 0).toLocaleString()}</div><div className="stat-label">{label}</div></article>)}</section>

        <section className="contribution-card"><div className="card-heading"><div><h2>Contribution activity</h2><p>{data.contributionTotal || 0} contributions in the last year</p></div><span className="contribution-user"><span className="avatar-mini">{user?.name?.slice(0, 1).toUpperCase() || 'D'}</span>@{user?.name?.toLowerCase().replace(/\s+/g, '-') || 'developer'}</span></div><ContributionGrid items={data.contributions || []} /><div className="contribution-footer"><span>Less</span>{[0, 1, 2, 3, 4].map((level) => <i key={level} className={`heat heat-${level}`} />)}<span>More</span><span className="contribution-hint">Recent commits, repository updates, and files</span></div></section>

        <div className="dashboard-columns">
          <section className="panel-card repositories-panel"><div className="panel-heading"><div><h2>Recent repositories</h2><p>Your latest places to build</p></div><Link to="/repositories">View all <ArrowRight size={14} /></Link></div>
            {data.repositories.length ? <div className="recent-repos">{data.repositories.map((repo) => <Link to={`/repositories/${repo._id || repo.id}`} className="recent-repo" key={repo._id || repo.id}><span className="repo-mini-icon"><Code2 size={17} /></span><span className="recent-repo-copy"><b>{repo.name}</b><small>{repo.description || 'No description yet'}</small></span><span className={`visibility-dot ${repo.visibility === 'private' ? 'is-private' : ''}`} title={repo.visibility} /><span className="recent-repo-date">{relativeTime(repo.updatedAt)}</span></Link>)}</div> : <div className="empty-repos"><div className="empty-repo-art"><GitBranch size={20} /></div><b>Your first repository starts here</b><span>Give your next idea a home.</span><Link to="/repositories/new">Create a repository <ArrowRight size={14} /></Link></div>}
          </section>
          <section className="panel-card activity-panel" id="activity"><div className="panel-heading"><div><h2>Recent activity</h2><p>Your recent moments of momentum</p></div><Activity size={17} className="panel-muted-icon" /></div>
            {data.activity?.length ? <div className="activity-list">{data.activity.map((item) => <div className="activity-item" key={item._id}><span className="activity-marker"><Activity size={13} /></span><span><b>{item.summary}</b><small>{item.repositoryName} · {relativeTime(item.createdAt)}</small></span></div>)}</div> : <div className="activity-empty"><span className="activity-empty-mark"><Sparkline /></span><b>Your activity will show up here</b><small>Create a repo or make a commit to get started.</small></div>}
          </section>
        </div>

        <section className="quick-actions"><div className="quick-heading"><span className="quick-heading-icon"><ArrowDownToLine size={15} /></span><span><b>Quick actions</b><small>Keep the momentum going</small></span></div><div className="quick-action-links"><Link to="/repositories/new"><span className="quick-action-icon quick-create"><Plus size={17} /></span><span><b>Create a repository</b><small>Start something from scratch</small></span><ArrowRight size={15} /></Link><Link to="/repositories"><span className="quick-action-icon quick-explore"><Search size={17} /></span><span><b>Explore repositories</b><small>Find projects in your space</small></span><ArrowRight size={15} /></Link><Link to="/repositories"><span className="quick-action-icon quick-branch"><GitBranch size={17} /></span><span><b>Pick up where you left off</b><small>Browse your recent work</small></span><ArrowRight size={15} /></Link></div></section>
        <footer className="dashboard-footer"><span>Made for makers, by makers.</span><span>DevSpace · 2026</span></footer>
      </div>
    </main>
  </div>
}

function ContributionGrid({ items }) {
  const counts = useMemo(() => new Map(items.map((item) => [item.date, item.count])), [items])
  const days = []
  const end = new Date()
  end.setHours(0, 0, 0, 0)
  const start = new Date(end)
  start.setDate(end.getDate() - 363 - end.getDay())
  for (let date = new Date(start); date <= end; date.setDate(date.getDate() + 1)) {
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
    const count = counts.get(key) || 0
    const level = count === 0 ? 0 : count < 3 ? 1 : count < 6 ? 2 : count < 10 ? 3 : 4
    days.push({ date: new Date(date), key, count, level })
  }
  const weeks = []
  for (let index = 0; index < days.length; index += 7) weeks.push(days.slice(index, index + 7))
  const months = weeks.map((week, index) => week[0]?.date.getDate() <= 7 ? { label: week[0].date.toLocaleString('en', { month: 'short' }), index } : null).filter(Boolean)
  return <div className="contribution-scroll"><div className="contribution-chart"><div className="month-labels">{months.map((month) => <span key={`${month.label}-${month.index}`} style={{ gridColumn: month.index + 1 }}>{month.label}</span>)}</div><div className="contribution-body"><div className="weekday-labels"><span>Mon</span><span>Wed</span><span>Fri</span></div><div className="week-grid">{weeks.map((week, weekIndex) => <div className="week-column" key={weekIndex}>{week.map((day) => <i key={day.key} className={`heat heat-${day.level}`} title={`${day.count} contributions on ${day.date.toLocaleDateString()}`} />)}</div>)}</div></div></div></div>
}

function relativeTime(value) {
  if (!value) return 'just now'
  const difference = Math.max(0, Date.now() - new Date(value).getTime())
  const hours = Math.floor(difference / 3600000)
  if (hours < 1) return 'just now'
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 30) return `${days}d ago`
  return new Date(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

function Sparkline() { return <svg viewBox="0 0 40 24" aria-hidden="true"><path d="M2 19h7l5-12 6 15 6-11 4 6h8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg> }

export default DashboardRoute
