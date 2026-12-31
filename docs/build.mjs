// Run with Node 22+. NAJD_DOCS_HOME may point to an isolated, pinned builder checkout.
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
const builder = process.env.NAJD_DOCS_HOME
  ? pathToFileURL(resolve(process.env.NAJD_DOCS_HOME, "project.mjs"))
  : new URL("../../docs/project.mjs", import.meta.url);
const { buildProject } = await import(builder.href);
await buildProject(import.meta.dirname, {
  preview: process.argv.includes("--local"),
});
