import { Module } from '@nestjs/common';

import { AuthModule } from '../auth';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';
import { WebhooksController } from './webhooks.controller';
import { WebhooksService } from './webhooks.service';

@Module({
  imports: [AuthModule],
  controllers: [PaymentsController, WebhooksController],
  providers: [PaymentsService, WebhooksService],
  exports: [PaymentsService],
})
export class PaymentsModule {}

export { PaymentsService };
