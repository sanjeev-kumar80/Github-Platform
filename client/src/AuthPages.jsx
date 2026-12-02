import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Check, Code2, Eye, EyeOff, LockKeyhole, Mail, ShieldCheck, Sparkles } from 'lucide-react'
import { FaGithub } from 'react-icons/fa6'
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
        <div className="art-node art-node-a"><Github size={18} /></div><div className="art-node art-node-b"><ShieldCheck size={18} /></div><div className="art-node art-node-c"><Sparkles size={17} /></div>
        <div className="art-line art-line-a" /><div className="art-line art-line-b" />
      </div>
      <div className="aside-bottom"><span><i /> Private by design</span><span><i /> Made for teams</span><span><i /> Ready to grow</span></div>
    </aside>
  </main>
}

function Notice({ children }) {
  return <div className="auth-notice" role="status"><span><Check size={15} /></span>{children}</div>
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
  const protectedMessage = location.state?.protected ? 'Sign in to continue to your protected workspace.' : ''
  const inform = (provider) => setNotice(`${provider} sign-in is ready to connect to your authentication provider.`)
  return <AuthLayout><AuthHeading eyebrow="Welcome back" title="Sign in to DevSpace" text="Pick up where you left off and keep your projects moving." />
    {protectedMessage && <div className="protected-note"><LockKeyhole size={15} />{protectedMessage}</div>}
    <SocialButtons onClick={inform} />
    <div className="form-divider"><span />or continue with email<span /></div>
    <form className="auth-form" onSubmit={(event) => { event.preventDefault(); setNotice('Sign-in UI is ready. Connect your auth API to enable account access.') }}>
      <Field label="Email address" type="email" placeholder="you@example.com" autoComplete="email" icon={<Mail size={15} />} required />
      <div className="field-label-row"><span>Password</span><Link to={paths.forgot}>Forgot password?</Link></div>
      <PasswordField label="" />
      <label className="check-row"><input type="checkbox" /><span>Keep me signed in</span></label>
      <button className="auth-submit" type="submit">Sign in <ArrowRight size={16} /></button>
    </form>
    {notice && <Notice>{notice}</Notice>}
    <p className="auth-switch">New to DevSpace? <Link to={paths.register}>Create an account <ArrowRight size={14} /></Link></p>
    <FormNote><ShieldCheck size={14} /> Your account details are protected with encryption.</FormNote>
  </AuthLayout>
}

function RegisterPage() {
  const [notice, setNotice] = useState('')
  const inform = (provider) => setNotice(`${provider} sign-up is ready to connect to your authentication provider.`)
  return <AuthLayout><AuthHeading eyebrow="Start building together" title="Create your account" text="Join the community and give your ideas a place to grow." />
    <SocialButtons onClick={inform} />
    <div className="form-divider"><span />or sign up with email<span /></div>
    <form className="auth-form" onSubmit={(event) => { event.preventDefault(); setNotice('Registration UI is ready. Connect your auth API to create accounts.') }}>
      <Field label="Your name" placeholder="Alex Morgan" autoComplete="name" icon={<Code2 size={15} />} required />
      <Field label="Email address" type="email" placeholder="you@example.com" autoComplete="email" icon={<Mail size={15} />} required />
      <PasswordField label="Create a password" autoComplete="new-password" minLength={8} required />
      <FormNote>Use at least 8 characters with a mix of letters and numbers.</FormNote>
      <label className="check-row terms-row"><input type="checkbox" required /><span>I agree to the <a href="#terms">Terms of Service</a> and <a href="#privacy">Privacy Policy</a>.</span></label>
      <button className="auth-submit" type="submit">Create account <ArrowRight size={16} /></button>
    </form>
    {notice && <Notice>{notice}</Notice>}
    <p className="auth-switch">Already have an account? <Link to={paths.login}>Sign in <ArrowRight size={14} /></Link></p>
  </AuthLayout>
}

function ForgotPasswordPage() {
  const [notice, setNotice] = useState('')
  return <AuthLayout><Link className="back-link" to={paths.login}><ArrowLeft size={15} /> Back to sign in</Link><AuthHeading eyebrow="Account recovery" title="Forgot your password?" text="No worries. Enter your email and we’ll show you the next step." />
    <form className="auth-form" onSubmit={(event) => { event.preventDefault(); setNotice('Password reset is ready to connect to your email service.') }}>
      <Field label="Email address" type="email" placeholder="you@example.com" autoComplete="email" icon={<Mail size={15} />} required />
      <button className="auth-submit" type="submit">Continue <ArrowRight size={16} /></button>
    </form>
    {notice && <Notice>{notice}</Notice>}
    <FormNote><LockKeyhole size={14} /> Reset links will be sent securely when email is connected.</FormNote>
  </AuthLayout>
}

function ResetPasswordPage() {
  const [notice, setNotice] = useState('')
  return <AuthLayout><Link className="back-link" to={paths.login}><ArrowLeft size={15} /> Back to sign in</Link><AuthHeading eyebrow="Choose a new password" title="Reset your password" text="Make it strong and memorable. You can use a password manager to help." />
    <form className="auth-form" onSubmit={(event) => { event.preventDefault(); setNotice('Password reset UI is ready to connect to the auth API.') }}>
      <PasswordField label="New password" autoComplete="new-password" minLength={8} required />
      <PasswordField label="Confirm new password" autoComplete="new-password" minLength={8} required />
      <FormNote>At least 8 characters. Longer passphrases are even better.</FormNote>
      <button className="auth-submit" type="submit">Save new password <ArrowRight size={16} /></button>
    </form>
    {notice && <Notice>{notice}</Notice>}
  </AuthLayout>
}

function VerifyEmailPage() {
  const [notice, setNotice] = useState('')
  return <AuthLayout><Link className="back-link" to={paths.register}><ArrowLeft size={15} /> Back to registration</Link>
    <div className="verify-icon"><Mail size={25} /></div>
    <AuthHeading eyebrow="One quick check" title="Verify your email" text="We’ll send a six-digit code to the email address you used to sign up." />
    <form className="auth-form" onSubmit={(event) => { event.preventDefault(); setNotice('Email verification UI is ready to connect to your email service.') }}>
      <Field label="Verification code" inputMode="numeric" maxLength={6} placeholder="Enter 6-digit code" autoComplete="one-time-code" required />
      <button className="auth-submit" type="submit">Verify email <ArrowRight size={16} /></button>
    </form>
    <p className="resend-row">Didn’t get a code? <button type="button" onClick={() => setNotice('Resend is ready to connect to your email service.')}>Resend code</button></p>
    {notice && <Notice>{notice}</Notice>}
  </AuthLayout>
}

function ProtectedPage() {
  const location = useLocation()
  return <AuthLayout mode="protected"><div className="protected-illustration"><div><LockKeyhole size={25} /></div><span /></div><AuthHeading eyebrow="Protected workspace" title="Sign-in required" text="This area is only available to signed-in members. Sign in to continue to your projects." />
    <Link className="auth-submit auth-submit-link" to={paths.login} state={{ protected: true, from: location.pathname }}>Go to sign in <ArrowRight size={16} /></Link>
    <p className="auth-switch protected-switch">New to DevSpace? <Link to={paths.register}>Create an account <ArrowRight size={14} /></Link></p>
    <FormNote><ShieldCheck size={14} /> Protected routes will use your session once authentication is connected.</FormNote>
  </AuthLayout>
}

export { ForgotPasswordPage, LoginPage, ProtectedPage, RegisterPage, ResetPasswordPage, VerifyEmailPage }
