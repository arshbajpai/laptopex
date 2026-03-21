import sanitizeHtml from "@/utils/sanitizeHtml";

function normalizeText(value) {
  return String(value || "").replace(/\s+/g, " ").trim();
}

function stripHtml(value) {
  return normalizeText(
    String(value || "")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/gi, " ")
      .replace(/&amp;/gi, "&")
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, "'"),
  );
}

function slugifyHeading(value, fallbackIndex = 0) {
  const slug = normalizeText(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
  return slug || `section-${fallbackIndex + 1}`;
}

function hasImportantNotice(sectionHeading, sectionHtml) {
  const source = `${normalizeText(sectionHeading)} ${stripHtml(sectionHtml)}`.toLowerCase();
  return /(delivery|timeline|refund|damage|replacement|return|exchange|shipping)/i.test(source);
}

function getH2Matches(html) {
  const matches = [];
  const regex = /<h2\b[^>]*>([\s\S]*?)<\/h2>/gi;
  let match = regex.exec(html);
  while (match) {
    matches.push({
      full: match[0],
      text: stripHtml(match[1]),
      index: match.index,
    });
    match = regex.exec(html);
  }
  return matches;
}

function withHeadingAnchor(sectionHtml, id) {
  if (!sectionHtml) {
    return sectionHtml;
  }

  return sectionHtml.replace(/<h2\b([^>]*)>/i, (matched, attrs = "") => {
    if (/\sid\s*=/i.test(matched)) {
      return matched;
    }
    return `<h2 id="${id}"${attrs}>`;
  });
}

function wrapSection({ id, heading, html, notice }) {
  const className = notice ? "legal-section legal-section--notice" : "legal-section";
  return `<section id="${id}" class="${className}" data-heading="${heading}">${html}</section>`;
}

function buildSectionsFromHtml(html) {
  const safeHtml = sanitizeHtml(html || "");
  if (!safeHtml) {
    return { toc: [], html: "" };
  }

  const matches = getH2Matches(safeHtml);
  const sections = [];
  const usedIds = new Set();

  function makeUniqueId(label, index) {
    let candidate = slugifyHeading(label, index);
    let counter = 2;
    while (usedIds.has(candidate)) {
      candidate = `${slugifyHeading(label, index)}-${counter}`;
      counter += 1;
    }
    usedIds.add(candidate);
    return candidate;
  }

  if (matches.length === 0) {
    const overviewId = makeUniqueId("overview", 0);
    const wrapped = wrapSection({
      id: overviewId,
      heading: "Overview",
      html: `<h2 id="${overviewId}">Overview</h2>${safeHtml}`,
      notice: hasImportantNotice("overview", safeHtml),
    });
    return { toc: [{ id: overviewId, label: "Overview" }], html: wrapped };
  }

  if (matches[0].index > 0) {
    const prefixHtml = safeHtml.slice(0, matches[0].index);
    if (stripHtml(prefixHtml)) {
      const overviewId = makeUniqueId("overview", 0);
      sections.push({
        id: overviewId,
        label: "Overview",
        html: wrapSection({
          id: overviewId,
          heading: "Overview",
          html: `<h2 id="${overviewId}">Overview</h2>${prefixHtml}`,
          notice: hasImportantNotice("overview", prefixHtml),
        }),
      });
    }
  }

  matches.forEach((match, index) => {
    const sectionStart = match.index;
    const sectionEnd = index < matches.length - 1 ? matches[index + 1].index : safeHtml.length;
    const sectionSource = safeHtml.slice(sectionStart, sectionEnd);
    const label = match.text || `Section ${index + 1}`;
    const id = makeUniqueId(label, index + 1);
    const sectionHtmlWithId = withHeadingAnchor(sectionSource, id);
    sections.push({
      id,
      label,
      html: wrapSection({
        id,
        heading: label,
        html: sectionHtmlWithId,
        notice: hasImportantNotice(label, sectionSource),
      }),
    });
  });

  return {
    toc: sections.map((item) => ({ id: item.id, label: item.label })),
    html: sections.map((item) => item.html).join(""),
  };
}

export function extractPolicyHtmlFromSections(sections = []) {
  if (!Array.isArray(sections)) {
    return "";
  }
  const textBlock = sections.find((section) => section?.type === "textBlock");
  return typeof textBlock?.data?.content === "string" ? textBlock.data.content : "";
}

export function buildLegalPageContentModel({ contentHtml = "" } = {}) {
  return buildSectionsFromHtml(contentHtml);
}

