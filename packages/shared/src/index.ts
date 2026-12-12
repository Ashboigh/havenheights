/**
 * Shared schemas, DTOs and utilities used by API and front ends.
 *
 * Money and date utilities land in P0-36; types and Zod schemas grow with each
 * module as its API is defined.
 */

export const PACKAGE_NAME = '@stayhub/shared';

export * from './money';
export * from './dates';
export * from './pricing';
