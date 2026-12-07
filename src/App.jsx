import { useEffect, useState } from 'react';
import { StoreProvider } from './portal/store';
import { Top } from './portal/ui';
import { api } from './portal/api';
import Login from './portal/Login';
import ChangePassword from './portal/ChangePassword';
import Admin from './portal/Admin';
import Instructor from './portal/Instructor';
import Student from './portal/Student';
import Viewer from './portal/Viewer';

const PAGES = { admin: Admin, instructor: Instructor, student: Student, viewer: Viewer };

function Shell() {
  const [user, setUser] = useState(null);
  const [checkingSession, setCheckingSession] = useState(true);
  const [authError, setAuthError] = useState('');
  const [theme, setTheme] = useState(() => localStorage.getItem('equnix-theme') || 'dark');

  useEffect(() => {
    localStorage.setItem('equnix-theme', theme);
  }, [theme]);

  useEffect(() => {
    let active = true;
    api('/auth/session')
      .then(({ user: current }) => {
        if (active) setUser(current);
      })
      .catch((error) => {
        if (active) setAuthError(error.message);
      })
      .finally(() => {
        if (active) setCheckingSession(false);
      });
    return () => { active = false; };
  }, []);

  const toggleTheme = () => setTheme(theme === 'dark' ? 'light' : 'dark');
  const signIn = (signedInUser) => {
    setAuthError('');
    setUser(signedInUser);
  };
  const signOut = async () => {
    try {
      await api('/auth/logout', { method: 'POST' });
      setAuthError('');
    } catch (error) {
      setAuthError(error.message);
    }
    setUser(null);
  };

  const Page = user && PAGES[user.role];
  let content;
  if (checkingSession) content = <div className="pt-root" data-theme={theme}><p className="pt-empty">Checking sign-in…</p></div>;
  else if (!user) content = <Login onLogin={signIn} theme={theme} onToggle={toggleTheme} />;
  else if (user.mustChange) {
    content = (
      <ChangePassword
        user={user}
        onOut={signOut}
        onChanged={() => setUser({ ...user, mustChange: false })}
      />
    );
  }
  else {
    content = (
      <div className="pt">
        <Top user={user} onOut={signOut} theme={theme} onToggle={toggleTheme} />
        <Page user={user} />
      </div>
    );
  }
  return (
    <div className="pt-root" data-theme={theme}>
      {authError && <p className="pt-err" role="alert">{authError}</p>}
      {content}
    </div>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <Shell />
    </StoreProvider>
  );
}
