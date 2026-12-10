import { SetMetadata } from '@nestjs/common';

export const ALLOW_PENDING_2FA_KEY = 'allowPendingTwoFactor';

/**
 * Marks a route as accessible to authenticated staff who have not completed
 * 2FA yet (P0-31). Used for enrol/confirm/verify so enforcement does not lock
 * users out of enrolling.
 */
export const AllowPendingTwoFactor = () => SetMetadata(ALLOW_PENDING_2FA_KEY, true);
