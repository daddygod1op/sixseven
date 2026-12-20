import {
  generateCodeChallenge,
  generateCodeVerifier,
  getSpotifyRedirectUri,
} from './spotifyAuth.ts';

function assert(cond: boolean, msg: string) {
  if (!cond) throw new Error(`Assertion failed: ${msg}`);
}

async function run() {
  // 1. PKCE verifier length and URL-safe character set
  const verifier = generateCodeVerifier(64);
  assert(verifier.length >= 43 && verifier.length <= 128, `Verifier length out of spec: ${verifier.length}`);
  assert(/^[A-Za-z0-9\-_]+$/.test(verifier), 'Verifier must be base64url encoded');

  // 2. PKCE S256 code challenge deterministic & URL-safe
  const challenge1 = await generateCodeChallenge(verifier);
  const challenge2 = await generateCodeChallenge(verifier);
  assert(challenge1 === challenge2, 'Code challenge must be deterministic for same verifier');
  assert(/^[A-Za-z0-9\-_]+$/.test(challenge1), 'Code challenge must be base64url encoded');
  assert(challenge1 !== verifier, 'Code challenge must be hashed, not plain verifier');

  // 3. Default production redirect URI fallback in Node (SSR/test)
  const redirect = getSpotifyRedirectUri();
  assert(redirect === 'https://sixseven-dyd0.onrender.com/callback', `Unexpected redirect URI: ${redirect}`);

  console.log('All spotifyAuth PKCE unit tests passed!');
}

run();
