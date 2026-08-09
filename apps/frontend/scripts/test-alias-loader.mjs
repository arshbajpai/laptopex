/**
 * Registers the module hooks that let integration tests import the real
 * application modules outside Next.js.
 *
 * Usage:
 *   node --import ./scripts/test-alias-loader.mjs scripts/<test>.mjs
 */
import { register } from "node:module";
import { pathToFileURL } from "node:url";
import path from "node:path";

const APP_ROOT = path.resolve(import.meta.dirname, "..");

register("./test-alias-hooks.mjs", import.meta.url, {
  data: { appRoot: pathToFileURL(APP_ROOT).href },
});
