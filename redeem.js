(() => {
  const project = 'https://fduumufziwhrmfegpqzw.supabase.co';
  const publicKey = document.querySelector('meta[name="tqt-auth-key"]').content;
  const verifierKey = 'tqt-early-access-pkce';
  const loginBox = document.getElementById('redeem-sign-in');
  const loginForm = document.getElementById('redeem-login');
  const keyForm = document.getElementById('redeem-key-form');
  const accountBox = document.getElementById('redeem-account');
  const status = document.getElementById('redeem-status');
  const result = document.getElementById('redeem-result');
  const output = document.getElementById('redeem-result-key');
  let accessToken;
  let busy = false;

  function setStatus(message) {
    status.textContent = message;
    status.hidden = !message;
  }

  function showAccount(session) {
    accessToken = session?.access_token;
    loginBox.hidden = Boolean(accessToken);
    accountBox.hidden = !accessToken;
    document.getElementById('redeem-email').textContent = session?.user?.email || 'your TQT account';
    result.hidden = true;
    output.textContent = '';
    keyForm.reset();
  }

  async function request(path, payload, token) {
    const response = await fetch(project + path, {
      method: 'POST',
      headers: {
        apikey: publicKey,
        'Content-Type': 'application/json',
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
      },
      body: JSON.stringify(payload),
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(20000),
    });
    const data = response.status === 204 ? {} : await response.json().catch(() => ({}));
    if (response.ok) return data;
    const messages = {
      invalid_credentials: 'Check your TQT email and password. If you use GitHub in the app, continue with GitHub here.',
      email_not_confirmed: 'Confirm your email before signing in. You can request a confirmation email from the desktop app.',
    };
    if (token && response.status === 401) {
      showAccount(null);
      throw new Error('Your session expired. Sign in again to continue.');
    }
    throw new Error(messages[data.error_code] || (response.status === 429
      ? 'Too many requests. Wait a few minutes and try again.'
      : 'The account service couldn’t complete that request. Try again.'));
  }

  async function run(work) {
    if (busy) return;
    busy = true;
    setStatus('');
    const controls = Array.from(document.querySelectorAll('main button'));
    controls.forEach(button => { button.disabled = true; });
    try {
      await work();
    } catch (error) {
      setStatus(error instanceof TypeError || error.name === 'TimeoutError'
        ? 'The account service didn’t respond. Check your connection and try again.'
        : error.message);
    } finally {
      controls.forEach(button => { button.disabled = false; });
      busy = false;
    }
  }

  function acceptSession(session) {
    if (!session?.access_token || !session.user?.id) {
      throw new Error('The account service did not return a sign-in session. Try again.');
    }
    showAccount(session);
  }

  function base64url(buffer) {
    return btoa(String.fromCharCode(...new Uint8Array(buffer)))
      .replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
  }

  async function startGitHub() {
    const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)));
    const challenge = base64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
    sessionStorage.setItem(verifierKey, verifier);
    const parameters = new URLSearchParams({
      provider: 'github',
      redirect_to: new URL(location.pathname, location.origin).href,
      code_challenge: challenge,
      code_challenge_method: 's256',
    });
    location.assign(project + '/auth/v1/authorize?' + parameters);
  }

  async function claim(functionName, payload) {
    if (!accessToken) throw new Error('Sign in to your TQT account first.');
    result.hidden = true;
    output.textContent = '';
    const data = await request('/rest/v1/rpc/' + functionName, payload, accessToken);
    const messages = {
      invalid_format: 'Enter your full Early Access key, including the hyphens if it has them.',
      unavailable: 'That key couldn’t be redeemed on this account. Check the key and sign in with the account it belongs to.',
      try_later: 'Too many key attempts. Wait 15 minutes and try again.',
      already_active: 'This account already has Early Access. Sign in to the desktop app with this account.',
      sold_out: 'All launch giveaway keys have been claimed. You can still redeem a key you were given.',
    };
    if (data.error) throw new Error(messages[data.error] || 'The key could not be redeemed.');
    if (!/^EA[0-9]{3}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(data.key)) {
      throw new Error('The account service did not return a valid key. Try again.');
    }
    keyForm.reset();
    document.getElementById('redeem-result-title').textContent = data.replaced ? 'Replacement key ready' : 'Early Access activated';
    output.textContent = data.key;
    result.hidden = false;
    setStatus('Early Access is active on this account.');
  }

  loginForm.addEventListener('submit', event => {
    event.preventDefault();
    const data = new FormData(loginForm);
    loginForm.elements.password.value = '';
    void run(async () => acceptSession(await request('/auth/v1/token?grant_type=password', {
      email: String(data.get('email')).trim(),
      password: data.get('password'),
    })));
  });
  document.getElementById('redeem-github').addEventListener('click', () => void run(startGitHub));
  document.getElementById('redeem-sign-out').addEventListener('click', () => {
    const token = accessToken;
    showAccount(null);
    void run(() => request('/auth/v1/logout?scope=local', {}, token));
  });
  keyForm.addEventListener('submit', event => {
    event.preventDefault();
    const key = String(new FormData(keyForm).get('key')).trim();
    void run(() => claim('tqq_claim_early_access_key', { p_key: key }));
  });
  document.getElementById('redeem-launch').addEventListener('click', () => {
    void run(() => claim('tqq_claim_launch_key', {}));
  });
  document.getElementById('redeem-copy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(output.textContent);
      setStatus('Key copied.');
    } catch {
      setStatus('Select and copy the key shown below.');
    }
  });

  const callback = new URLSearchParams(location.search);
  if (callback.has('code') || callback.has('error')) {
    history.replaceState(null, '', location.pathname);
    void run(async () => {
      const verifier = sessionStorage.getItem(verifierKey);
      sessionStorage.removeItem(verifierKey);
      const code = callback.get('code');
      if (!verifier || !code || callback.has('error')) {
        throw new Error('GitHub sign-in didn’t complete. Try again or sign in with email.');
      }
      acceptSession(await request('/auth/v1/token?grant_type=pkce', {
        auth_code: code, code_verifier: verifier,
      }));
    });
  }
})();
