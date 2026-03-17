const GONE_UI_PATH = "/410-gone";

function goneHeaders(contentType = "text/html; charset=utf-8") {
  return {
    "Content-Type": contentType,
    "X-Robots-Tag": "noindex, nofollow",
    "Cache-Control": "no-store",
  };
}

export async function GET(request) {
  try {
    const uiUrl = new URL(GONE_UI_PATH, request.url);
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

