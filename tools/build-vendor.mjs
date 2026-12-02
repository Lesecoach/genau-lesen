// Erzeugt die Browser-Dateien in vendor/ aus den npm-Paketen.
import { build } from "esbuild";
import { copyFileSync, mkdirSync } from "node:fs";

mkdirSync("vendor", { recursive: true });
await build({
  stdin: { contents: 'export { default } from "@anthropic-ai/sdk";', resolveDir: process.cwd() },
  bundle: true, format: "esm", platform: "browser", target: ["safari15"], minify: true,
  outfile: "vendor/anthropic-sdk.mjs",
});
copyFileSync("node_modules/pdfjs-dist/legacy/build/pdf.min.mjs", "vendor/pdf.min.mjs");
copyFileSync("node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs", "vendor/pdf.worker.min.mjs");
copyFileSync("node_modules/mammoth/mammoth.browser.min.js", "vendor/mammoth.browser.min.js");
copyFileSync("node_modules/microsoft-cognitiveservices-speech-sdk/distrib/browser/microsoft.cognitiveservices.speech.sdk.bundle-min.js",
  "vendor/microsoft.cognitiveservices.speech.sdk.bundle-min.js");
console.log("vendor/ aktualisiert");
