"use client";

import { useState } from "react";
import InlineEditableField from "@/components/admin/city-pages/InlineEditableField";

/**
 * Admin editing surface for City Template 4 (Noida Style), templateKey
 * `city-noida-lp`.
 *
 * Every section of the page is editable here. The field descriptors below mirror
 * the shape the renderer consumes (config/noida-page-content.js in the frontend
 * app), and paths are written straight into `content.*` on the CityPage row.
 *
 * Renderer merge rules that matter when editing:
 *   - Clearing a text field falls back to the authored default, it does not
 *     render an empty gap.
 *   - Emptying a list falls back to the authored default list. To genuinely show
 *     fewer rows, delete individual rows instead of all of them.
 */

/* --------------------------- field descriptors ---------------------------- */

const TEXT = (label, path, extra = {}) => ({ kind: "text", label, path, ...extra });
const AREA = (label, path, rows = 4) => ({ kind: "text", label, path, multiline: true, rows });

// kind:"strings"  -> editable list of plain strings
// kind:"objects"  -> editable list of records, `itemFields` describes each row
const STRINGS = (label, path, addLabel, extra = {}) => ({
  kind: "strings",
  label,
  path,
  addLabel,
  ...extra,
});
const OBJECTS = (label, path, addLabel, itemFields, defaultItem) => ({
  kind: "objects",
  label,
  path,
  addLabel,
  itemFields,
  defaultItem,
});

