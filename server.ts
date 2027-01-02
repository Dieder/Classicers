import 'dotenv/config';
import crypto from 'node:crypto';
import path from 'node:path';
import express from 'express';
import cookieParser from 'cookie-parser';
import { createServer as createViteServer } from 'vite';
import {
  SESSION_COOKIE_NAME,
  STATE_COOKIE_NAME,
  consumeOAuthState,
  createOAuthState,
  deleteOAuthSession,
  getConfiguredProviders,
  getOAuthSession,
  getRedirectUri,
  isAllowedRequestOrigin,
  isProviderConfigured,
  renderOAuthCallbackHtml,
  saveOAuthSession,
  type OAuthUserProfile,
  type ThirdPartyProvider,
} from './server/oauthHelpers.ts';

const DISCORD_AUTHORIZE_URL = 'https://discord.com/api/oauth2/authorize';
const DISCORD_TOKEN_URL = 'https://discord.com/api/oauth2/token';
const DISCORD_USER_URL = 'https://discord.com/api/users/@me';

const FACEBOOK_AUTHORIZE_URL = 'https://www.facebook.com/v20.0/dialog/oauth';
const FACEBOOK_TOKEN_URL = 'https://graph.facebook.com/v20.0/oauth/access_token';
const FACEBOOK_USER_URL = 'https://graph.facebook.com/v20.0/me?fields=id,name,email,picture.type(large)';

const app = express();
// Required so Express emits Secure cookies behind the TLS-terminating Nginx reverse proxy
app.set('trust proxy', 1);
app.use(express.json());
app.use(cookieParser());

const BASE_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/',
};

const STATE_COOKIE_BASE = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/auth/callback',
};

function sanitizeAvatarUrl(raw: string | undefined): string {
  if (!raw) return '';
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:') return parsed.toString();
    return '';
  } catch {
    return '';
  }
}

// 1. Report which login providers are properly configured on the server
app.get('/api/auth/providers', (_req, res) => {
  res.json(getConfiguredProviders());
});

// 2. Return the provider authorization URL directly (NEVER open a container route in a popup)
app.get('/api/auth/url/:provider', (req, res) => {
  const rawProvider = req.params['provider'];
  if (rawProvider !== 'discord' && rawProvider !== 'facebook') {
    res.status(400).json({ error: 'Unsupported OAuth provider.' });
    return;
  }
  const provider: ThirdPartyProvider = rawProvider;

  if (!isProviderConfigured(provider)) {
    res.status(400).json({
      error: `${provider === 'discord' ? 'Discord' : 'Facebook'} login is not configured on the server.`,
    });
    return;
  }

  const { state, nonce } = createOAuthState(provider);
  res.cookie(STATE_COOKIE_NAME, nonce, {
    ...STATE_COOKIE_BASE,
    maxAge: 10 * 60 * 1000,
  });

  const redirectUri = getRedirectUri('/auth/callback');

  if (provider === 'discord') {
    const params = new URLSearchParams({
      client_id: (process.env['DISCORD_CLIENT_ID'] || '').trim(),
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'identify email',
      state,
    });
    res.json({ url: `${DISCORD_AUTHORIZE_URL}?${params.toString()}` });
    return;
  }

  const params = new URLSearchParams({
    client_id: (process.env['FACEBOOK_CLIENT_ID'] || '').trim(),
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'public_profile,email',
    state,
  });
  res.json({ url: `${FACEBOOK_AUTHORIZE_URL}?${params.toString()}` });
});

async function exchangeDiscordCode(
  code: string,
  redirectUri: string,
): Promise<{ accessToken: string; profile: OAuthUserProfile }> {
  const tokenResp = await fetch(DISCORD_TOKEN_URL, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: (process.env['DISCORD_CLIENT_ID'] || '').trim(),
      client_secret: (process.env['DISCORD_CLIENT_SECRET'] || '').trim(),
      code,
      redirect_uri: redirectUri,
    }),
  });

  const tokenData = (await tokenResp.json()) as {
    access_token?: string;
    error?: string;
  };
  if (!tokenResp.ok || !tokenData.access_token) {
    throw new Error(tokenData.error || 'Discord token exchange failed');
  }

  const userResp = await fetch(DISCORD_USER_URL, {
    headers: { Authorization: `Bearer ${tokenData.access_token}` },
  });
  const userData = (await userResp.json()) as {
    id?: string;
    username?: string;
    global_name?: string | null;
    email?: string | null;
    avatar?: string | null;
  };
  if (!userResp.ok || !userData.id) {
    throw new Error('Failed to fetch Discord profile');
  }

  const avatarUrl = userData.avatar
    ? `https://cdn.discordapp.com/avatars/${encodeURIComponent(userData.id)}/${encodeURIComponent(userData.avatar)}.png?size=256`
    : '';

  return {
    accessToken: tokenData.access_token,
    profile: {
      uid: `discord_${userData.id}`,
      displayName: userData.global_name || userData.username || 'Discord Player',
      email: userData.email || '',
      photoURL: sanitizeAvatarUrl(avatarUrl),
      provider: 'discord',
    },
  };
}

