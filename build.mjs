import { build } from "esbuild";
import { nodeModulesPolyfillPlugin } from "esbuild-plugins-node-modules-polyfill";
import { cpSync, mkdirSync } from "fs";
mkdirSync("site", { recursive: true });
cpSync("src", "site", { recursive: true });
await build({
  entryPoints: ["gram-entry.js"],
  bundle: true,
  minify: true,
  format: "iife",
  platform: "browser",
  target: "es2020",
  outfile: "site/gram.js",
  define: { "process.env.NODE_ENV": '"production"', global: "globalThis" },
  plugins: [nodeModulesPolyfillPlugin({ globals: { Buffer: true, process: true } })],
  logLevel: "warning",
});
console.log("site pronto");
