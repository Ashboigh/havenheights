import { Module } from '@nestjs/common';

import { AuthModule } from '../auth';
import { BookingsController } from './bookings.controller';
import { BookingsService } from './bookings.service';
import { HoldExpiryWorkerService } from './hold-expiry-worker.service';

@Module({
  imports: [AuthModule],
  controllers: [BookingsController],
  providers: [BookingsService, HoldExpiryWorkerService],
  exports: [BookingsService],
})
export class BookingsModule {}

export { BookingsService };
