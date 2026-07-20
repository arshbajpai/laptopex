const GONE_UI_PATH = "/410-gone";

function getGoneUiFetchUrl(request) {
  const configuredOrigin = String(process.env.SEO_REDIRECT_INTERNAL_ORIGIN || "").trim();
  if (configuredOrigin) {
    return new URL(GONE_UI_PATH, configuredOrigin);
  }

  const host = String(request.headers.get("host") || "").toLowerCase();
  const isLoopbackHost =
    host.startsWith("localhost") ||
    host.startsWith("127.0.0.1") ||
    host.startsWith("[::1]");

  if (!isLoopbackHost) {
    const internalPort = String(process.env.SEO_REDIRECT_INTERNAL_PORT || process.env.PORT || "3006");
    return new URL(GONE_UI_PATH, `http://127.0.0.1:${internalPort}`);
  }

  return new URL(GONE_UI_PATH, request.url);
}

function goneHeaders(contentType = "text/html; charset=utf-8") {
  return {
    "Content-Type": contentType,
    "X-Robots-Tag": "noindex, nofollow",
    "Cache-Control": "no-store",
  };
}

export async function GET(request) {
  try {
    const uiUrl = getGoneUiFetchUrl(request);
    const gonePath = request.nextUrl.searchParams.get("gonePath");
    if (gonePath) {
      uiUrl.searchParams.set("gonePath", gonePath);
    }

    const renderedPage = await fetch(uiUrl, {
      method: "GET",
      cache: "no-store",
    });

    const html = await renderedPage.text();
    const contentType = renderedPage.headers.get("content-type") || "text/html; charset=utf-8";

    return new Response(html, {
      status: 410,
      headers: goneHeaders(contentType),
    });
  } catch {
    return new Response("410 - Page Removed Permanently", {
      status: 410,
      headers: goneHeaders("text/plain; charset=utf-8"),
    });
  }
}

export async function HEAD() {
  return new Response(null, {
    status: 410,
    headers: goneHeaders("text/plain; charset=utf-8"),
  });
}
