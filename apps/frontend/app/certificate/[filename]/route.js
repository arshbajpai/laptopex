import { NextResponse } from "next/server";

const CERTIFICATE_FILES = {
  "laptopex_gst_certificate.pdf":
    "https://in-maa-1.linodeobjects.com/digitalbelly/business/laptopex/certificates/laptopex_gst_certificate.pdf",
  "laptopex_iso_certificate.pdf":
    "https://in-maa-1.linodeobjects.com/digitalbelly/business/laptopex/certificates/laptopex_iso_certificate.pdf",
};

function getCertificateUrl(filename) {
  const key = String(filename || "").trim().toLowerCase();
  return CERTIFICATE_FILES[key] || "";
}

function getCertificateHeaders(filename, contentLength = "") {
  const headers = new Headers({
    "Content-Type": "application/pdf",
    "Content-Disposition": `inline; filename="${filename}"`,
    "Cache-Control": "public, max-age=31536000, immutable",
    "X-Robots-Tag": "noindex, follow",
  });

  if (contentLength) {
    headers.set("Content-Length", contentLength);
  }

  return headers;
}

async function fetchCertificate(filename) {
  const sourceUrl = getCertificateUrl(filename);
  if (!sourceUrl) {
    return null;
  }

  const response = await fetch(sourceUrl, {
    cache: "force-cache",
    next: { revalidate: 86400 },
  });

  if (!response.ok || !response.body) {
    return null;
  }

  return response;
}

export async function GET(_request, { params }) {
  const filename = String(params?.filename || "").trim().toLowerCase();
  const response = await fetchCertificate(filename);

  if (!response) {
    return NextResponse.json({ success: false, message: "Certificate not found." }, { status: 404 });
  }

  return new NextResponse(response.body, {
    status: 200,
    headers: getCertificateHeaders(filename, response.headers.get("content-length") || ""),
  });
}

export async function HEAD(_request, { params }) {
  const filename = String(params?.filename || "").trim().toLowerCase();
  const response = await fetchCertificate(filename);

  if (!response) {
    return new NextResponse(null, { status: 404 });
  }

  return new NextResponse(null, {
    status: 200,
    headers: getCertificateHeaders(filename, response.headers.get("content-length") || ""),
  });
}
