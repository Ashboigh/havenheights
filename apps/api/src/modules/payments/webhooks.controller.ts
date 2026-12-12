/* eslint-disable @typescript-eslint/no-explicit-any */
import { Body, Controller, Headers, Param, Post } from '@nestjs/common';

// eslint-disable-next-line @typescript-eslint/consistent-type-imports
import { WebhooksService } from './webhooks.service';

@Controller('webhooks')
export class WebhooksController {
  constructor(private readonly webhooks: WebhooksService) {}

  @Post(':provider')
  async receive(
    @Param('provider') provider: string,
    @Body() body: any,
    @Headers('x-paystack-signature') sig?: string,
  ) {
    // signature verification for paystack should use raw body; this is a minimal scaffold.
    void sig;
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
