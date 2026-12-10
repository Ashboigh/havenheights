import { z } from 'zod';

/**
 * Request bodies for `/v1/auth/*` (P0-30). JSON uses snake_case like the rest
 * of the public API (docs/08); each schema transforms to the camelCase input
 * the service uses, so transport concerns stay in the controller layer.
 */

const email = z.email().max(320);

export const SignupSchema = z
  .object({
    tenant_id: z.uuid(),
    email,
    name: z.string().trim().min(1).max(120),
    password: z.string().min(12).max(128),
  })
  .transform((input) => ({
    tenantId: input.tenant_id,
    email: input.email,
    name: input.name,
    password: input.password,
  }));

export type SignupInput = z.infer<typeof SignupSchema>;

export const LoginSchema = z
  .object({
    tenant_id: z.uuid(),
    email,
    password: z.string().min(1).max(128),
  })
  .transform((input) => ({
    tenantId: input.tenant_id,
    email: input.email,
    password: input.password,
  }));

export type LoginInput = z.infer<typeof LoginSchema>;

export const RefreshSchema = z
  .object({
    refresh_token: z.string().min(1).max(512),
  })
  .transform((input) => ({ refreshToken: input.refresh_token }));

export type RefreshInput = z.infer<typeof RefreshSchema>;

export const LogoutSchema = RefreshSchema;

export const SessionIdSchema = z.uuid();

export const TwoFactorCodeSchema = z
  .object({
    code: z.string().trim().min(6).max(32),
  })
  .transform((input) => ({ code: input.code }));

export type TwoFactorCodeInput = z.infer<typeof TwoFactorCodeSchema>;

export const TwoFactorVerifySchema = z
  .object({
    code: z.string().trim().min(6).max(32),
    method: z.enum(['totp', 'recovery_code']).default('totp'),
  })
  .transform((input) => ({ code: input.code, method: input.method }));

export type TwoFactorVerifyInput = z.infer<typeof TwoFactorVerifySchema>;
