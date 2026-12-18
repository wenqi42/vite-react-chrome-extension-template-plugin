#!/usr/bin/env node

import fs from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { load } from "cheerio";

const API_INDEX_URL =
  "https://developer.chrome.com/docs/extensions/reference/api?hl=en";
const outputPath = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../packages/vite-plugin-chrome-extension/chrome-permission-map.json",
);

const PERMISSION_TOKEN = /^[a-zA-Z][\w]*(?:\.[a-zA-Z]\w*)*$/;

/**
 * Reviewed decisions applied on top of the scraped "Permissions" section.
 * The plugin keys permissions by namespace, so partially permissioned APIs are
 * mapped conservatively to the permission their sensitive members need.
 * `tests/browser/helpers/permission-map.mjs` cross-checks these against a real Chromium
 * runtime.
 */
const reviewedOverrides: Record<string, { permissions: string[]; reason: string }> = {
  tabs: {
    permissions: ["tabs"],
    reason:
      "The API page lists no permission entries; its prose requires the tabs permission for url, pendingUrl, title and favIconUrl, and Chrome omits those tab fields without it.",
  },
  windows: {
    permissions: ["tabs"],
    reason:
      "The API page prose requires the tabs permission to read url, pendingUrl, title and favIconUrl of the contained tabs.",
  },
  omnibox: {
    permissions: [],
    reason:
      "The API page has no Permissions section, and Chrome exposes the same omnibox members and methods without the omnibox permission.",
  },
};

/**
 * Namespaces whose documentation page is not linked from the API index.
 */
const extraPages: Record<string, { page: string; reason: string }> = {
  wallpaper: {
    page: "wallpaper",
    reason: "ChromeOS-only API page that is no longer linked from the API index.",
  },
};

interface PagePermissions {
  permissions: string[];
  structured: boolean;
}

async function fetchText(url: string, attempts = 3): Promise<string> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return await response.text();
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, 400 * attempt));
    }
  }
  throw new Error(`Failed to fetch ${url}: ${String(lastError)}`);
}

function apiPages(html: string) {
  const $ = load(html);
  const pages = new Map<string, Set<string>>();
  $('a[href*="/docs/extensions/reference/api/"]').each((_, element) => {
    const href = $(element).attr("href");
    // Sub-namespaces use slash paths such as `/api/devtools/inspectedWindow`.
    const match = href?.match(/\/api\/([a-zA-Z][\w]*(?:\/[a-zA-Z][\w]*)?)/);
    if (!match) return;
    // The plugin looks permissions up by the first segment after `chrome.`,
    // so sub-namespaces such as devtools.panels belong to `devtools`.
    const [namespace] = match[1].split("/");
    const entries = pages.get(namespace) || new Set<string>();
    entries.add(match[1]);
    pages.set(namespace, entries);
  });
  return new Map([...pages].sort(([a], [b]) => a.localeCompare(b)));
}

/**
 * Reads the structured "Permissions" section: an `h2` heading followed by a
 * `div` that only contains `<code>` entries. Prose sections are ignored so
 * type names and unrelated sentences never become permissions.
 */
function permissionsFromPage(html: string): PagePermissions {
  const $ = load(html);
  const heading = $("h2")
    .filter((_, element) => $(element).text().trim() === "Permissions")
    .first();
  if (!heading.length) return { permissions: [], structured: false };
  const sibling = heading.next();
  if (sibling.get(0)?.tagName?.toLowerCase() !== "div") {
    return { permissions: [], structured: false };
  }
  const permissions = new Set<string>();
  sibling.find("code").each((_, element) => {
    const value = $(element).text().trim();
    if (PERMISSION_TOKEN.test(value)) permissions.add(value);
  });
  const outside = sibling.clone();
  outside.find("code").remove();
  if (outside.text().replace(/\s+/g, "").length > 0) {
    return { permissions: [], structured: false };
  }
  return { permissions: [...permissions].sort(), structured: true };
}

