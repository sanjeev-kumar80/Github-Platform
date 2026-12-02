import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Activity, ArrowLeft, ArrowRight, Archive, BookOpen, Braces, Check, ChevronDown, ChevronRight, CircleDot, Code2, Download, File, FilePlus2, FileText, Folder, GitBranch, GitCommitHorizontal, GitFork, GitMerge, Globe2, LockKeyhole, Pencil, Plus, RefreshCw, Search, Settings, Star, Trash2, Upload, Users, Watch } from 'lucide-react'
import api, { getApiError } from './api.js'
import './RepositoryPages.css'

function useRepository(repositoryId) {
  const [repository, setRepository] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const reload = useCallback(async () => {
    try {
      const { data } = await api.get(`/repositories/${repositoryId}`)
      setRepository(data.repository)
      setError('')
    } catch (requestError) { setError(getApiError(requestError)) }
    finally { setLoading(false) }
  }, [repositoryId])
  useEffect(() => { reload() }, [reload])
  return { repository, setRepository, loading, error, reload }
}

function RepoShell({ repository, active, children, onUpdate }) {
  const navigate = useNavigate()
  const [actionNotice, setActionNotice] = useState('')
  const toggle = async (action) => {
    try {
      const { data } = await api.post(`/repositories/${repository.id}/${action}`)
      setActionNotice('')
      if (action === 'star') onUpdate({ ...repository, isStarred: data.starred, starCount: data.count })
      if (action === 'watch') onUpdate({ ...repository, isWatching: data.watching, watcherCount: data.count })
    } catch (error) { setActionNotice(getApiError(error)) }
  }
  const fork = async () => {
    const name = window.prompt('Name for your copy:', `${repository.name}-fork`)
    if (!name) return
    try {
      const { data } = await api.post(`/repositories/${repository.id}/fork`, { name })
      navigate(`/repositories/${data.repository.id}`)
    } catch (error) { setActionNotice(getApiError(error)) }
  }
  if (!repository) return null
  return <div className="repo-app">
    <header className="repo-topbar"><Link className="repo-logo" to="/dashboard"><span><Code2 size={18} /></span> devspace</Link><div className="repo-top-search"><Search size={14} /><span>Search repositories</span><kbd>/</kbd></div><Link className="repo-top-link" to="/dashboard"><LayoutGlyph /> Dashboard</Link><Link className="repo-avatar" to="/dashboard">D</Link></header>
    <main className="repo-main">
      <div className="repo-breadcrumb"><Link to="/repositories">Repositories</Link><ChevronRight size={14} /><b>{repository.owner.name} / {repository.name}</b><span className={`repo-visibility-badge ${repository.visibility}`}>{repository.visibility === 'private' ? <LockKeyhole size={11} /> : <Globe2 size={11} />}{repository.visibility}</span></div>
      <section className="repo-titlebar"><div className="repo-titlecopy"><div className="repo-title-icon"><Code2 size={21} /></div><div><div className="repo-title-line"><h1>{repository.name}</h1>{repository.archived && <span className="archived-tag">Archived</span>}</div><p>{repository.description || 'This repository has no description yet.'}</p></div></div><div className="repo-actions"><button onClick={() => toggle('star')} className={repository.isStarred ? 'selected' : ''}><Star size={14} /> {repository.isStarred ? 'Starred' : 'Star'} <span>{repository.starCount}</span></button><button onClick={() => toggle('watch')} className={repository.isWatching ? 'selected' : ''}><Watch size={14} /> {repository.isWatching ? 'Watching' : 'Watch'}</button><button onClick={fork}><GitFork size={14} /> Fork <span>{repository.forkCount}</span></button></div></section>
      {actionNotice && <div className="repo-toast" role="status">{actionNotice}</div>}
      <nav className="repo-tabs" aria-label="Repository navigation"><Link className={active === 'code' ? 'active' : ''} to={`/repositories/${repository.id}`}><Code2 size={15} /> Code</Link><Link className={active === 'commits' ? 'active' : ''} to={`/repositories/${repository.id}/commits`}><GitCommitHorizontal size={15} /> Commits</Link>{repository.isOwner && <Link className={active === 'settings' ? 'active' : ''} to={`/repositories/${repository.id}/settings`}><Settings size={15} /> Settings</Link>}</nav>
      {children}
      <footer className="repo-footer"><span>DevSpace repository</span><span>{repository.starCount} stars · {repository.forkCount} forks</span></footer>
    </main>
  </div>
}