const GROUPS = [
  {
    title: "Hero",
    fields: [
      TEXT("Heading — first line", ["content", "hero", "titleLine1"]),
      TEXT("Heading — city label", ["content", "hero", "cityLabel"]),
      TEXT("Warranty sub-line", ["content", "hero", "warrantyLine"]),
      TEXT("Rating / trust line", ["content", "hero", "ratingText"], {
        description:
          "Only state a rating you can point at a real Google Business Profile for. Leave blank to hide the badge entirely. Never add a star glyph.",
      }),
      TEXT("WhatsApp button label", ["content", "hero", "whatsappLabel"]),
      TEXT("WhatsApp link", ["content", "hero", "whatsappHref"]),
      STRINGS("Hero badges", ["content", "hero", "badges"], "Add badge"),
    ],
  },
  {
    title: "Trust strip",
    fields: [
      OBJECTS(
        "Trust strip items",
        ["content", "trustStrip"],
        "Add trust item",
        [
          { label: "Font Awesome icon", key: "icon", placeholder: "fa-certificate" },
          { label: "Label", key: "label" },
        ],
        { icon: "fa-certificate", label: "" },
      ),
    ],
  },
  {
    title: "USP cards",
    fields: [
      TEXT("Eyebrow", ["content", "usp", "eyebrow"]),
      TEXT("Heading", ["content", "usp", "heading"]),
      AREA("Intro", ["content", "usp", "intro"]),
      OBJECTS(
        "Cards",
        ["content", "usp", "cards"],
        "Add USP card",
        [
          { label: "Icon", key: "icon", placeholder: "fa-award" },
          { label: "Title", key: "title" },
          { label: "Text", key: "text", multiline: true, rows: 4 },
          { label: "Link URL", key: "href", placeholder: "/3-year-warranty/" },
          { label: "Link label", key: "linkLabel" },
        ],
        { icon: "fa-award", title: "", text: "", href: "", linkLabel: "" },
      ),
    ],
  },
  {
    title: "Product grids",
    fields: [
      TEXT("Grid 1 heading", ["content", "trending", "title"]),
      AREA("Grid 1 description", ["content", "trending", "description"], 3),
      TEXT("Grid 1 product count", ["content", "trending", "limit"], { type: "number" }),
      TEXT("Grid 2 heading", ["content", "premium", "title"]),
      AREA("Grid 2 description", ["content", "premium", "description"], 4),
      TEXT("Grid 2 product count", ["content", "premium", "limit"], { type: "number" }),
    ],
  },
  {
    title: "Price bands",
    description:
      "The highest-value block on the page — these numbers are what AI search engines quote. Re-check them against live stock before editing, and update the 'as of' line in the notes whenever they change.",
    fields: [
      TEXT("Eyebrow", ["content", "priceBands", "eyebrow"]),
      TEXT("Heading", ["content", "priceBands", "heading"]),
      AREA("Intro", ["content", "priceBands", "intro"]),
      STRINGS("Table column headings", ["content", "priceBands", "columns"], "Add column"),
      OBJECTS(
        "Price band rows",
        ["content", "priceBands", "rows"],
        "Add price band",
        [
          { label: "What you need it for", key: "useCase", multiline: true, rows: 2 },
          { label: "Typical configuration", key: "config" },
          { label: "Price band", key: "price", placeholder: "₹19,000 – ₹23,000" },
        ],
        { useCase: "", config: "", price: "" },
      ),
      STRINGS("Notes under the table", ["content", "priceBands", "notes"], "Add note", {
        multiline: true,
        rows: 3,
      }),
    ],
  },
  {
    title: "Workshop story",
    fields: [
      TEXT("Eyebrow", ["content", "workshop", "eyebrow"]),
      TEXT("Heading", ["content", "workshop", "heading"]),
      STRINGS("Paragraphs", ["content", "workshop", "paragraphs"], "Add paragraph", {
        multiline: true,
        rows: 5,
      }),
    ],
  },
  {
    title: "Spec guidance (i3 / i5 / i7)",
    fields: [
      TEXT("Eyebrow", ["content", "configGuide", "eyebrow"]),
      TEXT("Heading", ["content", "configGuide", "heading"]),
      AREA("Intro", ["content", "configGuide", "intro"], 3),
      OBJECTS(
        "Blocks",
        ["content", "configGuide", "blocks"],
        "Add block",
        [
          { label: "Title", key: "title" },
          { label: "Text", key: "text", multiline: true, rows: 4 },
        ],
        { title: "", text: "" },
      ),
    ],
  },
  {
    title: "How It Works",
    fields: [
      TEXT("Heading", ["content", "howItWorks", "heading"]),
      TEXT("Subtitle", ["content", "howItWorks", "subtitle"]),
      OBJECTS(
        "Steps",
        ["content", "howItWorks", "steps"],
        "Add step",
        [
          { label: "Title", key: "title" },
          { label: "Text", key: "text", multiline: true, rows: 3 },
          { label: "Icon image path", key: "icon" },
        ],
        { title: "", text: "", icon: "" },
      ),
      TEXT("Warranty badge title", ["content", "howItWorks", "warrantyTitleRest"]),
      TEXT("Warranty badge text", ["content", "howItWorks", "warrantyText"]),
      TEXT("Service badge title", ["content", "howItWorks", "serviceTitleRest"]),
      TEXT("Service badge text", ["content", "howItWorks", "serviceText"]),
    ],
  },
  {
    title: "Store & delivery",
    description:
      "The address here must match the Google Business Profile listing character for character — a mismatch weakens the local ranking signal.",
    fields: [
      TEXT("Eyebrow", ["content", "store", "eyebrow"]),
      TEXT("Heading", ["content", "store", "heading"]),
      AREA("Intro", ["content", "store", "intro"]),
      TEXT("Store name", ["content", "store", "stores", "0", "name"]),
      STRINGS("Address lines", ["content", "store", "stores", "0", "addressLines"], "Add line"),
      TEXT("Phone (display)", ["content", "store", "stores", "0", "phone"]),
      TEXT("Opening hours", ["content", "store", "stores", "0", "hours"]),
      TEXT("Map embed URL", ["content", "store", "stores", "0", "mapEmbedUrl"]),
      TEXT("Open-in-Maps URL", ["content", "store", "stores", "0", "mapHref"]),
      TEXT("Delivery areas heading", ["content", "areasHeading"]),
    ],
  },
  {
    title: "Delivery tiers",
    description:
      "Three tiers: 6-hour, same-day, next-day. Only list a sector operations has actually confirmed — remove one rather than guess. Leave a distance blank if it has not been measured.",
    fields: [
      OBJECTS(
        "Tiers",
        ["content", "deliveryZones", "tiers"],
        "Add tier",
        [
          { label: "Badge label", key: "label", placeholder: "6-Hour" },
          { label: "Heading", key: "heading", placeholder: "6-Hour Delivery" },
        ],
        { id: "", label: "", heading: "", areas: [], visibleCount: 6 },
        ),
      AREA("Closing message under the tiers", ["content", "deliveryZones", "restMessage"], 4),
      TEXT("Closing CTA label", ["content", "deliveryZones", "restCtaLabel"]),
      AREA("Timing disclaimer", ["content", "deliveryZones", "timingNote"], 3),
    ],
    note: "Areas inside each tier are edited in the Delivery Areas section below.",
  },
  {
    title: "Lead form CTA",
    fields: [
      TEXT("Heading", ["content", "midCta", "heading"]),
      AREA("Text", ["content", "midCta", "text"]),
    ],
  },
  {
    title: "Buyer's checklist",
    fields: [
      TEXT("Eyebrow", ["content", "checklist", "eyebrow"]),
      TEXT("Heading", ["content", "checklist", "heading"]),
      AREA("Intro", ["content", "checklist", "intro"]),
      OBJECTS(
        "Checklist items",
        ["content", "checklist", "items"],
        "Add item",
        [
          { label: "Icon", key: "icon", placeholder: "fa-chart-line" },
          { label: "Title", key: "title" },
          { label: "Text", key: "text", multiline: true, rows: 3 },
        ],
        { icon: "", title: "", text: "" },
      ),
      AREA("Closing line", ["content", "checklist", "closing"], 3),
    ],
  },
  {
    title: "Safety comparison",
    description:
      "Keep the closing line honest — the passage is quotable by AI search precisely because it concedes when a private sale is fine.",
    fields: [
      TEXT("Eyebrow", ["content", "safety", "eyebrow"]),
      TEXT("Heading", ["content", "safety", "heading"]),
      STRINGS("Intro paragraphs", ["content", "safety", "intro"], "Add paragraph", {
        multiline: true,
        rows: 4,
      }),
      STRINGS("Table column headings", ["content", "safety", "columns"], "Add column"),
      OBJECTS(
        "Comparison rows",
        ["content", "safety", "rows"],
        "Add comparison row",
        [
          { label: "Row label", key: "label" },
          { label: "LaptopEx", key: "us" },
          { label: "Classified seller", key: "classified" },
          { label: "Local shop", key: "shop" },
        ],
        { label: "", us: "", classified: "", shop: "" },
      ),
      AREA("Closing line", ["content", "safety", "closing"], 4),
    ],
  },
  {
    title: "Local context",
    fields: [
      TEXT("Eyebrow", ["content", "localContext", "eyebrow"]),
      TEXT("Heading", ["content", "localContext", "heading"]),
      STRINGS("Paragraphs", ["content", "localContext", "paragraphs"], "Add paragraph", {
        multiline: true,
        rows: 5,
      }),
      OBJECTS(
        "Stat tiles",
        ["content", "localContext", "stats"],
        "Add stat",
        [
          { label: "Icon", key: "icon", placeholder: "fa-building" },
          { label: "Title", key: "title" },
          { label: "Colour", key: "color", placeholder: "#2b88c8" },
        ],
        { icon: "", title: "", color: "#2b88c8" },
      ),
    ],
  },
  {
    title: "Brands",
    fields: [
      TEXT("Eyebrow", ["content", "brands", "eyebrow"]),
      TEXT("Heading", ["content", "brands", "heading"]),
      AREA("Intro", ["content", "brands", "intro"]),
      OBJECTS(
        "Brand blocks",
        ["content", "brands", "rows"],
        "Add brand",
        [
          { label: "Logo text", key: "logoLabel" },
          { label: "Title", key: "title" },
          { label: "Text", key: "text", multiline: true, rows: 4 },
          { label: "Link URL", key: "href" },
          { label: "Link label", key: "linkLabel" },
        ],
        { key: "", logoLabel: "", logoClassName: "bg-[#0f84cf] text-[18px]", title: "", text: "", href: "", linkLabel: "" },
      ),
    ],
  },
  {
    title: "FAQ headings",
    description: "The FAQ questions and answers themselves are edited in the FAQ section of this page.",
    fields: [
      TEXT("Eyebrow", ["content", "faqEyebrow"]),
      TEXT("Heading", ["content", "faqHeading"]),
    ],
  },
];

