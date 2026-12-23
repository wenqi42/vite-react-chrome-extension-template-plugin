#!/usr/bin/env node
import fs from "node:fs/promises";
import { builtinModules } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "@babel/parser";
import yargs from "yargs/yargs";
import { EXTENSION_URL_PREFIX } from "./content-hmr.js";
import { manifestReferenceEntries, validateManifest, type Manifest } from "./index.js";

export interface DoctorOptions {
  root?: string;
  dist?: string;
  devUrl?: string;
  cdp?: string;
  extensionId?: string;
  timeoutMs?: number;
}
export interface DoctorIssue {
  code: string;
  level: "error" | "warning";
  message: string;
  hint: string;
  field?: string;
  file?: string;
}
export interface DoctorPermissions {
  actual: string[];
  explicit: string[] | null;
  inferred: Array<{ permission: string; sources: Array<{ file: string; api: string }> }>;
  autoPermissions: boolean | null;
  hostPermissions: string[];
}
export interface DoctorReport {
  ok: boolean;
  issues: DoctorIssue[];
  permissions: DoctorPermissions;
  checks: Array<{ id: string; status: "pass" | "fail" | "skipped"; message: string }>;
}
const object = (value: unknown): value is Record<string, any> =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const nodeBuiltinSpecifiers = new Set(builtinModules);
const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
const errorMessage = (value: unknown) => value instanceof Error ? value.message : String(value);

