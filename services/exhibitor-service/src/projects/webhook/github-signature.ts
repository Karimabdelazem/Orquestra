import { createHmac, timingSafeEqual } from 'crypto';

/** GitHub's X-Hub-Signature-256 value for a body: "sha256=" + HMAC-SHA256(body, secret) in hex. */
export function signGithubPayload(body: Buffer | string, secret: string): string {
  return `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`;
}

/** Constant-time check, so an attacker cannot guess the signature byte by byte from response times. */
export function isValidGithubSignature(body: Buffer, secret: string, header: string | undefined): boolean {
  if (!header || !header.startsWith('sha256=')) return false;
  const expected = Buffer.from(signGithubPayload(body, secret));
  const given = Buffer.from(header);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/** "https://github.com/Org/Repo.git/" → "github.com/org/repo" – to compare a push's repository with the project. */
export function normalizeRepoUrl(url?: string | null): string {
  return (url ?? '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .replace(/\/+$/, '')
    .replace(/\.git$/, '');
}
