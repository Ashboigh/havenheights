import path from 'node:path';

import { RuleTester } from 'eslint';
import { describe, it } from 'vitest';

import plugin from './module-boundaries.mjs';

const modulesDir = path.join(process.cwd(), 'apps/api/src/modules');
const identityService = path.join(modulesDir, 'identity/identity.service.ts');

const ruleTester = new RuleTester({
  languageOptions: { ecmaVersion: 2022, sourceType: 'module' },
});

describe('boundaries/no-cross-module-deep-import', () => {
  ruleTester.run('no-cross-module-deep-import', plugin.rules['no-cross-module-deep-import'], {
    valid: [
      // Same module, any depth.
      { code: "import { hash } from './password.js';", filename: identityService },
      // Other module through its directory (index.ts).
      { code: "import { PropertyService } from '../organisation';", filename: identityService },
      // Other module explicitly through index.
      {
        code: "import { PropertyService } from '../organisation/index';",
        filename: identityService,
      },
      // Public alias.
      {
        code: "import { PropertyService } from '@modules/organisation';",
        filename: identityService,
      },
      // Third-party and shared packages are not modules.
      { code: "import { Injectable } from '@nestjs/common';", filename: identityService },
      { code: "import { money } from '@stayhub/shared';", filename: identityService },
    ],
    invalid: [
      // Relative deep import into another module (e.g. its tables or repository).
      {
        code: "import { propertyTable } from '../organisation/property.table';",
        filename: identityService,
        errors: [{ messageId: 'deepImport' }],
      },
      // Alias deep import into another module.
      {
        code: "import { repo } from '@modules/organisation/internal/repository';",
        filename: identityService,
        errors: [{ messageId: 'deepImport' }],
      },
      // Re-exports must follow the same rule.
      {
        code: "export * from '../organisation/private';",
        filename: identityService,
        errors: [{ messageId: 'deepImport' }],
      },
    ],
  });

  it('only applies inside src/modules', () => {
    ruleTester.run('ignore-non-module-files', plugin.rules['no-cross-module-deep-import'], {
      valid: [
        {
          code: "import { x } from './anything/private';",
          filename: path.join(process.cwd(), 'apps/api/src/main.ts'),
        },
      ],
      invalid: [],
    });
  });
});
