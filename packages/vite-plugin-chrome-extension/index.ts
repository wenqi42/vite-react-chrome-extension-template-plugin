import fs from "node:fs";
import path from "node:path";
import { parse, type ParserPlugin } from "@babel/parser";
import { traverse } from "@babel/core";
import type { Identifier, Node } from "@babel/types";
import MagicString from "magic-string";
import type { ConfigEnv, Plugin, ResolvedConfig, UserConfig } from "vite";
import { contentHmrDirectory, EXTENSION_URL_PREFIX } from "./content-hmr.js";
import { DEV_BUILD, configureExtensionDevServer, copyDevConfig } from "./dev.js";

/**
 * `@tailwindcss/postcss` is an optional peer dependency, so it is resolved at
 * runtime instead of being imported statically.
 */
async function loadTailwindPostcss() {
  try {
    const module = await import("@tailwindcss/postcss");
    return module.default;
  } catch {
    return undefined;
  }
}

export interface ManifestContentScript {
  /** Defaults to HTTP and HTTPS. A non-empty allResourceMatch takes precedence. */
  matches?: string[];
  js?: string[];
  css?: string[];
  world?: "ISOLATED" | "MAIN";
  run_at?: "document_start" | "document_end" | "document_idle";
  all_frames?: boolean;
  match_about_blank?: boolean;
  match_origin_as_fallback?: boolean;
  exclude_matches?: string[];
  include_globs?: string[];
  exclude_globs?: string[];
}

export interface ContentScriptsBuildOptions {
  /**
   * Build source entries as standalone scripts. This is enabled by default
   * for source files referenced by `manifest.content_scripts[].js`.
   */
  standalone?: boolean;
  /** Replace opt-in content scripts in place during development. */
  hmr?: boolean;
  /**
   * `true` keeps automatic import() and chrome.scripting discovery (the default).
   * Pass additional source entries injected at runtime with `chrome.scripting`. They are built
   * as standalone scripts with stable `scripts/<id>.js` names and listed in
   * `chrome-extension-dynamic-scripts.json`; they are never written to
   * `manifest.content_scripts`. Use an array for file-derived ids or a record
   * for explicit ids.
   */
  dynamic?: true | string[] | Record<string, string>;
}

export interface BackgroundBuildOptions {
  /**
   * Source entry compiled by Vite/Rollup into the service worker.
   */
  entry: string;
  /**
   * Stable output path written to `manifest.background.service_worker`.
   * Defaults to `background.js`.
   */
  fileName?: string;
  /**
   * Manifest service-worker type. MV3 currently only accepts `module`.
   */
  type?: "module";
}

export interface ChromeExtensionOptions {
  manifest?: ManifestInput;
  pages?: Record<string, string> | false;
  pageRoot?: string;
  background?: string | BackgroundBuildOptions;
  popup?: string;
  /** Build options only. Declare static scripts in manifest.content_scripts. */
  contentScripts?: ContentScriptsBuildOptions;
  /** Override site matches for content scripts and resource groups. Empty keeps per-entry rules. */
  allResourceMatch?: string[];
  autoPermissions?: boolean;
  outDir?: string;
  /** Enable Tailwind CSS 4 compilation in dev and build (default: true). */
  tailwind?: boolean;
  /** Rollup asset pattern used for generated assets. */
  assetFileNames?: string;
  /** Build an unpacked extension in dev and reload it after successful writes. */
  liveReload?: boolean;
}

export interface Manifest extends Record<string, unknown> {
  permissions?: string[];
  icons?: Record<string, string>;
  /** A non-empty list replaces directory discovery under modules/contentScripts. */
  content_scripts?: ManifestContentScript[];
}

export type ManifestFactory = (
  env: ConfigEnv,
) => Manifest | Promise<Manifest>;
export type ManifestInput = Manifest | Promise<Manifest> | ManifestFactory;

export interface WebAccessibleResourceByMatch {
  resources: string[];
  matches?: string[];
  extension_ids?: string[];
  use_dynamic_url?: boolean;
}

export const DYNAMIC_RESOURCE = "<dynamic_resource>" as const;

export interface ManifestReference {
  field: string;
  value: string;
}

export interface ManifestDiagnostic {
  level: "warning" | "error";
  field: string;
  message: string;
}

export function defineManifest<T extends ManifestInput>(manifest: T): T {
  return manifest;
}

/**
 * Declare a TypeScript/JavaScript background source entry while keeping a
 * stable service-worker output path. The existing `background: 'background.js'`
 * shorthand remains unchanged and still supports a `public/background.js`
 * fallback.
 */
export function defineBackground(
  entry: string,
  options: Omit<BackgroundBuildOptions, "entry"> = {},
): BackgroundBuildOptions {
  return {
    entry,
    fileName: "background.js",
    type: "module",
    ...options,
  };
}

const DEFAULT_MATCHES = ["http://*/*", "https://*/*"];

export function defineDynamicResource(
  options: Omit<WebAccessibleResourceByMatch, "resources"> = {},
): WebAccessibleResourceByMatch {
  return {
    matches: [...DEFAULT_MATCHES],
    ...options,
    resources: [DYNAMIC_RESOURCE],
  };
}

const PERMISSION_MAP = JSON.parse(
  fs.readFileSync(
    new URL("./chrome-permission-map.json", import.meta.url),
    "utf8",
  ),
).apis as Record<string, string[]>;

const DEFAULT_MANIFEST: Manifest = {
  manifest_version: 3,
  name: "Vite React Chrome Extension",
  version: "0.1.0",
  description: "A Chrome extension built with Vite and React.",
};

const PAGE_MANIFEST: Record<string, (pages: Record<string, string>) => Manifest> = {
  popup: (pages) => ({ action: { default_popup: pages.popup } }),
  options: (pages) => ({
    options_ui: { page: pages.options, open_in_tab: true },
  }),
  sidepanel: (pages) => ({ side_panel: { default_path: pages.sidepanel } }),
  devtools: (pages) => ({ devtools_page: pages.devtools }),
};

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/**
 * Merge objects like lodash.merge while treating arrays as user-owned values.
 * This prevents default permissions/content scripts from leaking into user config.
 */
function deepMerge(base: Manifest, override: Manifest): Manifest;
function deepMerge(base: unknown, override: unknown): unknown;
function deepMerge(base: unknown, override: unknown): unknown {
  if (!isPlainObject(base) || !isPlainObject(override))
    return override === undefined ? base : override;
  const result = { ...base };
  for (const [key, value] of Object.entries(override)) {
    result[key] =
      isPlainObject(result[key]) && isPlainObject(value)
        ? deepMerge(result[key], value)
        : value;
  }
  return result;
}

function pageNameFromEntry(entry: string, pageRoot = "modules") {
  const relative = entry.split(path.sep).join("/");
  const prefix = `${pageRoot.split(path.sep).join("/")}/`;
  return relative
    .replace(new RegExp(`^${prefix}`), "")
    .replace(/\/index\.html$/, "");
}

function discoverPages(root: string, pageRoot = "modules"): Record<string, string> {
  const directory = path.resolve(root, pageRoot);
  if (!fs.existsSync(directory)) return {};

  return Object.fromEntries(
    fs
      .readdirSync(directory, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => path.join(directory, entry.name, "index.html"))
      .filter((file) => fs.existsSync(file))
      .map((file) => [
        pageNameFromEntry(path.relative(root, file), pageRoot),
        file,
      ]),
  );
}

function normalizePages(root: string, pages: ChromeExtensionOptions["pages"], pageRoot?: string) {
  if (pages === false) return {};
  if (pages && isPlainObject(pages)) {
    return Object.fromEntries(
      Object.entries(pages).map(([name, entry]) => [
        name,
        path.resolve(root, entry),
      ]),
    );
  }
  return discoverPages(root, pageRoot);
}

function pageInputEntries(pages: Record<string, string>) {
  return Object.fromEntries(
    Object.entries(pages).map(([name, entry]) => [`${name}/index`, entry]),
  );
}

function isPathReference(value: unknown): value is string {
  return typeof value === "string" && /\.[a-z0-9]+$/i.test(value);
}

function isExternalReference(value: string) {
  return (
    value.startsWith("<") ||
    value.startsWith("/") ||
    value.startsWith("#") ||
    /^[a-z][a-z\d+.-]*:/i.test(value) ||
    value.startsWith("//")
  );
}

function manifestReferenceEntries(manifest: Manifest): ManifestReference[] {
  const references: ManifestReference[] = [];
  const add = (field: string, value: unknown) => {
    if (typeof value !== "string" || isExternalReference(value)) return;
    references.push({ field, value });
  };
  const action = manifest.action;
  if (isPlainObject(action)) {
    add("manifest.action.default_popup", action.default_popup);
    const defaultIcon = action.default_icon;
    if (typeof defaultIcon === "string") {
      add("manifest.action.default_icon", defaultIcon);
    } else if (isPlainObject(defaultIcon)) {
      for (const [size, icon] of Object.entries(defaultIcon)) {
        add(`manifest.action.default_icon.${size}`, icon);
      }
    }
  }
  const background = manifest.background;
  if (isPlainObject(background)) {
    add("manifest.background.service_worker", background.service_worker);
  }
  add("manifest.options_page", manifest.options_page);
  add("manifest.devtools_page", manifest.devtools_page);
  const optionsUi = manifest.options_ui;
  if (isPlainObject(optionsUi)) add("manifest.options_ui.page", optionsUi.page);
  const sidePanel = manifest.side_panel;
  if (isPlainObject(sidePanel)) {
    add("manifest.side_panel.default_path", sidePanel.default_path);
  }
  const icons = manifest.icons;
  if (isPlainObject(icons)) {
    for (const [size, icon] of Object.entries(icons)) {
      add(`manifest.icons.${size}`, icon);
    }
  }
  const contentScripts = manifest.content_scripts;
  if (Array.isArray(contentScripts)) {
    for (const [index, script] of contentScripts.entries()) {
      if (!isPlainObject(script)) continue;
      for (const field of ["js", "css"]) {
        const paths = script[field];
        if (Array.isArray(paths)) {
          paths.forEach((value, pathIndex) =>
            add(`manifest.content_scripts[${index}].${field}[${pathIndex}]`, value),
          );
        }
      }
    }
  }
  const webAccessibleResources = manifest.web_accessible_resources;
  if (Array.isArray(webAccessibleResources)) {
    for (const [index, group] of webAccessibleResources.entries()) {
      if (!isPlainObject(group) || !Array.isArray(group.resources)) continue;
      group.resources.forEach((value, resourceIndex) =>
        add(
          `manifest.web_accessible_resources[${index}].resources[${resourceIndex}]`,
          value,
        ),
      );
    }
  }
  return references;
}

function manifestEntryReferences(manifest: Manifest): string[] {
  return [
    ...new Set(
      manifestReferenceEntries(manifest)
        .map((reference) => reference.value)
        .filter(isPathReference),
    ),
  ];
}

function manifestSourceReferences(manifest: Manifest): ManifestReference[] {
  return manifestReferenceEntries(manifest).filter(
    ({ field, value }) =>
      !field.includes(".icons.") &&
      !field.includes(".web_accessible_resources") &&
      /\.(?:html|css|[cm]?[jt]sx?|vue|svelte)$/i.test(value),
  );
}

function isArrayOfStrings(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((entry) => typeof entry === "string");
}

function manifestError(field: string, message: string, suggestion?: string): Error {
  return new Error(
    `[chrome-extension] ${field} ${message}${suggestion ? ` ${suggestion}` : ""}`,
  );
}

