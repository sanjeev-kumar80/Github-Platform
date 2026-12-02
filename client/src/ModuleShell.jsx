import { Link } from 'react-router-dom'
import { ArrowLeft, Code2, Search } from 'lucide-react'
import './PlatformModules.css'

function ModuleShell({ eyebrow, title, description, children, action }) {
  return <div className="module-page"><header className="module-topbar"><Link to="/dashboard" className="module-brand"><span><Code2 size={18} /></span> devspace</Link><Link to="/search" className="module-search-link"><Search size={14} /> Search workspace</Link><Link to="/dashboard" className="module-back"><ArrowLeft size={14} /> Dashboard</Link></header><main className="module-content"><div className="module-heading"><div><span className="module-eyebrow">{eyebrow}</span><h1>{title}</h1><p>{description}</p></div>{action}</div>{children}<footer className="module-footer"><span>DevSpace · Build together</span><Link to="/dashboard">Workspace overview</Link></footer></main></div>
}

function ModuleNotice({ children, error = false }) { return children ? <div className={`module-notice${error ? ' module-notice-error' : ''}`} role="status">{children}</div> : null }
function ModuleLoading() { return <div className="module-empty-state">Loading workspace data…</div> }
function ModuleError({ children }) { return <div className="module-notice module-notice-error" role="alert">{children}</div> }

export { ModuleError, ModuleLoading, ModuleNotice, ModuleShell }
