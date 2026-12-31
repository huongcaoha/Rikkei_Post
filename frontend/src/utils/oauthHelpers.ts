export type OAuthProvider = 'google' | 'facebook' | 'github';

// Client ID công khai khớp với Google Cloud Console dự án Rikkei_Post (không chứa Secret)
export const DEFAULT_GOOGLE_CLIENT_ID =
  '269560015950-8f10ja2hcr362m1q7jlhu53be7t93vk6.apps.googleusercontent.com';
export const DEFAULT_GITHUB_CLIENT_ID = 'Ov23li7ujz4ZyEXugVa5';
export const DEFAULT_FACEBOOK_APP_ID = '1263761462121053';

export interface ParsedOAuthCallback {
  provider: OAuthProvider | null;
  tokenOrCode: string | null;
  error: string | null;
}

export function buildOAuthRedirectUri(origin: string): string {
  const normalizedOrigin = String(origin || '').trim().replace(/\/+$/, '');
  return `${normalizedOrigin}/login`;
}

export function buildOAuthAuthorizeUrl(
  provider: OAuthProvider,
  origin: string,
  env?: Partial<Record<'VITE_GOOGLE_CLIENT_ID' | 'VITE_GITHUB_CLIENT_ID' | 'VITE_FACEBOOK_APP_ID', string>>
): string {
  const redirectUri = encodeURIComponent(buildOAuthRedirectUri(origin));
  if (provider === 'google') {
    const clientId = (env?.VITE_GOOGLE_CLIENT_ID || '').trim() || DEFAULT_GOOGLE_CLIENT_ID;
    return `https://accounts.google.com/o/oauth2/v2/auth?client_id=${encodeURIComponent(clientId)}&redirect_uri=${redirectUri}&response_type=token&scope=email%20profile&state=google`;
  }
  if (provider === 'github') {
    const clientId = (env?.VITE_GITHUB_CLIENT_ID || '').trim() || DEFAULT_GITHUB_CLIENT_ID;
    return `https://github.com/login/oauth/authorize?client_id=${encodeURIComponent(clientId)}&redirect_uri=${redirectUri}&scope=user:email`;
  }
  const appId = (env?.VITE_FACEBOOK_APP_ID || '').trim() || DEFAULT_FACEBOOK_APP_ID;
  return `https://www.facebook.com/v19.0/dialog/oauth?client_id=${encodeURIComponent(appId)}&redirect_uri=${redirectUri}&response_type=token&scope=email,public_profile&state=facebook`;
}

export function parseOAuthCallbackParams(search: string, hash: string): ParsedOAuthCallback {
  const searchParams = new URLSearchParams(search || '');
  const cleanHash = (hash || '').startsWith('#') ? (hash || '').substring(1) : (hash || '');
  const hashParams = new URLSearchParams(cleanHash);

  const errCode = searchParams.get('error') || hashParams.get('error');
  if (errCode) {
    const desc =
      searchParams.get('error_description') ||
      hashParams.get('error_description') ||
      errCode;
    return {
      provider: null,
      tokenOrCode: null,
      error: `Xác thực OAuth2 bị từ chối hoặc lỗi (${desc}).`,
    };
  }

  const code = searchParams.get('code');
  if (code) {
    return {
      provider: 'github',
      tokenOrCode: code,
      error: null,
    };
  }

  const token = hashParams.get('access_token') || searchParams.get('access_token');
  if (token) {
    const state = hashParams.get('state') || searchParams.get('state');
    const provider: OAuthProvider = state === 'facebook' ? 'facebook' : 'google';
    return {
      provider,
      tokenOrCode: token,
      error: null,
    };
  }

  return { provider: null, tokenOrCode: null, error: null };
}
