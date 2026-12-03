import { gunzipSync } from "node:zlib";
import { listEndpointSummaries, EUROSTAT_API_SOURCE } from "./eurostatEndpoints.js";

const DEFAULT_TIMEOUT_MS = 30000;
const DEFAULT_MAX_RESPONSE_BYTES = 8 * 1024 * 1024;
const DEFAULT_MAX_RETRIES = 2;
const DEFAULT_RETRY_BASE_DELAY_MS = 500;
const DEFAULT_RETRY_MAX_DELAY_MS = 10000;

const READ_METHODS = new Set(["GET", "HEAD"]);
const RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504]);

const SDMX21_STRUCTURE_TYPES = new Set([
  "dataflow",
  "contentconstraint",
  "datastructure",
  "conceptscheme",
  "codelist",
  "categoryscheme",
  "categorisation"
]);

const SDMX30_STRUCTURE_TYPES = new Set([
  "dataflow",
  "dataconstraint",
  "datastructure",
  "conceptscheme",
  "codelist"
]);

const LANGUAGES = new Set(["en", "fr", "de"]);

function badRequest(message) {
  return Object.assign(new Error(message), { status: 400 });
}

function encodeSegment(value, name) {
  const raw = String(value ?? "").trim();
  if (!raw) {
    throw badRequest(`${name} is required`);
  }
  if (raw.includes("/") || raw.includes("\\") || raw.includes("..")) {
    throw badRequest(`${name} must be a single path segment`);
  }
  // Keep SDMX-meaningful characters (+ , * @ $) literal in path segments.
  return encodeURIComponent(raw)
    .replaceAll("%2B", "+")
    .replaceAll("%2C", ",")
    .replaceAll("%40", "@")
    .replaceAll("%24", "$");
}

