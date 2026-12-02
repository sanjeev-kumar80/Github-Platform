import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Check, Code2, Eye, EyeOff, LockKeyhole, Mail, ShieldCheck, Sparkles } from 'lucide-react'
import { FaGithub } from 'react-icons/fa6'
import api, { getApiError } from './api.js'
import './AuthPages.css'

const paths = {
  login: '/login', register: '/register', forgot: '/forgot-password',
  reset: '/reset-password', verify: '/verify-email',
}

function Brand() {
  return <Link className="auth-brand" to="/" aria-label="DevSpace home"><span className="auth-brand-mark"><Code2 size={19} strokeWidth={2.5} /></span><span>devspace</span></Link>
}

function AuthLayout({ children, mode = 'auth' }) {
  return <main className={`auth-shell${mode === 'protected' ? ' auth-shell-protected' : ''}`}>
    <section className="auth-panel">
      <div className="auth-panel-header"><Brand /><span className="secure-label"><ShieldCheck size={14} /> Secure workspace</span></div>
      <div className="auth-content">{children}</div>
      <div className="auth-panel-footer"><span>© 2026 DevSpace</span><span>Privacy&nbsp;&nbsp; · &nbsp;&nbsp;Terms</span></div>
    </section>
    <aside className="auth-aside">
      <div className="aside-grid" />
      <div className="aside-topline"><span className="aside-live-dot" /> YOUR WORK, IN GOOD COMPANY</div>
      <div className="aside-message"><span className="aside-kicker"><Sparkles size={14} /> A calmer way to create</span><h2>Build boldly.<br /><span>Belong here.</span></h2><p>Bring your best ideas to a space designed for thoughtful collaboration and work you’re proud to share.</p></div>
      <div className="aside-art" aria-hidden="true">
        <div className="art-orbit art-orbit-a" /><div className="art-orbit art-orbit-b" />
        <div className="art-core"><Code2 size={34} strokeWidth={1.7} /></div>
        <div className="art-node art-node-a"><FaGithub size={18} /></div><div className="art-node art-node-b"><ShieldCheck size={18} /></div><div className="art-node art-node-c"><Sparkles size={17} /></div>
        <div className="art-line art-line-a" /><div className="art-line art-line-b" />
      </div>
      <div className="aside-bottom"><span><i /> Private by design</span><span><i /> Made for teams</span><span><i /> Ready to grow</span></div>
    </aside>
  </main>
}

function Notice({ children, variant = 'info' }) {
  return <div className={`auth-notice auth-notice-${variant}`} role="status"><span><Check size={15} /></span>{children}</div>
}

function GoogleIcon() { return <span className="google-g" aria-hidden="true">G</span> }

function SocialButtons({ onClick }) {
  return <div className="social-row"><button type="button" className="social-button" onClick={() => onClick('Google')}><GoogleIcon /> Continue with Google</button><button type="button" className="social-button social-github" onClick={() => onClick('GitHub')}><FaGithub size={17} /> GitHub</button></div>
}

function AuthHeading({ eyebrow, title, text }) {
  return <div className="auth-heading"><span className="auth-eyebrow">{eyebrow}</span><h1>{title}</h1><p>{text}</p></div>
}

function Field({ label, type = 'text', placeholder, autoComplete, icon, right, ...props }) {
  return <label className="auth-field"><span>{label}</span><span className="auth-input-wrap">{icon && <i className="input-icon">{icon}</i>}<input type={type} placeholder={placeholder} autoComplete={autoComplete} {...props} />{right}</span></label>
}

function PasswordField({ label = 'Password', autoComplete = 'current-password', ...props }) {
  const [visible, setVisible] = useState(false)
  return <Field label={label} type={visible ? 'text' : 'password'} placeholder="Enter your password" autoComplete={autoComplete} icon={<LockKeyhole size={15} />} right={<button className="password-toggle" type="button" onClick={() => setVisible(!visible)} aria-label={visible ? 'Hide password' : 'Show password'}>{visible ? <EyeOff size={16} /> : <Eye size={16} />}</button>} {...props} />
}

function FormNote({ children }) { return <p className="form-note">{children}</p> }

