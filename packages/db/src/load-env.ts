import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Load the repository `.env` for CLI scripts. Existing environment variables
 * win; `process.loadEnvFile` only fills what is missing.
 */
export function loadRootEnv(): void {
  const candidates = [resolve(__dirname, '../../../.env'), resolve(process.cwd(), '.env')];

  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      process.loadEnvFile(candidate);
      return;
    }
  }
}