function joinUrl(baseUrl, path, query) {
  const normalizedPath = path.startsWith("/") ? path.slice(1) : path;
  const url = new URL(normalizedPath, baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`);

  if (query && typeof query === "object") {
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null || value === "") {
        continue;
      }
      url.searchParams.set(key, String(value));
    }
  }

  return url;
}

function parseResponseBody(contentType, text) {
  if (!text) {
    return null;
  }

  if (contentType.includes("json")) {
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }

  return text;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class EurostatServiceClient {
  constructor({
    baseUrl,
    comextBaseUrl,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    maxResponseBytes = DEFAULT_MAX_RESPONSE_BYTES,
    maxRetries = DEFAULT_MAX_RETRIES,
    retryBaseDelayMs = DEFAULT_RETRY_BASE_DELAY_MS,
    retryMaxDelayMs = DEFAULT_RETRY_MAX_DELAY_MS,
    userAgent = ""
  } = {}) {
    this.baseUrl = String(baseUrl ?? EUROSTAT_API_SOURCE.servers.main).trim().replace(/\/+$/, "");
    this.comextBaseUrl = String(comextBaseUrl ?? EUROSTAT_API_SOURCE.servers.comext)
      .trim()
      .replace(/\/+$/, "");
    this.timeoutMs = Number(timeoutMs) > 0 ? Number(timeoutMs) : DEFAULT_TIMEOUT_MS;
    this.maxResponseBytes =
      Number(maxResponseBytes) > 0 ? Number(maxResponseBytes) : DEFAULT_MAX_RESPONSE_BYTES;
    this.maxRetries = Number.isInteger(Number(maxRetries)) && Number(maxRetries) >= 0
      ? Number(maxRetries)
      : DEFAULT_MAX_RETRIES;
    this.retryBaseDelayMs =
      Number(retryBaseDelayMs) > 0 ? Number(retryBaseDelayMs) : DEFAULT_RETRY_BASE_DELAY_MS;
    this.retryMaxDelayMs =
      Number(retryMaxDelayMs) > 0 ? Number(retryMaxDelayMs) : DEFAULT_RETRY_MAX_DELAY_MS;
    this.userAgent = String(userAgent ?? "").trim();

    for (const [name, value] of [
      ["EUROSTAT_BASE_URL", this.baseUrl],
      ["EUROSTAT_COMEXT_BASE_URL", this.comextBaseUrl]
    ]) {
      let parsed;
      try {
        parsed = new URL(value);
      } catch {
        throw new Error(`${name} must be a valid URL`);
      }
      if (!["http:", "https:"].includes(parsed.protocol)) {
        throw new Error(`${name} must use http or https`);
      }
    }
  }

  getConnectionInfo() {
    return {
      baseUrl: this.baseUrl,
      comextBaseUrl: this.comextBaseUrl,
      timeoutMs: this.timeoutMs,
      maxResponseBytes: this.maxResponseBytes,
      maxRetries: this.maxRetries,
      authMode: "none",
      upstreamAuthentication: "The Eurostat dissemination API is public and requires no credentials.",
      apiSource: {
        title: EUROSTAT_API_SOURCE.title,
        specUrl: EUROSTAT_API_SOURCE.specUrl,
        specPath: EUROSTAT_API_SOURCE.specPath,
        retrievedAt: EUROSTAT_API_SOURCE.retrievedAt
      }
    };
  }

  listKnownEndpoints() {
    return listEndpointSummaries();
  }

  resolveBaseUrl(server) {
    const normalized = String(server ?? "main").toLowerCase();
    if (normalized === "main" || normalized === "") {
      return this.baseUrl;
    }
    if (normalized === "comext") {
      return this.comextBaseUrl;
    }
    throw badRequest("server must be one of: main, comext");
  }

  async request({ method = "GET", path = "/", query, headers = {}, server = "main" }) {
    const upperMethod = String(method).toUpperCase();
    if (!READ_METHODS.has(upperMethod)) {
      throw Object.assign(
        new Error(
          `The Eurostat dissemination API is read-only; method ${upperMethod} is not supported (use GET or HEAD)`
        ),
        { status: 405 }
      );
    }

    const url = joinUrl(this.resolveBaseUrl(server), path, query);
    const requestHeaders = {
      Accept: "application/json, text/plain, text/html, application/xml, text/xml, application/vnd.sdmx.data+json, */*",
      ...headers
    };
    if (this.userAgent && !requestHeaders["User-Agent"] && !requestHeaders["user-agent"]) {
      requestHeaders["User-Agent"] = this.userAgent;
    }

    let attempt = 0;
    // Bounded retries are safe: every supported method is a read.
    for (;;) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), this.timeoutMs);

      let response;
      try {
        response = await fetch(url, {
          method: upperMethod,
          headers: requestHeaders,
          redirect: "follow",
          signal: controller.signal
        });
      } catch (error) {
        clearTimeout(timeoutId);
        if (attempt < this.maxRetries) {
          attempt += 1;
          await sleep(this.backoffDelay(attempt));
          continue;
        }
        const timedOut = error?.name === "AbortError";
        throw Object.assign(
          new Error(
            timedOut
              ? `Eurostat request timed out after ${this.timeoutMs}ms: ${upperMethod} ${url.pathname}`
              : `Eurostat request failed: ${upperMethod} ${url.pathname} (${error?.message ?? error})`
          ),
          { status: timedOut ? 504 : 502 }
        );
      }

      try {
        if (RETRYABLE_STATUS.has(response.status) && attempt < this.maxRetries) {
          attempt += 1;
          const retryAfter = Number(response.headers.get("retry-after"));
          const delay = Number.isFinite(retryAfter) && retryAfter > 0
            ? Math.min(retryAfter * 1000, this.retryMaxDelayMs)
            : this.backoffDelay(attempt);
          await response.arrayBuffer().catch(() => undefined);
          await sleep(delay);
          continue;
        }

        const contentType = String(response.headers.get("content-type") ?? "");
        const contentEncoding = String(response.headers.get("content-encoding") ?? "");
        const declaredLength = Number(response.headers.get("content-length"));
        if (Number.isFinite(declaredLength) && declaredLength > this.maxResponseBytes) {
          throw Object.assign(
            new Error(
              `Eurostat response (${declaredLength} bytes) exceeds the ${this.maxResponseBytes} byte limit; narrow the query (filters, lastNObservations, startPeriod/endPeriod) or use the asynchronous API`
            ),
            { status: 413 }
          );
        }

        let buffer = Buffer.from(await response.arrayBuffer());
        // Gunzip payloads that arrive gzip-compressed at the payload level
        // (e.g. metabase.txt.gz or compress=true responses fetch does not
        // transparently decode).
        const looksGzip = buffer.length > 2 && buffer[0] === 0x1f && buffer[1] === 0x8b;
        if (looksGzip && !contentEncoding.includes("gzip")) {
          try {
            buffer = gunzipSync(buffer);
          } catch {
            // leave as-is; will be surfaced as binary text below
          }
        }

        if (buffer.length > this.maxResponseBytes) {
          throw Object.assign(
            new Error(
              `Eurostat response (${buffer.length} bytes) exceeds the ${this.maxResponseBytes} byte limit; narrow the query (filters, lastNObservations, startPeriod/endPeriod) or use the asynchronous API`
            ),
            { status: 413 }
          );
        }

        const text = buffer.toString("utf8");
        const parsed = parseResponseBody(contentType, text);

        if (!response.ok) {
          const error = new Error(
            `Eurostat request failed: ${upperMethod} ${url.pathname} -> ${response.status}`
          );
          error.status = response.status;
          error.response = parsed;
          throw error;
        }

        return {
          method: upperMethod,
          path: url.pathname,
          url: url.toString(),
          status: response.status,
          contentType,
          bytes: buffer.length,
          data: parsed
        };
      } finally {
        clearTimeout(timeoutId);
      }
    }
  }

  backoffDelay(attempt) {
    return Math.min(this.retryBaseDelayMs * 2 ** (attempt - 1), this.retryMaxDelayMs);
  }

  async healthCheck() {
    // The dissemination API has no dedicated health endpoint; the TOC XSD is
    // the smallest documented static resource.
    return this.request({ method: "GET", path: "/catalogue/toc/TableOfContent.xsd" });
  }

  // --- SDMX 2.1 -----------------------------------------------------------

  async sdmx21Data({
    flow,
    key = "all",
    startPeriod,
    endPeriod,
    firstNObservations,
    lastNObservations,
    dimensionAtObservation,
    detail,
    format,
    server
  } = {}) {
    const query = {
      startPeriod,
      endPeriod,
      firstNObservations,
      lastNObservations,
      dimensionAtObservation,
      detail,
      format
    };
    return this.request({
      method: "GET",
      path: `/sdmx/2.1/data/${encodeSegment(flow, "flow")}/${encodeSegment(key, "key")}`,
      query,
      server
    });
  }

  async sdmx21Structure({
    structureType,
    agencyID = "ESTAT",
    resourceID,
    version = "latest",
    references,
    detail,
    server
  } = {}) {
    const type = String(structureType ?? "").toLowerCase();
    if (!SDMX21_STRUCTURE_TYPES.has(type)) {
      throw badRequest(
        `structureType must be one of: ${[...SDMX21_STRUCTURE_TYPES].join(", ")}`
      );
    }
    return this.request({
      method: "GET",
      path: `/sdmx/2.1/${type}/${encodeSegment(agencyID, "agencyID")}/${encodeSegment(
        resourceID,
        "resourceID"
      )}/${encodeSegment(version, "version")}`,
      query: { references, detail },
      server
    });
  }

  // --- SDMX 3.0 -----------------------------------------------------------

  async sdmx30Data({
    agencyID = "ESTAT",
    resourceID,
    version = "+",
    key,
    c,
    attributes,
    measures,
    format,
    formatVersion,
    lang,
    labels,
    compress,
    server
  } = {}) {
    const segments = [
      "sdmx/3.0/data/dataflow",
      encodeSegment(agencyID, "agencyID"),
      encodeSegment(resourceID, "resourceID"),
      encodeSegment(version, "version")
    ];
    if (key !== undefined && key !== null && String(key).trim() !== "") {
      segments.push(encodeSegment(key, "key"));
    }

    const query = { attributes, measures, format, formatVersion, lang, labels, compress };
    if (c && typeof c === "object") {
      for (const [dimension, filter] of Object.entries(c)) {
        if (filter === undefined || filter === null || filter === "") {
          continue;
        }
        query[`c[${dimension}]`] = String(filter);
      }
    }

    return this.request({ method: "GET", path: `/${segments.join("/")}`, query, server });
  }

  async sdmx30Structure({
    structureType,
    agencyID = "ESTAT",
    resourceID,
    version,
    references,
    detail,
    format,
    formatVersion,
    compress,
    server
  } = {}) {
    const type = String(structureType ?? "").toLowerCase();
    if (!SDMX30_STRUCTURE_TYPES.has(type)) {
      throw badRequest(
        `structureType must be one of: ${[...SDMX30_STRUCTURE_TYPES].join(", ")}`
      );
    }
    const segments = [
      "sdmx/3.0/structure",
      type,
      encodeSegment(agencyID, "agencyID"),
      encodeSegment(resourceID, "resourceID")
    ];
    if (version !== undefined && version !== null && String(version).trim() !== "") {
      segments.push(encodeSegment(version, "version"));
    }
    return this.request({
      method: "GET",
      path: `/${segments.join("/")}`,
      query: { references, detail, format, formatVersion, compress },
      server
    });
  }

  // --- Asynchronous API ---------------------------------------------------

  async asyncStatus({ uuid, server } = {}) {
    return this.request({
      method: "GET",
      path: `/1.0/async/status/${encodeSegment(uuid, "uuid")}`,
      server
    });
  }

  async asyncData({ uuid, server } = {}) {
    return this.request({
      method: "GET",
      path: `/1.0/async/data/${encodeSegment(uuid, "uuid")}`,
      server
    });
  }

  // --- Catalogue ----------------------------------------------------------

  async catalogueDcat({ agencyID = "ESTAT", extractionType, server } = {}) {
    const segments = ["catalogue/dcat", encodeSegment(agencyID, "agencyID")];
    if (extractionType !== undefined && extractionType !== null && String(extractionType) !== "") {
      const normalized = String(extractionType).toUpperCase();
      if (!["FULL", "UPDATES"].includes(normalized)) {
        throw badRequest("extractionType must be one of: FULL, UPDATES");
      }
      segments.push(normalized);
    }
    return this.request({ method: "GET", path: `/${segments.join("/")}`, server });
  }

  async catalogueMetabase({ server } = {}) {
    return this.request({ method: "GET", path: "/catalogue/metabase.txt.gz", server });
  }

  async catalogueRss({ language = "en", server } = {}) {
    const normalized = String(language).toLowerCase();
    if (!LANGUAGES.has(normalized)) {
      throw badRequest("language must be one of: en, fr, de");
    }
    return this.request({
      method: "GET",
      path: `/catalogue/rss/${normalized}/statistics-update.rss`,
      server
    });
  }

  async catalogueTocSchema({ server } = {}) {
    return this.request({ method: "GET", path: "/catalogue/toc/TableOfContent.xsd", server });
  }

  async catalogueTocTxt({ lang = "en", server } = {}) {
    const normalized = String(lang).toLowerCase();
    if (!LANGUAGES.has(normalized)) {
      throw badRequest("lang must be one of: en, fr, de");
    }
    return this.request({ method: "GET", path: "/catalogue/toc/txt", query: { lang: normalized }, server });
  }

  async catalogueTocXml({ server } = {}) {
    return this.request({ method: "GET", path: "/catalogue/toc/xml", server });
  }

  // --- Statistics ---------------------------------------------------------

  async statisticsData({
    datasetCode,
    lang,
    format,
    filters,
    sinceTimePeriod,
    untilTimePeriod,
    lastTimePeriod,
    server
  } = {}) {
    const query = { format, lang, sinceTimePeriod, untilTimePeriod, lastTimePeriod };
    if (filters && typeof filters === "object") {
      for (const [dimension, value] of Object.entries(filters)) {
        if (value === undefined || value === null || value === "") {
          continue;
        }
        const normalizedDimension = String(dimension).trim();
        if (!/^[A-Za-z0-9_-]+$/.test(normalizedDimension)) {
          throw badRequest(`Invalid filter dimension code: ${dimension}`);
        }
        query[normalizedDimension] = Array.isArray(value) ? value.join(",") : String(value);
      }
    }
    return this.request({
      method: "GET",
      path: `/statistics/1.0/data/${encodeSegment(datasetCode, "datasetCode")}`,
      query,
      server
    });
  }

  // --- SBS convenience ----------------------------------------------------

  async listSbsDatasets({ lang = "en", prefixes = ["sbs"], limit = 500 } = {}) {
    const normalizedPrefixes = (Array.isArray(prefixes) ? prefixes : [prefixes])
      .map((prefix) => String(prefix).trim().toLowerCase())
      .filter(Boolean);
    if (normalizedPrefixes.length === 0) {
      throw badRequest("prefixes must contain at least one dataset code prefix");
    }
    const boundedLimit = Number.isInteger(Number(limit)) && Number(limit) > 0
      ? Math.min(Number(limit), 5000)
      : 500;

    const toc = await this.catalogueTocTxt({ lang });
    const text = typeof toc.data === "string" ? toc.data : "";
    const lines = text.split("\n");
    const header = (lines[0] ?? "").split("\t").map((column) => column.replaceAll('"', "").trim());
    const datasets = [];

    for (const line of lines.slice(1)) {
      if (datasets.length >= boundedLimit) {
        break;
      }
      const columns = line.split("\t").map((column) => column.replaceAll('"', "").trim());
      if (columns.length < 2) {
        continue;
      }
      const record = {};
      for (let index = 0; index < header.length && index < columns.length; index += 1) {
        record[header[index] || `column${index}`] = columns[index];
      }
      const code = String(record.code ?? "").toLowerCase();
      const type = String(record.type ?? "").toLowerCase();
      if (!code || (type && type !== "dataset" && type !== "table")) {
        continue;
      }
      if (normalizedPrefixes.some((prefix) => code.startsWith(prefix))) {
        datasets.push(record);
      }
    }

    return {
      status: toc.status,
      source: { method: "GET", path: "/catalogue/toc/txt", lang },
      prefixes: normalizedPrefixes,
      count: datasets.length,
      truncated: datasets.length >= boundedLimit,
      datasets
    };
  }
}
