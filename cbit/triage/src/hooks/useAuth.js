// Central auth — stores JWT token + user profile in sessionStorage

export function getToken() {
  try { return sessionStorage.getItem('ahta_token') || null; }
  catch { return null; }
}

export function getUser() {
  try {
    const raw = sessionStorage.getItem('ahta_user');
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

export function setSession(token, user) {
  sessionStorage.setItem('ahta_token', token);
  sessionStorage.setItem('ahta_user', JSON.stringify(user));
}

// Keep setUser for backward compat
export function setUser(user) {
  sessionStorage.setItem('ahta_user', JSON.stringify(user));
}

export function clearUser() {
  sessionStorage.removeItem('ahta_token');
  sessionStorage.removeItem('ahta_user');
}

export function isLoggedIn() {
  return !!getToken() && !!getUser();
}

export function isAdmin() {
  const u = getUser();
  return u?.role === 'Admin' || u?.role === 'admin';
}

export function isDoctor() {
  const u = getUser();
  return u?.role === 'Doctor' || u?.role === 'doctor';
}
