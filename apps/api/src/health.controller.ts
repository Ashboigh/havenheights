import { Controller, Get, Inject, ServiceUnavailableException } from '@nestjs/common';

import type { PrismaClient } from '@stayhub/db';

import { DATABASE_CLIENT } from './modules/database';

@Controller('health')
export class HealthController {
  constructor(@Inject(DATABASE_CLIENT) private readonly db: PrismaClient) {}

  @Get()
  check(): { status: 'ok'; service: 'api' } {
    return { status: 'ok', service: 'api' };
  }

  @Get('live')
  live(): { status: 'ok'; service: 'api' } {
    return { status: 'ok', service: 'api' };
  }

  @Get('ready')
  async ready(): Promise<{ status: 'ok'; service: 'api'; db: 'ok' }> {
    try {
      await this.db.$queryRaw`SELECT 1`;
      return { status: 'ok', service: 'api', db: 'ok' };
    } catch {
      throw new ServiceUnavailableException({
        code: 'NOT_READY',
        message: 'Service is not ready.',
      });
    }
  }
}