/* ------------------------------- rendering -------------------------------- */

function Collapsible({ title, description, children, defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left"
      >
        <span>
          <span className="block text-base font-semibold text-slate-900">{title}</span>
          {description ? (
            <span className="mt-1 block text-sm text-slate-500">{description}</span>
          ) : null}
        </span>
        <span className="shrink-0 text-xl leading-none text-slate-400">{open ? "−" : "+"}</span>
      </button>
      {open ? <div className="space-y-4 border-t border-slate-100 px-5 py-5">{children}</div> : null}
    </section>
  );
}

function ListShell({ label, description, addLabel, onAdd, children }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
      <div className="mb-3 flex items-start justify-between gap-3">
        <span>
          <span className="block text-sm font-semibold text-slate-900">{label}</span>
          {description ? (
            <span className="mt-0.5 block text-xs text-slate-500">{description}</span>
          ) : null}
        </span>
        <button
          type="button"
          onClick={onAdd}
          className="shrink-0 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
        >
          {addLabel}
        </button>
      </div>
      <div className="space-y-3">{children}</div>
    </div>
  );
}

function RowActions({ index, total, onMove, onRemove }) {
  return (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        disabled={index === 0}
        onClick={() => onMove(index, index - 1)}
        className="rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-600 disabled:opacity-40"
        aria-label="Move up"
      >
        ↑
      </button>
      <button
        type="button"
        disabled={index === total - 1}
        onClick={() => onMove(index, index + 1)}
        className="rounded border border-slate-300 bg-white px-2 py-1 text-xs text-slate-600 disabled:opacity-40"
        aria-label="Move down"
      >
        ↓
      </button>
      <button
        type="button"
        onClick={() => onRemove(index)}
        className="rounded border border-rose-200 bg-white px-2 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50"
      >
        Remove
      </button>
    </div>
  );
}

