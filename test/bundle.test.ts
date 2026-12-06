import { build } from "esbuild";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import { FILE_LANGUAGES } from "../shared/languages";

// Mirrors the client options in Paseo's plugin compiler (packages/server/src/server/plugins/compiler.ts).
const HOST_MODULES = [
  "@getpaseo/plugin",
  "@getpaseo/plugin/client",
  "@getpaseo/plugin/client/ui",
  "@tanstack/react-query",
  "react",
  "react/jsx-runtime",
  "react-native",
  "zod",
];

async function compileClient(): Promise<string> {
  const result = await build({
    entryPoints: ["index.client.tsx"],
    bundle: true,
    format: "cjs",
    jsx: "automatic",
    platform: "neutral",
    target: "es2020",
    mainFields: ["module", "main"],
    supported: { "async-await": false },
    external: HOST_MODULES,
    logLevel: "silent",
    write: false,
  });
  return result.outputFiles[0].text;
}

describe("client bundle", () => {
  it("contains no import() syntax, which stops Hermes from parsing it on iOS and Android", async () => {
    // The PDF.js loader builds its one import() from a string at runtime, which Hermes never
    // parses as code.
    const bundle = (await compileClient()).replaceAll('"return import(url)"', '""');
    expect(bundle).not.toMatch(/\bimport\s*\(/);
  });

  /** Evaluates the bundle without a DOM, as `os`, and lists what it registers. */
  async function registrations(os: "ios" | "android" | "web"): Promise<string[]> {
    const bundle = await compileClient();
    // Host modules are stand-ins; any property is a no-op function, except React Native's Platform.
    const stub: object = new Proxy(() => stub, { get: () => stub, apply: () => stub });
    const reactNative = new Proxy(stub, {
      get: (_target, key) => (key === "Platform" ? { OS: os } : stub),
    });
    const module = { exports: {} as { default?: (client: unknown) => unknown } };
    const require = (name: string) => (name === "react-native" ? reactNative : stub);
    const sandbox = { module, exports: module.exports, require, console };
    runInNewContext(bundle, sandbox);
    const registered: string[] = [];
    const client = {
      openSettings: () => {},
      addSettingsScreen: (screen: { id: string }) => (
        registered.push(`settings:${screen.id}`),
        () => {}
      ),
      addFilePanel: (panel: {
        id: string;
        files: { extensions: string[]; filenames?: string[] };
      }) => (
        registered.push(
          `panel:${panel.id}:${[...panel.files.extensions, ...(panel.files.filenames ?? [])].join(",")}`,
        ),
        () => {}
      ),
    };
    module.exports.default?.(client);
    return registered;
  }

  it("evaluates without a DOM and registers a panel per language on web", async () => {
    // Paseo does not minify plugin bundles, and the native apps parse (but never run) the editor
    // and its grammars. Loading them from the plugin server on web would shrink this.
    expect((await compileClient()).length).toBeLessThan(2_500_000);
    const registered = await registrations("web");
    expect(registered).toEqual([
      ...SETTINGS_TABS,
      ...FILE_LANGUAGES.map(
        (language) =>
          `panel:${language.id}:${[...Object.keys(language.extensions), ...(language.filenames ?? [])].join(",")}`,
      ),
    ]);
    expect(registered).toContain("panel:typst:typ");
  });

  it("registers no file panels on iOS and Android, where Paseo's own open these files", async () => {
    expect(await registrations("ios")).toEqual(SETTINGS_TABS);
    expect(await registrations("android")).toEqual(SETTINGS_TABS);
  });
});

// Paseo shows the settings screens as tabs, in registration order.
const SETTINGS_TABS = ["settings:editor", "settings:servers", "settings:downloads"];

// Mirrors the server options in Paseo's plugin compiler.
async function compileServer(): Promise<string> {
  const result = await build({
    entryPoints: ["index.server.ts"],
    bundle: true,
    format: "cjs",
    platform: "node",
    target: "node20",
    external: ["@getpaseo/plugin", "@getpaseo/plugin/*", "zod"],
    logLevel: "silent",
    write: false,
  });
  return result.outputFiles[0].text;
}

describe("server bundle", () => {
  it("carries neither PDF.js nor cspell, which are downloaded on first use", async () => {
    const bundle = await compileServer();
    // Most of what remains is Marp's renderer: MathJax, highlight.js, and KaTeX (about 6 MB).
    expect(bundle.length).toBeLessThan(7_000_000);
    expect(bundle).not.toContain("GlobalWorkerOptions");
    expect(bundle).not.toContain("SpellingDictionaryLoadError");
  });

  it("keeps the import() that loads cspell from plugin-data", async () => {
    expect(await compileServer()).toMatch(/\bimport\(\s*\(0, import_node_url\.pathToFileURL\)/);
  });
});