function LayoutGlyph() { return <Activity size={15} /> }

function RepositoryListPage() {
  const [repositories, setRepositories] = useState([])
  const [search, setSearch] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()
  const load = useCallback(async () => {
    try { const { data } = await api.get('/repositories', { params: { search } }); setRepositories(data.repositories); setError('') }
    catch (requestError) { setError(getApiError(requestError)) }
  }, [search])
  useEffect(() => { load() }, [load])
  const createDemo = async () => {
    if (busy) return
    setBusy(true)
    try {
      const { data } = await api.post('/repositories', { name: `new-project-${Date.now().toString().slice(-4)}`, description: 'A fresh project, ready to grow.', visibility: 'public', initializeReadme: true })
      navigate(`/repositories/${data.repository.id}`)
    } catch (requestError) { setError(getApiError(requestError)) }
    finally { setBusy(false) }
  }
  return <div className="repo-app"><header className="repo-topbar"><Link className="repo-logo" to="/dashboard"><span><Code2 size={18} /></span> devspace</Link><div className="repo-top-search"><Search size={14} /><span>Search repositories</span><kbd>/</kbd></div><Link className="repo-top-link" to="/dashboard"><LayoutGlyph /> Dashboard</Link><Link className="repo-avatar" to="/dashboard">D</Link></header>
    <main className="repo-list-main"><div className="repo-page-heading"><div><span className="repo-kicker">YOUR PROJECT SPACE</span><h1>Repositories</h1><p>Projects you own and public work from the community.</p></div><Link className="repo-create-button" to="/repositories/new"><Plus size={16} /> New repository</Link></div>
      <div className="repo-list-toolbar"><label className="repo-search-input"><Search size={15} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Find a repository…" /></label><span>{repositories.length} repositories</span></div>
      {error && <div className="repo-error">{error}</div>}
      {repositories.length ? <div className="repo-list">{repositories.map((repo) => <article className="repo-list-card" key={repo.id}><div className="repo-list-card-main"><Link to={`/repositories/${repo.id}`} className="repo-list-icon"><Code2 size={18} /></Link><div className="repo-list-copy"><Link to={`/repositories/${repo.id}`} className="repo-list-name">{repo.owner.name} / {repo.name}</Link><span className={`repo-visibility-badge ${repo.visibility}`}>{repo.visibility === 'private' ? <LockKeyhole size={10} /> : <Globe2 size={10} />}{repo.visibility}</span>{repo.archived && <span className="archived-tag">Archived</span>}<p>{repo.description || 'No description yet.'}</p><div className="repo-list-meta"><span><span className="language-dot" /> JavaScript</span><span><Star size={13} /> {repo.starCount}</span><span><GitFork size={13} /> {repo.forkCount}</span><span>Updated {shortDate(repo.updatedAt)}</span></div></div></div><div className="repo-list-buttons"><button onClick={async () => { try { await api.post(`/repositories/${repo.id}/star`); load() } catch (e) { setError(getApiError(e)) } }}><Star size={13} /> Star</button><button onClick={async () => { try { const { data } = await api.post(`/repositories/${repo.id}/clone`, { name: `${repo.name}-copy` }); navigate(`/repositories/${data.repository.id}`) } catch (e) { setError(getApiError(e)) } }}><GitFork size={13} /> Clone</button></div></article>)}</div> : !error ? <div className="repo-list-empty"><div><BookOpen size={24} /></div><h2>No repositories found</h2><p>{search ? 'Try a different search.' : 'Create your first project repository.'}</p><button onClick={createDemo} disabled={busy}><Plus size={15} /> {busy ? 'Creating…' : 'Create a starter repository'}</button></div> : null}
      <footer className="repo-footer"><span>DevSpace repository space</span><Link to="/dashboard">Back to dashboard</Link></footer>
    </main></div>
}

