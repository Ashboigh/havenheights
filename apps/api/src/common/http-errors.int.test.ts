import { BadRequestException, Controller, Get, Module, NotFoundException } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { describe, expect, it, beforeAll, afterAll } from 'vitest';

import { CorrelationIdMiddleware } from './correlation-id.middleware';
import { HttpErrorFilter } from './http-exception.filter';

@Controller('boom')
class BoomController {
  @Get('bad-request')
  badRequest(): never {
    throw new BadRequestException({
      code: 'VALIDATION_FAILED',
      message: 'Bad input.',
      details: { field: 'name' },
    });
  }

  @Get('not-found')
  notFound(): never {
    throw new NotFoundException({ code: 'NOT_FOUND', message: 'Nope.' });
  }

  @Get('unexpected')
  unexpected(): never {
    throw new Error('secret stack detail');
  }
}

@Module({ controllers: [BoomController] })
class TestModule {}

describe('HTTP error format (P0-35)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [TestModule] }).compile();
    app = moduleRef.createNestApplication();
    const correlation = new CorrelationIdMiddleware();
    app.use(correlation.use.bind(correlation));
    app.useGlobalFilters(new HttpErrorFilter());
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('wraps known errors in the docs/08 envelope with correlation id', async () => {
    const res = await request(app.getHttpServer())
      .get('/boom/bad-request')
      .set('x-correlation-id', 'corr-123');

    expect(res.status).toBe(400);
    expect(res.headers['x-correlation-id']).toBe('corr-123');
    expect(res.body).toEqual({
      error: {
        code: 'VALIDATION_FAILED',
        message: 'Bad input.',
        details: { field: 'name' },
        correlation_id: 'corr-123',
      },
    });
  });

  it('wraps framework errors and unknown errors without leaking internals', async () => {
    const notFound = await request(app.getHttpServer()).get('/nope');
    expect(notFound.status).toBe(404);
    expect(notFound.body.error.code).toBe('NOT_FOUND');
    expect(typeof notFound.body.error.message).toBe('string');
    expect(notFound.body.error.correlation_id).toEqual(expect.any(String));

    const unexpected = await request(app.getHttpServer()).get('/boom/unexpected');
    expect(unexpected.status).toBe(500);
    expect(unexpected.body).toEqual({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'An unexpected error occurred.',
        details: {},
        correlation_id: expect.any(String),
      },
    });
    expect(JSON.stringify(unexpected.body)).not.toContain('secret stack detail');
  });
});