async function exchangeFacebookCode(
  code: string,
  redirectUri: string,
): Promise<{ accessToken: string; profile: OAuthUserProfile }> {
  const tokenParams = new URLSearchParams({
    client_id: (process.env['FACEBOOK_CLIENT_ID'] || '').trim(),
    client_secret: (process.env['FACEBOOK_CLIENT_SECRET'] || '').trim(),
    redirect_uri: redirectUri,
    code,
  });
  const tokenResp = await fetch(`${FACEBOOK_TOKEN_URL}?${tokenParams.toString()}`, {
    headers: { Accept: 'application/json' },
  });
  const tokenData = (await tokenResp.json()) as {
    access_token?: string;
    error?: { message?: string };
  };
  if (!tokenResp.ok || !tokenData.access_token) {
    throw new Error(tokenData.error?.message || 'Facebook token exchange failed');
  }

  const userResp = await fetch(FACEBOOK_USER_URL, {
    headers: { Authorization: `Bearer ${tokenData.access_token}` },
  });
  const userData = (await userResp.json()) as {
    id?: string;
    name?: string;
    email?: string;
    picture?: { data?: { url?: string } };
  };
  if (!userResp.ok || !userData.id) {
    throw new Error('Failed to fetch Facebook profile');
  }

  return {
    accessToken: tokenData.access_token,
    profile: {
      uid: `facebook_${userData.id}`,
      displayName: userData.name || 'Facebook Player',
      email: userData.email || '',
      photoURL: sanitizeAvatarUrl(userData.picture?.data?.url),
      provider: 'facebook',
    },
  };
}

// 3. OAuth callback handler — register BOTH with and without trailing slash
app.get(['/auth/callback', '/auth/callback/'], async (req, res) => {
  const error = typeof req.query['error'] === 'string' ? req.query['error'] : undefined;
  const code = typeof req.query['code'] === 'string' ? req.query['code'] : undefined;
  const state = typeof req.query['state'] === 'string' ? req.query['state'] : undefined;
  const stateNonce = req.cookies?.[STATE_COOKIE_NAME] as string | undefined;

  res.clearCookie(STATE_COOKIE_NAME, STATE_COOKIE_BASE);

  const provider = consumeOAuthState(state, stateNonce);
  if (error || !code || !provider) {
    res
      .status(400)
      .type('html')
      .send(renderOAuthCallbackHtml(false, error || 'Invalid or expired OAuth state'));
    return;
  }

  if (!isProviderConfigured(provider)) {
    res
      .status(400)
      .type('html')
      .send(renderOAuthCallbackHtml(false, 'Provider is no longer configured', provider));
    return;
  }

  try {
    const redirectUri = getRedirectUri('/auth/callback');
    const exchanged =
      provider === 'discord'
        ? await exchangeDiscordCode(code, redirectUri)
        : await exchangeFacebookCode(code, redirectUri);

    const sessionId = crypto.randomBytes(32).toString('hex');
    saveOAuthSession(sessionId, provider, exchanged.accessToken, exchanged.profile);
    res.cookie(SESSION_COOKIE_NAME, sessionId, {
      ...BASE_COOKIE_OPTIONS,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
    res.type('html').send(renderOAuthCallbackHtml(true, undefined, provider));
  } catch (err) {
    console.error(`OAuth callback error (${provider}):`, err);
    // Avoid 502/503/504 because the Nginx proxy intercepts those codes with warmup.html
    res
      .status(500)
      .type('html')
      .send(renderOAuthCallbackHtml(false, 'Authentication exchange failed', provider));
  }
});

// 4. Current third-party session status (never exposes access tokens to the client)
app.get('/api/auth/status', (req, res) => {
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const session = getOAuthSession(sid);
  if (!session) {
    res.json({ connected: false, user: null });
    return;
  }
  res.json({ connected: true, user: session.profile });
});

// 5. Logout with exact Origin header CSRF check for SameSite=None cookie mutation
app.post('/api/auth/logout', (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin)) {
    res.status(403).json({ error: 'Forbidden origin' });
    return;
  }
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  deleteOAuthSession(sid);
  res.clearCookie(SESSION_COOKIE_NAME, BASE_COOKIE_OPTIONS);
  res.json({ ok: true });
});

async function startServer() {
  const port = Number(process.env['PORT'] || 3000);
  if (process.env['NODE_ENV'] !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve('dist');
    app.use(express.static(distPath));
    app.get(/.*/, (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }
  app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