function NewRepositoryPage() {
  const [form, setForm] = useState({ name: '', description: '', visibility: 'public', initializeReadme: true })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const navigate = useNavigate()
  const submit = async (event) => {
    event.preventDefault(); setSaving(true); setError('')
    try { const { data } = await api.post('/repositories', form); navigate(`/repositories/${data.repository.id}`) }
    catch (requestError) { setError(getApiError(requestError)) }
    finally { setSaving(false) }
  }
  return <div className="repo-app"><header className="repo-topbar"><Link className="repo-logo" to="/dashboard"><span><Code2 size={18} /></span> devspace</Link><span className="repo-top-link">New repository</span></header><main className="new-repo-main"><Link className="repo-back" to="/repositories"><ArrowLeft size={14} /> All repositories</Link><div className="new-repo-title"><span className="repo-kicker">A GOOD HOME FOR YOUR CODE</span><h1>Create a new repository</h1><p>Repositories keep your files and project history together.</p></div>
    <form className="new-repo-form" onSubmit={submit}><div className="form-step"><span className="form-step-number">1</span><div className="form-step-content"><h2>General</h2><label>Repository name <em>*</em><input autoFocus value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="my-awesome-project" required pattern="[A-Za-z0-9_.-]{1,100}" maxLength={100} /></label><small>Use letters, numbers, dots, underscores or hyphens.</small><label>Description <span className="optional-label">Optional</span><input value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="A short description of your project" maxLength={350} /></label><small className="character-count">{form.description.length} / 350 characters</small></div></div>
      <div className="form-step"><span className="form-step-number">2</span><div className="form-step-content"><h2>Configuration</h2><fieldset className="visibility-select"><legend>Choose visibility <em>*</em></legend><label><input type="radio" name="visibility" checked={form.visibility === 'public'} onChange={() => setForm({ ...form, visibility: 'public' })} /><span><Globe2 size={18} /><span><b>Public</b><small>Anyone can find and view this repository.</small></span></span></label><label><input type="radio" name="visibility" checked={form.visibility === 'private'} onChange={() => setForm({ ...form, visibility: 'private' })} /><span><LockKeyhole size={18} /><span><b>Private</b><small>Only you can see this repository.</small></span></span></label></fieldset><label className="readme-option"><span><FileText size={17} /><span><b>Add a README</b><small>Start with a short introduction to your project.</small></span></span><input type="checkbox" checked={form.initializeReadme} onChange={(event) => setForm({ ...form, initializeReadme: event.target.checked })} /></label></div></div>
      {error && <div className="repo-error">{error}</div>}<div className="form-submit-row"><Link to="/repositories">Cancel</Link><button className="repo-create-button" type="submit" disabled={saving}><Plus size={15} /> {saving ? 'Creating…' : 'Create repository'}</button></div>
    </form></main></div>
}

function RepositoryCodePage() {
  const { repositoryId } = useParams()
  const { repository, setRepository, loading, error } = useRepository(repositoryId)
  if (loading) return <PageLoading />
  if (error) return <PageError text={error} />
  return <RepoShell repository={repository} onUpdate={setRepository} active="code"><CodeExplorer repository={repository} /></RepoShell>
}