function LoginPage() {
  const [notice, setNotice] = useState('')
  const location = useLocation()
  const navigate = useNavigate()
  const protectedMessage = location.state?.protected ? 'Sign in to continue to your protected workspace.' : ''
  const inform = (provider) => setNotice(`${provider} sign-in needs OAuth app credentials configured on the server.`)
  const submit = async (event) => {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    try {
      await api.post('/auth/login', { email: fields.get('email'), password: fields.get('password') })
      navigate(location.state?.from || '/dashboard', { replace: true })
    } catch (error) {
      if (error.response?.data?.code === 'EMAIL_NOT_VERIFIED') {
        navigate(`/verify-email?email=${encodeURIComponent(error.response.data.email)}`)
        return
      }
      setNotice(getApiError(error))
    }
  }
  return <AuthLayout><AuthHeading eyebrow="Welcome back" title="Sign in to DevSpace" text="Pick up where you left off and keep your projects moving." />
    {location.state?.message && <Notice>{location.state.message}</Notice>}
    {protectedMessage && <div className="protected-note"><LockKeyhole size={15} />{protectedMessage}</div>}
    <SocialButtons onClick={inform} />
    <div className="form-divider"><span />or continue with email<span /></div>
    <form className="auth-form" onSubmit={submit}>
      <Field label="Email address" name="email" type="email" placeholder="you@example.com" autoComplete="email" icon={<Mail size={15} />} required />
      <div className="field-label-row"><span>Password</span><Link to={paths.forgot}>Forgot password?</Link></div>
      <PasswordField label="" name="password" />
      <label className="check-row"><input type="checkbox" /><span>Keep me signed in</span></label>
      <button className="auth-submit" type="submit">Sign in <ArrowRight size={16} /></button>
    </form>
    {notice && <Notice variant="error">{notice}</Notice>}
    <p className="auth-switch">New to DevSpace? <Link to={paths.register}>Create an account <ArrowRight size={14} /></Link></p>
    <FormNote><ShieldCheck size={14} /> Your account details are protected with encryption.</FormNote>
  </AuthLayout>
}

function RegisterPage() {
  const [notice, setNotice] = useState('')
  const navigate = useNavigate()
  const inform = (provider) => setNotice(`${provider} sign-up needs OAuth app credentials configured on the server.`)
  const submit = async (event) => {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    try {
      const { data } = await api.post('/auth/register', { name: fields.get('name'), email: fields.get('email'), password: fields.get('password') })
      navigate(`/verify-email?email=${encodeURIComponent(data.email)}`, { state: { devCode: data.devCode } })
    } catch (error) { setNotice(getApiError(error)) }
  }
  return <AuthLayout><AuthHeading eyebrow="Start building together" title="Create your account" text="Join the community and give your ideas a place to grow." />
    <SocialButtons onClick={inform} />
    <div className="form-divider"><span />or sign up with email<span /></div>
    <form className="auth-form" onSubmit={submit}>
      <Field label="Your name" name="name" placeholder="Alex Morgan" autoComplete="name" icon={<Code2 size={15} />} required />
      <Field label="Email address" name="email" type="email" placeholder="you@example.com" autoComplete="email" icon={<Mail size={15} />} required />
      <PasswordField label="Create a password" name="password" autoComplete="new-password" minLength={8} required />
      <FormNote>Use at least 8 characters with a mix of letters and numbers.</FormNote>
      <label className="check-row terms-row"><input type="checkbox" required /><span>I agree to the <a href="#terms">Terms of Service</a> and <a href="#privacy">Privacy Policy</a>.</span></label>
      <button className="auth-submit" type="submit">Create account <ArrowRight size={16} /></button>
    </form>
    {notice && <Notice variant="error">{notice}</Notice>}
    <p className="auth-switch">Already have an account? <Link to={paths.login}>Sign in <ArrowRight size={14} /></Link></p>
  </AuthLayout>
}

function ForgotPasswordPage() {
  const [notice, setNotice] = useState('')
  const [resetUrl, setResetUrl] = useState('')
  const submit = async (event) => {
    event.preventDefault()
    const email = new FormData(event.currentTarget).get('email')
    try {
      const { data } = await api.post('/auth/forgot-password', { email })
      setNotice(data.message)
      if (data.devResetUrl) setResetUrl(data.devResetUrl)
    } catch (error) { setNotice(getApiError(error)) }
  }
  return <AuthLayout><Link className="back-link" to={paths.login}><ArrowLeft size={15} /> Back to sign in</Link><AuthHeading eyebrow="Account recovery" title="Forgot your password?" text="No worries. Enter your email and we’ll show you the next step." />
    <form className="auth-form" onSubmit={submit}>
      <Field label="Email address" name="email" type="email" placeholder="you@example.com" autoComplete="email" icon={<Mail size={15} />} required />
      <button className="auth-submit" type="submit">Continue <ArrowRight size={16} /></button>
    </form>
    {notice && <Notice>{notice}{resetUrl && <> <a href={resetUrl}>Open reset form</a></>}</Notice>}
    <FormNote><LockKeyhole size={14} /> Reset links will be sent securely when email is connected.</FormNote>
  </AuthLayout>
}

