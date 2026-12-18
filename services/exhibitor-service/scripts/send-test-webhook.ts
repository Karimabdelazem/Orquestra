// Sends a signed, GitHub-style "push" webhook to your running exhibitor-service – no GitHub needed.
// 1) In Swagger: GET /projects/{id}/webhook-setup (as the owner) → copy "secret"
// 2) npm run webhook:test -- <projectId> <secret> ["commit message"] [baseUrl]
// Run it twice with the same delivery id (DELIVERY=x npm run webhook:test ...) to see the duplicate protection.
import { createHmac, randomUUID } from 'crypto';

const [projectId, secret, message = 'feat: live demo commit from the test script', base = 'http://localhost:4009'] = process.argv.slice(2);
if (!projectId || !secret) {
  console.error('Usage: npm run webhook:test -- <projectId> <secret> ["commit message"] [baseUrl]');
  process.exit(1);
}
const repo = process.env.REPO_URL ?? 'https://github.com/msa-students/wattwise';
const body = JSON.stringify({
  ref: 'refs/heads/main',
  repository: { html_url: repo, full_name: repo.replace('https://github.com/', '') },
  head_commit: {
    id: randomUUID().replace(/-/g, ''),
    message,
    url: `${repo}/commit/test`,
    timestamp: new Date().toISOString(),
    author: { name: process.env.AUTHOR ?? 'Test Script' },
  },
});
const signature = `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`;

(async () => {
  const res = await fetch(`${base.replace(/\/+$/, '')}/projects/${projectId}/github-webhook`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-github-event': 'push',
      'x-github-delivery': process.env.DELIVERY ?? randomUUID(),
      'x-hub-signature-256': signature,
    },
    body,
  });
  console.log(res.status, await res.text());
})();