function CodeExplorer({ repository }) {
  const [tree, setTree] = useState([])
  const [selected, setSelected] = useState('')
  const [content, setContent] = useState('')
  const [isBinary, setIsBinary] = useState(false)
  const [editing, setEditing] = useState(false)
  const [newFile, setNewFile] = useState(false)
  const [newPath, setNewPath] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [gitStatus, setGitStatus] = useState({ branch: repository.defaultBranch, files: [], hasChanges: false, merging: false })
  const [branches, setBranches] = useState([])
  const [branchName, setBranchName] = useState('')
  const [mergeBranch, setMergeBranch] = useState('')
  const [commitMessage, setCommitMessage] = useState('')
  const [diff, setDiff] = useState('')
  const [showDiff, setShowDiff] = useState(false)

  const loadTree = useCallback(async () => {
    const { data } = await api.get(`/repositories/${repository.id}/files/tree`)
    setTree(data.tree)
    if (!selected) {
      const files = flattenFiles(data.tree)
      const initial = files.find((file) => file.path.toLowerCase() === 'readme.md') || files[0]
      if (initial) { setSelected(initial.path); return initial.path }
    }
    return selected
  }, [repository.id, selected])
  const loadGit = useCallback(async () => {
    const [statusResult, branchResult] = await Promise.all([api.get(`/repositories/${repository.id}/git/status`), api.get(`/repositories/${repository.id}/git/branches`)]).catch(() => [null, null])
    if (statusResult) setGitStatus(statusResult.data)
    if (branchResult) setBranches(branchResult.data.branches.length ? branchResult.data.branches : [branchResult.data.current])
  }, [repository.id])
  const loadFile = useCallback(async (filePath) => {
    if (!filePath) return
    setSelected(filePath); setEditing(false); setNewFile(false); setNotice('')
    try { const { data } = await api.get(`/repositories/${repository.id}/files/content`, { params: { path: filePath } }); setContent(data.content); setIsBinary(data.binary) }
    catch (error) { setContent(''); setIsBinary(false); setNotice(getApiError(error)) }
  }, [repository.id])
  useEffect(() => { loadTree().then((firstPath) => { if (firstPath) loadFile(firstPath) }).catch((error) => setNotice(getApiError(error))); loadGit() }, [loadTree, loadGit, loadFile])

  const saveFile = async () => {
    const filePath = newFile ? newPath.trim() : selected
    if (!filePath) { setNotice('Enter a file path first.'); return }
    setBusy(true)
    try {
      await api.put(`/repositories/${repository.id}/files/content`, { path: filePath, content })
      setSelected(filePath); setNewFile(false); setEditing(false); setNotice('Saved. Remember to commit your changes.'); await loadTree(); await loadGit();
    } catch (error) { setNotice(getApiError(error)) }
    finally { setBusy(false) }
  }
  const startNewFile = () => { setNewFile(true); setEditing(true); setNewPath(''); setContent(''); setSelected(''); setNotice('') }
  const deleteFile = async () => {
    if (!selected || !window.confirm(`Delete ${selected}? This removes it from the working tree.`)) return
    try { await api.delete(`/repositories/${repository.id}/files/content`, { params: { path: selected } }); setNotice('File deleted. Commit to save the change in repository history.'); setSelected(''); setContent(''); await loadTree(); await loadGit() }
    catch (error) { setNotice(getApiError(error)) }
  }
  const downloadFile = () => { if (selected) window.location.assign(`${api.defaults.baseURL}/repositories/${repository.id}/files/download?path=${encodeURIComponent(selected)}`) }
  const uploadFile = async (event) => {
    const file = event.target.files?.[0]
    if (!file) return
    if (file.size > 1024 * 1024) { setNotice('Files are limited to 1 MB for now.'); return }
    try {
      const bytes = new Uint8Array(await file.arrayBuffer())
      let binary = ''
      for (let offset = 0; offset < bytes.length; offset += 0x8000) binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000))
      await api.put(`/repositories/${repository.id}/files/content`, { path: file.name, content: btoa(binary), encoding: 'base64' })
      setNotice(`${file.name} uploaded. Commit to save it in repository history.`); await loadTree(); await loadGit()
    } catch (error) { setNotice(getApiError(error)) }
    finally { event.target.value = '' }
  }
  const createBranch = async (event) => { event.preventDefault(); if (!branchName) return; try { await api.post(`/repositories/${repository.id}/git/branches`, { name: branchName }); setBranchName(''); await loadGit(); setNotice('Branch created and checked out.') } catch (error) { setNotice(getApiError(error)) } }
  const checkout = async (event) => { const name = event.target.value; try { await api.post(`/repositories/${repository.id}/git/checkout`, { name }); await loadGit(); setNotice(`Switched to ${name}.`) } catch (error) { setNotice(getApiError(error)) } }
  const commit = async (event) => { event.preventDefault(); try { await api.post(`/repositories/${repository.id}/git/commit`, { message: commitMessage }); setCommitMessage(''); await loadGit(); setNotice('Commit created.') } catch (error) { setNotice(getApiError(error)) } }
  const merge = async (event) => { event.preventDefault(); try { await api.post(`/repositories/${repository.id}/git/merge`, { branch: mergeBranch }); setNotice(`Merged ${mergeBranch}.`); setMergeBranch(''); await loadTree(); await loadGit() } catch (error) { setNotice(`${getApiError(error)}${error.response?.data?.conflicts?.length ? ` Conflicts: ${error.response.data.conflicts.join(', ')}` : ''}`); await loadTree(); await loadGit() } }
  const finishMerge = async () => { try { await api.post(`/repositories/${repository.id}/git/merge/continue`); setNotice('Merge completed.'); await loadGit() } catch (error) { setNotice(getApiError(error)); await loadGit() } }
  const toggleDiff = async () => { if (showDiff) { setShowDiff(false); return } try { const { data } = await api.get(`/repositories/${repository.id}/git/diff`, { params: selected ? { path: selected } : {} }); setDiff(data.diff || 'No differences to show.'); setShowDiff(true) } catch (error) { setNotice(getApiError(error)) } }

  return <div className="code-page">
    <div className="code-toolbar"><div className="branch-picker"><GitBranch size={15} /><select value={gitStatus.branch || repository.defaultBranch} onChange={checkout}>{branches.length ? branches.map((branch) => <option key={branch}>{branch}</option>) : <option>{repository.defaultBranch}</option>}</select><ChevronDown size={13} /></div><span className="repo-branch-count">{branches.length || 1} branch{branches.length === 1 ? '' : 'es'}</span><div className="code-toolbar-actions"><label className="upload-button"><Upload size={14} /> Upload file<input type="file" onChange={uploadFile} /></label><button onClick={startNewFile}><FilePlus2 size={14} /> New file</button></div></div>
    <div className="code-explorer-grid"><aside className="file-explorer"><div className="file-explorer-title"><span><Folder size={15} /> Files</span><button onClick={startNewFile} title="Create a file"><Plus size={15} /></button></div><div className="file-tree"><FileTree items={tree} selected={selected} onSelect={loadFile} /></div></aside>
      <section className="file-content-panel"><div className="file-pathbar"><div className="file-breadcrumb"><BookOpen size={14} />{selected ? selected.split('/').map((part, index, all) => <span key={`${part}-${index}`}>{part}{index < all.length - 1 && <ChevronRight size={12} />}</span>) : <span>Working tree</span>}</div><div className="file-action-buttons">{selected && <><button onClick={() => setEditing(true)} title="Edit file"><Pencil size={14} /></button><button onClick={downloadFile} title="Download"><Download size={14} /></button><button onClick={deleteFile} title="Delete file"><Trash2 size={14} /></button></>}</div></div>
        {newFile && <input className="new-file-path" value={newPath} onChange={(event) => setNewPath(event.target.value)} placeholder="path/to/file.ext" aria-label="New file path" />}
        {editing && !newFile && selected && <div className="editor-tabs"><span><FileText size={13} /> {selected}</span><span>Editing</span></div>}
        <div className={`file-preview ${editing ? 'is-editing' : ''}`}>
          {editing ? <textarea className="code-editor" value={content} onChange={(event) => setContent(event.target.value)} spellCheck="false" aria-label="File contents" />
            : !selected ? <div className="file-empty"><File size={25} /><b>Select a file to view it</b><span>Choose a file from the tree or create a new one.</span></div>
              : isBinary ? <div className="file-empty"><File size={25} /><b>Binary file</b><span>Download this file to view it on your device.</span><button onClick={downloadFile}><Download size={14} /> Download file</button></div>
                : selected.toLowerCase().endsWith('.md') ? <MarkdownPreview source={content} /> : <HighlightedCode source={content} filePath={selected} />}
        </div>
        {editing && <div className="editor-footer"><span>Text files up to 1 MB · UTF-8</span><div><button onClick={() => { setEditing(false); if (newFile) { setNewFile(false); setContent('') } }}>Cancel</button><button className="save-file-button" onClick={saveFile} disabled={busy}><Check size={14} />{busy ? 'Saving…' : 'Save file'}</button></div></div>}
        {notice && <div className="repo-inline-notice" role="status">{notice}</div>}
      </section>
    </div>
    <section className="git-workbench"><div className="git-workbench-heading"><div><span className="repo-kicker">VERSION CONTROL</span><h2>Git workbench</h2></div><span className={`git-status-pill ${gitStatus.hasChanges ? 'has-changes' : ''}`}><CircleDot size={12} />{gitStatus.hasChanges ? `${gitStatus.files.length} changed file${gitStatus.files.length === 1 ? '' : 's'}` : 'Working tree clean'}</span></div>
      <div className="git-workbench-grid"><form className="git-panel" onSubmit={createBranch}><label><GitBranch size={15} /> Create a branch</label><div className="git-inline-form"><input value={branchName} onChange={(event) => setBranchName(event.target.value)} placeholder="feature/my-change" /><button type="submit" disabled={!branchName}><Plus size={13} /> Create</button></div></form>
        <form className="git-panel" onSubmit={merge}><label><GitMerge size={15} /> Merge into {gitStatus.branch || repository.defaultBranch}</label><div className="git-inline-form"><select value={mergeBranch} onChange={(event) => setMergeBranch(event.target.value)}><option value="">Choose a branch</option>{branches.filter((branch) => branch !== gitStatus.branch).map((branch) => <option key={branch}>{branch}</option>)}</select><button type="submit" disabled={!mergeBranch}><GitMerge size={13} /> Merge</button></div></form>
        <form className="git-panel commit-panel" onSubmit={commit}><label><GitCommitHorizontal size={15} /> Commit your changes</label><div className="changed-file-list">{gitStatus.files.length ? gitStatus.files.slice(0, 4).map((file) => <span key={file.path} className={file.conflicted ? 'conflict-file' : ''}><File size={12} />{file.path}{file.conflicted && <b>conflict</b>}</span>) : <span className="clean-status">No pending changes</span>}</div><div className="git-inline-form"><input value={commitMessage} onChange={(event) => setCommitMessage(event.target.value)} placeholder="Describe this change" maxLength={160} /><button type="submit" disabled={!gitStatus.hasChanges || !commitMessage.trim()}><GitCommitHorizontal size={14} /> Commit</button></div>{gitStatus.merging && <button type="button" className="finish-merge-button" onClick={finishMerge}><Check size={13} /> Finish merge</button>}</form>
      </div>
      <div className="git-workbench-bottom"><button onClick={toggleDiff}><Braces size={14} /> {showDiff ? 'Hide diff' : 'View diff'}</button><Link to={`/repositories/${repository.id}/commits`}><GitCommitHorizontal size={14} /> Commit history <ArrowRight size={13} /></Link><span><RefreshCw size={12} /> Git initialized</span></div>
      {showDiff && <pre className="diff-viewer">{diff}</pre>}
    </section>
  </div>
}

