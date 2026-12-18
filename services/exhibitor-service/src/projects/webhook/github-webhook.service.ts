import { HttpStatus, Injectable, Logger, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Prisma } from '../../generated/prisma/client';
import { isUniqueViolation } from '../../common/prisma-errors';
import { PrismaService } from '../../prisma/prisma.service';
import { isValidGithubSignature, normalizeRepoUrl } from './github-signature';

export interface WebhookHeaders {
  event?: string; // X-GitHub-Event
  deliveryId?: string; // X-GitHub-Delivery
  signature?: string; // X-Hub-Signature-256
}

export interface WebhookResult {
  status: HttpStatus;
  body: Record<string, unknown>;
}

interface PushPayload {
  ref?: string;
  after?: string;
  repository?: { html_url?: string; full_name?: string };
  head_commit?: { id?: string; message?: string; url?: string; timestamp?: string; author?: { name?: string; username?: string } } | null;
}

// How long a GitHub delivery id is remembered to ignore redeliveries (replaces MongoDB's TTL index).
const DELIVERY_RETENTION_MS = 30 * 24 * 3600 * 1000;

// REAL-TIME FEATURE (Webhooks): GitHub calls us the moment an exhibitor pushes code.
// 1) verify the HMAC signature with the project's own secret  2) ignore redeliveries (idempotency)
// 3) save the latest commit on the project  4) optionally ask the frontend to re-render the ISR page now.
@Injectable()
export class GithubWebhookService {
  private readonly logger = new Logger('GithubWebhook');
  private readonly revalidateUrl: string;
  private readonly revalidateSecret: string;

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService,
  ) {
    this.revalidateUrl = config.get<string>('FRONTEND_REVALIDATE_URL') ?? '';
    this.revalidateSecret = config.get<string>('REVALIDATE_SECRET') ?? '';
  }

  async handle(projectId: string, headers: WebhookHeaders, rawBody: Buffer | undefined): Promise<WebhookResult> {
    const project = await this.prisma.project.findUnique({ where: { id: projectId } });
    if (!project || !project.webhookSecret) {
      throw new NotFoundException({ code: 'WEBHOOK_NOT_CONFIGURED', message: 'No webhook is configured for this project' });
    }
    if (!rawBody || !isValidGithubSignature(rawBody, project.webhookSecret, headers.signature)) {
      throw new UnauthorizedException({ code: 'INVALID_SIGNATURE', message: 'Webhook signature does not match' });
    }

    if (headers.event === 'ping') return { status: HttpStatus.OK, body: { ok: true, message: 'pong – webhook connected' } };
    if (headers.event !== 'push') return { status: HttpStatus.ACCEPTED, body: { ignored: true, reason: `event "${headers.event}" is not used` } };

    // Idempotency: GitHub may deliver the same event twice (retries / "Redeliver" button).
    if (headers.deliveryId) {
      // Opportunistic cleanup: rows older than the retention window are no longer needed.
      await this.prisma.webhookDelivery.deleteMany({
        where: { receivedAt: { lt: new Date(Date.now() - DELIVERY_RETENTION_MS) } },
      });
      try {
        await this.prisma.webhookDelivery.create({ data: { deliveryId: headers.deliveryId, projectId, event: headers.event } });
      } catch (err) {
        if (isUniqueViolation(err)) return { status: HttpStatus.OK, body: { duplicate: true } };
        throw err;
      }
    }

    const payload = JSON.parse(rawBody.toString('utf8')) as PushPayload;
    const pushedRepo = normalizeRepoUrl(payload.repository?.html_url);
    if (project.githubRepoUrl && pushedRepo && pushedRepo !== normalizeRepoUrl(project.githubRepoUrl)) {
      return { status: HttpStatus.ACCEPTED, body: { ignored: true, reason: 'push is from a different repository' } };
    }
    const commit = payload.head_commit;
    if (!commit) return { status: HttpStatus.ACCEPTED, body: { ignored: true, reason: 'push without commits (e.g. branch deleted)' } };

    const at = commit.timestamp ? new Date(commit.timestamp) : new Date();
    const lastCommit = {
      sha: commit.id?.slice(0, 7) ?? null,
      message: (commit.message ?? '').split('\n')[0].slice(0, 200),
      author: commit.author?.name ?? commit.author?.username ?? 'unknown',
      url: commit.url ?? null,
      at: at.toISOString(),
      branch: payload.ref?.replace('refs/heads/', '') ?? null,
    };
    // Atomic increment: two pushes arriving together can never lose a count.
    const updated = await this.prisma.project.update({
      where: { id: projectId },
      data: {
        lastCommit: lastCommit as unknown as Prisma.InputJsonValue,
        lastActivityAt: new Date(),
        pushCount: { increment: 1 },
      },
    });
    this.logger.log(`push on project ${projectId}: ${lastCommit.sha} "${lastCommit.message}"`);
    void this.revalidateProjectPage(projectId);
    return { status: HttpStatus.OK, body: { updated: true, lastCommit: updated.lastCommit } };
  }

  /** On-demand ISR: tell Next.js to rebuild /projects/:id right now (best effort, never blocks GitHub). */
  private async revalidateProjectPage(projectId: string) {
    if (!this.revalidateUrl) return;
    try {
      await fetch(this.revalidateUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-revalidate-secret': this.revalidateSecret },
        body: JSON.stringify({ paths: [`/projects/${projectId}`, '/projects'] }),
        signal: AbortSignal.timeout(3000),
      });
    } catch (err) {
      this.logger.warn(`revalidate failed: ${(err as Error).message}`);
    }
  }
}
