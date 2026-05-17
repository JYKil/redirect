const { existsSync } = require('node:fs');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');

const projectRoot = resolve(__dirname, '..', '..');

async function importModule(relativePath) {
  const absolutePath = resolve(projectRoot, relativePath);

  if (!existsSync(absolutePath)) {
    return null;
  }

  return import(pathToFileURL(absolutePath).href);
}

async function loadExport(exportName, candidates) {
  const checked = [];

  for (const candidate of candidates) {
    checked.push(candidate);
    const module = await importModule(candidate);

    if (!module) {
      continue;
    }

    const exported = module[exportName] || module.default?.[exportName];

    if (typeof exported === 'function') {
      return exported;
    }

    if (typeof module.default === 'function' && module.default.name === exportName) {
      return module.default;
    }
  }

  throw new Error(
    `Could not find function export "${exportName}". Checked: ${checked.join(', ')}`
  );
}

async function loadValidateTargetUrl() {
  return loadExport('validateTargetUrl', [
    'src/validation.js',
    'src/validateTargetUrl.js',
    'src/redirect-validation.js',
    'src/redirect.js',
    'src/app.js',
    'src/server.js',
    'validation.js',
    'app.js',
    'server.js',
    'index.js',
  ]);
}

async function loadCreateApp() {
  return loadExport('createApp', [
    'src/app.js',
    'src/server.js',
    'src/index.js',
    'app.js',
    'server.js',
    'index.js',
  ]);
}

module.exports = {
  loadCreateApp,
  loadValidateTargetUrl,
};