function FileTree({ items, selected, onSelect, indent = 0 }) {
  return items.map((item) => <TreeItem key={item.path} item={item} selected={selected} onSelect={onSelect} indent={indent} />)
}

function TreeItem({ item, selected, onSelect, indent }) {
  const [open, setOpen] = useState(true)
  return <div><button className={`file-tree-row ${selected === item.path ? 'is-selected' : ''}`} style={{ paddingLeft: 9 + indent * 13 }} onClick={() => item.type === 'directory' ? setOpen(!open) : onSelect(item.path)}>{item.type === 'directory' ? open ? <ChevronDown size={12} /> : <ChevronRight size={12} /> : <span className="tree-spacer" />}{item.type === 'directory' ? <Folder size={14} /> : item.name.toLowerCase() === 'readme.md' ? <BookOpen size={14} /> : <File size={13} />}<span>{item.name}</span></button>{item.type === 'directory' && open && item.children?.length > 0 && <FileTree items={item.children} selected={selected} onSelect={onSelect} indent={indent + 1} />}</div>
}

function flattenFiles(items, output = []) { items.forEach((item) => { if (item.type === 'file') output.push(item); else flattenFiles(item.children || [], output) }); return output }

function HighlightedCode({ source, filePath }) {
  const language = filePath.split('.').pop()?.toUpperCase() || 'TEXT'
  return <div className="highlighted-code"><div className="code-language-tag">{language}</div><pre>{source.split('\n').map((line, index) => <div className="source-line" key={index}><span className="line-number">{index + 1}</span><code>{colorize(line)}</code></div>)}</pre></div>
}

