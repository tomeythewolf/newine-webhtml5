/** Cloudflare Worker entry point for the vinext-starter template. */
import { handleImageOptimization, DEFAULT_DEVICE_SIZES, DEFAULT_IMAGE_SIZES } from "vinext/server/image-optimization";
import handler from "vinext/server/app-router-entry";

const SOURCE_ORIGIN = "https://www.newine.com.ar";
const SOURCE_RESOURCE_PREFIXES = [
  "/wp-admin/",
  "/wp-content/",
  "/wp-includes/",
  "/wp-json/",
];

const SOURCE_RESOURCE_FILES = new Set([
  "/comments/feed/",
  "/feed/",
  "/xmlrpc.php",
]);

const STRIPPED_PROXY_REQUEST_HEADERS = new Set([
  "accept-encoding",
  "cf-connecting-ip",
  "cf-ipcountry",
  "cf-ray",
  "host",
  "x-forwarded-for",
  "x-forwarded-host",
  "x-forwarded-proto",
  "x-real-ip",
]);

const STRIPPED_PROXY_RESPONSE_HEADERS = new Set([
  "content-length",
  "content-security-policy",
  "content-security-policy-report-only",
  "set-cookie",
  "transfer-encoding",
  "x-frame-options",
]);

interface Env {
  ASSETS: Fetcher;
  DB: D1Database;
  IMAGES: {
    input(stream: ReadableStream): {
      transform(options: Record<string, unknown>): {
        output(options: { format: string; quality: number }): Promise<{ response(): Response }>;
      };
    };
  };
}

interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

function shouldProxySourceResource(pathname: string) {
  return (
    SOURCE_RESOURCE_FILES.has(pathname) ||
    SOURCE_RESOURCE_PREFIXES.some((prefix) => pathname.startsWith(prefix))
  );
}

function normalizeSourceResourcePath(pathname: string) {
  return pathname.replace(/(\.[a-z0-9]{1,8})\/$/i, "$1");
}

function cloneProxyRequestHeaders(request: Request) {
  const headers = new Headers();

  request.headers.forEach((value, key) => {
    if (!STRIPPED_PROXY_REQUEST_HEADERS.has(key.toLowerCase())) {
      headers.set(key, value);
    }
  });

  headers.set(
    "user-agent",
    request.headers.get("user-agent") ||
      "Mozilla/5.0 (compatible; NewineClone/1.0)",
  );

  return headers;
}

function cloneProxyResponseHeaders(response: Response) {
  const headers = new Headers();

  response.headers.forEach((value, key) => {
    if (!STRIPPED_PROXY_RESPONSE_HEADERS.has(key.toLowerCase())) {
      headers.set(key, value);
    }
  });

  headers.set("access-control-allow-origin", "*");
  headers.set("x-newine-clone-source", SOURCE_ORIGIN);
  return headers;
}

async function proxySourceResource(request: Request) {
  const requestUrl = new URL(request.url);
  const sourceUrl = new URL(SOURCE_ORIGIN);
  sourceUrl.pathname = normalizeSourceResourcePath(requestUrl.pathname);
  sourceUrl.search = requestUrl.search;

  const method = request.method.toUpperCase();
  const init: RequestInit = {
    method,
    headers: cloneProxyRequestHeaders(request),
    redirect: "follow",
  };

  if (method !== "GET" && method !== "HEAD") {
    init.body = request.body;
  }

  const response = await fetch(sourceUrl.toString(), init);

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: cloneProxyResponseHeaders(response),
  });
}

// Image security config. SVG sources with .svg extension auto-skip the
// optimization endpoint on the client side (served directly, no proxy).
// To route SVGs through the optimizer (with security headers), set
// dangerouslyAllowSVG: true in next.config.js and uncomment below:
// const imageConfig: ImageConfig = { dangerouslyAllowSVG: true };

const worker = {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (shouldProxySourceResource(url.pathname)) {
      return proxySourceResource(request);
    }

    if (url.pathname === "/_vinext/image") {
      const allowedWidths = [...DEFAULT_DEVICE_SIZES, ...DEFAULT_IMAGE_SIZES];
      return handleImageOptimization(request, {
        fetchAsset: (path) => env.ASSETS.fetch(new Request(new URL(path, request.url))),
        transformImage: async (body, { width, format, quality }) => {
          const result = await env.IMAGES.input(body).transform(width > 0 ? { width } : {}).output({ format, quality });
          return result.response();
        },
      }, allowedWidths);
    }

    return handler.fetch(request, env, ctx);
  },
};

export default worker;