function validateCommonManifestFields(manifest: Manifest) {
  if (manifest.manifest_version !== 3) {
    throw manifestError("manifest.manifest_version", "must be 3.", "Only Manifest V3 is supported.");
  }
  for (const field of ["name", "version"]) {
    if (!manifest[field] || typeof manifest[field] !== "string") {
      throw manifestError(`manifest.${field}`, "must be a non-empty string.");
    }
  }
  for (const field of ["description"]) {
    if (field in manifest && typeof manifest[field] !== "string") {
      throw manifestError(`manifest.${field}`, "must be a string when provided.");
    }
  }
  for (const field of ["permissions", "optional_permissions", "host_permissions"]) {
    if (field in manifest && !isArrayOfStrings(manifest[field])) {
      throw manifestError(`manifest.${field}`, "must be an array of strings.");
    }
  }

  const action = manifest.action;
  if (action !== undefined && !isPlainObject(action)) {
    throw manifestError("manifest.action", "must be an object when provided.");
  }
  if (isPlainObject(action)) {
    for (const field of ["default_popup", "default_title"]) {
      if (field in action && typeof action[field] !== "string") {
        throw manifestError(`manifest.action.${field}`, "must be a string when provided.");
      }
    }
    const icon = action.default_icon;
    if (
      icon !== undefined &&
      typeof icon !== "string" &&
      !(isPlainObject(icon) && Object.values(icon).every((entry) => typeof entry === "string"))
    ) {
      throw manifestError(
        "manifest.action.default_icon",
        "must be a string or an object whose values are strings.",
      );
    }
  }

  const background = manifest.background;
  if (background !== undefined && !isPlainObject(background)) {
    throw manifestError("manifest.background", "must be an object when provided.");
  }
  if (isPlainObject(background)) {
    if (typeof background.service_worker !== "string" || !background.service_worker) {
      throw manifestError(
        "manifest.background.service_worker",
        "must be a non-empty string.",
        "Build a worker entry or place background.js under public/.",
      );
    }
    if (background.type !== undefined && background.type !== "module") {
      throw manifestError("manifest.background.type", "must be \"module\" in Manifest V3.");
    }
  }

  for (const field of ["options_page", "devtools_page"]) {
    if (field in manifest && typeof manifest[field] !== "string") {
      throw manifestError(`manifest.${field}`, "must be a string when provided.");
    }
  }
  for (const [field, value] of [
    ["options_ui", manifest.options_ui],
    ["side_panel", manifest.side_panel],
  ] as const) {
    if (value !== undefined && !isPlainObject(value)) {
      throw manifestError(`manifest.${field}`, "must be an object when provided.");
    }
    if (isPlainObject(value)) {
      const pathField = field === "options_ui" ? "page" : "default_path";
      if (value[pathField] !== undefined && typeof value[pathField] !== "string") {
        throw manifestError(`manifest.${field}.${pathField}`, "must be a string when provided.");
      }
    }
  }

  if (manifest.icons !== undefined) {
    if (
      !isPlainObject(manifest.icons) ||
      !Object.values(manifest.icons).every((entry) => typeof entry === "string")
    ) {
      throw manifestError("manifest.icons", "must be an object whose values are strings.");
    }
  }

  const contentScripts = manifest.content_scripts;
  if (contentScripts !== undefined) {
    if (!Array.isArray(contentScripts)) {
      throw manifestError("manifest.content_scripts", "must be an array of objects.");
    }
    const runsAt = new Set(["document_start", "document_end", "document_idle"]);
    const worlds = new Set(["ISOLATED", "MAIN"]);
    for (const [index, script] of contentScripts.entries()) {
      const field = `manifest.content_scripts[${index}]`;
      if (!isPlainObject(script)) throw manifestError(field, "must be an object.");
      if (!isArrayOfStrings(script.matches) || script.matches.length === 0) {
        throw manifestError(`${field}.matches`, "must be a non-empty array of strings.");
      }
      for (const fileField of ["js", "css"]) {
        if (script[fileField] !== undefined && !isArrayOfStrings(script[fileField])) {
          throw manifestError(`${field}.${fileField}`, "must be an array of strings.");
        }
      }
      if (script.run_at !== undefined && !runsAt.has(String(script.run_at))) {
        throw manifestError(`${field}.run_at`, "must be document_start, document_end or document_idle.");
      }
      if (script.world !== undefined && !worlds.has(String(script.world))) {
        throw manifestError(`${field}.world`, "must be ISOLATED or MAIN.");
      }
    }
  }

  const webAccessibleResources = manifest.web_accessible_resources;
  if (webAccessibleResources !== undefined) {
    if (!Array.isArray(webAccessibleResources)) {
      throw manifestError("manifest.web_accessible_resources", "must be an array of objects.");
    }
    for (const [index, group] of webAccessibleResources.entries()) {
      const field = `manifest.web_accessible_resources[${index}]`;
      if (!isPlainObject(group)) throw manifestError(field, "must be an object.");
      if (!isArrayOfStrings(group.resources) || group.resources.length === 0) {
        throw manifestError(`${field}.resources`, "must be a non-empty array of strings.");
      }
      for (const listField of ["matches", "extension_ids"]) {
        if (group[listField] !== undefined && !isArrayOfStrings(group[listField])) {
          throw manifestError(`${field}.${listField}`, "must be an array of strings.");
        }
      }
      if (
        group.use_dynamic_url !== undefined &&
        typeof group.use_dynamic_url !== "boolean"
      ) {
        throw manifestError(`${field}.use_dynamic_url`, "must be a boolean when provided.");
      }
    }
  }
}

function manifestInputEntries(root: string, manifest: Manifest) {
  return Object.fromEntries(
    manifestSourceReferences(manifest)
      .map(({ value: entry }, index) => {
        const absolute = path.resolve(root, entry);
        if (!fs.existsSync(absolute)) return null;
        const key = manifestInputKey(entry, index);
        return [key, absolute] as const;
      })
      .filter((entry): entry is readonly [string, string] => Boolean(entry)),
  );
}

function backgroundInputManifest(
  manifest: Manifest,
  background: ChromeExtensionOptions["background"],
): Manifest {
  if (
    "background" in manifest ||
    !background ||
    typeof background === "string"
  ) {
    return manifest;
  }
  return deepMerge(manifest, {
    background: {
      service_worker: background.entry,
      type: background.type || "module",
    },
  }) as Manifest;
}

type BundleItem = {
  type: string;
  fileName?: string;
  name?: string;
  facadeModuleId?: string | null;
  originalFileName?: string | null;
  code?: string;
  source?: string | Uint8Array;
  imports?: string[];
  dynamicImports?: string[];
  referencedFiles?: string[];
  modules?: Record<string, { renderedLength?: number }>;
  viteMetadata?: {
    importedCss?: Iterable<string>;
    importedAssets?: Iterable<string>;
  };
};

type BundleLike = Record<string, BundleItem>;

interface ContentScriptSourceEntry {
  scriptIndex: number;
  field: "js" | "css";
  source: string;
  absolute: string;
}

function manifestContentScriptEntries(
  root: string,
  manifest: Manifest,
): ContentScriptSourceEntry[] {
  const entries: ContentScriptSourceEntry[] = [];
  const scripts = manifest.content_scripts;
  if (!Array.isArray(scripts)) return entries;
  scripts.forEach((value, scriptIndex) => {
    if (!isPlainObject(value)) return;
    for (const field of ["js", "css"] as const) {
      const values = value[field];
      if (!Array.isArray(values)) continue;
      values.forEach((source) => {
        if (typeof source !== "string" || source.startsWith("<")) return;
        entries.push({
          scriptIndex,
          field,
          source,
          absolute: path.resolve(root, source),
        });
      });
    }
  });
  return entries;
}

function manifestInputKey(entry: string, index: number) {
  return `manifest-${index}-${path.basename(entry).replace(/\W+/g, "-")}`;
}

export interface DynamicScriptEntry {
  id: string;
  inputName: string;
  source: string;
  absolute: string;
  output: string;
  kind: "js" | "css";
  origin: "config" | "detected";
}

const DYNAMIC_ID = /^[a-zA-Z0-9][\w-]*$/;
const SCRIPT_SOURCE = /\.(?:[cm]?[jt]sx?)$/i;
const CSS_SOURCE = /\.css$/i;
const TYPESCRIPT_SOURCE = /\.(?:[cm]?tsx?)$/i;
export const DYNAMIC_CSS_PLACEHOLDER = "__chrome_extension_dynamic_css__:";

const ASSET_ONLY_ENTRY = "\0chrome-extension:assets";

export const CONTENT_DIRECTORY = "modules/contentScripts";

export function discoverContentFiles(root: string, manifest: Manifest, dynamic: DynamicScriptEntry[]) {
  const files: string[] = [];
  const assets: string[] = [];
  if (manifest.content_scripts?.length) return { files, assets };
  const declared = new Set(dynamic.map((entry) => entry.absolute));
  const visit = (dir: string) => {
    for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, item.name);
      if (item.name.startsWith(".") || item.name === "node_modules" || declared.has(file)) continue;
      if (item.isDirectory()) visit(file);
      if (!item.isFile() || /\.d\.[cm]?ts$|\.map$/i.test(file)) continue;
      const relative = path.relative(root, file).split(path.sep).join("/");
      if (SCRIPT_SOURCE.test(file) || CSS_SOURCE.test(file)) files.push(relative);
      else assets.push(relative);
    }
  };
  const dir = path.resolve(root, CONTENT_DIRECTORY);
  if (fs.lstatSync(path.dirname(dir), { throwIfNoEntry: false })?.isDirectory() &&
      fs.lstatSync(dir, { throwIfNoEntry: false })?.isDirectory()) visit(dir);
  return { files: files.sort(), assets: assets.sort() };
}

function withContentFiles(manifest: Manifest, files: string[], override?: string[]): Manifest {
  const scripts = manifest.content_scripts;
  if (scripts !== undefined && !Array.isArray(scripts)) return manifest;
  if (!scripts && !files.length) return manifest;
  const entries: ManifestContentScript[] = (scripts || []).map((entry: ManifestContentScript) =>
    entry && typeof entry === "object" && !Array.isArray(entry)
      ? { ...entry, matches: override ?? entry.matches ?? DEFAULT_MATCHES } : entry,
  );
  if (files.length) {
    const js = files.filter((file) => SCRIPT_SOURCE.test(file));
    const css = files.filter((file) => CSS_SOURCE.test(file));
    entries.push({ matches: override ?? DEFAULT_MATCHES, ...(js.length && { js }), ...(css.length && { css }) });
  }
  return { ...manifest, content_scripts: entries };
}

function dynamicIdFor(absolute: string) {
  const id = path.basename(absolute).replace(/\.[^.]+$/, "").replace(/\W+/g, "-");
  return /^[a-zA-Z0-9]/.test(id) ? id : `script-${id}`;
}

/**
 * Normalizes `contentScripts.dynamic` into validated entries. Array form
 * derives the id from the file name, record form uses the explicit key.
 */
export function dynamicScriptEntries(
  root: string,
  dynamic: ContentScriptsBuildOptions["dynamic"],
): DynamicScriptEntry[] {
  if (!dynamic || dynamic === true) return [];
  const declared: Array<[string, string]> = Array.isArray(dynamic)
    ? dynamic.map((source) => [path.basename(source).replace(/\.[^.]+$/, ""), source])
    : Object.entries(dynamic);
  const seen = new Set<string>();
  return declared.map(([rawId, source]) => {
    if (!DYNAMIC_ID.test(rawId)) {
      throw new Error(
        `[chrome-extension] contentScripts.dynamic id "${rawId}" must start with a letter or digit and contain only letters, digits, underscores or hyphens.`,
      );
    }
    if (seen.has(rawId)) {
      throw new Error(`[chrome-extension] contentScripts.dynamic declares the id "${rawId}" more than once.`);
    }
    seen.add(rawId);
    const absolute = path.resolve(root, source);
    if (!fs.existsSync(absolute)) {
      throw new Error(
        `[chrome-extension] contentScripts.dynamic entry "${source}" does not exist (resolved to ${absolute}).`,
      );
    }
    if (!SCRIPT_SOURCE.test(absolute)) {
      throw new Error(
        `[chrome-extension] contentScripts.dynamic entry "${source}" must be a script source. Stylesheets are collected from chrome.scripting calls or from imports inside a dynamic script.`,
      );
    }
    return {
      id: rawId,
      inputName: `dynamic-${rawId}`,
      source,
      absolute,
      output: `scripts/${rawId}.js`,
      kind: "js" as const,
      origin: "config" as const,
    };
  });
}

function dynamicScriptInputs(entries: DynamicScriptEntry[]) {
  return Object.fromEntries(entries.map((entry) => [entry.inputName, entry.absolute]));
}

interface DynamicLiteral {
  node: { start?: number | null; end?: number | null; value: string };
  kind: "js" | "css";
}

/**
 * Collects string literals passed to the Chrome scripting APIs that load
 * extension files: `executeScript({ files })`, `insertCSS({ files })` and
 * `registerContentScripts([{ js, css }])`.
 */
function scriptInjectionLiterals(code: string, file: string): DynamicLiteral[] {
  const plugins: ParserPlugin[] = ["topLevelAwait"];
  if (/\.(?:ts|tsx)$/.test(file)) plugins.push("typescript");
  if (/\.(?:jsx|tsx)$/.test(file)) plugins.push("jsx");
  const ast = parse(code, { sourceType: "unambiguous", plugins });
  const literals: DynamicLiteral[] = [];
  // Registrations are commonly built in a variable first and read through a
  // property, so identifiers and member accesses are resolved to their
  // initializers within the same module.
  const bindings = new Map<string, Node>();
  const collectBindings = (node: unknown): void => {
    if (!node || typeof node !== "object") return;
    const candidate = node as Node;
    if (candidate.type === "VariableDeclaration") {
      for (const declaration of candidate.declarations) {
        if (declaration.id.type === "Identifier" && declaration.init) {
          bindings.set(declaration.id.name, declaration.init);
        }
      }
    }
    for (const [key, value] of Object.entries(node)) {
      if (key === "loc" || key === "start" || key === "end") continue;
      if (Array.isArray(value)) value.forEach(collectBindings);
      else collectBindings(value);
    }
  };
  collectBindings(ast.program);
  const propertyValue = (object: Node, name: string): Node | undefined => {
    if (object.type !== "ObjectExpression") return undefined;
    for (const member of object.properties) {
      if (member.type !== "ObjectProperty" || member.computed) continue;
      const key = member.key.type === "Identifier" ? member.key.name : member.key.type === "StringLiteral" ? member.key.value : undefined;
      if (key === name) return member.value as Node;
    }
    return undefined;
  };
  const resolve = (node: Node | null | undefined, depth = 0): Node | null | undefined => {
    if (!node || depth >= 6) return node;
    if (node.type === "Identifier") {
      const bound = bindings.get(node.name);
      return bound ? resolve(bound, depth + 1) : node;
    }
    if (node.type === "MemberExpression" && !node.computed && node.property.type === "Identifier") {
      const object = resolve(node.object, depth + 1);
      const value = object ? propertyValue(object, node.property.name) : undefined;
      return value ? resolve(value, depth + 1) : node;
    }
    return node;
  };
  const collect = (value: Node | null | undefined, property: string, forced?: "js" | "css") => {
    const object = resolve(value);
    if (object?.type !== "ObjectExpression") return;
    for (const member of object.properties) {
      if (member.type !== "ObjectProperty" || member.computed) continue;
      const key = member.key.type === "Identifier" ? member.key.name : member.key.type === "StringLiteral" ? member.key.value : undefined;
      const list = resolve(member.value);
      if (key !== property || list?.type !== "ArrayExpression") continue;
      for (const element of list.elements) {
        const item = resolve(element as Node);
        if (item?.type !== "StringLiteral") continue;
        literals.push({
          node: item,
          kind: forced ?? (CSS_SOURCE.test(item.value) ? "css" : "js"),
        });
      }
    }
  };
  const visit = (node: unknown): void => {
    if (!node || typeof node !== "object") return;
    const candidate = node as Node;
    if (candidate.type === "CallExpression") {
      const chain = memberChain(candidate.callee);
      const method = chain?.[0] === "chrome" || chain?.[0] === "browser" ? chain[2] : undefined;
      if (chain?.[1] === "scripting" && method === "registerContentScripts") {
        const list = resolve(candidate.arguments[0] as Node);
        if (list?.type === "ArrayExpression") {
          for (const element of list.elements) {
            collect(element as Node, "js");
            collect(element as Node, "css", "css");
          }
        }
      } else if (chain?.[1] === "scripting" && (method === "executeScript" || method === "insertCSS")) {
        collect(candidate.arguments[0] as Node, "files", method === "insertCSS" ? "css" : undefined);
      }
    }
    for (const [key, value] of Object.entries(node)) {
      if (key === "loc" || key === "start" || key === "end") continue;
      if (Array.isArray(value)) value.forEach(visit);
      else visit(value);
    }
  };
  visit(ast.program);
  return literals;
}