export default function NoidaTemplateFields({ form, getValue, updateField }) {
  const readList = (path) => {
    const value = getValue(path, []);
    return Array.isArray(value) ? value : [];
  };

  const writeList = (path, next) => updateField(path, next);

  const moveItem = (path, from, to) => {
    const list = [...readList(path)];
    if (to < 0 || to >= list.length) {
      return;
    }
    const [item] = list.splice(from, 1);
    list.splice(to, 0, item);
    writeList(path, list);
  };

  const removeItem = (path, index) => {
    const list = readList(path).filter((_, i) => i !== index);
    writeList(path, list);
  };

  const renderField = (field) => {
    if (field.kind === "text") {
      return (
        <InlineEditableField
          key={field.path.join(".")}
          label={field.label}
          description={field.description || ""}
          value={getValue(field.path, "")}
          onChange={(value) => updateField(field.path, value)}
          multiline={Boolean(field.multiline)}
          rows={field.rows || 4}
          type={field.type || "text"}
          placeholder={field.placeholder || ""}
        />
      );
    }

    if (field.kind === "strings") {
      const list = readList(field.path);
      return (
        <ListShell
          key={field.path.join(".")}
          label={field.label}
          description={field.description}
          addLabel={field.addLabel}
          onAdd={() => writeList(field.path, [...list, ""])}
        >
          {list.length === 0 ? (
            <p className="text-xs text-slate-500">
              Empty — the page will fall back to the authored default list.
            </p>
          ) : null}
          {list.map((item, index) => (
            <div key={index} className="rounded-lg border border-slate-200 bg-white p-3">
              <div className="mb-2 flex items-center justify-between gap-3">
                <span className="text-xs font-semibold text-slate-500">#{index + 1}</span>
                <RowActions
                  index={index}
                  total={list.length}
                  onMove={(from, to) => moveItem(field.path, from, to)}
                  onRemove={(i) => removeItem(field.path, i)}
                />
              </div>
              <InlineEditableField
                label=""
                value={item}
                onChange={(value) => {
                  const next = [...list];
                  next[index] = value;
                  writeList(field.path, next);
                }}
                multiline={Boolean(field.multiline)}
                rows={field.rows || 3}
              />
            </div>
          ))}
        </ListShell>
      );
    }

    // kind === "objects"
    const list = readList(field.path);
    return (
      <ListShell
        key={field.path.join(".")}
        label={field.label}
        description={field.description}
        addLabel={field.addLabel}
        onAdd={() => writeList(field.path, [...list, { ...field.defaultItem }])}
      >
        {list.length === 0 ? (
          <p className="text-xs text-slate-500">
            Empty — the page will fall back to the authored default list.
          </p>
        ) : null}
        {list.map((item, index) => (
          <div key={index} className="rounded-lg border border-slate-200 bg-white p-3">
            <div className="mb-2 flex items-center justify-between gap-3">
              <span className="text-xs font-semibold text-slate-500">#{index + 1}</span>
              <RowActions
                index={index}
                total={list.length}
                onMove={(from, to) => moveItem(field.path, from, to)}
                onRemove={(i) => removeItem(field.path, i)}
              />
            </div>
            <div className="grid gap-3">
              {field.itemFields.map((itemField) => (
                <InlineEditableField
                  key={itemField.key}
                  label={itemField.label}
                  value={item?.[itemField.key] ?? ""}
                  placeholder={itemField.placeholder || ""}
                  multiline={Boolean(itemField.multiline)}
                  rows={itemField.rows || 3}
                  onChange={(value) => {
                    const next = [...list];
                    next[index] = { ...next[index], [itemField.key]: value };
                    writeList(field.path, next);
                  }}
                />
              ))}
            </div>
          </div>
        ))}
      </ListShell>
    );
  };

  // Delivery areas get their own editor: they are nested one level deeper
  // (tier -> areas -> {name, distance}) than the generic descriptor handles.
  const tiers = readList(["content", "deliveryZones", "tiers"]);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        <p className="font-semibold">City Template 4 — Noida Style</p>
        <p className="mt-1">
          This copy is written for the Sector 3 office specifically: the workshop story, the
          sector-level delivery tiers and the price floor are all Noida facts. Applying this
          template to another city would publish claims that are not true there.
        </p>
        <p className="mt-2">
          Clearing a text field restores the authored default rather than leaving a blank space.
          Never enter a rating or review count that is not on a real Google Business Profile.
        </p>
      </div>

      {GROUPS.map((group) => (
        <Collapsible key={group.title} title={group.title} description={group.description}>
          {group.fields.map(renderField)}
          {group.note ? <p className="text-xs text-slate-500">{group.note}</p> : null}
        </Collapsible>
      ))}

      <Collapsible
        title="Delivery areas"
        description="The sector lists inside each delivery tier. Distance is optional — leave it blank unless it has actually been measured."
      >
        {tiers.length === 0 ? (
          <p className="text-sm text-slate-500">
            No tiers defined yet. Add them in the Delivery tiers section above first.
          </p>
        ) : null}
        {tiers.map((tier, tierIndex) => {
          const areasPath = ["content", "deliveryZones", "tiers", String(tierIndex), "areas"];
          const areas = Array.isArray(tier?.areas) ? tier.areas : [];
          return (
            <ListShell
              key={tier?.id || tierIndex}
              label={tier?.heading || tier?.label || `Tier ${tierIndex + 1}`}
              addLabel="Add area"
              onAdd={() => updateField(areasPath, [...areas, { name: "" }])}
            >
              {areas.map((area, areaIndex) => (
                <div
                  key={areaIndex}
                  className="grid items-end gap-2 rounded-lg border border-slate-200 bg-white p-3 sm:grid-cols-[1fr_150px_auto]"
                >
                  <InlineEditableField
                    label="Area"
                    value={area?.name ?? ""}
                    onChange={(value) => {
                      const next = [...areas];
                      next[areaIndex] = { ...next[areaIndex], name: value };
                      updateField(areasPath, next);
                    }}
                  />
                  <InlineEditableField
                    label="Distance (optional)"
                    placeholder="2.2 km"
                    value={area?.distance ?? ""}
                    onChange={(value) => {
                      const next = [...areas];
                      if (value.trim()) {
                        next[areaIndex] = { ...next[areaIndex], distance: value };
                      } else {
                        const { distance, ...rest } = next[areaIndex] || {};
                        next[areaIndex] = rest;
                      }
                      updateField(areasPath, next);
                    }}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      updateField(
                        areasPath,
                        areas.filter((_, i) => i !== areaIndex),
                      )
                    }
                    className="mb-1 rounded border border-rose-200 bg-white px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </ListShell>
          );
        })}
      </Collapsible>

      <Collapsible
        title="Section order"
        description="The order sections appear in on the page. Remove a key to hide that section entirely."
      >
        {renderField(
          STRINGS("Section keys, top to bottom", ["content", "sectionOrder"], "Add section", {
            description:
              "Valid keys: trustStrip, usp, otherLocations, workshop, trendingGrid, priceBands, configGuide, howItWorks, premiumGrid, midCta, delivery, happyCustomers, checklist, safety, localContext, brands, faq, closingCta. An unknown key is ignored.",
          }),
        )}
      </Collapsible>
    </div>
  );
}
