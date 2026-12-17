import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { request as httpsRequest } from "node:https";
import type { IncomingMessage } from "node:http";
import { extractRecipe } from "@/lib/recipe-import";

export const maxDuration = 30;

const MAX_REQUEST_BYTES = 8_192;
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;
const MAX_REDIRECTS = 4;
const FETCH_TIMEOUT_MS = 9_000;

function isPublicIpv4(address: string): boolean {
  const octets = address.split(".").map(Number);
  if (octets.length !== 4 || octets.some((value) => !Number.isInteger(value) || value < 0 || value > 255)) {
    return false;
  }
  const value = (((octets[0] * 256 + octets[1]) * 256 + octets[2]) * 256 + octets[3]) >>> 0;
  const privateOrReserved: [number, number][] = [
    [0x00000000, 8], [0x0a000000, 8], [0x64400000, 10], [0x7f000000, 8],
    [0xa9fe0000, 16], [0xac100000, 12], [0xc0000000, 24], [0xc0000200, 24],
    [0xc0586300, 24], [0xc0a80000, 16], [0xc6120000, 15], [0xc6336400, 24],
    [0xcb007100, 24], [0xe0000000, 4], [0xf0000000, 4],
  ];

  return !privateOrReserved.some(([network, prefix]) => {
    const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
    return (value & mask) === (network & mask);
  });
}

function parseIpv6(address: string): number[] | null {
  const normalized = address.toLowerCase().split("%")[0];
  if (!normalized || isIP(normalized) !== 6) return null;
  let source = normalized;

  if (source.includes(".")) {
    const lastColon = source.lastIndexOf(":");
    const ipv4 = source.slice(lastColon + 1);
    if (!isPublicIpv4(ipv4)) return null;
    const octets = ipv4.split(".").map(Number);
    source = `${source.slice(0, lastColon)}:${((octets[0] << 8) | octets[1]).toString(16)}:${((octets[2] << 8) | octets[3]).toString(16)}`;
  }

  const halves = source.split("::");
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(":") : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const missing = 8 - left.length - right.length;
  if ((halves.length === 1 && missing !== 0) || (halves.length === 2 && missing < 1)) return null;
  const words = [...left, ...Array(Math.max(0, missing)).fill("0"), ...right].map((part) => Number.parseInt(part, 16));
  return words.length === 8 && words.every((word) => Number.isInteger(word) && word >= 0 && word <= 0xffff)
    ? words
    : null;
}

function isPublicAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return isPublicIpv4(address);
  if (family !== 6) return false;

  const words = parseIpv6(address);
  if (!words) return false;
  const isGlobalUnicast = (words[0] & 0xe000) === 0x2000;
  const isIetfSpecial = words[0] === 0x2001 && words[1] <= 0x01ff;
  const isDocumentation = words[0] === 0x2001 && words[1] === 0x0db8;
  const isSixToFour = words[0] === 0x2002;
  const isDocumentationRange = words[0] === 0x3fff && (words[1] & 0xf000) === 0;
  return isGlobalUnicast && !isIetfSpecial && !isDocumentation && !isSixToFour && !isDocumentationRange;
}

async function validateAndResolve(url: URL): Promise<{ address: string; family: number }> {
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    (url.port && url.port !== "443") ||
    isIP(url.hostname) ||
    url.hostname.endsWith(".") ||
    /\.(?:localhost|local|internal|test|invalid|example)$/i.test(url.hostname)
  ) {
    throw new Error("Use a public HTTPS recipe page.");
  }

  let addresses: { address: string; family: number }[];
  try {
    addresses = await lookup(url.hostname, { all: true, verbatim: true });
  } catch {
    throw new Error("We couldn't find that recipe website.");
  }
  if (!addresses.length || addresses.some(({ address }) => !isPublicAddress(address))) {
    throw new Error("For your safety, imports work only with public recipe websites.");
  }

  return addresses.find(({ family }) => family === 4) ?? addresses[0];
}

function readResponse(response: IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    response.on("data", (chunk: Buffer | string) => {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      total += buffer.length;
      if (total > MAX_RESPONSE_BYTES) {
        response.destroy(new Error("That page is too large to import."));
        reject(new Error("That page is too large to import."));
        return;
      }
      chunks.push(buffer);
    });
    response.on("end", () => resolve(Buffer.concat(chunks)));
    response.on("error", reject);
  });
}