function resolveDynamicSource(value: string, file: string, root: string, publicDir: string | false) {
  if (/^[a-z][a-z\d+.-]*:/i.test(value) || value.startsWith("/") || value.includes("*")) return undefined;
  const insidePublic = (candidate: string) =>
    Boolean(publicDir) && !path.relative(path.resolve(publicDir as string), candidate).startsWith("..");
  for (const candidate of [path.resolve(path.dirname(file), value), path.resolve(root, value)]) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile() && !insidePublic(candidate)) return candidate;
  }
  return undefined;
}

export interface DynamicScriptOutput {
  js: string[];
  css: string[];
  dependencies: string[];
}

/**
 * Resolves built outputs for dynamic entries, grouped by id. A script and its
 * stylesheet share an id when they share a base name. `css` lists stylesheets
 * `chrome.scripting` can inject, `dependencies` are the files that must stay
 * web accessible, including what scripts and stylesheets request at runtime.
 */
export function dynamicScriptOutputs(
  entries: DynamicScriptEntry[],
  bundle: BundleLike,
  imports?: ReadonlyMap<string, readonly string[]>,
  publicDir?: string | false,
  root = process.cwd(),
): Record<string, DynamicScriptOutput> {
  const outputs: Record<string, DynamicScriptOutput> = {};
  for (const entry of entries) {
    const chunkName = `chrome-extension-dynamic-css-${entry.id}`;
    const output = entry.kind === "css"
      ? Object.values(bundle).find(
          (item) => item.type === "asset" && typeof item.name === "string" && item.name.replace(/\.css$/, "") === chunkName,
        )?.fileName ?? outputPathForSource(entry.absolute, root, bundle)
      : entry.output;
    if (!output) continue;
    const normalized = output.replaceAll(path.sep, "/");
    const dependencies = entry.kind === "css"
      ? []
      : contentScriptDependencyFiles(output, bundle).map((file) => file.replaceAll(path.sep, "/"));
    const runtime = entry.kind === "css"
      ? stylesheetFiles(output, bundle, publicDir)
      : contentScriptRuntimeFiles(output, bundle, imports, publicDir);
    const current = outputs[entry.id] ?? { js: [], css: [], dependencies: [] };
    outputs[entry.id] = {
      js: [...new Set([...current.js, ...(entry.kind === "css" ? [] : [normalized])])],
      css: [...new Set([
        ...current.css,
        ...(entry.kind === "css" ? [normalized] : dependencies.filter((file) => file.endsWith(".css"))),
      ])].sort(),
      dependencies: [...new Set([
        ...current.dependencies,
        ...runtime.map((file) => file.replaceAll(path.sep, "/")),
      ])],
    };
  }
  return outputs;
}

function contentScriptInputNames(root: string, manifest: Manifest) {
  const references = manifestSourceReferences(manifest).map(({ value }) => value);
  const contentSources = new Set(
    manifestContentScriptEntries(root, manifest).map(({ source }) => source),
  );
  return new Set(
    references
      .map((entry, index) =>
        contentSources.has(entry) ? manifestInputKey(entry, index) : undefined,
      )
      .filter((name): name is string => Boolean(name)),
  );
}

function bundleItemByFileName(bundle: BundleLike, fileName: string) {
  return Object.values(bundle).find(
    (item) => item.fileName === fileName,
  );
}

function bundleFileNames(bundle: BundleLike) {
  return Object.values(bundle)
    .map((item) => item.fileName)
    .filter((fileName): fileName is string => Boolean(fileName));
}

function resolveBundleImport(
  imported: string,
  fromFileName: string,
  bundle: BundleLike,
) {
  if (bundleItemByFileName(bundle, imported)) return imported;
  const normalized = path.posix.normalize(
    path.posix.join(path.posix.dirname(fromFileName), imported),
  );
  if (bundleItemByFileName(bundle, normalized)) return normalized;
  const basename = path.posix.basename(imported);
  return bundleFileNames(bundle).find(
    (fileName) => path.posix.basename(fileName) === basename,
  );
}

/** Packages whose module instances must survive a content-script replacement. */
const REACT_PERSIST_PACKAGES = ["react", "react-dom", "scheduler", "react-refresh"];

/** Virtual module that installs the React Refresh preamble before React evaluates. */
export const REACT_REFRESH_PREAMBLE_ID = "\0chrome-extension-react-refresh-preamble";

/** Placeholder Vite writes for the dependency list of a dynamic import. */
const VITE_PRELOAD_MARKER = "__VITE_PRELOAD__";

interface StandaloneScriptReport {
  /** Inlined chunks whose `import.meta` stays unresolved in the MAIN world. */
  unresolvedMeta: Set<string>;
  /** Stylesheets of lazily imported chunks that the script cannot load. */
  skippedStyles: Set<string>;
}

interface StandaloneScriptOptions {
  /** Per-registration URL base for assets that change during in-place updates. */
  hmrDirectory?: string;
  /**
   * World the script runs in. Only the ISOLATED world has `chrome.runtime`,
   * which resolves extension URLs for `import.meta.url` and lazy stylesheets.
   */
  world?: "ISOLATED" | "MAIN";
  /** Static imports of each chunk, recorded before standalone output cleared them. */
  imports?: ReadonlyMap<string, readonly string[]>;
  report?: StandaloneScriptReport;
}

type SourceEdit = { start: number; end: number; text: string };

/** Visit every Babel node once, parents before children, without recursion. */
function walkAst(root: unknown, visit: (node: Node) => void) {
  const stack: unknown[] = [root];
  while (stack.length > 0) {
    const value = stack.pop();
    if (!value || typeof value !== "object") continue;
    if (Array.isArray(value)) {
      for (let index = value.length - 1; index >= 0; index -= 1) stack.push(value[index]);
      continue;
    }
    if (typeof (value as { type?: unknown }).type !== "string") continue;
    visit(value as Node);
    for (const [key, child] of Object.entries(value)) {
      if (key !== "loc" && key !== "extra" && !key.endsWith("Comments") && child && typeof child === "object") {
        stack.push(child);
      }
    }
  }
}

function dynamicImportSource(node: Node): Node | undefined {
  if (node.type === "ImportExpression") return node.source;
  if (node.type === "CallExpression" && node.callee.type === "Import") return node.arguments[0] as Node | undefined;
  return undefined;
}

function firstDynamicImport(root: unknown): Node | undefined {
  let found: Node | undefined;
  walkAst(root, (node) => {
    if (!found && dynamicImportSource(node)) found = node;
  });
  return found;
}

function isImportMetaUrl(node: Node | null | undefined): node is Node & { object: Node } {
  if (node?.type !== "MemberExpression" && node?.type !== "OptionalMemberExpression") return false;
  if (node.object.type !== "MetaProperty" || node.object.meta.name !== "import") return false;
  return node.computed
    ? node.property.type === "StringLiteral" && node.property.value === "url"
    : node.property.type === "Identifier" && node.property.name === "url";
}

/**
 * Stylesheets Vite would preload for a dynamic import: the CSS of the target
 * chunk and of its static imports, dependencies first.
 */
function lazyStylesheets(
  target: string,
  owner: string,
  bundle: BundleLike,
  imports?: ReadonlyMap<string, readonly string[]>,
  loaded?: ReadonlySet<string>,
) {
  const styles: string[] = [];
  const seen = new Set<string>([owner, ...(loaded || [])]);
  const visit = (file: string) => {
    if (seen.has(file)) return;
    seen.add(file);
    const chunk = bundleItemByFileName(bundle, file);
    if (!chunk || chunk.type !== "chunk") return;
    for (const dependency of imports?.get(file) ?? chunk.imports ?? []) {
      const resolved = resolveBundleImport(dependency, file, bundle);
      if (resolved) visit(resolved);
    }
    for (const stylesheet of chunk.viteMetadata?.importedCss || []) styles.push(stylesheet.replaceAll(path.sep, "/"));
  };
  visit(target);
  return [...new Set(styles)];
}

/**
 * Rewrite the parts of an inlined chunk that assume ES module loading.
 *
 * Chrome runs content scripts as classic scripts, where `import.meta` is a
 * syntax error. In the ISOLATED world it becomes the chunk's extension URL,
 * so asset URLs keep resolving against the chunk's original location.
 * `import()` specifiers become root-relative because the inlined code no
 * longer lives in the chunk's directory. Chrome resolves them against the
 * script's extension URL in both worlds. Targets in `graph.inlined` are
 * factories of this script, so their import() calls load the factory instead.
 *
 * Vite's preload placeholders are filled here, before Vite would prepend a
 * top-level dependency map to the script. The lists hold only stylesheets,
 * because module preload links in the host page do not reach the content
 * script's module map.
 */
function runtimeReferenceEdits(
  program: Node,
  file: string,
  bundle: BundleLike,
  options: StandaloneScriptOptions,
  graph: ReturnType<typeof contentScriptGraph>,
): SourceEdit[] {
  const isolated = options.world !== "MAIN";
  const edits: SourceEdit[] = [];
  const replace = (node: Node, text: string) => edits.push({ start: node.start!, end: node.end!, text });
  const directory = options.hmrDirectory ?? "";
  const fileUrl = `chrome.runtime.getURL(${JSON.stringify(directory + file)})`;
  const resolvedTarget = (specifier: Node | undefined) =>
    specifier?.type === "StringLiteral" ? resolveBundleImport(specifier.value, file, bundle) : undefined;
  const isMarker = (node: Node | null | undefined): node is Identifier =>
    node?.type === "Identifier" && node.name === VITE_PRELOAD_MARKER;
  const markers: Node[] = [];
  const filled = new Set<Node>();
  const handled = new Set<Node>();
  walkAst(program, (node) => {
    if (handled.has(node)) return;
    if (isMarker(node)) {
      markers.push(node);
      return;
    }
    const specifier = dynamicImportSource(node);
    const target = resolvedTarget(specifier);
    if (specifier && target && graph.inlined.has(target)) {
      // contentScriptGraph placed the target's factory in this script.
      replace(node, `Promise.resolve().then(() => __load(${JSON.stringify(target)}))`);
      return;
    }
    if (specifier && target) replace(specifier, JSON.stringify(`/${directory}${target}`));
    if (node.type === "CallExpression") {
      // Vite emits `preload(() => import("./x.js"), deps, importerUrl?)`. The
      // importer URL is only passed when deps resolve against it.
      const placeholders = node.arguments.flatMap((argument) =>
        isMarker(argument as Node)
          ? [argument as Node]
          : argument.type === "ConditionalExpression"
          ? [argument.consequent, argument.alternate].filter(isMarker)
          : [],
      );
      if (placeholders.length > 0) {
        const lazy = firstDynamicImport(node.arguments[0]);
        const lazyTarget = lazy ? resolvedTarget(dynamicImportSource(lazy)) : undefined;
        const styles = lazyTarget ? lazyStylesheets(lazyTarget, file, bundle, options.imports, graph.static) : [];
        const importer = node.arguments[2] as Node | undefined;
        const loadable = isolated && importer !== undefined;
        if (!loadable) styles.forEach((style) => options.report?.skippedStyles.add(style));
        const deps = JSON.stringify(loadable ? styles.map((style) => `/${directory}${style}`) : []);
        for (const placeholder of placeholders) {
          filled.add(placeholder);
          replace(placeholder, deps);
        }
        if (!isolated && isImportMetaUrl(importer)) {
          // The dependency list is empty, so the importer URL is never read.
          handled.add(importer);
          handled.add(importer.object);
          replace(importer, "void 0");
        }
      }
      return;
    }
    if (isImportMetaUrl(node)) {
      handled.add(node.object);
      if (isolated) replace(node, fileUrl);
      else options.report?.unresolvedMeta.add(file);
    } else if (node.type === "MetaProperty" && node.meta.name === "import") {
      if (isolated) replace(node, `({ url: ${fileUrl} })`);
      else options.report?.unresolvedMeta.add(file);
    }
  });
  // Markers left by dynamic imports that Rollup inlined have no import to serve.
  for (const marker of markers) if (!filled.has(marker)) replace(marker, "void 0");
  return edits;
}

