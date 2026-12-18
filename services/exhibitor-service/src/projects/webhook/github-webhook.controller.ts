import { Controller, Headers, Param, Post, RawBodyRequest, Req, Res } from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { Public } from '../../common/decorators/public.decorator';
import { ParseObjectIdPipe } from '../../common/pipes/parse-object-id.pipe';
import { GithubWebhookService } from './github-webhook.service';

// CONTROLLER for the incoming GitHub webhook. No JWT: GitHub proves who it is with the HMAC signature.
@ApiTags('github-webhook (real-time)')
@Controller('projects')
export class GithubWebhookController {
  constructor(private readonly webhooks: GithubWebhookService) {}

  @Public()
  @Post(':id/github-webhook')
  @ApiOperation({ summary: 'Called by GitHub on every push (signed with the project secret)' })
  @ApiHeader({ name: 'X-GitHub-Event', required: true, description: 'push | ping' })
  @ApiHeader({ name: 'X-GitHub-Delivery', required: false })
  @ApiHeader({ name: 'X-Hub-Signature-256', required: true })
  async receive(
    @Param('id', ParseObjectIdPipe) id: string,
    @Headers('x-github-event') event: string | undefined,
    @Headers('x-github-delivery') deliveryId: string | undefined,
    @Headers('x-hub-signature-256') signature: string | undefined,
    @Req() req: RawBodyRequest<Request>,
    @Res() res: Response,
  ) {
    const result = await this.webhooks.handle(id, { event, deliveryId, signature }, req.rawBody);
    res.status(result.status).json(result.body);
  }
}
