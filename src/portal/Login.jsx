import { useEffect, useState } from 'react';
import { Brand, Clock, Field, ThemeToggle } from './ui';
import { isEmail, isPhone } from './access';
import { ACCOUNT_ROLES } from './data';
import { api } from './api';

// Rename these to the equipment or systems you want shown on the login screen.
const ITEMS = ['Item 1', 'Item 2', 'Item 3'];

// Demo only: statuses on the login screen are random and not connected to real data.
function LiveBoard() {
  const [warnIndex, setWarnIndex] = useState(-1);

  useEffect(() => {
    const timer = setInterval(() => {
      setWarnIndex(Math.random() < 0.5 ? Math.floor(Math.random() * ITEMS.length) : -1);
    }, 2500);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="pt-board" aria-hidden>
      <svg className="pt-wave" viewBox="0 0 300 60" preserveAspectRatio="none">
        <path d="M0 30 Q 12 4 25 30 T 50 30 T 75 30 T 100 30 T 125 30 T 150 30 T 175 30 T 200 30 T 225 30 T 250 30 T 275 30 T 300 30" />
      </svg>
      <div className="pt-units">
        {ITEMS.map((item, i) => (
          <span key={item} className={`pt-unit ${i === warnIndex ? 'warning' : 'normal'}`}>
            <i />
            {item}
          </span>
        ))}
      </div>
      <small>Live status (demo)</small>
    </div>
  );
}

export default function Login({ onLogin, theme, onToggle }) {
  const [mode, setMode] = useState('signin');
  const [form, setForm] = useState({ username: '', password: '', code: '', confirm: '' });
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [req, setReq] = useState({ first: '', last: '', username: '', email: '', phone: '', role: '' });
  const [sent, setSent] = useState(false);
  const setR = (key) => (e) => setReq({ ...req, [key]: e.target.value });
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  const switchMode = (next) => {
    setMode(next);
    setError('');
    setFieldErrors({});
    setSent(false);
    setForm({ username: '', password: '', code: '', confirm: '' });
  };

  const signIn = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const result = await api('/auth/login', {
        method: 'POST',
        body: { username: form.username.trim(), password: form.password },
      });
      onLogin(result.user);
    } catch (requestError) {
      setError(requestError.message);
    }
  };

  const submitRequest = async (e) => {
    e.preventDefault();
    const errors = {};
    const username = req.username.trim().toLowerCase();
    const email = req.email.trim().toLowerCase();
    if (!req.first.trim()) errors.first = 'Enter your first name.';
    if (!req.last.trim()) errors.last = 'Enter your last name.';
    if (!ACCOUNT_ROLES.some(([key]) => key === req.role)) errors.role = 'Choose the role you are requesting.';
    if (!/^[a-z0-9._-]{3,20}$/.test(username))
      errors.username = 'Use 3 to 20 letters, numbers, dots, dashes or underscores.';
    if (!isEmail(email)) errors.email = 'Enter a valid email, like name@company.com.';
    if (!isPhone(req.phone.trim())) errors.phone = 'Enter 10 to 15 digits, for example +1 214 555 0123.';
    setFieldErrors(errors);
    if (Object.keys(errors).length) return;
    setError('');
    try {
      await api('/auth/requests', {
        method: 'POST',
        body: {
        first: req.first.trim(),
        last: req.last.trim(),
        username,
        email,
        phone: req.phone.trim(),
        role: req.role,
        },
      });
      setSent(true);
    } catch (requestError) {
      setError(requestError.message);
    }
  };

  return (
    <div className="pt-login">
      <div className="pt-login-bar">
        <Brand />
        <ThemeToggle theme={theme} onToggle={onToggle} />
      </div>
      <div className="pt-login-body">
        <section className="pt-hero">
          <p className="pt-kicker">
            <i />
            Status: training mode ready
          </p>
          <h1>Power distribution training</h1>
          <p>
            Practise reading equipment status, working alarms and reporting the right action before it counts.
          </p>
          <LiveBoard />
        </section>
        {mode === 'signin' ? (
          <form className="pt-form" onSubmit={signIn}>
            <div className="pt-live">
              <i aria-hidden />
              Facility online <Clock />
            </div>
            <h2>Sign in</h2>
            <label>
              Username
              <input
                autoFocus
                value={form.username}
                onChange={set('username')}
                autoComplete="username"
                required
              />
            </label>
            <label>
              Password
              <input
                type="password"
                value={form.password}
                onChange={set('password')}
                autoComplete="current-password"
                required
              />
            </label>
            {error && (
              <p className="pt-err" role="alert">
                {error}
              </p>
            )}
            <button className="pt-btn" type="submit">
              Sign in
            </button>
            <button type="button" className="pt-link" onClick={() => switchMode('request')}>
              New here? Request an account
            </button>
          </form>
        ) : (
          <form className="pt-form" onSubmit={submitRequest} noValidate>
            <h2>Request an account</h2>
            {sent ? (
              <>
                <p className="pt-empty">
                  Your request was sent to the administrator. You will get an email when it is approved or
                  declined.
                </p>
                <button
                  type="button"
                  className="pt-btn"
                  onClick={() => {
                    setSent(false);
                    switchMode('signin');
                  }}
                >
                  Back to sign in
                </button>
              </>
            ) : (
              <>
                <p className="pt-empty">
                  <b className="pt-req">*</b> Required. An administrator reviews every request.
                </p>
                <Field label="First name" error={fieldErrors.first}>
                  <input autoFocus value={req.first} onChange={setR('first')} autoComplete="given-name" />
                </Field>
                <Field label="Last name" error={fieldErrors.last}>
                  <input value={req.last} onChange={setR('last')} autoComplete="family-name" />
                </Field>
                <Field label="Role" error={fieldErrors.role}>
                  <select value={req.role} onChange={setR('role')}>
                    <option value="">Choose your role</option>
                    {ACCOUNT_ROLES.map(([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Preferred username" error={fieldErrors.username}>
                  <input value={req.username} onChange={setR('username')} autoComplete="off" />
                </Field>
                <Field label="Email" error={fieldErrors.email}>
                  <input
                    type="email"
                    value={req.email}
                    onChange={setR('email')}
                    placeholder="name@company.com"
                    autoComplete="email"
                  />
                </Field>
                <Field label="Phone" error={fieldErrors.phone}>
                  <input
                    type="tel"
                    value={req.phone}
                    onChange={setR('phone')}
                    placeholder="+1 214 555 0123"
                    autoComplete="tel"
                  />
                </Field>
                <button className="pt-btn" type="submit">
                  Submit request
                </button>
                {error && <p className="pt-err" role="alert">{error}</p>}
                <button type="button" className="pt-link" onClick={() => switchMode('signin')}>
                  Back to sign in
                </button>
              </>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