function normalizeModuleId(moduleId: string): string {
  const withoutPrefix = moduleId.startsWith("\u0000") ? moduleId.slice(1) : moduleId;
  return withoutPrefix.replaceAll("\\", "/").split("?")[0];
}

function reactPackageOf(moduleId: string): string | undefined {
  const normalized = normalizeModuleId(moduleId);
  const segments = normalized.split("/node_modules/");
  if (segments.length < 2) return undefined;
  const parts = segments[segments.length - 1].split("/");
  const name = parts[0].startsWith("@") ? `${parts[0]}/${parts[1] || ""}` : parts[0];
  return REACT_PERSIST_PACKAGES.includes(name) ? name : undefined;
}

/**
 * A chunk can be persisted when it contains React modules and no module from
 * another package or from the project. Rollup helpers and virtual modules are
 * neutral.
 */
function reactChunkPackages(moduleIds: string[]): string[] | undefined {
  const packages = new Set<string>();
  for (const moduleId of moduleIds) {
    const normalized = normalizeModuleId(moduleId);
    if (!normalized.includes("/node_modules/")) {
      if (moduleId.startsWith("\u0000")) continue;
      return undefined;
    }
    const name = reactPackageOf(moduleId);
    if (!name) return undefined;
    packages.add(name);
  }
  return packages.size > 0 ? [...packages].sort() : undefined;
}

/**
 * Rollup uses one output format for all inputs. Content scripts need a
 * self-contained function when they are loaded by Chrome, so we inline their
 * static dependency chunks and wrap the resulting code in an IIFE. The
 * generated chunk remains in the bundle for other entries when it is shared.
 *
 * With `reactRefresh`, React and react-dom module instances are persisted in
 * the execution world and `createRoot` reuses the root of a container, so a
 * replacement updates components in place instead of remounting them.
 *
 * `options.world` selects how extension URLs are resolved, as described in
 * `runtimeReferenceEdits`.
 */