function ResetPasswordPage() {
  const [notice, setNotice] = useState('')
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const submit = async (event) => {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const password = fields.get('password')
    if (password !== fields.get('confirmPassword')) { setNotice('The passwords do not match.'); return }
    try {
      const { data } = await api.post('/auth/reset-password', { token: searchParams.get('token'), password })
      navigate(paths.login, { replace: true, state: { message: data.message } })
    } catch (error) { setNotice(getApiError(error)) }
  }
  return <AuthLayout><Link className="back-link" to={paths.login}><ArrowLeft size={15} /> Back to sign in</Link><AuthHeading eyebrow="Choose a new password" title="Reset your password" text="Make it strong and memorable. You can use a password manager to help." />
    <form className="auth-form" onSubmit={submit}>
      <PasswordField label="New password" name="password" autoComplete="new-password" minLength={8} required />
      <PasswordField label="Confirm new password" name="confirmPassword" autoComplete="new-password" minLength={8} required />
      <FormNote>At least 8 characters. Longer passphrases are even better.</FormNote>
      <button className="auth-submit" type="submit">Save new password <ArrowRight size={16} /></button>
    </form>
    {notice && <Notice variant="error">{notice}</Notice>}
  </AuthLayout>
}

function VerifyEmailPage() {
  const [notice, setNotice] = useState('')
  const [searchParams] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const email = searchParams.get('email') || ''
  const submit = async (event) => {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    try {
      await api.post('/auth/verify-email', { email: fields.get('email'), code: fields.get('code') })
      navigate(paths.login, { replace: true, state: { message: 'Email verified. You can now sign in.' } })
    } catch (error) { setNotice(getApiError(error)) }
  }
  const resend = async () => {
    if (!email) { setNotice('Enter the account email in the field above first.'); return }
    try {
      const { data } = await api.post('/auth/resend-verification', { email })
      setNotice(data.devCode ? `Development verification code: ${data.devCode}` : data.message)
    } catch (error) { setNotice(getApiError(error)) }
  }
  return <AuthLayout><Link className="back-link" to={paths.register}><ArrowLeft size={15} /> Back to registration</Link>
    <div className="verify-icon"><Mail size={25} /></div>
    <AuthHeading eyebrow="One quick check" title="Verify your email" text="We’ll send a six-digit code to the email address you used to sign up." />
    <form className="auth-form" onSubmit={submit}>
      <Field label="Email address" name="email" type="email" defaultValue={email} placeholder="you@example.com" autoComplete="email" required />
      <Field label="Verification code" name="code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} defaultValue={location.state?.devCode || ''} placeholder="Enter 6-digit code" autoComplete="one-time-code" required />
      <button className="auth-submit" type="submit">Verify email <ArrowRight size={16} /></button>
    </form>
    <p className="resend-row">Didn’t get a code? <button type="button" onClick={resend}>Resend code</button></p>
    {notice && <Notice>{notice}</Notice>}
  </AuthLayout>
}

function ProtectedPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const [user, setUser] = useState(null)
  const [checking, setChecking] = useState(true)
  useEffect(() => {
    api.get('/auth/me').then(({ data }) => setUser(data.user)).catch(() => setUser(null)).finally(() => setChecking(false))
  }, [])
  const signOut = async () => { await api.post('/auth/logout').catch(() => {}); setUser(null); navigate(paths.login) }
  if (checking) return <AuthLayout><AuthHeading eyebrow="Protected workspace" title="Checking your session…" text="Please wait while we securely check your sign-in." /></AuthLayout>
  if (user) return <AuthLayout mode="protected"><div className="protected-illustration"><div><ShieldCheck size={25} /></div><span /></div><AuthHeading eyebrow="Protected workspace" title={`Welcome, ${user.name}`} text={`You are signed in as ${user.email}. This is your protected workspace area.`} /><button className="auth-submit" type="button" onClick={signOut}>Sign out <ArrowRight size={16} /></button><p className="auth-switch"><Link to="/">Return to DevSpace home</Link></p></AuthLayout>
  return <AuthLayout mode="protected"><div className="protected-illustration"><div><LockKeyhole size={25} /></div><span /></div><AuthHeading eyebrow="Protected workspace" title="Sign-in required" text="This area is only available to signed-in members. Sign in to continue to your projects." />
    <Link className="auth-submit auth-submit-link" to={paths.login} state={{ protected: true, from: location.pathname }}>Go to sign in <ArrowRight size={16} /></Link>
    <p className="auth-switch protected-switch">New to DevSpace? <Link to={paths.register}>Create an account <ArrowRight size={14} /></Link></p>
    <FormNote><ShieldCheck size={14} /> Sign in to access protected workspace pages.</FormNote>
  </AuthLayout>
}

export { ForgotPasswordPage, LoginPage, ProtectedPage, RegisterPage, ResetPasswordPage, VerifyEmailPage }
