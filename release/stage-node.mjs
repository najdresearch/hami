// Stage the next SDK against the locked npm package without changing the install.
import { cp, copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const installed = fileURLToPath(new URL(".", import.meta.resolve("@najdresearch/hami")));
const source = fileURLToPath(new URL("../src/", import.meta.url));
export const workspace = fileURLToPath(new URL("../build/candidate/", import.meta.url));
const pkg = join(workspace, "node_modules/@najdresearch/hami");
await mkdir(pkg, { recursive: true });
const metadata = JSON.parse(await readFile(join(installed, "package.json")));
if (metadata.version !== "2027.1.1") throw Error("Review the new base SDK before staging");
await cp(installed, pkg, { recursive: true, filter: path => path === installed || !path.startsWith(join(installed, "node_modules")) });
await copyFile(join(source, "index.js"), join(pkg, "index.js"));
await cp(join(source, "protection"), join(pkg, "protection"), {recursive:true});
metadata.files.push("protection/index.js");
metadata.version = (await readFile(new URL("../VERSION", import.meta.url), "utf8")).trim();
await writeFile(join(pkg, "package.json"), JSON.stringify(metadata, null, 2) + "\n");
const readme = await readFile(new URL("../README.md", import.meta.url), "utf8");
await writeFile(join(pkg, "README.md"), readme.slice(readme.indexOf("## Use the bundled"), readme.indexOf("## Gate")));
await copyFile(new URL("../examples/round-trip.js", import.meta.url), join(workspace, "round-trip.mjs"));
