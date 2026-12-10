import path from 'node:path';

const PLUGIN_NAME = 'boundaries';
const RULE_NAME = 'no-cross-module-deep-import';
const MODULES_MARKER = '/src/modules/';

function toPosix(filePath) {
  return filePath.split(path.sep).join('/');
}

function moduleNameOf(posixPath) {
  const marker = posixPath.indexOf(MODULES_MARKER);
  if (marker === -1) {
    return null;
  }

  const rest = posixPath.slice(marker + MODULES_MARKER.length);
  const [name] = rest.split('/');
  return name || null;
}

function subPathOf(posixPath, moduleName) {
  const marker = posixPath.indexOf(MODULES_MARKER);
  const rest = posixPath.slice(marker + MODULES_MARKER.length);
  const sub = rest.slice(moduleName.length);
  return sub.replace(/^\//, '');
}

function isPublicEntry(subPath) {
  if (subPath === '') {
    return true;
  }

  return /^index(\.[cm]?[jt]sx?)?$/.test(subPath);
}

/**
 * Resolves an import specifier to the module it points at, or null when the
 * import is not inside the modules tree (packages, node_modules, etc.).
 */
function resolveTarget(source, filename, cwd) {
  if (source.startsWith('@modules/')) {
    const rest = source.slice('@modules/'.length);
    const [moduleName, ...segments] = rest.split('/');

    if (!moduleName) {
      return null;
    }

    return { moduleName, subPath: segments.join('/') };
  }

  if (!source.startsWith('.')) {
    return null;
  }

  const absolute = path.resolve(path.dirname(filename), source);
  const relative = toPosix(path.relative(cwd, absolute));
  const moduleName = moduleNameOf(`/${relative}`);

  if (!moduleName) {
    return null;
  }

  return { moduleName, subPath: subPathOf(`/${relative}`, moduleName) };
}

const rule = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Modules may only import another module through its public entry (index.ts), never its tables or internals.',
    },
    schema: [],
    messages: {
      deepImport:
        'Do not import "{{source}}" from module "{{target}}". Use the public entry "@modules/{{target}}" or an outbox event instead.',
    },
  },

  create(context) {
    const cwd = context.cwd ?? process.cwd();

    return {
      ImportDeclaration(node) {
        if (typeof node.source.value !== 'string') {
          return;
        }

        checkImport(context, cwd, node, node.source.value);
      },
      ExportNamedDeclaration(node) {
        if (node.source && typeof node.source.value === 'string') {
          checkImport(context, cwd, node, node.source.value);
        }
      },
      ExportAllDeclaration(node) {
        if (typeof node.source.value === 'string') {
          checkImport(context, cwd, node, node.source.value);
        }
      },
    };
  },
};

function checkImport(context, cwd, node, source) {
  const filename = toPosix(path.resolve(cwd, context.filename));
  const ownModule = moduleNameOf(`/${filename}`);

  if (!ownModule) {
    return;
  }

  const target = resolveTarget(source, filename, cwd);

  if (!target || target.moduleName === ownModule || isPublicEntry(target.subPath)) {
    return;
  }

  context.report({
    node,
    messageId: 'deepImport',
    data: { source, target: target.moduleName },
  });
}

export default {
  meta: { name: PLUGIN_NAME },
  rules: {
    [RULE_NAME]: rule,
  },
};
