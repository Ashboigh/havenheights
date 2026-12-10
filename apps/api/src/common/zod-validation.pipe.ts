import { BadRequestException, type PipeTransform, type ArgumentMetadata } from '@nestjs/common';
import type { ZodType } from 'zod';

/**
 * Validate and narrow a request body with a Zod schema (docs/09: input
 * validation with Zod).
 *
 * P0-35 replaces the error envelope with the `docs/08` shape; until then the
 * issues are returned in `details` so callers can still see what failed.
 */
export class ZodValidationPipe implements PipeTransform {
  constructor(private readonly schema: ZodType) {}

  transform(value: unknown, _metadata: ArgumentMetadata): unknown {
    const result = this.schema.safeParse(value);

    if (!result.success) {
      throw new BadRequestException({
        code: 'VALIDATION_FAILED',
        message: 'Request validation failed.',
        details: result.error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      });
    }

    return result.data;
  }
}

/**
 * Convenience for `@Body(new ZodBody(CreateThingSchema))`, which keeps the
 * controller decorators readable.
 */
export function ZodBody(schema: ZodType): ZodValidationPipe {
  return new ZodValidationPipe(schema);
}