async function fetchPage(url: URL, address: string, family: number): Promise<{
  statusCode: number;
  headers: IncomingMessage["headers"];
  body: Buffer;
}> {
  return new Promise((resolve, reject) => {
    const request = httpsRequest(
      {
        protocol: "https:",
        hostname: url.hostname,
        port: 443,
        method: "GET",
        path: `${url.pathname}${url.search}`,
        headers: {
          Accept: "text/html,application/xhtml+xml",
          "Accept-Encoding": "identity",
          "User-Agent": "LetEmCookRecipeImport/1.0 (+recipe import)",
        },
        lookup: (_hostname, options, callback) => {
          if (options && typeof options === "object" && options.all) {
            callback(null, [{ address, family }]);
            return;
          }
          callback(null, address, family);
        },
      },
      async (response) => {
        try {
          const body = await readResponse(response);
          resolve({ statusCode: response.statusCode ?? 0, headers: response.headers, body });
        } catch (error) {
          reject(error);
        }
      },
    );

    const timeout = setTimeout(() => request.destroy(new Error("Recipe page took too long to respond.")), FETCH_TIMEOUT_MS);
    request.once("close", () => clearTimeout(timeout));
    request.once("error", reject);
    request.end();
  });
}

async function fetchRecipeHtml(startUrl: URL): Promise<{ html: string; finalUrl: string }> {
  let currentUrl = startUrl;

  for (let redirectCount = 0; redirectCount <= MAX_REDIRECTS; redirectCount += 1) {
    const { address, family } = await validateAndResolve(currentUrl);
    const response = await fetchPage(currentUrl, address, family);
    const location = response.headers.location;

    if ([301, 302, 303, 307, 308].includes(response.statusCode) && location) {
      if (redirectCount === MAX_REDIRECTS) throw new Error("That page redirected too many times.");
      currentUrl = new URL(location, currentUrl);
      continue;
    }

    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw new Error("That website couldn't provide a recipe page.");
    }
    const contentType = response.headers["content-type"]?.toLowerCase() ?? "";
    if (!contentType.includes("text/html") && !contentType.includes("application/xhtml+xml")) {
      throw new Error("That link doesn't point to an HTML recipe page.");
    }

    return { html: response.body.toString("utf8"), finalUrl: currentUrl.toString() };
  }

  throw new Error("We couldn't open that recipe page.");
}

async function readJsonBody(request: Request): Promise<{ url?: unknown } | null> {
  const declaredLength = Number(request.headers.get("content-length") ?? 0);
  if (declaredLength > MAX_REQUEST_BYTES) return null;
  if (!request.body) return null;

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_REQUEST_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }

  try {
    const bytes = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return JSON.parse(new TextDecoder().decode(bytes)) as { url?: unknown };
  } catch {
    return null;
  }
}

export async function POST(request: Request): Promise<Response> {
  const originHeader = request.headers.get("origin");
  if (originHeader) {
    let origin: URL;
    try {
      origin = new URL(originHeader);
    } catch {
      return Response.json({ error: "Recipe imports must come from this site." }, { status: 403 });
    }

    const requestUrl = new URL(request.url);
    const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0].trim();
    const requestHost = forwardedHost || request.headers.get("host") || requestUrl.host;
    const forwardedProtocol = request.headers.get("x-forwarded-proto")?.split(",")[0].trim();
    const requestProtocol = forwardedProtocol || requestUrl.protocol.slice(0, -1);
    if (
      origin.host.toLowerCase() !== requestHost.toLowerCase() ||
      origin.protocol !== `${requestProtocol}:`
    ) {
      return Response.json({ error: "Recipe imports must come from this site." }, { status: 403 });
    }
  }

  const body = await readJsonBody(request);
  if (!body || typeof body.url !== "string" || body.url.length > 2_048) {
    return Response.json({ error: "Enter a valid recipe link." }, { status: 400 });
  }

  let sourceUrl: URL;
  try {
    sourceUrl = new URL(body.url);
  } catch {
    return Response.json({ error: "Enter a complete recipe link, including https://." }, { status: 400 });
  }

  try {
    const { html, finalUrl } = await fetchRecipeHtml(sourceUrl);
    const recipe = extractRecipe(html, finalUrl);
    if (!recipe.title) {
      return Response.json({ error: "We couldn't find a title on that page. Add the recipe manually instead." }, { status: 422 });
    }
    return Response.json(recipe, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "We couldn't import that recipe.";
    const status = message.startsWith("Use a public") || message.startsWith("For your safety") ? 400 : 502;
    return Response.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
  }
}
