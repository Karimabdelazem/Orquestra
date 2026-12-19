import { isValidGithubSignature, normalizeRepoUrl, signGithubPayload } from '../services/exhibitor-service/src/projects/webhook/github-signature';

describe('GitHub signature', () => {
  const body = Buffer.from('{"zen":"Keep it logically awesome."}');

  it('matches the example from the GitHub docs', () => {
    // https://docs.github.com/en/webhooks/using-webhooks/validating-webhook-deliveries#testing-the-webhook-payload-validation
    expect(signGithubPayload('Hello, World!', "It's a Secret to Everybody")).toBe(
      'sha256=757107ea0eb2509fc211221cce984b8a37570b6d7586c22c46f4379c8b043e17',
    );
  });

  it('accepts the right signature and rejects anything else', () => {
    const sig = signGithubPayload(body, 's3cret');
    expect(isValidGithubSignature(body, 's3cret', sig)).toBe(true);
    expect(isValidGithubSignature(body, 'wrong', sig)).toBe(false);
    expect(isValidGithubSignature(Buffer.from(body.toString() + ' '), 's3cret', sig)).toBe(false);
    expect(isValidGithubSignature(body, 's3cret', undefined)).toBe(false);
    expect(isValidGithubSignature(body, 's3cret', 'sha1=abc')).toBe(false);
  });

  it('normalizes repository URLs', () => {
    expect(normalizeRepoUrl('https://github.com/Org/Repo.git/')).toBe('github.com/org/repo');
    expect(normalizeRepoUrl('https://www.github.com/org/repo')).toBe('github.com/org/repo');
  });
});
