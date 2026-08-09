/**
 * Module resolution hooks. Registered by test-alias-loader.mjs.
 *
 * Next resolves two things Node's ESM loader does not:
 *   - the "@/..." path alias
 *   - extensionless relative imports ("../config/model-constants")
 */
const EXTENSIONS = ["", ".js", ".mjs", ".cjs", "/index.js", "/index.mjs"];

function hasExtension(specifier) {
  return /\.[a-zA-Z0-9]+$/.test(specifier);
}

async function tryCandidates(base, context, nextResolve) {
  let lastError;
  for (const extension of EXTENSIONS) {
    try {
      return await nextResolve(base + extension, context);
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}

export async function initialize({ appRoot }) {
  globalThis.__attributionHarnessAppRoot = appRoot;
}

export async function resolve(specifier, context, nextResolve) {
  const appRoot = globalThis.__attributionHarnessAppRoot;

  if (specifier.startsWith("@/") && appRoot) {
    return tryCandidates(`${appRoot}/${specifier.slice(2)}`, context, nextResolve);
  }

  try {
    return await nextResolve(specifier, context);
  } catch (error) {
    const isRelative = specifier.startsWith("./") || specifier.startsWith("../");
    if (isRelative && !hasExtension(specifier)) {
      return tryCandidates(specifier, context, nextResolve);
    }
    throw error;
  }
}