function makeStandaloneContentChunk(
  fileName: string,
  bundle: BundleLike,
  seen = new Set<string>(),
  reactRefresh = false,
  options: StandaloneScriptOptions = {},
): string | undefined {
  const item = bundleItemByFileName(bundle, fileName);
  if (!item || item.type !== "chunk" || typeof item.code !== "string") {
    return undefined;
  }
  if (seen.has(fileName)) return "";
  const graph = contentScriptGraph(fileName, bundle, options.imports);
  const lazilyInlined = new Set([...graph.inlined].filter((file) => !graph.static.has(file)));
  const factories: string[] = [];
  const stableExports = new Map<string, Set<string>>();
  const persistKeys = new Map<string, string>();
  let preambleChunk: string | undefined;
  const visit = (file: string) => {
    if (seen.has(file)) return;
    seen.add(file);
    const chunk = bundleItemByFileName(bundle, file);
    if (!chunk || chunk.type !== "chunk" || typeof chunk.code !== "string") return;
    if (reactRefresh) {
      const moduleIds = Object.keys(chunk.modules || {});
      const packages = reactChunkPackages(moduleIds);
      if (packages) persistKeys.set(file, packages.join("+"));
      if (moduleIds.includes(REACT_REFRESH_PREAMBLE_ID)) preambleChunk = file;
    }
    const source = chunk.code;
    const edits: Array<{ start: number; end: number; text: string }> = [];
    const exportBindings: string[] = [];
    const imported = (specifier: string) => {
      const dependency = resolveBundleImport(specifier, file, bundle);
      if (!dependency) throw new Error(`[chrome-extension] Cannot inline content-script import ${specifier} from ${file}.`);
      visit(dependency);
      return `__load(${JSON.stringify(dependency)})`;
    };
    const ast = parse(source, { sourceType: "module" });
    const program = ast.program;
    const stable = new Set<string>();
    stableExports.set(file, stable);
    // Read named imports through their module object. Copying a primitive into
    // a local const would freeze an exported `let` at the time of import.
    const importedValues = new Map<string, string>();
    if (program.body.some((node) => node.type === "ImportDeclaration" || node.type === "ExportNamedDeclaration")) {
      traverse(ast, {
        ExportNamedDeclaration(declaration) {
          if (declaration.node.source) return;
          for (const specifier of declaration.node.specifiers) {
            if (specifier.type !== "ExportSpecifier") continue;
            const binding = declaration.scope.getBinding(specifier.local.name);
            if (binding?.constant && binding.kind !== "module") {
              stable.add(specifier.exported.type === "Identifier" ? specifier.exported.name : specifier.exported.value);
            }
          }
        },
        ImportDeclaration(declaration) {
          const node = declaration.node;
          const load = imported(node.source.value);
          const dependency = resolveBundleImport(node.source.value, file, bundle)!;
          const ref = declaration.scope.generateUid("module");
          let text = node.specifiers.length ? `const ${ref} = ${load};` : `${load};`;
          for (const specifier of node.specifiers) {
            const local = specifier.local.name;
            const key = specifier.type === "ImportSpecifier"
              ? specifier.imported.type === "Identifier" ? specifier.imported.name : specifier.imported.value
              : "default";
            const value = specifier.type === "ImportNamespaceSpecifier" ? ref : `${ref}[${JSON.stringify(key)}]`;
            if (specifier.type === "ImportNamespaceSpecifier" || stableExports.get(dependency)?.has(key)) {
              text += `\nconst ${local} = ${value};`;
              continue;
            }
            importedValues.set(local, value);
            for (const usage of declaration.scope.getBinding(local)!.referencePaths) {
              const parent = usage.parent;
              if (parent.type === "ExportSpecifier") continue;
              const replacement = parent.type === "ObjectProperty" && parent.shorthand
                ? `${local}: ${value}` : `(0, ${value})`;
              edits.push({ start: usage.node.start!, end: usage.node.end!, text: replacement });
            }
          }
          edits.push({ start: node.start!, end: node.end!, text });
        },
      });
    }
    for (const node of program.body) {
      if (node.type === "ExportNamedDeclaration") {
        if (node.declaration) {
          edits.push({ start: node.start!, end: node.declaration.start!, text: "" });
          const declaration = node.declaration;
          const names = declaration.type === "VariableDeclaration"
            ? declaration.declarations.flatMap((value) => value.id.type === "Identifier" ? [value.id.name] : [])
            : "id" in declaration && declaration.id && declaration.id.type === "Identifier" ? [declaration.id.name] : [];
          for (const name of names) exportBindings.push(`${JSON.stringify(name)}: { enumerable: true, get: () => ${name} }`);
        } else {
          const load = node.source ? imported(node.source.value) : undefined;
          for (const specifier of node.specifiers) {
            if (specifier.type !== "ExportSpecifier") continue;
            const name = specifier.exported.type === "Identifier" ? specifier.exported.name : specifier.exported.value;
            const local = specifier.local.name;
            const value = load ? `${load}[${JSON.stringify(local)}]` : importedValues.get(local) ?? local;
            exportBindings.push(`${JSON.stringify(name)}: { enumerable: true, get: () => ${value} }`);
          }
          edits.push({ start: node.start!, end: node.end!, text: "" });
        }
      } else if (node.type === "ExportAllDeclaration") {
        edits.push({ start: node.start!, end: node.end!, text: `Object.assign(__exports, ${imported(node.source.value)});` });
      } else if (node.type === "ExportDefaultDeclaration") {
        edits.push({ start: node.start!, end: node.declaration.start!, text: "const __default = " });
        exportBindings.push(`"default": { enumerable: true, get: () => __default }`);
      }
    }
    if (/import\.meta|import\s*\(|__VITE_PRELOAD__/.test(source)) {
      edits.push(...runtimeReferenceEdits(program, file, bundle, options, graph));
    }
    let transformed = source;
    for (const edit of edits.sort((left, right) => right.start - left.start)) {
      transformed = transformed.slice(0, edit.start) + edit.text + transformed.slice(edit.end);
    }
    factories.push(`${JSON.stringify(file)}: (__exports) => {\n${transformed}\nObject.defineProperties(__exports, {${exportBindings.join(",")}});\n}`);
  };
  visit(fileName);
  lazilyInlined.forEach(visit);
  const refresh = reactRefresh && persistKeys.size > 0;
  const prelude = refresh
    ? [
        "const __persist = (globalThis.__chromeExtensionReactModules ||= Object.create(null));",
        `const __persistKeys = ${JSON.stringify(Object.fromEntries(persistKeys))};`,
        `const __load = (id) => {
  const key = __persistKeys[id];
  if (key) {
    if (__persist[key]) return __persist[key];
    const value = __cache[id] = {};
    __factories[id](value);
    return (__persist[key] = value);
  }
  if (__cache[id]) return __cache[id];
  const value = __cache[id] = {};
  __factories[id](value);
  return value;
};`,
      ].join("\n")
    : "const __load = (id) => { if (__cache[id]) return __cache[id]; const value = __cache[id] = {}; __factories[id](value); return value; };";
  const tail = refresh
    ? `${preambleChunk ? `__load(${JSON.stringify(preambleChunk)});\n` : ""}__load(${JSON.stringify(fileName)});\nif (globalThis.__chromeExtensionRefreshRuntime) globalThis.__chromeExtensionRefreshRuntime.performReactRefresh();`
    : `__load(${JSON.stringify(fileName)});`;
  return `(function () {\nconst __factories = {${factories.join(",\n")}};\nconst __cache = Object.create(null);\n${prelude}\n${tail}\n})();\n`;
}

function contentScriptOutput(
  source: string,
  root: string,
  bundle: BundleLike,
) {
  if (bundleItemByFileName(bundle, source)) return source;
  return outputPathForSource(path.resolve(root, source), root, bundle);
}

function canonicalPath(value: string) {
  const resolved = path.resolve(value);
  try {
    return fs.realpathSync.native(resolved);
  } catch {
    return resolved;
  }
}

function contentScriptDependencyFiles(
  fileName: string,
  bundle: BundleLike,
  seen = new Set<string>(),
): string[] {
  if (seen.has(fileName)) return [];
  seen.add(fileName);
  const item = bundleItemByFileName(bundle, fileName);
  if (!item) return [];
  const dependencies = [
    ...(item.referencedFiles || []),
    ...(item.dynamicImports || []),
    ...(item.viteMetadata?.importedCss
      ? [...item.viteMetadata.importedCss]
      : []),
  ];
  const result = new Set<string>();
  for (const dependency of dependencies) {
    const resolved = resolveBundleImport(dependency, fileName, bundle);
    if (resolved) {
      result.add(resolved);
      contentScriptDependencyFiles(resolved, bundle, seen).forEach((value) =>
        result.add(value),
      );
    } else {
      result.add(dependency.replaceAll(path.sep, "/"));
    }
  }
  return [...result];
}

/**
 * Chunks of a standalone script. Its static graph is inlined into the script.
 * A chunk it loads with import() is inlined as well when that chunk statically
 * depends on an inlined one. Loaded on its own, such a chunk could not import
 * from the script and would get separate instances of the shared modules.
 * Inlined chunks still run only when import() is called. The remaining
 * import() targets load as ES modules together with their static imports.
 */
function contentScriptGraph(
  fileName: string,
  bundle: BundleLike,
  imports?: ReadonlyMap<string, readonly string[]>,
) {
  const chunk = (file: string) => {
    const item = bundleItemByFileName(bundle, file);
    return item?.type === "chunk" ? item : undefined;
  };
  const resolved = (values: readonly string[] | undefined, owner: string) =>
    (values || []).flatMap((value) => {
      const file = resolveBundleImport(value, owner, bundle);
      return file ? [file] : [];
    });
  const staticImports = (file: string) => resolved(imports?.get(file) ?? chunk(file)?.imports, file);
  const dynamicImports = (file: string) => resolved(chunk(file)?.dynamicImports, file);
  const closure = (file: string) => {
    const files = new Set<string>();
    const pending = [file];
    while (pending.length > 0) {
      const next = pending.pop()!;
      if (files.has(next)) continue;
      files.add(next);
      pending.push(...staticImports(next));
    }
    return files;
  };
  const staticFiles = closure(fileName);
  const inlined = new Set(staticFiles);
  for (let changed = true; changed;) {
    changed = false;
    for (const file of [...inlined]) {
      for (const target of dynamicImports(file)) {
        if (inlined.has(target)) continue;
        const files = closure(target);
        if (![...files].some((value) => inlined.has(value))) continue;
        files.forEach((value) => inlined.add(value));
        changed = true;
      }
    }
  }
  const loaded = new Set<string>();
  const pending = [...inlined].flatMap(dynamicImports).filter((file) => !inlined.has(file));
  while (pending.length > 0) {
    const file = pending.pop()!;
    if (loaded.has(file)) continue;
    loaded.add(file);
    pending.push(...staticImports(file), ...dynamicImports(file));
  }
  return { static: staticFiles, inlined, loaded };
}

function stylesheetText(source: string | Uint8Array) {
  return typeof source === "string" ? source : new TextDecoder().decode(source);
}

/**
 * url() values of a built stylesheet that may name a local file: relative,
 * root-relative and localized extension URLs. Paths are output paths.
 */
function stylesheetLocalUrls(css: string, stylesheet: string) {
  const urls: Array<{ start: number; end: number; quote: string; file: string; suffix: string; extension: boolean }> = [];
  for (const match of css.matchAll(/url\(\s*(["']?)([^"')]+?)\1\s*\)/g)) {
    const [whole, quote, value] = match;
    const extension = value.startsWith(EXTENSION_URL_PREFIX);
    if (!extension && /^(?:[a-z][a-z\d+.-]*:|\/\/|#|<)/i.test(value)) continue;
    const [, location, suffix] = /^([^?#]*)(.*)$/.exec(extension ? value.slice(EXTENSION_URL_PREFIX.length) : value)!;
    if (!location) continue;
    const file = extension || location.startsWith("/")
      ? path.posix.normalize(location.replace(/^\/+/, ""))
      : path.posix.normalize(path.posix.join(path.posix.dirname(stylesheet), location));
    if (file === ".." || file.startsWith("../")) continue;
    urls.push({ start: match.index!, end: match.index! + whole.length, quote, file, suffix, extension });
  }
  return urls;
}

/** The output path of a local URL path when the build or `public/` provides it. */
function existingOutputFile(file: string, bundle: BundleLike, publicDir?: string | false) {
  let decoded = file;
  try {
    decoded = decodeURIComponent(file);
  } catch {
    // Keep malformed escapes as written.
  }
  if (bundleItemByFileName(bundle, decoded)) return decoded;
  if (!publicDir) return undefined;
  const absolute = path.join(publicDir, decoded);
  return fs.existsSync(absolute) && fs.statSync(absolute).isFile() ? decoded : undefined;
}

/** Built or public files that a stylesheet in the bundle references with url(). */
function stylesheetFiles(stylesheet: string, bundle: BundleLike, publicDir?: string | false) {
  const item = bundleItemByFileName(bundle, stylesheet);
  if (item?.type !== "asset" || item.source === undefined) return [];
  return stylesheetLocalUrls(stylesheetText(item.source), stylesheet).flatMap(({ file }) => {
    const existing = existingOutputFile(file, bundle, publicDir);
    return existing ? [existing] : [];
  });
}

/**
 * Chrome resolves relative url() values of an injected stylesheet against the
 * web page. Point those that name extension files at the extension. Chrome
 * localizes the extension id in every extension stylesheet, so the file keeps
 * working when an extension page or the page itself links it.
 */
function rewriteInjectedStylesheet(stylesheet: string, bundle: BundleLike, publicDir?: string | false) {
  const item = bundleItemByFileName(bundle, stylesheet);
  if (item?.type !== "asset" || item.source === undefined) return;
  const css = stylesheetText(item.source);
  let rewritten = css;
  for (const url of stylesheetLocalUrls(css, stylesheet).reverse()) {
    if (url.extension || !existingOutputFile(url.file, bundle, publicDir)) continue;
    rewritten = `${rewritten.slice(0, url.start)}url(${url.quote}${EXTENSION_URL_PREFIX}${url.file}${url.suffix}${url.quote})${rewritten.slice(url.end)}`;
  }
  if (rewritten !== css) item.source = rewritten;
}

/**
 * Files a standalone script requests at runtime. These are the stylesheets
 * and assets of its inlined chunks, every chunk it loads as an ES module with
 * that chunk's stylesheets and assets, and the files the stylesheets reference.
 */
function contentScriptRuntimeFiles(
  fileName: string,
  bundle: BundleLike,
  imports?: ReadonlyMap<string, readonly string[]>,
  publicDir?: string | false,
) {
  const { inlined, loaded } = contentScriptGraph(fileName, bundle, imports);
  const files = new Set<string>(loaded);
  for (const file of [...inlined, ...loaded]) {
    const item = bundleItemByFileName(bundle, file);
    if (!item) continue;
    for (const dependency of [
      ...(item.referencedFiles || []),
      ...(item.viteMetadata?.importedCss || []),
      ...(item.viteMetadata?.importedAssets || []),
    ]) {
      files.add(resolveBundleImport(dependency, file, bundle) ?? dependency.replaceAll(path.sep, "/"));
    }
  }
  for (const file of [...files]) {
    if (file.endsWith(".css")) stylesheetFiles(file, bundle, publicDir).forEach((value) => files.add(value));
  }
  return [...files];
}

/**
 * Assets that the chunks' code addresses as `<base><file>`. With a
 * non-relative base Vite writes such URLs, and a content script resolves
 * them against the web page.
 */
function baseAddressedAssets(files: Iterable<string>, bundle: BundleLike, base: string) {
  const prefix = base.endsWith("/") ? base : `${base}/`;
  const assets = new Set<string>();
  for (const file of files) {
    const chunk = bundleItemByFileName(bundle, file);
    if (chunk?.type !== "chunk" || typeof chunk.code !== "string") continue;
    for (const asset of chunk.viteMetadata?.importedAssets || []) {
      if (chunk.code.includes(JSON.stringify(`${prefix}${asset}`).slice(1, -1))) assets.add(asset);
    }
  }
  return [...assets];
}

function canonicalResourceGroupKey(
  group: WebAccessibleResourceByMatch,
) {
  return JSON.stringify(
    Object.fromEntries(
      Object.entries(group)
        .filter(([key]) => key !== "resources")
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, value]) => [
          key,
          Array.isArray(value) ? [...value].sort() : value,
        ]),
    ),
  );
}

/**
 * Merge generated WAR groups with user declarations. Groups with the same
 * match/extension metadata are combined; each resource list is deterministic.
 */
function mergeWebAccessibleResources(
  existing: unknown,
  generated: WebAccessibleResourceByMatch[],
  override?: string[],
) {
  const userGroups = (Array.isArray(existing) ? existing : []).filter(
    (group): group is WebAccessibleResourceByMatch =>
      isPlainObject(group) && Array.isArray(group.resources),
  );
  const groups = userGroups
    .map((group) => ({
      group: override && Array.isArray(group.matches) ? { ...group, matches: override } : group,
      generated: false,
    }))
    .concat(generated.map((group) => ({ group, generated: true })))
    .filter(({ group }) =>
    isPlainObject(group) && Array.isArray(group.resources),
  );
  const merged = new Map<string, WebAccessibleResourceByMatch>();
  for (const { group, generated: isGenerated } of groups) {
    const normalized: WebAccessibleResourceByMatch = {
      ...group,
      resources: [...new Set(
        group.resources
          .filter((resource): resource is string => typeof resource === "string")
          .map((resource) => resource.replaceAll(path.sep, "/")),
      )].sort(),
    };
    const key = canonicalResourceGroupKey(normalized);
    let previous = merged.get(key);
    if (!previous && isGenerated && Array.isArray(normalized.matches)) {
      previous = [...merged.values()].find(
        (candidate) =>
          Array.isArray(candidate.matches) &&
          candidate.matches.length === normalized.matches?.length &&
          [...candidate.matches].sort().every(
            (match, index) => match === [...(normalized.matches || [])].sort()[index],
          ),
      );
    }
    if (previous) {
      previous.resources = [...new Set([
        ...previous.resources,
        ...normalized.resources,
      ])].sort();
    } else {
      merged.set(key, normalized);
    }
  }
  return [...merged.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([, group]) => group);
}

function generatedWebAccessibleResources(
  manifest: Manifest,
  root: string,
  bundle: BundleLike,
  imports?: ReadonlyMap<string, readonly string[]>,
  publicDir?: string | false,
  onResources?: (index: number, files: ReadonlySet<string>) => void,
) {
  const generated: WebAccessibleResourceByMatch[] = [];
  const scripts = manifest.content_scripts;
  if (!Array.isArray(scripts)) return generated;
  scripts.forEach((value, index) => {
    if (!isPlainObject(value) || !Array.isArray(value.matches)) return;
    const resources = new Set<string>();
    for (const field of ["js", "css"] as const) {
      const paths = value[field];
      if (!Array.isArray(paths)) continue;
      for (const source of paths) {
        if (typeof source !== "string" || source.startsWith("<")) continue;
        const output = contentScriptOutput(source, root, bundle);
        if (!output) continue;
        resources.add(output.replaceAll(path.sep, "/"));
        const dependencies = field === "js"
          ? contentScriptRuntimeFiles(output, bundle, imports, publicDir)
          : [...contentScriptDependencyFiles(output, bundle), ...stylesheetFiles(output, bundle, publicDir)];
        dependencies.forEach((fileName) => resources.add(fileName.replaceAll(path.sep, "/")));
      }
    }
    if (resources.size > 0) {
      onResources?.(index, resources);
      generated.push({
        matches: [...new Set(value.matches)].sort(),
        resources: [...resources].sort(),
      });
    }
  });
  return generated;
}

function outputPathForSource(
  source: string,
  root: string,
  bundle: BundleLike,
) {
  const normalized = canonicalPath(source);
  const relative = path
    .relative(canonicalPath(root), normalized)
    .split(path.sep)
    .join("/");
  if (normalized.endsWith(".html")) return relative;
  // CSS (and other static manifest entries) may also receive a Rollup
  // facade chunk when they are supplied as an input. Prefer the emitted
  // asset so content_scripts[].css points at the stylesheet rather than the
  // synthetic JavaScript wrapper.
  const asset = Object.values(bundle).find(
    (candidate) =>
      candidate.type === "asset" &&
      ((candidate.originalFileName &&
          canonicalPath(candidate.originalFileName) === normalized) ||
        candidate.originalFileName === relative ||
        candidate.fileName === relative),
  )?.fileName;
  if (asset && /\.(?:css|png|jpe?g|gif|svg|webp|woff2?|ttf|eot|html)$/i.test(normalized)) {
    return asset;
  }
  const item = Object.values(bundle).find(
    (candidate) =>
      candidate.type === "chunk" &&
      candidate.facadeModuleId &&
      canonicalPath(candidate.facadeModuleId) === normalized,
  );
  if (item?.fileName) return item.fileName;
  return asset || (normalized.endsWith(".html") ? relative : undefined);
}

function rewriteManifestReferences(
  manifest: Manifest,
  root: string,
  bundle: BundleLike,
): Manifest {
  const result = structuredClone(manifest);
  const rewrite = (value: unknown): unknown => {
    if (!isPathReference(value)) return value;
    const output = outputPathForSource(path.resolve(root, value), root, bundle);
    return output || value.replaceAll(path.sep, "/");
  };
  const action = result.action;
  if (isPlainObject(action) && "default_popup" in action) {
    action.default_popup = rewrite(action.default_popup);
  }
  const background = result.background;
  if (isPlainObject(background) && "service_worker" in background) {
    background.service_worker = rewrite(background.service_worker);
  }
  if ("options_page" in result) result.options_page = rewrite(result.options_page);
  if ("devtools_page" in result) result.devtools_page = rewrite(result.devtools_page);
  const optionsUi = result.options_ui;
  if (isPlainObject(optionsUi) && "page" in optionsUi) {
    optionsUi.page = rewrite(optionsUi.page);
  }
  const sidePanel = result.side_panel;
  if (isPlainObject(sidePanel) && "default_path" in sidePanel) {
    sidePanel.default_path = rewrite(sidePanel.default_path);
  }
  const contentScripts = result.content_scripts;
  if (Array.isArray(contentScripts)) {
    for (const script of contentScripts) {
      if (!isPlainObject(script)) continue;
      for (const field of ["js", "css"]) {
        const paths = script[field];
        if (Array.isArray(paths)) script[field] = paths.map(rewrite);
      }
    }
  }
  return result;
}

function rewriteGeneratedPagePaths(
  manifest: Manifest,
  pages: Record<string, string>,
  root: string,
  bundle: BundleLike,
) {
  const replacements = new Map<string, string>();
  for (const [name, source] of Object.entries(pages)) {
    const output = outputPathForSource(source, root, bundle);
    if (output) replacements.set(`${name}/index.html`, output);
  }
  if (replacements.size === 0) return manifest;
  const result = structuredClone(manifest);
  const replace = (value: unknown) =>
    typeof value === "string" ? replacements.get(value) || value : value;
  const action = result.action;
  if (isPlainObject(action) && "default_popup" in action) {
    action.default_popup = replace(action.default_popup);
  }
  const optionsUi = result.options_ui;
  if (isPlainObject(optionsUi) && "page" in optionsUi) {
    optionsUi.page = replace(optionsUi.page);
  }
  const sidePanel = result.side_panel;
  if (isPlainObject(sidePanel) && "default_path" in sidePanel) {
    sidePanel.default_path = replace(sidePanel.default_path);
  }
  if ("devtools_page" in result) result.devtools_page = replace(result.devtools_page);
  return result;
}

function memberChain(node: Node | null | undefined): string[] | null {
  if (node?.type === "Identifier") return [node.name];
  if (
    (node?.type === "MemberExpression" ||
      node?.type === "OptionalMemberExpression") &&
    !node.computed &&
    node.property?.type === "Identifier"
  ) {
    const objectChain = memberChain(node.object);
    return objectChain ? [...objectChain, node.property.name] : null;
  }
  return null;
}

function collectPermissions(code: string, id: string) {
  const plugins: ParserPlugin[] = ["topLevelAwait"];
  if (/\.(?:ts|tsx)$/.test(id)) plugins.push("typescript");
  if (/\.(?:jsx|tsx)$/.test(id)) plugins.push("jsx");
  const ast = parse(code, { sourceType: "unambiguous", plugins });
  const permissions = new Set<string>();
  const permissionApis = new Map<string, Set<string>>();
  const namespaces = new Set<string>();
  const lifecycleBindings = new Set<string>();
  const lifecycleNamespaces = new Set<string>();
  let contentLifecycle = false;
  for (const statement of ast.program.body) {
    if (statement.type !== "ImportDeclaration" ||
        statement.source.value !== "@vite-react-chrome-extension/plugin/client") continue;
    for (const specifier of statement.specifiers) {
      if (specifier.type === "ImportNamespaceSpecifier") lifecycleNamespaces.add(specifier.local.name);
      else if (specifier.type === "ImportSpecifier" &&
               (specifier.imported.type === "Identifier" ? specifier.imported.name : specifier.imported.value) === "defineContentScript") {
        lifecycleBindings.add(specifier.local.name);
      }
    }
  }
  const visit = (node: unknown): void => {
    if (!node || typeof node !== "object") return;
    const candidate = node as Node;
    if (candidate.type === "CallExpression") {
      const callee = candidate.callee;
      if (callee.type === "Identifier" && lifecycleBindings.has(callee.name)) contentLifecycle = true;
      if (callee.type === "MemberExpression" && callee.object.type === "Identifier" &&
          lifecycleNamespaces.has(callee.object.name) && !callee.computed &&
          callee.property.type === "Identifier" && callee.property.name === "defineContentScript") contentLifecycle = true;
    }
    if (
      candidate.type === "MemberExpression" ||
      candidate.type === "OptionalMemberExpression"
    ) {
      const chain = memberChain(candidate);
      if (chain?.[0] === "chrome" || chain?.[0] === "browser") {
        const namespace = chain[1];
        if (namespace) {
          namespaces.add(namespace);
          for (const permission of PERMISSION_MAP[namespace] || []) {
            permissions.add(permission);
            const apis = permissionApis.get(permission) || new Set<string>();
            apis.add(chain.slice(0, Math.min(chain.length, 3)).join("."));
            permissionApis.set(permission, apis);
          }
        }
      }
    }
    for (const [key, value] of Object.entries(node)) {
      if (key === "loc" || key === "start" || key === "end") continue;
      if (Array.isArray(value)) value.forEach(visit);
      else visit(value);
    }
  };
  visit(ast);
  const result = {
    permissions,
    unknownNamespaces: [...namespaces].filter(
      (name) => !(name in PERMISSION_MAP),
    ),
  };
  // Preserve the original enumerable helper shape while exposing provenance
  // to manifest generation and the diagnostic report.
  return Object.defineProperties(result, {
    permissionApis: { value: permissionApis },
    contentLifecycle: { value: contentLifecycle },
  }) as typeof result & { permissionApis: typeof permissionApis; contentLifecycle: boolean };
}

function pagesToManifest(pages: Record<string, string>): Manifest {
  return Object.entries(pages).reduce<Manifest>((manifest, [name]) => {
    const outputPath = `${name}/index.html`;
    const builder = PAGE_MANIFEST[name];
    return builder
      ? deepMerge(manifest, builder({ [name]: outputPath }))
      : manifest;
  }, {});
}

const ICON_DIRECTORY = "icon";
const ICON_FILE = /^icon-([1-9]\d*)\.png$/;

/**
 * Map `icon/icon-<size>.png` files in Vite's public directory to Manifest icon
 * sizes. Vite copies public files to the output root unchanged, so the
 * public-relative path is also the Manifest path.
 */
function discoverIcons(publicDir: string | false | undefined): Record<string, string> {
  if (!publicDir) return {};
  const directory = path.join(publicDir, ICON_DIRECTORY);
  let names: string[];
  try {
    names = fs.readdirSync(directory);
  } catch {
    return {};
  }
  const icons: Record<string, string> = {};
  for (const name of names) {
    const match = ICON_FILE.exec(name);
    if (match && fs.statSync(path.join(directory, name)).isFile()) {
      icons[match[1]] = `${ICON_DIRECTORY}/${name}`;
    }
  }
  return icons;
}

/**
 * Fill `icons` and the `default_icon` of an existing action from discovered
 * icon files. Fields written by the project are kept exactly as written, and
 * an action is never created only to carry icons.
 */
function applyIconConvention(manifest: Manifest, icons: Record<string, string>): Manifest {
  if (Object.keys(icons).length === 0) return manifest;
  const result: Manifest = { ...manifest };
  if (result.icons == null) result.icons = { ...icons };
  if (isPlainObject(result.action) && result.action.default_icon == null) {
    result.action = { ...result.action, default_icon: { ...icons } };
  }
  return result;
}

/** Permissions that Manifest fields require independently of API calls. */
function manifestDerivedPermissions(manifest: Manifest) {
  const permissions = new Map<string, Array<{ file: string; api: string }>>();
  const sidePanel = manifest.side_panel;
  if (isPlainObject(sidePanel)) {
    const file = typeof sidePanel.default_path === "string" && sidePanel.default_path
      ? sidePanel.default_path
      : "manifest.json";
    permissions.set("sidePanel", [{ file, api: "manifest.side_panel" }]);
  }
  return permissions;
}

/**
 * Stylesheets that Vite extracted from the static module graph of a content
 * script chunk. Dependencies come first, matching the order Vite links CSS for
 * HTML entries.
 */
function contentScriptImportedStyles(
  fileName: string,
  bundle: BundleLike,
  seen = new Set<string>(),
): string[] {
  if (seen.has(fileName)) return [];
  seen.add(fileName);
  const item = bundleItemByFileName(bundle, fileName);
  if (!item || item.type !== "chunk") return [];
  const styles: string[] = [];
  for (const imported of item.imports || []) {
    const dependency = resolveBundleImport(imported, fileName, bundle);
    if (dependency) styles.push(...contentScriptImportedStyles(dependency, bundle, seen));
  }
  for (const stylesheet of item.viteMetadata?.importedCss || []) {
    styles.push(stylesheet.replaceAll(path.sep, "/"));
  }
  return [...new Set(styles)];
}

/**
 * Chrome only applies stylesheets listed in `content_scripts[].css`. Append the
 * stylesheets imported by each content script after the declared ones.
 */
function addImportedContentStyles(manifest: Manifest, styles: Map<number, string[]>) {
  const scripts = manifest.content_scripts;
  if (!Array.isArray(scripts)) return;
  for (const [index, files] of styles) {
    const script = scripts[index];
    if (!isPlainObject(script) || ("css" in script && !Array.isArray(script.css))) continue;
    const declared = Array.isArray(script.css) ? script.css : [];
    const added = files.filter((file) => !declared.includes(file));
    if (added.length > 0) script.css = [...declared, ...added];
  }
}

function validateManifest(manifest: Manifest) {
  validateCommonManifestFields(manifest);
}

function referenceMatchesBundle(
  reference: string,
  root: string,
  outputDir: string,
  bundle: BundleLike,
  includePreviousOutput = true,
  publicDir: string | false = path.resolve(root, "public"),
) {
  const normalized = reference.replaceAll(path.sep, "/").replace(/^\.\/+/, "");
  const names = bundleFileNames(bundle).map((name) =>
    name.replaceAll(path.sep, "/"),
  );
  const diskFiles = (directory: string, prefix = ""): string[] => {
    if (!fs.existsSync(directory)) return [];
    return fs
      .readdirSync(directory, { withFileTypes: true })
      .flatMap((entry) => {
        const relative = path.posix.join(prefix, entry.name);
        if (entry.isDirectory()) {
          return diskFiles(path.join(directory, entry.name), relative);
        }
        return entry.isFile() ? [relative] : [];
      });
  };
  const matches = (candidate: string) => {
    if (!candidate.includes("*") && !candidate.includes("?")) {
      return names.includes(candidate);
    }
    const pattern = new RegExp(
      `^${candidate
        .split("")
        .map((character) =>
          character === "*" ? ".*" : character === "?" ? "." : character.replace(/[.+^${}()|[\]\\]/g, "\\$&"),
        )
        .join("")}$`,
    );
    return names.some((name) => pattern.test(name));
  };
  if (matches(normalized)) return true;

  const diskMatches = (directory: string) => {
    const disk = diskFiles(directory);
    if (!normalized.includes("*") && !normalized.includes("?")) {
      return disk.includes(normalized);
    }
    const pattern = new RegExp(
      `^${normalized
        .split("")
        .map((character) =>
          character === "*" ? ".*" : character === "?" ? "." : character.replace(/[.+^${}()|[\]\\]/g, "\\$&"),
        )
        .join("")}$`,
    );
    return disk.some((file) => pattern.test(file));
  };
  if ((includePreviousOutput && diskMatches(outputDir)) || (publicDir && diskMatches(publicDir))) {
    return true;
  }
  const outputPath = path.resolve(outputDir, normalized);
  if (includePreviousOutput && fs.existsSync(outputPath)) return true;
  const sourcePath = path.resolve(root, normalized);
  if (fs.existsSync(sourcePath)) return true;
  return Boolean(publicDir && fs.existsSync(path.resolve(publicDir, normalized)));
}

/**
 * Chrome only loads raster manifest icons. An SVG entry is silently replaced by
 * a generated letter icon without any manifest or runtime error, so surface it
 * as a build warning.
 */
function manifestIconDiagnostics(manifest: Manifest): ManifestDiagnostic[] {
  return manifestReferenceEntries(manifest)
    .filter(({ field, value }) => field.includes("icon") && /\.svg$/i.test(value))
    .map(({ field, value }) => ({
      level: "warning" as const,
      field,
      message: `${field} references "${value}". Chrome does not load SVG manifest icons and falls back to a generated letter icon without reporting an error. Export a PNG (or another raster format) instead.`,
    }));
}

/**
 * Validate that local manifest references resolve to a generated bundle or a
 * file copied from the project/public directory. During unit-level hook tests
 * the bundle is often empty, so diagnostics are warnings; a real build with
 * emitted files escalates missing references to errors.
 */
function diagnoseManifestReferences(
  manifest: Manifest,
  root: string,
  outputDir: string,
  bundle: BundleLike,
  includePreviousOutput = true,
  publicDir: string | false = path.resolve(root, "public"),
): ManifestDiagnostic[] {
  const diagnostics: ManifestDiagnostic[] = [];
  const hasOutput = bundleFileNames(bundle).length > 0;
  for (const { field, value } of manifestReferenceEntries(manifest)) {
    if (value === DYNAMIC_RESOURCE || value.includes("<dynamic_resource>")) continue;
    if (referenceMatchesBundle(value, root, outputDir, bundle, includePreviousOutput, publicDir)) continue;
    const level: ManifestDiagnostic["level"] = hasOutput ? "error" : "warning";
    const sourceLike = /\.(?:c|m)?tsx?|jsx?|vue|svelte$/i.test(value);
    const suggestion = sourceLike
      ? "Build this entry or place a compatible JavaScript file under public/."
      : "Check the path, Vite output, or public/ directory.";
    diagnostics.push({
      level,
      field,
      message: `${field} references "${value}", but no matching output file was found. ${suggestion}`,
    });
  }
  for (const field of ["permissions", "optional_permissions", "host_permissions"]) {
    const values = manifest[field];
    if (!Array.isArray(values)) continue;
    const seen = new Set<string>();
    const duplicates = values.filter((value) => {
      if (typeof value !== "string" || seen.has(value)) return true;
      seen.add(value);
      return false;
    });
    if (duplicates.length > 0) {
      diagnostics.push({
        level: "warning",
        field: `manifest.${field}`,
        message: `manifest.${field} contains duplicate values (${[
          ...new Set(duplicates),
        ].join(", ")}); duplicates will be removed.`,
      });
    }
  }
  return diagnostics;
}

/**
 * Generate a Chrome Manifest V3 extension from a Vite build.
 *
 */
export default function chromeExtension(options: ChromeExtensionOptions = {}): Plugin {
  if (Array.isArray(options.contentScripts)) {
    throw new Error("[chrome-extension] Move the contentScripts array to manifest.content_scripts. The contentScripts option only accepts build settings.");
  }
  const matches = options.allResourceMatch;
  if (matches !== undefined && (!isArrayOfStrings(matches) || matches.some((item) => !item.trim()))) {
    throw new Error("[chrome-extension] allResourceMatch must be an array of non-empty match patterns.");
  }
  const matchOverride = matches?.length ? [...new Set(matches)] : undefined;
  let discovered: ReturnType<typeof discoverContentFiles> = { files: [], assets: [] };
  let resolvedConfig: ResolvedConfig;
  let originalConfig: UserConfig = {};
  let pageEntries: Record<string, string> = {};
  let manifestInput: Manifest =
    options.manifest &&
    typeof options.manifest === "object" &&
    !(options.manifest instanceof Promise)
      ? options.manifest
      : {};
  const modulePermissions = new Map<string, ReturnType<typeof collectPermissions>>();
  let contentInputNames = new Set<string>();
  let backgroundInputNames = new Set<string>();
  let dynamicEntries: DynamicScriptEntry[] = [];
  // A script and its stylesheet share an id when they share a base name.
  const detectedSlots = new Map<string, { js?: DynamicScriptEntry; css?: DynamicScriptEntry }>();
  const emittedDynamicChunks = new Set<string>();
  const allDynamicEntries = () => [
    ...dynamicEntries,
    ...[...detectedSlots.values()].flatMap((slot) => [slot.js, slot.css].filter((entry): entry is DynamicScriptEntry => Boolean(entry))),
  ];
  const registerDetectedEntry = (absolute: string, kind: "js" | "css", file: string, value: string) => {
    const known = allDynamicEntries().find((entry) => entry.absolute === absolute);
    if (known) {
      if (known.kind !== kind) {
        throw new Error(
          `[chrome-extension] ${file} references "${value}" as ${kind === "css" ? "a stylesheet" : "a script"}, but the same file is already registered as ${known.kind === "css" ? "a stylesheet" : "a script"}.`,
        );
      }
      return known;
    }
    const id = dynamicIdFor(absolute);
    const slot = detectedSlots.get(id) ?? {};
    const clash = slot[kind];
    if (clash && clash.absolute !== absolute) {
      throw new Error(
        `[chrome-extension] ${file} references "${value}", which resolves to the dynamic script id "${id}" already used by ${clash.absolute}. Rename one of the files or declare an explicit id with contentScripts.dynamic.`,
      );
    }
    const entry: DynamicScriptEntry = {
      id,
      inputName: `dynamic-${id}`,
      source: path.relative(resolvedConfig.root, absolute),
      absolute,
      output: `scripts/${id}.${kind === "css" ? "css" : "js"}`,
      kind,
      origin: "detected",
    };
    detectedSlots.set(id, { ...slot, [kind]: entry });
    return entry;
  };
  function prepareEntries(root: string) {
    dynamicEntries = dynamicScriptEntries(root, options.contentScripts?.dynamic);
    discovered = discoverContentFiles(root, manifestInput, dynamicEntries);
    const inputManifest = backgroundInputManifest(withContentFiles(manifestInput, discovered.files, matchOverride), options.background);
    contentInputNames = contentScriptInputNames(root, inputManifest);
    const manifestInputs = manifestInputEntries(root, inputManifest);
    const backgroundEntry = typeof options.background === "object" && !("background" in manifestInput)
      ? path.resolve(root, options.background.entry) : undefined;
    backgroundInputNames = new Set(Object.keys(manifestInputs).filter((key) => manifestInputs[key] === backgroundEntry));
    return manifestInputs;
  }

  async function resolveManifest(env: ConfigEnv): Promise<Manifest> {
    const input = options.manifest;
    if (!input) return {};
    const value = typeof input === "function" ? await input(env) : await input;
    return value || {};
  }

  return {
    name: "vite-plugin-chrome-extension",
    resolveId(id) {
      if (id === ASSET_ONLY_ENTRY) return id;
    },
    load(id) {
      if (id === ASSET_ONLY_ENTRY) return "export default 0";
    },
    async configureServer(server) {
      if (options.liveReload === false) return;
      if (!server.httpServer) {
        throw new Error("[chrome-extension] Auto reload requires Vite's HTTP server. Set liveReload: false in middleware mode.");
      }
      if (
        server.config.server.hmr === false ||
        (server.config.server as { ws?: boolean }).ws === false
      ) {
        throw new Error("[chrome-extension] Auto reload requires Vite WebSocket/HMR. Enable server.hmr or set liveReload: false.");
      }
      const cleanup = await configureExtensionDevServer(
        server,
        originalConfig,
        options,
        manifestInput,
        chromeExtension,
      );
      const close = server.close.bind(server);
      server.close = async () => {
        await cleanup();
        await close();
      };
    },
    transform(code, id) {
      if (
        resolvedConfig?.command === "serve" ||
        id.includes("/node_modules/") ||
        !/\.(?:m?[jt]sx?|vue|svelte)$/.test(id)
      ) {
        return null;
      }
      try {
        const result = collectPermissions(code, id);
        modulePermissions.set(id, result);
      } catch (error) {
        modulePermissions.delete(id);
        this.warn(
          `[chrome-extension] AST permission analysis skipped ${id}: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
      const file = id.split("?")[0];
      let literals: DynamicLiteral[] = [];
      try {
        literals = scriptInjectionLiterals(code, file);
      } catch (error) {
        this.warn(
          `[chrome-extension] Dynamic script analysis skipped ${file}: ${error instanceof Error ? error.message : String(error)}`,
        );
        return null;
      }
      if (literals.length === 0) return null;
      const magic = new MagicString(code);
      for (const literal of literals) {
        const value = literal.node.value;
        if (typeof literal.node.start !== "number" || typeof literal.node.end !== "number") continue;
        const absolute = resolveDynamicSource(value, file, resolvedConfig.root, resolvedConfig.publicDir);
        if (!absolute) {
          if (TYPESCRIPT_SOURCE.test(value)) {
            this.error(
              `[chrome-extension] ${file} passes "${value}" to chrome.scripting, but no source file was found relative to the module or the project root. Fix the path or declare the entry with contentScripts.dynamic.`,
            );
          }
          continue;
        }
        const entry = registerDetectedEntry(absolute, literal.kind, file, value);
        const discoveredInput = discovered.files.includes(path.relative(resolvedConfig.root, absolute).split(path.sep).join("/"));
        if (!discoveredInput && entry.origin === "detected" && !emittedDynamicChunks.has(entry.absolute)) {
          emittedDynamicChunks.add(entry.absolute);
          if (entry.kind === "js") this.emitFile({ type: "chunk", id: entry.absolute, fileName: entry.output });
          else this.emitFile({ type: "chunk", id: entry.absolute, name: `chrome-extension-dynamic-css-${entry.id}` });
        }
        magic.overwrite(
          literal.node.start,
          literal.node.end,
          JSON.stringify(entry.kind === "css" ? `${DYNAMIC_CSS_PLACEHOLDER}${entry.id}` : entry.output),
        );
      }
      return { code: magic.toString(), map: magic.generateMap({ hires: true }) };
    },
    async config(userConfig, env) {
      originalConfig = copyDevConfig(userConfig);
      const root = userConfig.root || process.cwd();
      const postcss = userConfig.css?.postcss;
      let css: UserConfig["css"] | undefined;
      if (options.tailwind !== false) {
        const tailwindcss = await loadTailwindPostcss();
        if (!tailwindcss) {
          throw new Error(
            '[chrome-extension] Tailwind CSS is enabled by default, but "@tailwindcss/postcss" is not installed. Install it as a dev dependency or set `tailwind: false`.',
          );
        }
        css = {
          postcss: {
            ...(typeof postcss === "object" ? postcss : {}),
            plugins: [
              ...(typeof postcss === "object" ? postcss.plugins || [] : []),
              tailwindcss({ base: path.resolve(root) }),
            ],
          },
        };
      }
      pageEntries = normalizePages(root, options.pages, options.pageRoot);
      manifestInput = await resolveManifest(env);
      const manifestInputs = prepareEntries(root);
      const dynamicInputs = dynamicScriptInputs(dynamicEntries);
      const userInput = userConfig.build?.rollupOptions?.input;
      const userOutput = userConfig.build?.rollupOptions?.output;
      if (
        Object.keys(pageEntries).length === 0 &&
        Object.keys(manifestInputs).length === 0 &&
        dynamicEntries.length === 0
      ) {
        if (discovered.assets.length && !userInput && !fs.existsSync(path.resolve(root, "index.html"))) {
          return { css, build: { rollupOptions: { input: ASSET_ONLY_ENTRY } } };
        }
        return css ? { css } : undefined;
      }

      const pageInput = {
        ...pageInputEntries(pageEntries),
        ...manifestInputs,
        ...dynamicInputs,
      };
      const input =
        userInput && typeof userInput === "object" && !Array.isArray(userInput)
          ? { ...pageInput, ...userInput }
          : userInput || pageInput;

      const dynamicNames = new Map(dynamicEntries.map((entry) => [entry.inputName, entry.id]));
      const userEntryFileNames =
        userOutput && !Array.isArray(userOutput) && typeof userOutput === "object"
          ? userOutput.entryFileNames
          : undefined;
      const backgroundFileName =
        typeof options.background === "object"
          ? options.background.fileName || "background.js"
          : "background.js";
      const resolveEntryFileName = (chunk: { name: string; facadeModuleId?: string | null }) => {
        const dynamicId = dynamicNames.get(chunk.name);
        if (dynamicId) return `scripts/${dynamicId}.js`;
        if (chunk.facadeModuleId && discovered.files.length) {
          const detected = [...detectedSlots.values()].find(({ js }) => js?.absolute === chunk.facadeModuleId);
          if (detected?.js) return detected.js.output;
        }
        // The project receives the original Rollup chunk object.
        if (typeof userEntryFileNames === "function") return userEntryFileNames(chunk as never);
        if (typeof userEntryFileNames === "string") return userEntryFileNames;
        return backgroundInputNames.has(chunk.name)
          ? backgroundFileName
          : contentInputNames.has(chunk.name)
          ? `content/${chunk.name
              .replace(/^manifest-\d+-/, "")
              .replace(/\W+/g, "-")}.js`
          : "assets/[name]-[hash].js";
      };
      const usesEntryFileNames =
        dynamicNames.size > 0 || discovered.files.length > 0 ||
        ((contentInputNames.size > 0 || backgroundInputNames.size > 0) &&
          userEntryFileNames === undefined);

      return {
        css,
        build: {
          rollupOptions: {
            input,
            output: {
              ...(userConfig.build?.rollupOptions?.output &&
              !Array.isArray(userConfig.build.rollupOptions.output)
                ? userConfig.build.rollupOptions.output
                : {}),
              assetFileNames:
                options.assetFileNames ||
                (userOutput && !Array.isArray(userOutput) && typeof userOutput === "object" && userOutput.assetFileNames) ||
                "assets/css/[name][extname]",
              ...(usesEntryFileNames ? { entryFileNames: resolveEntryFileName } : {}),
            },
          },
        },
      };
    },
    configResolved(config) {
      resolvedConfig = config;
      const manifestInputs = prepareEntries(config.root);
      if (
        Object.keys(pageEntries).length > 0 ||
        Object.keys(manifestInputs).length > 0 ||
        dynamicEntries.length > 0
      ) {
        const pageInput = {
          ...pageInputEntries(pageEntries),
          ...manifestInputs,
          ...dynamicScriptInputs(dynamicEntries),
        };
        const currentInput = config.build.rollupOptions.input;
        config.build.rollupOptions.input =
          currentInput &&
          typeof currentInput === "object" &&
          !Array.isArray(currentInput)
            ? { ...pageInput, ...currentInput }
            : currentInput || pageInput;
      }
    },
    async generateBundle(_outputOptions, bundle) {
      for (const [name, item] of Object.entries(bundle)) {
        if (item.type === "chunk" && item.facadeModuleId === ASSET_ONLY_ENTRY) delete bundle[name];
      }
      // Rollup may reuse unchanged transformed modules between watch builds.
      // Keep per-module results, but only merge modules still in the active graph.
      const activeModules = typeof this.getModuleIds === "function"
        ? new Set(this.getModuleIds())
        : new Set(modulePermissions.keys());
      const usedPermissions = new Set<string>();
      const unknownNamespaces = new Set<string>();
      for (const [id, result] of modulePermissions) {
        if (!activeModules.has(id)) continue;
        result.permissions.forEach((permission) => usedPermissions.add(permission));
        result.unknownNamespaces.forEach((namespace) => unknownNamespaces.add(namespace));
      }
      const autoManifest = deepMerge(
        DEFAULT_MANIFEST,
        pagesToManifest(pageEntries),
      );
      const shortcutManifest: Manifest = {};

      if (options.popup) {
        shortcutManifest.action = { default_popup: options.popup };
      }
      if (options.background) {
        const background =
          typeof options.background === "string"
            ? {
                service_worker: options.background,
                type: "module" as const,
              }
            : {
                service_worker: options.background.entry,
                type: options.background.type || "module",
              };
        shortcutManifest.background = {
          ...background,
        };
      }
      // Rollup knows about aliases and transformed imports. Only inject roots,
      // never a helper, a lazy module or a runtime injection a second time.
      const allDynamic = allDynamicEntries();
      const runtimeFiles = new Set(allDynamic.map((entry) => entry.absolute));
      const roots = discovered.files.filter((file) => {
        const absolute = path.resolve(resolvedConfig.root, file);
        const info = this.getModuleInfo(absolute);
        return !runtimeFiles.has(absolute) && !info?.importers.length && !info?.dynamicImporters.length;
      });
      const explicit = withContentFiles(manifestInput, roots, matchOverride);

      // Explicit manifest config is the final authority over convention and shortcuts.
      // Icon files only fill fields that the explicit config leaves out.
      const generatedManifest = applyIconConvention(
        deepMerge(deepMerge(autoManifest, shortcutManifest), explicit) as Manifest,
        discoverIcons(resolvedConfig.publicDir),
      );
      const contentBuildEnabled = options.contentScripts?.standalone !== false;
      const contentHmr = contentBuildEnabled && options.contentScripts?.hmr && Reflect.get(resolvedConfig, DEV_BUILD);
      const hmrDirectories = new Map<number, string>();
      const importedStyles = new Map<number, string[]>();
      // Static imports of every chunk, read before standalone output clears them.
      const chunkImports = new Map<string, readonly string[]>();
      for (const item of Object.values(bundle)) {
        if (item.type === "chunk") chunkImports.set(item.fileName, [...(item.imports || [])]);
      }
      const standaloneScripts: Array<{
        source: string;
        output: string;
        world: "ISOLATED" | "MAIN";
        report: StandaloneScriptReport;
      }> = [];
      const standaloneScript = (source: string, output: string, world: "ISOLATED" | "MAIN") => {
        const report: StandaloneScriptReport = { unresolvedMeta: new Set(), skippedStyles: new Set() };
        standaloneScripts.push({ source: source.split(path.sep).join("/"), output, world, report });
        return { world, imports: chunkImports, report };
      };
      if (contentBuildEnabled) {
        const sourceEntries = manifestContentScriptEntries(
          resolvedConfig.root,
          generatedManifest,
        );
        // Read the module graph before standalone output clears chunk imports.
        for (const entry of sourceEntries) {
          if (entry.field !== "js") continue;
          const output = contentScriptOutput(entry.source, resolvedConfig.root, bundle);
          if (!output) continue;
          const styles = contentScriptImportedStyles(output, bundle);
          if (styles.length === 0) continue;
          importedStyles.set(entry.scriptIndex, [
            ...new Set([...(importedStyles.get(entry.scriptIndex) || []), ...styles]),
          ]);
        }
        for (const entry of sourceEntries) {
          if (entry.field !== "js") continue;
          const output = contentScriptOutput(
            entry.source,
            resolvedConfig.root,
            bundle,
          );
          if (!output) continue;
          const visited = new Set<string>();
          const usesLifecycle = (file: string): boolean => {
            if (visited.has(file)) return false;
            visited.add(file);
            const chunk = bundle[file];
            if (chunk?.type !== "chunk") return false;
            return Object.entries(chunk.modules || {}).some(([id, module]) =>
              module.renderedLength > 0 && modulePermissions.get(id)?.contentLifecycle,
            ) || (chunk.imports || []).some(usesLifecycle);
          };
          const lifecycle = usesLifecycle(output);
          const declared = generatedManifest.content_scripts?.[entry.scriptIndex];
          if (contentHmr && lifecycle && !declared?.match_about_blank && !declared?.match_origin_as_fallback) {
            hmrDirectories.set(entry.scriptIndex, contentHmrDirectory(entry.scriptIndex));
          }
          const standalone = makeStandaloneContentChunk(
            output,
            bundle,
            new Set<string>(),
            Reflect.get(resolvedConfig, DEV_BUILD) === true,
            {
              ...standaloneScript(entry.source, output, declared?.world === "MAIN" ? "MAIN" : "ISOLATED"),
              hmrDirectory: hmrDirectories.get(entry.scriptIndex),
            },
          );
          const chunk = bundleItemByFileName(bundle, output);
          if (standalone && chunk && chunk.type === "chunk") {
            chunk.code = standalone;
            chunk.imports = [];
            chunk.dynamicImports = chunk.dynamicImports || [];
            (chunk as typeof chunk & { contentHmrLifecycle?: boolean }).contentHmrLifecycle = lifecycle;
          }
        }
      }
      const dynamicOutputs = dynamicScriptOutputs(allDynamic, bundle, chunkImports, resolvedConfig.publicDir, resolvedConfig.root);
      if (contentBuildEnabled) {
        for (const entry of allDynamic) {
          const output = dynamicOutputs[entry.id]?.js[0];
          if (entry.kind !== "js" || !output) continue;
          // The injection world is chosen at runtime; build for the default one.
          const standalone = makeStandaloneContentChunk(
            output,
            bundle,
            new Set<string>(),
            false,
            standaloneScript(entry.source, output, "ISOLATED"),
          );
          const chunk = bundleItemByFileName(bundle, output);
          if (standalone && chunk && chunk.type === "chunk") {
            chunk.code = standalone;
            chunk.imports = [];
            chunk.dynamicImports = chunk.dynamicImports || [];
          }
        }
      }
      const base = resolvedConfig.base ?? "/";
      const relativeUrls =
        base === "" ||
        base === "./" ||
        typeof resolvedConfig.experimental?.renderBuiltUrl === "function";
      for (const { source, output, world, report } of standaloneScripts) {
        if (report.unresolvedMeta.size > 0) {
          const assets = [...new Set([...report.unresolvedMeta].flatMap((file) =>
            [...(bundleItemByFileName(bundle, file)?.viteMetadata?.importedAssets || [])]))];
          this.warn(
            `[chrome-extension] Content script ${source} runs in the MAIN world, where extension URLs are unavailable, but its code uses import.meta${assets.length > 0 ? ` to locate ${assets.join(", ")}` : ""}. Chrome cannot run it. Import these files from an ISOLATED world content script or from a module the script loads with import().`,
          );
        }
        if (world === "MAIN" && report.skippedStyles.size > 0) {
          this.warn(
            `[chrome-extension] Content script ${source} runs in the MAIN world, so CSS imported by modules it loads with import() is not applied: ${[...report.skippedStyles].join(", ")}. Add the stylesheet to this entry's css, or import it from an ISOLATED world content script.`,
          );
        }
        if (relativeUrls) continue;
        const { inlined, loaded } = contentScriptGraph(output, bundle, chunkImports);
        const pageResolved = new Set([
          ...baseAddressedAssets([...inlined, ...loaded], bundle, base),
          ...(world === "ISOLATED" ? report.skippedStyles : []),
        ]);
        if (pageResolved.size > 0) {
          this.warn(
            `[chrome-extension] Content script ${source} loads ${[...pageResolved].join(", ")}, but with base "${base}" content scripts resolve these URLs against the web page. Set base: './' in the Vite config.`,
          );
        }
      }
      // CSS literals are resolved after the stylesheet asset exists, so the
      // rewritten call sites carry a placeholder until now.
      if (detectedSlots.size > 0) {
        for (const item of Object.values(bundle)) {
          if (item.type !== "chunk" || typeof item.code !== "string" || !item.code.includes(DYNAMIC_CSS_PLACEHOLDER)) continue;
          item.code = item.code.replace(
            new RegExp(`"${DYNAMIC_CSS_PLACEHOLDER}([\\w-]+)"`, "g"),
            (_match, id: string) => JSON.stringify(dynamicOutputs[id]?.css[0] ?? ""),
          );
        }
        for (const [fileName, item] of Object.entries(bundle)) {
          if (item.type === "chunk" && /^assets\/chrome-extension-dynamic-css-/.test(fileName)) {
            try { delete bundle[fileName]; } catch { /* Bundlers without mutable bundles keep the empty facade chunk. */ }
          }
        }
      }
      const rewrittenManifest = rewriteManifestReferences(
        rewriteGeneratedPagePaths(
          generatedManifest,
          pageEntries,
          resolvedConfig.root,
          bundle,
        ),
        resolvedConfig.root,
        bundle,
      );
      addImportedContentStyles(rewrittenManifest, importedStyles);
      if (contentBuildEnabled) {
        // Stylesheets Chrome injects into pages, declared or passed to chrome.scripting.
        const injectedStyles = new Set<string>([
          ...(Array.isArray(rewrittenManifest.content_scripts) ? rewrittenManifest.content_scripts : [])
            .flatMap((script: unknown) => isPlainObject(script) && Array.isArray(script.css)
              ? script.css.filter((file): file is string => typeof file === "string")
              : []),
          ...Object.values(dynamicOutputs).flatMap((output) => output.css),
        ]);
        for (const stylesheet of injectedStyles) {
          rewriteInjectedStylesheet(stylesheet, bundle, resolvedConfig.publicDir);
        }
      }
      const manifestPermissions = manifestDerivedPermissions(rewrittenManifest);
      const inferredPermissions = new Set([...usedPermissions, ...manifestPermissions.keys()]);
      const generatedWar = generatedWebAccessibleResources(
        rewrittenManifest,
        resolvedConfig.root,
        bundle,
        chunkImports,
        resolvedConfig.publicDir,
        contentHmr ? (index, files) => {
          const registration = rewrittenManifest.content_scripts?.[index];
          if (registration?.js?.length && !hmrDirectories.has(index)) return;
          const directory = contentHmrDirectory(index);
          if (Object.keys(bundle).some(file => file.startsWith(directory))) {
            throw new Error(`[chrome-extension] ${directory} is reserved for content HMR.`);
          }
          // Mirror only this entry's runtime dependencies. Keep relative paths
          // intact for imports between lazy chunks and their stylesheets.
          for (const file of files) {
            if (registration?.js?.includes(file) || registration?.css?.includes(file)) continue;
            const item = bundle[file];
            const source = item?.type === "chunk" ? item.code : item?.source;
            if (source !== undefined) {
              this.emitFile({ type: "asset", fileName: directory + file, source });
            } else if (resolvedConfig.publicDir && existingOutputFile(file, bundle, resolvedConfig.publicDir)) {
              this.emitFile({ type: "asset", fileName: directory + file, source: fs.readFileSync(path.join(resolvedConfig.publicDir, file)) });
            }
          }
        } : undefined,
      );
      const dynamicResources = Object.values(dynamicOutputs).flatMap((output) => [
        ...output.js,
        ...output.css,
        ...output.dependencies,
      ]);
      for (const file of discovered.assets) {
        const absolute = path.resolve(resolvedConfig.root, file);
        this.addWatchFile(absolute);
        this.emitFile({ type: "asset", fileName: file, source: fs.readFileSync(absolute) });
        dynamicResources.push(file);
      }
      if (dynamicResources.length > 0) {
        generatedWar.push({
          matches: matchOverride ?? DEFAULT_MATCHES,
          resources: [...new Set(dynamicResources.map((file) => file.replaceAll(path.sep, "/")))].sort(),
        });
      }
      if (allDynamic.length > 0) {
        this.emitFile({
          type: "asset",
          fileName: "chrome-extension-dynamic-scripts.json",
          source: `${JSON.stringify({
            version: 1,
            scripts: Object.fromEntries(
              Object.entries(dynamicOutputs)
                .sort(([left], [right]) => left.localeCompare(right))
                .map(([id, output]) => [id, { js: output.js, css: output.css }]),
            ),
          }, null, 2)}\n`,
        });
      }
      if (generatedWar.length > 0 || "web_accessible_resources" in rewrittenManifest) {
        rewrittenManifest.web_accessible_resources =
          mergeWebAccessibleResources(
            rewrittenManifest.web_accessible_resources,
            generatedWar,
            matchOverride,
          );
      }
      if (options.autoPermissions !== false && inferredPermissions.size > 0) {
        rewrittenManifest.permissions = [
          ...new Set([
            ...(rewrittenManifest.permissions || []),
            ...inferredPermissions,
          ]),
        ];
      } else if (Array.isArray(rewrittenManifest.permissions)) {
        rewrittenManifest.permissions = [...new Set(rewrittenManifest.permissions)];
      }
      if (unknownNamespaces.size > 0) {
        this.warn(
          `[chrome-extension] No permission mapping found for API namespaces: ${[
            ...unknownNamespaces,
          ].join(", ")}. Add required permissions manually.`,
        );
      }
      if (
        rewrittenManifest.icons &&
        Object.keys(rewrittenManifest.icons).length === 0
      ) {
        delete rewrittenManifest.icons;
      }
      validateManifest(rewrittenManifest);
      const outputDir = path.resolve(
        resolvedConfig.root,
        resolvedConfig.build.outDir,
      );
      const diagnostics = diagnoseManifestReferences(
        rewrittenManifest,
        resolvedConfig.root,
        outputDir,
        bundle,
        !Reflect.get(resolvedConfig, DEV_BUILD),
        resolvedConfig.publicDir,
      );
      for (const diagnostic of diagnostics) {
        if (diagnostic.level === "error") {
          throw new Error(`[chrome-extension] ${diagnostic.message}`);
        }
        this.warn(`[chrome-extension] ${diagnostic.message}`);
      }
      for (const diagnostic of manifestIconDiagnostics(rewrittenManifest)) {
        this.warn(`[chrome-extension] ${diagnostic.message}`);
      }

      this.emitFile({
        type: "asset",
        fileName: "chrome-extension-diagnostics.json",
        source: `${JSON.stringify({
          version: 1,
          permissions: {
            explicit: [...new Set(generatedManifest.permissions || [])].sort(),
            autoPermissions: options.autoPermissions !== false,
            inferred: [...inferredPermissions].sort().map((permission) => ({
              permission,
              sources: [
                ...[...modulePermissions]
                  .filter(([id, result]) => activeModules.has(id) && result.permissionApis.has(permission))
                  .flatMap(([id, result]) =>
                    [...result.permissionApis.get(permission)!]
                      .filter((api) => api.split(".").length >= 3)
                      .map((api) => ({
                        file: path.relative(resolvedConfig.root, id.split("?")[0]).split(path.sep).join("/"),
                        api,
                      })),
                  ),
                ...(manifestPermissions.get(permission) || []),
              ],
            })),
          },
        }, null, 2)}\n`,
      });
      this.emitFile({
        type: "asset",
        fileName: "manifest.json",
        source: `${JSON.stringify(rewrittenManifest, null, 2)}\n`,
      });
      this.warn(
        `[chrome-extension] Manifest generated for ${path.resolve(resolvedConfig.root, options.outDir || resolvedConfig.build.outDir)}`,
      );
    },
  };
}

export {
  DEFAULT_MANIFEST,
  collectPermissions,
  deepMerge,
  discoverPages,
  diagnoseManifestReferences,
  generatedWebAccessibleResources,
  manifestContentScriptEntries,
  manifestEntryReferences,
  manifestIconDiagnostics,
  manifestReferenceEntries,
  reactPackageOf,
  mergeWebAccessibleResources,
  makeStandaloneContentChunk,
  pagesToManifest,
  rewriteManifestReferences,
  validateManifest,
};