async function permissionsForNamespace(namespace: string, pages: string[]) {
  const permissions = new Set<string>();
  const sources: string[] = [];
  const missing: string[] = [];
  let structured = false;
  for (const page of pages) {
    const url = `https://developer.chrome.com/docs/extensions/reference/api/${page}?hl=en`;
    try {
      const result = permissionsFromPage(await fetchText(url));
      result.permissions.forEach((permission) => permissions.add(permission));
      structured ||= result.structured;
      sources.push(page);
    } catch (error) {
      // Namespaces such as devtools or system are documented only through
      // sub-pages, so a missing bare page is expected there.
      if (page === namespace && pages.length > 1) continue;
      missing.push(`${page}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  return { permissions: [...permissions].sort(), sources, missing, structured };
}

async function main() {
  const allowMissing = process.argv.includes("--allow-missing");
  const indexHtml = await fetchText(API_INDEX_URL);
  const pages = apiPages(indexHtml);

  const apis: Record<string, string[]> = {};
  const missingPages: string[] = [];
  const unstructured: string[] = [];

  for (const [namespace, entries] of pages) {
    const result = await permissionsForNamespace(namespace, [...entries].sort());
    missingPages.push(...result.missing);
    apis[namespace] = result.permissions;
    if (result.sources.length > 0 && !result.structured) unstructured.push(namespace);
  }

  for (const [namespace, { page, reason }] of Object.entries(extraPages)) {
    const result = await permissionsForNamespace(namespace, [page]);
    missingPages.push(...result.missing);
    apis[namespace] = result.permissions;
    console.log(`extra page ${namespace}: ${reason}`);
  }

  for (const [namespace, { permissions, reason }] of Object.entries(reviewedOverrides)) {
    if (!(namespace in apis)) {
      throw new Error(`Reviewed override "${namespace}" is not a documented namespace.`);
    }
    console.log(`reviewed ${namespace}: ${apis[namespace].join(", ") || "(none)"} -> ${permissions.join(", ")} (${reason})`);
    apis[namespace] = [...permissions].sort();
  }

  if (missingPages.length > 0 && !allowMissing) {
    throw new Error(
      `Unable to read ${missingPages.length} API page(s). Re-run with --allow-missing to keep the previous entries:\n  ${missingPages.join("\n  ")}`,
    );
  }

  const sorted = Object.fromEntries(
    Object.entries(apis).sort(([a], [b]) => a.localeCompare(b)),
  );
  const withPermissions = Object.values(sorted).filter((value) => value.length > 0).length;
  const result = {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    source: API_INDEX_URL,
    description:
      "Chrome extension API namespace to manifest permission map. An empty array means the namespace was reviewed and requires no permission.",
    generatedBy: "scripts/generate-chrome-permission-map.ts",
    coverage: {
      documented: pages.size,
      mapped: Object.keys(sorted).length,
      withPermissions,
      withoutPermissions: Object.keys(sorted).length - withPermissions,
      reviewed: Object.keys(reviewedOverrides).sort(),
      extraPages: Object.keys(extraPages).sort(),
      unstructuredPages: unstructured.sort(),
      missingPages,
    },
    reviewed: reviewedOverrides,
    extraPages,
    apis: sorted,
  };
  await fs.writeFile(outputPath, `${JSON.stringify(result, null, 2)}\n`);

  for (const [namespace, permissions] of Object.entries(sorted)) {
    console.log(`${namespace.padEnd(34)} ${permissions.length ? permissions.join(", ") : "(none)"}`);
  }
  console.log(
    `\nWrote ${Object.keys(sorted).length} API mappings to ${outputPath} (${withPermissions} with permissions, ${Object.keys(sorted).length - withPermissions} without).`,
  );
  if (unstructured.length > 0) {
    console.log(`Pages without a structured Permissions section: ${unstructured.join(", ")}`);
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
