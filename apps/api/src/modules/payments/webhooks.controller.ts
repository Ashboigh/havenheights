/* eslint-disable @typescript-eslint/no-explicit-any */
import { BadRequestException, Body, Controller, Headers, Param, Post, Req } from '@nestjs/common';

// eslint-disable-next-line @typescript-eslint/consistent-type-imports
import { WebhooksService } from './webhooks.service';

@Controller('webhooks')
export class WebhooksController {
  constructor(private readonly webhooks: WebhooksService) {}

  @Post(':provider')
  async receive(
    @Param('provider') provider: string,
    @Body() body: any,
    @Req() req: any,
    @Headers('x-paystack-signature') sig?: string,
  ) {
    if (provider === 'paystack') {
      const raw = req?.rawBody?.toString('utf8') ?? JSON.stringify(body ?? {});
      const ok = this.webhooks.verifyPaystackSignature(
        raw,
        sig,
        process.env.PAYSTACK_SECRET_KEY ?? '',
      );
      if (!ok)
        throw new BadRequestException({
          code: 'INVALID_SIGNATURE',
          message: 'Invalid webhook signature',
        });
    }
    const eventId = String(
      body?.id ??
        body?.data?.id ??
        body?.event_id ??
        body?.reference ??
        `${provider}-${Date.now()}`,
    );
    return this.webhooks.receive(provider, eventId, body ?? {});
  }
}