async function filesIn(directory: string, prefix = ""): Promise<string[]> {
  const files: string[] = [];
  for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
    const relative = path.posix.join(prefix, entry.name);
    if (entry.isDirectory()) files.push(...await filesIn(path.join(directory, entry.name), relative));
    else if (entry.isFile()) files.push(relative);
  }
  return files;
}
function localReference(value: string) {
  // Injected stylesheets name extension files with the localized extension URL.
  if (value.startsWith(EXTENSION_URL_PREFIX)) value = `/${value.slice(EXTENSION_URL_PREFIX.length)}`;
  if (!value || /^(?:[a-z][\w+.-]*:|\/\/|#|<)/i.test(value)) return null;
  try {
    return decodeURIComponent(value.split(/[?#]/)[0]);
  } catch {
    return value.split(/[?#]/)[0];
  }
}
function localFile(reference: string, owner: string) {
  const local = localReference(reference);
  return local === null ? null : path.posix.normalize(local.startsWith("/") ? local.slice(1) : path.posix.join(path.posix.dirname(owner), local));
}
function existsReference(reference: string, owner: string, files: Set<string>) {
  const normalized = localFile(reference, owner);
  if (normalized === null) return true;
  if (!normalized.includes("*")) return files.has(normalized);
  const pattern = normalized.split("*").map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*");
  return [...files].some((file) => new RegExp(`^${pattern}$`).test(file));
}
type ModuleImports = { dependencies: Set<string>; dynamic: boolean; bareDynamicImports: Set<string> };

function sourceReferences(code: string, file: string, modules: Map<string, ModuleImports>): string[] {
  if (/\.html?$/i.test(file)) {
    return [...code.matchAll(/<(?:script|link|img|iframe|source|video|audio)\b[^>]*?\b(?:src|href|poster)\s*=\s*["']([^"']+)["']/gi)].map((match) => match[1]);
  }
  if (/\.css$/i.test(file)) {
    return [...code.matchAll(/(?:url\(\s*|@import\s*)["']?([^"')\s;]+)["']?\s*\)?/g)].map((match) => match[1]);
  }
  if (!/\.[cm]?js$/i.test(file)) return [];
  const ast = parse(code, { sourceType: "unambiguous", allowReturnOutsideFunction: true });
  const refs = new Set<string>();
  const imports: ModuleImports = { dependencies: new Set(), dynamic: false, bareDynamicImports: new Set() };
  modules.set(file, imports);
  const dependency = (source: string) => {
    refs.add(source);
    const target = localFile(source, file);
    if (target) imports.dependencies.add(target);
  };
  const walk = (value: unknown): void => {
    if (!object(value)) return;
    if (["ImportDeclaration", "ExportNamedDeclaration", "ExportAllDeclaration"].includes(value.type) && value.source?.value) dependency(value.source.value);
    if (value.type === "ImportExpression" || (value.type === "CallExpression" && value.callee.type === "Import")) {
      imports.dynamic = true;
      const source = value.source ?? value.arguments?.[0];
      if (source?.type === "StringLiteral") {
        const specifier: string = source.value;
        if (!nodeBuiltinSpecifiers.has(specifier) && localReference(specifier) !== null) {
          if (/^(?:\/|\.\.?\/)/.test(specifier)) refs.add(specifier);
          else imports.bareDynamicImports.add(specifier);
        }
      }
    }
    if (value.type === "CallExpression" && value.callee.name === "importScripts") {
      for (const argument of value.arguments) if (argument.type === "StringLiteral") dependency(argument.value);
    }
    if (value.type === "NewExpression" && value.callee?.name === "URL" &&
      value.arguments?.[0]?.type === "StringLiteral" && value.arguments?.[1]?.type === "MemberExpression" &&
      value.arguments[1].object?.type === "MetaProperty") refs.add(value.arguments[0].value);
    // Content scripts locate inlined chunks with chrome.runtime.getURL(<chunk>).
    const base = value.type === "NewExpression" && value.callee?.name === "URL" &&
      value.arguments?.[0]?.type === "StringLiteral" ? value.arguments[1] : undefined;
    if (base?.type === "CallExpression" && base.arguments?.[0]?.type === "StringLiteral" &&
      base.callee?.type === "MemberExpression" && base.callee.property?.name === "getURL" &&
      base.callee.object?.type === "MemberExpression" && base.callee.object.property?.name === "runtime" &&
      localReference(value.arguments[0].value) !== null) {
      const relative: string = value.arguments[0].value;
      refs.add(relative.startsWith("/") ? relative : `/${path.posix.join(path.posix.dirname(base.arguments[0].value), relative)}`);
    }
    for (const [key, child] of Object.entries(value)) {
      if (["loc", "start", "end"].includes(key)) continue;
      if (Array.isArray(child)) child.forEach(walk);
      else walk(child);
    }
  };
  walk(ast);
  return [...refs];
}
async function jsonRequest(url: string, timeout: number): Promise<any> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error(`Request timed out after ${timeout}ms`)), timeout);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw new Error(`HTTP ${response.status} at ${url}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

class DoctorCdp {
  private sequence = 0;
  private pending = new Map<number, { resolve(value: any): void; reject(error: Error): void; timer: ReturnType<typeof setTimeout> }>();
  events: Array<{ method: string; params: any; sessionId?: string }> = [];
  constructor(private socket: WebSocket, private timeout: number) {
    socket.addEventListener("message", (event) => {
      const message = JSON.parse(String(event.data));
      if (typeof message.id !== "number") { this.events.push(message); return; }
      const request = this.pending.get(message.id);
      if (!request) return;
      this.pending.delete(message.id);
      clearTimeout(request.timer);
      if (message.error) request.reject(new Error(message.error.message));
      else request.resolve(message.result);
    });
    socket.addEventListener("close", () => this.rejectAll());
  }
  private rejectAll() {
    for (const request of this.pending.values()) {
      clearTimeout(request.timer);
      request.reject(new Error("CDP connection closed"));
    }
    this.pending.clear();
  }
  static async connect(url: string, timeout: number) {
    if (typeof WebSocket === "undefined") throw new Error("CDP diagnostics require Node.js 22+ with built-in WebSocket");
    const socket = new WebSocket(url);
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => { socket.close(); reject(new Error("CDP connection timed out")); }, timeout);
      socket.addEventListener("open", () => { clearTimeout(timer); resolve(); }, { once: true });
      socket.addEventListener("error", () => { clearTimeout(timer); reject(new Error("Unable to connect to Chrome CDP")); }, { once: true });
    });
    return new DoctorCdp(socket, timeout);
  }
  send(method: string, params: Record<string, unknown> = {}, sessionId?: string): Promise<any> {
    return new Promise((resolve, reject) => {
      const id = ++this.sequence;
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error(`CDP ${method} timed out`)); }, this.timeout);
      this.pending.set(id, { resolve, reject, timer });
      this.socket.send(JSON.stringify({ id, method, params, sessionId }));
    });
  }
  close() { this.rejectAll(); this.socket.close(); }
}

export async function diagnoseExtension(options: DoctorOptions = {}): Promise<DoctorReport> {
  const root = path.resolve(options.root || process.cwd());
  const dist = path.resolve(root, options.dist || "dist");
  const timeout = Number.isFinite(options.timeoutMs) && options.timeoutMs! > 0 ? options.timeoutMs! : 3000;
  const report: DoctorReport = {
    ok: true, issues: [], checks: [],
    permissions: { actual: [], explicit: null, inferred: [], autoPermissions: null, hostPermissions: [] },
  };
  const issue = (code: string, level: DoctorIssue["level"], message: string, hint: string, location: { field?: string; file?: string } = {}) =>
    report.issues.push({ code, level, message, hint, ...location });
  const check = (id: string, before: number, message: string) => report.checks.push({
    id, status: report.issues.slice(before).some((entry) => entry.level === "error") ? "fail" : "pass", message,
  });
  let manifest: Manifest = {};
  const staticStart = report.issues.length;
  try {
    const loaded: unknown = JSON.parse(await fs.readFile(path.join(dist, "manifest.json"), "utf8"));
    if (!object(loaded)) throw new Error("Manifest must be an object");
    manifest = loaded;
    try { validateManifest(manifest); }
    catch (error) { issue("MANIFEST_INVALID", "error", errorMessage(error), "Correct the named Manifest V3 field and rebuild.", { file: "manifest.json" }); }
    const files = new Set(await filesIn(dist));
    for (const reference of manifestReferenceEntries(manifest)) {
      if (!existsReference(reference.value, "manifest.json", files)) issue("RESOURCE_MISSING", "error", `Missing resource "${reference.value}".`, "Correct the path or include the file in the build output.", { field: reference.field, file: "manifest.json" });
    }
    if (object(manifest.sandbox)) for (const page of strings(manifest.sandbox.pages)) {
      if (!existsReference(page, "manifest.json", files)) issue("RESOURCE_MISSING", "error", `Missing sandbox page "${page}".`, "Include the sandbox page in the build output.", { field: "manifest.sandbox.pages", file: "manifest.json" });
    }
    const modules = new Map<string, ModuleImports>();
    for (const file of files) {
      if (!/\.(?:html?|css|[cm]?js)$/i.test(file)) continue;
      try {
        for (const reference of sourceReferences(await fs.readFile(path.join(dist, file), "utf8"), file, modules)) {
          if (!existsReference(reference, file, files)) issue("RESOURCE_MISSING", "error", `Missing resource "${reference}" referenced by ${file}.`, "Correct the relative URL or include the referenced file.", { file });
        }
        for (const specifier of modules.get(file)?.bareDynamicImports ?? []) {
          issue("IMPORT_SPECIFIER_UNRESOLVED", "warning",
            `Cannot verify bare dynamic import "${specifier}" in ${file}.`,
            "Ensure the browser can resolve this specifier or that the import is never executed in an extension context.",
            { file });
        }
      } catch (error) {
        issue("SOURCE_INVALID", "error", `Cannot inspect ${file}: ${errorMessage(error)}`, "Correct the generated JavaScript syntax and rebuild.", { file });
      }
    }
    // A module can be shared by an extension page and the worker. Only follow
    // the worker's static graph, once per file, even in a circular import.
    if (object(manifest.background) && typeof manifest.background.service_worker === "string") {
      const worker = localFile(manifest.background.service_worker, "manifest.json");
      const reachable = new Set(worker ? [worker] : []);
      for (const file of reachable) {
        const imports = modules.get(file);
        if (!imports) continue;
        imports.dependencies.forEach((target) => reachable.add(target));
        if (imports.dynamic) {
          issue("SERVICE_WORKER_DYNAMIC_IMPORT", "error",
            `${file} uses import(), which Chrome does not support in an extension service worker.`,
            'Use a static import with background.type set to "module", or move lazy loading to an extension page.',
            { field: "manifest.background.service_worker", file });
        }
      }
    }
    // Chrome runs content scripts and chrome.scripting files as classic scripts.
    const classicScripts = new Map<string, { field: string; world: unknown }>();
    if (Array.isArray(manifest.content_scripts)) manifest.content_scripts.forEach((script: unknown, index: number) => {
      if (!object(script)) return;
      for (const file of strings(script.js)) {
        if (!classicScripts.has(file)) classicScripts.set(file, { field: `manifest.content_scripts[${index}].js`, world: script.world });
      }
    });
    if (files.has("chrome-extension-dynamic-scripts.json")) {
      try {
        const dynamic: unknown = JSON.parse(await fs.readFile(path.join(dist, "chrome-extension-dynamic-scripts.json"), "utf8"));
        if (object(dynamic) && object(dynamic.scripts)) for (const [id, script] of Object.entries(dynamic.scripts)) {
          if (!object(script)) continue;
          for (const file of strings(script.js)) {
            if (!classicScripts.has(file)) classicScripts.set(file, { field: `chrome-extension-dynamic-scripts.json scripts.${id}.js`, world: undefined });
          }
        }
      } catch (error) {
        issue("SOURCE_INVALID", "error", `Cannot inspect chrome-extension-dynamic-scripts.json: ${errorMessage(error)}`, "Rebuild the extension to regenerate the dynamic script map.", { file: "chrome-extension-dynamic-scripts.json" });
      }
    }
    for (const [file, { field, world }] of classicScripts) {
      const local = localReference(file);
      const output = local === null ? undefined : path.posix.normalize(local.replace(/^\/+/, ""));
      if (!output || !files.has(output) || !/\.[cm]?js$/i.test(output)) continue;
      const code = await fs.readFile(path.join(dist, output), "utf8");
      try {
        parse(code, { sourceType: "module" });
      } catch {
        continue; // SOURCE_INVALID already reports the syntax error.
      }
      try {
        parse(code, { sourceType: "script" });
      } catch (error) {
        issue("CONTENT_SCRIPT_MODULE_SYNTAX", "error",
          `${output} uses ES module syntax that Chrome cannot run in a content script: ${errorMessage(error)}`,
          world === "MAIN"
            ? "MAIN world scripts cannot resolve extension URLs. Import assets from an ISOLATED world content script or from a module the script loads with import()."
            : "Build the script with the plugin's standalone content-script output, or remove import/export declarations and import.meta from it.",
          { field, file: output });
      }
    }
    if (Array.isArray(manifest.web_accessible_resources)) manifest.web_accessible_resources.forEach((group: unknown, index: number) => {
      if (!object(group)) return;
      for (const pattern of strings(group.matches)) {
        const location = /^[^:/]+:\/\/[^/]*(\/.*)$/.exec(pattern)?.[1];
        if (location === undefined || location === "/*") continue;
        issue("WAR_MATCH_PATH", "warning",
          `web_accessible_resources[${index}].matches contains "${pattern}". Chrome currently accepts only "/*" as the path of these match patterns and refuses to load the extension.`,
          "Use a pattern ending in \"/*\", such as \"https://example.com/*\". When the group comes from a content script, give that script's matches a \"/*\" path and narrow the pages with include_globs or exclude_matches.",
          { field: `manifest.web_accessible_resources[${index}].matches`, file: "manifest.json" });
      }
    });
    const policy = manifest.content_security_policy;
    const csp = object(policy) ? policy.extension_pages : typeof policy === "string" ? policy : undefined;
    if (typeof csp === "string") {
      const directives = new Map(csp.split(";").map((directive) => {
        const [key, ...values] = directive.trim().split(/\s+/);
        return [key, values] as const;
      }));
      for (const directive of ["script-src", "script-src-elem", "worker-src"]) {
        const values = directives.get(directive) || (directive === "script-src" ? directives.get("default-src") : undefined);
        if (values?.some((value) => !["'self'", "'none'", "'wasm-unsafe-eval'"].includes(value) && !/^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?\/?$/.test(value))) {
          issue("CSP_INVALID", "error", `Invalid MV3 extension_pages CSP ${directive}: ${values.join(" ")}`, "Use self-hosted scripts and the MV3 minimum CSP; keep sandbox policy in content_security_policy.sandbox.", { field: "manifest.content_security_policy.extension_pages", file: "manifest.json" });
        }
      }
    }
    report.permissions.actual = strings(manifest.permissions);
    report.permissions.hostPermissions = strings(manifest.host_permissions);
    try {
      const evidence = JSON.parse(await fs.readFile(path.join(dist, "chrome-extension-diagnostics.json"), "utf8"));
      const permissions = object(evidence) ? evidence.permissions : undefined;
      const named = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0;
      if (evidence?.version !== 1 || !object(permissions) ||
        !Array.isArray(permissions.explicit) || !permissions.explicit.every(named) ||
        typeof permissions.autoPermissions !== "boolean" || !Array.isArray(permissions.inferred) ||
        !permissions.inferred.every((entry: unknown) => object(entry) && named(entry.permission) &&
          Array.isArray(entry.sources) && entry.sources.every((source: unknown) =>
            object(source) && named(source.file) && named(source.api)))) {
        throw new Error("Unsupported or incomplete build provenance");
      }
      report.permissions.explicit = permissions.explicit;
      report.permissions.autoPermissions = permissions.autoPermissions;
      report.permissions.inferred = permissions.inferred;
    } catch (error) {
      issue("PERMISSION_PROVENANCE_UNAVAILABLE", "warning", `Permission source evidence unavailable: ${errorMessage(error)}`, "Rebuild with the current plugin to generate chrome-extension-diagnostics.json; host permissions remain manually configured.");
    }
  } catch (error) {
    issue("MANIFEST_UNREADABLE", "error", `Cannot read manifest.json: ${errorMessage(error)}`, "Build the extension and point --dist at its output directory.", { file: "manifest.json" });
  }
  check("static", staticStart, `Checked Manifest V3 and local resources in ${dist}; common checks, not a complete Chrome schema validation.`);

  if (options.devUrl) {
    const start = report.issues.length;
    try {
      const url = new URL(options.devUrl);
      if (url.pathname === "/") url.pathname = "/__chrome_extension_dev_status__";
      const state = await jsonRequest(url.href, timeout);
      if (!object(state) || typeof state.revision !== "number" || typeof state.building !== "boolean") throw new Error("Invalid dev status response; expected revision and building fields");
      if (state.error) issue("DEV_BUILD_FAILED", "error", `Development build failed: ${String(state.error)}`, "Fix the reported build error and wait for a successful revision.");
      if (typeof state.outDir !== "string" || path.resolve(root, state.outDir) !== dist) issue("DEV_OUTDIR_MISMATCH", "error", `Development output directory ${String(state.outDir)} does not match ${dist}.`, "Point --dist at the dev status outDir or correct the Vite output directory.");
      check("dev", start, `Connected to ${url.href}: revision=${state.revision}, building=${state.building}, outDir=${String(state.outDir)}, socketUrl=${String(state.socketUrl || "not reported")}`);
    } catch (error) {
      issue("DEV_UNREACHABLE", "error", `Development service unavailable: ${errorMessage(error)}`, "Start vite dev, check --dev-url and retry; increase --timeout-ms for slow services.");
      check("dev", start, "Development status request failed.");
    }
  } else report.checks.push({ id: "dev", status: "skipped", message: "Development diagnostics not requested; pass --dev-url." });
  if (options.cdp) {
    const start = report.issues.length;
    let cdp: DoctorCdp | undefined;
    let ownTarget: string | undefined;
    const sessions: string[] = [];
    try {
      if (!options.extensionId || !/^[a-p]{32}$/.test(options.extensionId)) throw new Error("A valid --extension-id is required for CDP diagnostics");
      const endpoint = options.cdp.startsWith("ws") ? options.cdp : (await jsonRequest(new URL("/json/version", options.cdp).href, timeout)).webSocketDebuggerUrl;
      if (typeof endpoint !== "string") throw new Error("Chrome did not report a browser WebSocket endpoint");
      cdp = await DoctorCdp.connect(endpoint, timeout);
      const browser = await cdp.send("Browser.getVersion");
      const { targetId } = await cdp.send("Target.createTarget", { url: "chrome://extensions/" });
      ownTarget = targetId;
      const manager = await cdp.send("Target.attachToTarget", { targetId, flatten: true });
      sessions.push(manager.sessionId);
      await cdp.send("Runtime.enable", {}, manager.sessionId);
      const result = await cdp.send("Runtime.evaluate", {
        expression: `new Promise((resolve,reject)=>{const attempt=()=>{if(!globalThis.chrome?.developerPrivate){reject(new Error("Chrome extension diagnostics API unavailable"));return;}chrome.developerPrivate.getExtensionsInfo({includeDisabled:true,includeTerminated:true},info=>{if(chrome.runtime.lastError)reject(new Error(chrome.runtime.lastError.message));else resolve(info);});};if(document.readyState==="complete")attempt();else addEventListener("load",attempt,{once:true});})`,
        awaitPromise: true, returnByValue: true,
      }, manager.sessionId);
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.text || "Chrome extension inventory failed");
      const extensions = result.result?.value;
      if (!Array.isArray(extensions)) throw new Error("Chrome extension inventory unavailable");
      const extension = extensions.find((entry: any) => entry.id === options.extensionId);
      if (!extension || extension.state !== "ENABLED") issue("EXTENSION_NOT_LOADED", "error", `Extension ${options.extensionId} is not enabled in Chrome.`, "Load the unpacked --dist directory in chrome://extensions with Developer mode enabled.");
      else {
        for (const error of [...(extension.manifestErrors || []), ...(extension.runtimeErrors || [])]) issue("CHROME_EXTENSION_ERROR", "error", `${error.message || error.description || JSON.stringify(error)}`, "Open the extension Errors panel, correct this runtime/CSP/registration error and reload the extension.");
        const { targetInfos } = await cdp.send("Target.getTargets");
        const contexts = targetInfos.filter((target: any) => target.url.startsWith(`chrome-extension://${options.extensionId}/`));
        const worker = contexts.find((target: any) => target.type === "service_worker");
        if (object(manifest.background) && !worker) issue("WORKER_UNAVAILABLE", "error", "Declared service worker has no active Chrome runtime context; registration or startup could not be verified.", "Open the extension service worker from chrome://extensions, inspect registration errors and rerun doctor while it is active.");
        for (const context of contexts) {
          const attached = await cdp.send("Target.attachToTarget", { targetId: context.targetId, flatten: true });
          sessions.push(attached.sessionId);
          await cdp.send("Runtime.enable", {}, attached.sessionId);
          await cdp.send("Log.enable", {}, attached.sessionId);
          const evaluated = await cdp.send("Runtime.evaluate", { expression: "({ id: chrome.runtime.id, manifest: chrome.runtime.getManifest() })", returnByValue: true }, attached.sessionId);
          if (evaluated.exceptionDetails || evaluated.result?.value?.id !== options.extensionId) issue("CONTEXT_UNAVAILABLE", "error", `Cannot evaluate extension ${context.type} ${context.url}.`, "Inspect this extension context for loading, CSP or runtime failures.");
        }
        for (const event of cdp.events) {
          if (event.sessionId === manager.sessionId) continue;
          if (event.method === "Runtime.exceptionThrown" ||
            event.method === "Log.entryAdded" && event.params.entry.level === "error") {
            const detail = event.params.exceptionDetails;
            issue("CHROME_RUNTIME_ERROR", "error", detail?.exception?.description || detail?.text || event.params.entry.text, "Correct the reported JavaScript/CSP error and reload the extension.");
          }
        }
        report.checks.push({ id: "contexts", status: contexts.length ? "pass" : "skipped", message: `Chrome ${browser.product}: ${contexts.map((context: any) => `${context.type} ${context.url}`).join(", ") || "No active extension contexts; extension inventory inspected."}` });
      }
    } catch (error) {
      issue("CDP_UNAVAILABLE", "error", `Chrome CDP diagnostics failed: ${errorMessage(error)}`, "Launch Chrome or Chromium with remote debugging, verify --cdp and --extension-id, and use Node.js 22+.");
    } finally {
      if (cdp) {
        for (const sessionId of sessions) await cdp.send("Target.detachFromTarget", { sessionId }).catch(() => {});
        if (ownTarget) await cdp.send("Target.closeTarget", { targetId: ownTarget }).catch(() => {});
        cdp.close();
      }
    }
    check("runtime", start, "Read Chrome extension inventory and available runtime contexts; no existing tabs or extension configuration changed.");
  } else report.checks.push({ id: "runtime", status: "skipped", message: "Chrome runtime diagnostics not requested; pass --cdp and --extension-id." });
  report.ok = !report.issues.some((entry) => entry.level === "error");
  return report;
}

async function doctorCommand(args: string[], write: (text: string) => void): Promise<number> {
  const value = { type: "string", requiresArg: true } as const;
  const cli = yargs(args)
    .scriptName("chrome-extension-doctor")
    .usage("$0 [options]")
    .exitProcess(false).version(false).strict()
    .parserConfiguration({ "duplicate-arguments-array": false, "camel-case-expansion": false })
    .help(false)
    .options({
      root: { ...value, describe: "Project root" },
      dist: { ...value, describe: "Built extension directory", default: "dist" },
      "dev-url": { ...value, describe: "Check the Vite development server" },
      cdp: { ...value, describe: "Chrome remote debugging endpoint (Node.js 22+)" },
      "extension-id": { ...value, describe: "Loaded extension ID for --cdp" },
      "timeout-ms": { type: "number", requiresArg: true, describe: "Request timeout in milliseconds", default: 3000 },
      json: { type: "boolean", describe: "Print one JSON report" },
      help: { type: "boolean", alias: "h", describe: "Show help" },
    })
    .check((argv) => {
      if (!Number.isFinite(argv["timeout-ms"]) || argv["timeout-ms"] <= 0) throw new Error("--timeout-ms requires a positive finite number");
      for (const [key, field] of Object.entries(argv)) {
        if (field === "") throw new Error(`Missing value for --${key}`);
      }
      return true;
    })
    .fail((message, error) => { throw error ?? new Error(message); });
  const options = cli.parseSync();
  if (options.help) {
    write(await cli.getHelp());
    return 0;
  }
  const report = await diagnoseExtension({
    root: options.root, dist: options.dist, devUrl: options["dev-url"],
    cdp: options.cdp, extensionId: options["extension-id"], timeoutMs: options["timeout-ms"],
  });
  if (options.json) write(JSON.stringify(report, null, 2));
  else {
    write(`Extension Doctor: ${report.ok ? "PASS" : "FAIL"}`);
    for (const entry of report.checks) write(`[${entry.status}] ${entry.id}: ${entry.message}`);
    for (const entry of report.issues) write(`[${entry.level}] ${entry.code}: ${entry.message}\n  Fix: ${entry.hint}`);
    write(`Permissions: ${report.permissions.actual.join(", ") || "(none)"}; host permissions are manually configured.`);
  }
  return report.ok ? 0 : 1;
}

/** Run the CLI with explicit arguments and output, without changing process state. */
export async function runDoctorCli(args: string[], write: (text: string) => void = console.log): Promise<number> {
  try {
    return await doctorCommand(args, write);
  } catch (error) {
    const report: DoctorReport = { ok: false, issues: [{ code: "CLI_INVALID", level: "error", message: errorMessage(error), hint: "Run chrome-extension-doctor --help for supported arguments." }], checks: [], permissions: { actual: [], explicit: null, inferred: [], autoPermissions: null, hostPermissions: [] } };
    write(args.includes("--json") ? JSON.stringify(report, null, 2) : `Extension Doctor: FAIL\nCLI_INVALID: ${errorMessage(error)}`);
    return 1;
  }
}
if (process.argv[1] && await fs.realpath(process.argv[1]).catch(() => null) ===
    await fs.realpath(fileURLToPath(import.meta.url))) {
  process.exitCode = await runDoctorCli(process.argv.slice(2));
}