function colorize(line) {
  const pieces = line.split(/(\/\/.*|#.*|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`[^`]*`|\b(?:const|let|var|function|return|import|from|export|default|if|else|class|new|async|await|true|false|null)\b|\b\d+(?:\.\d+)?\b)/g)
  return pieces.map((piece, index) => {
    let type = ''
    if (/^(\/\/|#)/.test(piece)) type = 'token-comment'
    else if (/^["'`]/.test(piece)) type = 'token-string'
    else if (/^(const|let|var|function|return|import|from|export|default|if|else|class|new|async|await|true|false|null)$/.test(piece)) type = 'token-keyword'
    else if (/^\d/.test(piece)) type = 'token-number'
    return <span className={type} key={index}>{piece}</span>
  })
}

function MarkdownPreview({ source }) {
  const rows = source.split('\n')
  const output = []
  let inCode = false
  let code = []
  let list = []
  const flushList = (key) => { if (list.length) { output.push(<ul key={`list-${key}`}>{list.map((item, index) => <li key={index}>{item}</li>)}</ul>); list = [] } }
  rows.forEach((line, index) => {
    if (line.trim().startsWith('```')) {
      flushList(index)
      if (inCode) { output.push(<pre key={`code-${index}`}><code>{code.join('\n')}</code></pre>); code = [] }
      inCode = !inCode
      return
    }
    if (inCode) { code.push(line); return }
    const heading = line.match(/^(#{1,6})\s+(.*)$/)
    if (heading) { flushList(index); const Tag = `h${heading[1].length}`; output.push(<Tag key={index}>{inlineMarkdown(heading[2])}</Tag>); return }
    if (/^\s*[-*+]\s+/.test(line)) { list.push(inlineMarkdown(line.replace(/^\s*[-*+]\s+/, ''))); return }
    flushList(index)
    if (!line.trim()) return
    if (/^>\s?/.test(line)) { output.push(<blockquote key={index}>{inlineMarkdown(line.replace(/^>\s?/, ''))}</blockquote>); return }
    output.push(<p key={index}>{inlineMarkdown(line)}</p>)
  })
  flushList('end')
  if (inCode && code.length) output.push(<pre key="code-final"><code>{code.join('\n')}</code></pre>)
  return <article className="markdown-preview">{output}</article>
}

function inlineMarkdown(text) {
  return text.split(/(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g).map((part, index) => {
    if (part.startsWith('**')) return <strong key={index}>{part.slice(2, -2)}</strong>
    if (part.startsWith('*')) return <em key={index}>{part.slice(1, -1)}</em>
    if (part.startsWith('`')) return <code key={index}>{part.slice(1, -1)}</code>
    return part
  })
}

function CommitHistoryPage() {
  const { repositoryId } = useParams()
  const { repository, setRepository, loading, error } = useRepository(repositoryId)
  const [commits, setCommits] = useState([])
  const [commitError, setCommitError] = useState('')
  useEffect(() => { api.get(`/repositories/${repositoryId}/git/commits`).then(({ data }) => setCommits(data.commits)).catch((e) => setCommitError(getApiError(e))) }, [repositoryId])
  if (loading) return <PageLoading />
  if (error) return <PageError text={error} />
  return <RepoShell repository={repository} onUpdate={setRepository} active="commits"><section className="commits-panel"><div className="commits-heading"><div><span className="repo-kicker">PROJECT HISTORY</span><h2>Commit history</h2></div><span>{commits.length} recent commits</span></div>{commitError && <div className="repo-error">{commitError}</div>}{commits.length ? <div className="commit-list">{commits.map((commit) => <article className="commit-row" key={commit.hash}><span className="commit-avatar">{commit.author?.slice(0, 1).toUpperCase()}</span><div className="commit-message"><b>{commit.message}</b><span>{commit.author} committed {new Date(commit.date).toLocaleString()}</span></div><code>{commit.shortHash}</code></article>)}</div> : <div className="repo-list-empty"><div><GitCommitHorizontal size={23} /></div><h2>No commits yet</h2><p>Save a file and create your first commit in the Code tab.</p><Link to={`/repositories/${repositoryId}`}>Open code explorer <ArrowRight size={14} /></Link></div>}</section></RepoShell>
}

function RepositorySettingsPage() {
  const { repositoryId } = useParams()
  const { repository, setRepository, loading, error, reload } = useRepository(repositoryId)
  const [description, setDescription] = useState('')
  const [transferEmail, setTransferEmail] = useState('')
  const [notice, setNotice] = useState('')
  const navigate = useNavigate()
  useEffect(() => { if (repository) setDescription(repository.description || '') }, [repository])
  if (loading) return <PageLoading />
  if (error) return <PageError text={error} />
  if (!repository.isOwner) return <PageError text="Only the repository owner can open settings." />
  const update = async (body) => { try { const { data } = await api.patch(`/repositories/${repository.id}`, body); setRepository({ ...repository, ...data.repository }); setNotice('Repository settings saved.') } catch (requestError) { setNotice(getApiError(requestError)) } }
  const archive = async () => { const next = !repository.archived; if (!window.confirm(`${next ? 'Archive' : 'Unarchive'} ${repository.name}?`)) return; try { await api.patch(`/repositories/${repository.id}/archive`, { archived: next }); await reload(); setNotice(next ? 'Repository archived.' : 'Repository unarchived.') } catch (e) { setNotice(getApiError(e)) } }
  const remove = async () => { if (!window.confirm(`Permanently delete ${repository.name} and its files? This cannot be undone.`)) return; try { await api.delete(`/repositories/${repository.id}`); navigate('/repositories') } catch (e) { setNotice(getApiError(e)) } }
  const transfer = async (event) => { event.preventDefault(); if (!window.confirm(`Transfer this repository to ${transferEmail}?`)) return; try { const { data } = await api.post(`/repositories/${repository.id}/transfer`, { email: transferEmail }); setNotice(data.message); navigate('/repositories') } catch (e) { setNotice(getApiError(e)) } }
  return <RepoShell repository={repository} onUpdate={setRepository} active="settings"><section className="settings-panel"><div className="settings-heading"><span className="repo-kicker">REPOSITORY CONTROLS</span><h2>Settings</h2><p>Manage your repository details, access, and lifecycle.</p></div>
    <section className="settings-section"><div><h3>General</h3><p>Update how this repository is described.</p></div><label>Repository name<input value={repository.name} disabled /></label><label>Description<textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={350} rows={3} /></label><button className="settings-save" onClick={() => update({ description })}>Save description</button></section>
    <section className="settings-section settings-row"><div><h3>Visibility</h3><p>{repository.visibility === 'public' ? 'Anyone can see this repository.' : 'Only you can see this repository.'}</p></div><select value={repository.visibility} onChange={(event) => update({ visibility: event.target.value })}><option value="public">Public</option><option value="private">Private</option></select></section>
    <section className="settings-section settings-row"><div><h3>{repository.archived ? 'Unarchive repository' : 'Archive repository'}</h3><p>{repository.archived ? 'Make it active for edits again.' : 'Freeze this repository as read-only.'}</p></div><button className="settings-secondary" onClick={archive}><Archive size={14} />{repository.archived ? 'Unarchive' : 'Archive'}</button></section>
    <section className="settings-section"><div><h3>Transfer ownership</h3><p>Move this repository to another verified DevSpace account.</p></div><form className="settings-transfer" onSubmit={transfer}><input type="email" value={transferEmail} onChange={(event) => setTransferEmail(event.target.value)} placeholder="teammate@example.com" required /><button className="settings-secondary" type="submit"><Users size={14} />Transfer</button></form></section>
    <section className="settings-section danger-zone"><div><h3>Delete this repository</h3><p>Delete the repository and all its files permanently.</p></div><button onClick={remove}><Trash2 size={14} /> Delete repository</button></section>
    {notice && <div className="repo-inline-notice">{notice}</div>}
  </section></RepoShell>
}

function PageLoading() { return <div className="repo-page-loading"><span className="loading-orb" /> Loading repository…</div> }
function PageError({ text }) { return <div className="repo-page-loading"><div className="repo-error-card"><CircleDot size={20} /><b>{text}</b><Link to="/repositories">Back to repositories</Link></div></div> }
function shortDate(value) { return value ? new Date(value).toLocaleDateString(undefined, { month: 'short', year: 'numeric' }) : 'recently' }

export { NewRepositoryPage, RepositoryCodePage, RepositoryListPage, CommitHistoryPage, RepositorySettingsPage }
