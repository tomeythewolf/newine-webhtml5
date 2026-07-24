const SOURCE_ORIGIN = "https://www.newine.com.ar";
const SOURCE_HOSTS = ["www.newine.com.ar", "newine.com.ar"];
const GA4_MEASUREMENT_ID = "G-72PPPCNY4C";
const FLOATING_WHATSAPP_URL = "https://wa.me/541169186677";
const TEXT_TYPES = [
  "text/html",
  "text/css",
  "text/javascript",
  "application/javascript",
  "application/json",
  "application/xml",
  "text/xml",
];

const STRIPPED_REQUEST_HEADERS = new Set([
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

const STRIPPED_RESPONSE_HEADERS = new Set([
  "accept-ranges",
  "connection",
  "content-encoding",
  "content-length",
  "content-security-policy",
  "content-security-policy-report-only",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "set-cookie",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
  "x-frame-options",
]);

export const dynamic = "force-dynamic";

function hasFileExtension(pathname: string) {
  return /\/[^/]+\.[a-z0-9]{1,8}$/i.test(pathname);
}

function normalizeSourcePagePath(pathname: string) {
  if (
    pathname === "/" ||
    pathname.endsWith("/") ||
    hasFileExtension(pathname)
  ) {
    return pathname;
  }

  return `${pathname}/`;
}

function buildSourceUrl(request: Request) {
  const incoming = new URL(request.url);
  const source = new URL(SOURCE_ORIGIN);
  source.pathname = normalizeSourcePagePath(incoming.pathname);
  source.search = incoming.search;
  return source;
}

function cloneRequestHeaders(request: Request) {
  const headers = new Headers();

  request.headers.forEach((value, key) => {
    if (!STRIPPED_REQUEST_HEADERS.has(key.toLowerCase())) {
      headers.set(key, value);
    }
  });

  headers.set(
    "user-agent",
    request.headers.get("user-agent") ||
      "Mozilla/5.0 (compatible; NewineClone/1.0)",
  );

  const referer = headers.get("referer");
  if (referer) {
    headers.set("referer", rewriteLocalUrlToSource(referer, request.url));
  }

  return headers;
}

function cloneResponseHeaders(response: Response, request: Request) {
  const headers = new Headers();

  response.headers.forEach((value, key) => {
    if (!STRIPPED_RESPONSE_HEADERS.has(key.toLowerCase())) {
      headers.set(key, value);
    }
  });

  const location = response.headers.get("location");
  if (location) {
    headers.set("location", rewriteSourceUrlToLocal(location, request.url));
  }

  headers.set("x-newine-clone-source", SOURCE_ORIGIN);
  return headers;
}

function isTextResponse(response: Response) {
  const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";
  return TEXT_TYPES.some((type) => contentType.includes(type));
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function rewriteSourceUrlToLocal(value: string, requestUrl: string) {
  const local = new URL(requestUrl);
  const localOrigin = local.origin;
  const localHost = local.host;
  const escapedLocalOrigin = localOrigin.replace(/\//g, "\\/");
  const escapedLocalHost = localHost.replace(/\//g, "\\/");
  let rewritten = value;

  for (const host of SOURCE_HOSTS) {
    const escapedHost = escapeRegExp(host);
    rewritten = rewritten
      .replace(new RegExp(`https?://${escapedHost}`, "g"), localOrigin)
      .replace(new RegExp(`//${escapedHost}`, "g"), `//${localHost}`)
      .replace(new RegExp(`https?:\\\\/\\\\/${escapedHost}`, "g"), escapedLocalOrigin)
      .replace(new RegExp(`\\\\/\\\\/${escapedHost}`, "g"), `\\\\/\\\\/${escapedLocalHost}`);
  }

  return rewritten;
}

function rewriteLocalUrlToSource(value: string, requestUrl: string) {
  const local = new URL(requestUrl);
  return value
    .replaceAll(local.origin, SOURCE_ORIGIN)
    .replaceAll(`//${local.host}`, `//${new URL(SOURCE_ORIGIN).host}`)
    .replaceAll(local.origin.replace(/\//g, "\\/"), SOURCE_ORIGIN.replace(/\//g, "\\/"))
    .replaceAll(
      `\\/\\/${local.host}`,
      `\\/\\/${new URL(SOURCE_ORIGIN).host}`,
    );
}

function readHtmlAttribute(tag: string, name: string) {
  const pattern = new RegExp(`\\s${name}=([\"'])(.*?)\\1`, "i");
  return tag.match(pattern)?.[2] ?? null;
}

function upsertHtmlAttribute(tag: string, name: string, value: string) {
  const pattern = new RegExp(`\\s${name}=([\"'])(.*?)\\1`, "i");
  const attribute = ` ${name}="${value.replace(/"/g, "&quot;")}"`;

  if (pattern.test(tag)) {
    return tag.replace(pattern, attribute);
  }

  return tag.replace(/\s*\/?>$/, (ending) => `${attribute}${ending}`);
}

function normalizeLazyImages(html: string) {
  return html.replace(/<img\b[^>]*>/gi, (tag) => {
    const dataSrc = readHtmlAttribute(tag, "data-src");
    const dataSrcset = readHtmlAttribute(tag, "data-srcset");
    const dataSizes = readHtmlAttribute(tag, "data-sizes");
    let normalized = tag;

    if (dataSrc) {
      normalized = upsertHtmlAttribute(normalized, "src", dataSrc);
    }

    if (dataSrcset) {
      normalized = upsertHtmlAttribute(normalized, "srcset", dataSrcset);
    }

    if (dataSizes) {
      normalized = upsertHtmlAttribute(normalized, "sizes", dataSizes);
    }

    normalized = normalized
      .replace(/\slazy(?:load|loading)\b/g, "")
      .replace(/\sclass=(["'])(.*?)\1/i, (_match, quote: string, classes: string) => {
        const classNames = classes
          .split(/\s+/)
          .filter((className) => className && !/^lazy(?:load|loading)$/.test(className));
        return classNames.length ? ` class=${quote}${classNames.join(" ")}${quote}` : "";
      });

    return normalized;
  });
}

function removeSecondaryContactButtons(html: string) {
  return html
    .replace(
      /<div\b(?=[^>]*\bet_pb_button_module_wrapper\b)[^>]*>\s*<a\b(?=[^>]*href=["'][^"']*\/international-sales\/?(?:[?#][^"']*)?["'])[^>]*>[\s\S]*?<\/a>\s*<\/div>/gi,
      "",
    )
    .replace(
      /<div\b(?=[^>]*\bet_pb_button_module_wrapper\b)[^>]*>\s*<a\b(?=[^>]*href=["'][^"']*\/postventa\/?(?:[?#][^"']*)?["'])[^>]*>[\s\S]*?<\/a>\s*<\/div>/gi,
      "",
    );
}

function updateBudgetButtonLinks(html: string) {
  return html.replace(/<a\b[^>]*>[\s\S]*?<\/a>/gi, (tag) => {
    if (!/Quiero un presupuesto/i.test(tag)) {
      return tag;
    }

    return tag.replace(/^<a\b[^>]*>/i, (openingTag) =>
      upsertHtmlAttribute(
        upsertHtmlAttribute(
          upsertHtmlAttribute(openingTag, "href", FLOATING_WHATSAPP_URL),
          "target",
          "_blank",
        ),
        "rel",
        "noopener noreferrer",
      ),
    );
  });
}

function injectFloatingWhatsApp(html: string) {
  if (
    html.includes("newine-floating-whatsapp") ||
    !/<\/body\s*>/i.test(html)
  ) {
    return html;
  }

  const widget = `<style>
      .newine-floating-whatsapp {
        align-items: center;
        background: #25d366;
        border-radius: 999px;
        bottom: 92px;
        box-shadow: 0 10px 24px rgba(0, 0, 0, 0.24);
        display: flex;
        height: 62px;
        justify-content: center;
        position: fixed;
        right: 24px;
        transition: transform 180ms ease, box-shadow 180ms ease;
        width: 62px;
        z-index: 100000;
      }

      .newine-floating-whatsapp:hover,
      .newine-floating-whatsapp:focus-visible {
        box-shadow: 0 12px 28px rgba(0, 0, 0, 0.3);
        transform: translateY(-2px);
      }

      .newine-floating-whatsapp svg {
        display: block;
        height: 34px;
        width: 34px;
      }

      @media (max-width: 767px) {
        .newine-floating-whatsapp {
          bottom: 82px;
          height: 56px;
          right: 18px;
          width: 56px;
        }

        .newine-floating-whatsapp svg {
          height: 31px;
          width: 31px;
        }
      }
    </style>
    <a
      aria-label="Enviar mensaje por WhatsApp"
      class="newine-floating-whatsapp"
      href="${FLOATING_WHATSAPP_URL}"
      rel="noopener noreferrer"
      target="_blank"
    >
      <svg aria-hidden="true" viewBox="0 0 32 32" focusable="false">
        <path fill="#ffffff" d="M16.01 3.2c-7.04 0-12.77 5.69-12.77 12.68 0 2.4.68 4.75 1.97 6.78L3.12 28.8l6.39-2.03a12.88 12.88 0 0 0 6.5 1.76c7.04 0 12.77-5.69 12.77-12.68S23.05 3.2 16.01 3.2Zm0 23.18c-2.03 0-4.01-.58-5.71-1.68l-.41-.26-3.7 1.18 1.2-3.54-.28-.44a10.33 10.33 0 0 1-1.72-5.76c0-5.8 4.76-10.52 10.62-10.52s10.62 4.72 10.62 10.52S21.87 26.38 16.01 26.38Zm5.83-7.87c-.32-.16-1.89-.93-2.18-1.03-.29-.11-.51-.16-.72.16-.21.31-.82 1.03-1 1.24-.18.21-.37.24-.69.08-.32-.16-1.35-.49-2.57-1.56-.95-.85-1.59-1.89-1.78-2.21-.18-.31-.02-.49.14-.64.14-.14.32-.37.48-.55.16-.18.21-.31.32-.52.11-.21.05-.39-.03-.55-.08-.16-.72-1.72-.98-2.35-.26-.62-.52-.54-.72-.55h-.61c-.21 0-.55.08-.85.39-.29.31-1.11 1.08-1.11 2.64 0 1.56 1.14 3.07 1.3 3.28.16.21 2.25 3.42 5.45 4.8.76.33 1.36.52 1.82.67.76.24 1.46.21 2.01.13.61-.09 1.89-.77 2.15-1.51.27-.74.27-1.38.19-1.51-.08-.13-.29-.21-.61-.37Z"/>
      </svg>
    </a>`;

  return html.replace(/<\/body\s*>/i, `${widget}</body>`);
}

function injectGenerateLeadTracking(html: string) {
  if (
    html.includes("__newineGenerateLeadTrackingInstalled") ||
    !/<\/body\s*>/i.test(html)
  ) {
    return html;
  }

  const script = `<script>
      (function () {
        if (window.__newineGenerateLeadTrackingInstalled) return;
        window.__newineGenerateLeadTrackingInstalled = true;

        var measurementId = ${JSON.stringify(GA4_MEASUREMENT_ID)};
        window.dataLayer = window.dataLayer || [];
        window.gtag = window.gtag || function () {
          window.dataLayer.push(arguments);
        };

        function isBudgetCta(link) {
          return /quiero un presupuesto/i.test((link.textContent || "").trim());
        }

        function isTrackedLeadLink(link) {
          if (!link) return false;
          return (
            link.classList.contains("newine-floating-whatsapp") ||
            isBudgetCta(link)
          );
        }

        function leadSourceFor(link) {
          if (link && link.classList.contains("newine-floating-whatsapp")) {
            return "floating_whatsapp";
          }

          return "budget_cta";
        }

        function trackGenerateLead(source) {
          window.gtag("event", "generate_lead", {
            send_to: measurementId,
            method: "whatsapp",
            lead_source: source,
            page_location: window.location.href,
            transport_type: "beacon"
          });
        }

        document.addEventListener("click", function (event) {
          var link =
            event.target && event.target.closest
              ? event.target.closest("a[href]")
              : null;

          if (!isTrackedLeadLink(link)) return;
          trackGenerateLead(leadSourceFor(link));
        }, true);
      })();
    </script>`;

  return html.replace(/<\/body\s*>/i, `${script}</body>`);
}

function rewriteTextPayload(text: string, requestUrl: string) {
  const rewritten = rewriteSourceUrlToLocal(text, requestUrl)
    .replace(
      /<script[^>]+id=["']wpml-browser-redirect-js-extra["'][\s\S]*?<\/script>/gi,
      "",
    )
    .replace(
      /<script[^>]+id=["']wpml-browser-redirect-js["'][\s\S]*?<\/script>/gi,
      "",
    );

  const transformed = injectGenerateLeadTracking(
    injectFloatingWhatsApp(
      updateBudgetButtonLinks(
        removeSecondaryContactButtons(normalizeLazyImages(rewritten)),
      ),
    ),
  );

  return transformed.replace(
    /<head([^>]*)>/i,
    `<head$1><script>
      (function () {
        var sourceHosts = ${JSON.stringify(SOURCE_HOSTS)};
        document.addEventListener("click", function (event) {
          var link = event.target && event.target.closest ? event.target.closest("a[href]") : null;
          if (!link) return;
          try {
            var url = new URL(link.href);
            if (sourceHosts.indexOf(url.host) !== -1) {
              link.href = url.pathname + url.search + url.hash;
            }
          } catch (_) {}
        }, true);
      })();
    </script>`,
  );
}

async function proxy(request: Request) {
  const sourceUrl = buildSourceUrl(request);
  const method = request.method.toUpperCase();
  const init: RequestInit = {
    method,
    headers: cloneRequestHeaders(request),
    redirect: "manual",
  };

  if (method !== "GET" && method !== "HEAD") {
    init.body = request.body;
    (init as RequestInit & { duplex: "half" }).duplex = "half";
  }

  const upstream = await fetch(sourceUrl.toString(), init);
  const headers = cloneResponseHeaders(upstream, request);

  if (method !== "HEAD" && isTextResponse(upstream)) {
    const text = await upstream.text();
    const body = new TextEncoder().encode(
      rewriteTextPayload(text, request.url),
    );
    headers.set("content-length", body.byteLength.toString());

    return new Response(body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers,
    });
  }

  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers,
  });
}

export function GET(request: Request) {
  return proxy(request);
}

export function HEAD(request: Request) {
  return proxy(request);
}

export function POST(request: Request) {
  return proxy(request);
}

export function PUT(request: Request) {
  return proxy(request);
}

export function PATCH(request: Request) {
  return proxy(request);
}

export function DELETE(request: Request) {
  return proxy(request);
}
