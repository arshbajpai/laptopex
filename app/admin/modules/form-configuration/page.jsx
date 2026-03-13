"use client";

import { useEffect, useMemo, useState } from "react";
import RichTextEditor from "@/components/admin/RichTextEditor";
import {
  DEFAULT_FORM_CONFIGURATIONS,
  FORM_CONFIGURATION_CATEGORIES,
  FORM_EMAIL_TEMPLATE_VARIABLES,
  FORM_FIELD_INPUT_TYPES,
  FORM_FIELD_PURPOSES,
} from "@/config/form-configurations-defaults";

function normalizeText(value) {
  return String(value || "").trim();
}

function listToTextarea(value) {
  if (!Array.isArray(value) || value.length === 0) {
    return "";
  }
  return value.join("\n");
}

function textareaToList(value) {
  return String(value || "")
    .split(/[\n,]+/g)
    .map((item) => item.trim())
    .filter(Boolean);
}

function toTextarea(value) {
  if (!Array.isArray(value) || value.length === 0) {
    return "";
  }
  return value.join("\n");
}

function makeEmptyField() {
  const randomId = Math.random().toString(36).slice(2, 8);
  return {
    key: `field_${randomId}`,
    purpose: "custom",
    label: "Custom Field",
    placeholder: "Enter value",
    inputType: "text",
    required: false,
    enabled: true,
  };
}

function buildTemplateInsertTargets(form) {
  const templates = Array.isArray(form?.templateDefinitions) ? form.templateDefinitions : [];
  return templates.reduce((accumulator, item) => {
    accumulator[item.key] = "html";
    return accumulator;
  }, {});
}

const CATEGORY_STYLES = Object.freeze({
  visitor: {
    sectionClass: "border-amber-200 bg-amber-50/70",
    headerClass: "bg-amber-100 text-amber-900",
    iconClass: "bg-amber-200/80 text-amber-900",
  },
  auth: {
    sectionClass: "border-sky-200 bg-sky-50/70",
    headerClass: "bg-sky-100 text-sky-900",
    iconClass: "bg-sky-200/80 text-sky-900",
  },
  transactional: {
    sectionClass: "border-emerald-200 bg-emerald-50/70",
    headerClass: "bg-emerald-100 text-emerald-900",
    iconClass: "bg-emerald-200/80 text-emerald-900",
  },
  support: {
    sectionClass: "border-rose-200 bg-rose-50/70",
    headerClass: "bg-rose-100 text-rose-900",
    iconClass: "bg-rose-200/80 text-rose-900",
  },
  feedback: {
    sectionClass: "border-violet-200 bg-violet-50/70",
    headerClass: "bg-violet-100 text-violet-900",
    iconClass: "bg-violet-200/80 text-violet-900",
  },
});

function CategoryIcon({ categoryKey }) {
  if (categoryKey === "visitor") {
    return (
      <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className="h-4 w-4">
        <path
          d="M10 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm-5 7a5 5 0 0 1 10 0"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (categoryKey === "auth") {
    return (
      <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className="h-4 w-4">
        <path
          d="M6 9V7a4 4 0 1 1 8 0v2m-7 0h6a1 1 0 0 1 1 1v5H6v-5a1 1 0 0 1 1-1Z"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (categoryKey === "transactional") {
    return (
      <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className="h-4 w-4">
        <path
          d="M3 6h14M5 4h10a1 1 0 0 1 1 1v10l-3-2-3 2-3-2-3 2V5a1 1 0 0 1 1-1Z"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (categoryKey === "feedback") {
    return (
      <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className="h-4 w-4">
        <path
          d="M10 17s-5.5-3.44-7.34-7.03C1.3 7.28 2.17 4.5 4.78 3.75c1.74-.5 3.05.14 4.06 1.37.54.65 1.78.65 2.32 0 1.01-1.23 2.32-1.87 4.06-1.37 2.61.75 3.48 3.53 2.12 6.22C15.5 13.56 10 17 10 17Z"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className="h-4 w-4">
      <path
        d="M4 5h12v7H9l-4 3V5Zm4 3h4"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function AdminFormConfigurationPage() {
  const [forms, setForms] = useState([]);
  const [selectedKey, setSelectedKey] = useState("");
  const [editor, setEditor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [trustPointsText, setTrustPointsText] = useState("");
  const [templateInsertTargets, setTemplateInsertTargets] = useState({});

  const selectedForm = useMemo(
    () => forms.find((item) => item.key === selectedKey) || null,
    [forms, selectedKey],
  );

  const defaultOrderByKey = useMemo(
    () =>
      DEFAULT_FORM_CONFIGURATIONS.reduce((accumulator, item, index) => {
        accumulator[item.key] = index;
        return accumulator;
      }, {}),
    [],
  );

  const groupedForms = useMemo(() => {
    const grouped = new Map(
      FORM_CONFIGURATION_CATEGORIES.map((category) => [category.key, { ...category, items: [] }]),
    );

    [...forms]
      .sort((left, right) => {
        const leftOrder = defaultOrderByKey[left.key] ?? Number.MAX_SAFE_INTEGER;
        const rightOrder = defaultOrderByKey[right.key] ?? Number.MAX_SAFE_INTEGER;
        return leftOrder - rightOrder;
      })
      .forEach((item) => {
        const categoryKey = item?.ui?.category || "visitor";
        if (!grouped.has(categoryKey)) {
          grouped.set(categoryKey, {
            key: categoryKey,
            label: categoryKey,
            order: Number.MAX_SAFE_INTEGER,
            items: [],
          });
        }
        grouped.get(categoryKey).items.push(item);
      });

    return Array.from(grouped.values()).filter((category) => category.items.length > 0);
  }, [defaultOrderByKey, forms]);

  const templateVariables = useMemo(() => {
    const seen = new Set();
    const items = [];

    FORM_EMAIL_TEMPLATE_VARIABLES.forEach((item) => {
      if (seen.has(item.token)) {
        return;
      }
      seen.add(item.token);
      items.push(item);
    });

    (editor?.fields || [])
      .filter((field) => field?.enabled !== false && normalizeText(field?.key))
      .forEach((field) => {
        const token = `{{${field.key}}}`;
        if (seen.has(token)) {
          return;
        }
        seen.add(token);
        items.push({
          token,
          label: `${field.label || field.key} field`,
        });
      });

    return items;
  }, [editor?.fields]);

  useEffect(() => {
    async function loadForms() {
      setLoading(true);
      setError("");
      try {
        const response = await fetch("/api/admin/modules/form-configurations", {
          method: "GET",
          cache: "no-store",
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !Array.isArray(data?.forms)) {
          setError(data?.message || "Failed to load form configurations.");
          return;
        }

        setForms(data.forms);
        const first = data.forms[0];
        if (first) {
          setSelectedKey(first.key);
          setEditor(first);
          setTrustPointsText(listToTextarea(first?.content?.trustPoints));
          setTemplateInsertTargets(buildTemplateInsertTargets(first));
        }
      } catch {
        setError("Failed to load form configurations.");
      } finally {
        setLoading(false);
      }
    }

    loadForms();
  }, []);

  useEffect(() => {
    if (!selectedForm) {
      return;
    }
    setEditor(selectedForm);
    setTrustPointsText(listToTextarea(selectedForm?.content?.trustPoints));
    setTemplateInsertTargets(buildTemplateInsertTargets(selectedForm));
    setError("");
    setSuccessMessage("");
  }, [selectedForm]);

  function updateEditor(patch) {
    setEditor((previous) => ({
      ...previous,
      ...patch,
    }));
  }

  function updateFieldAt(index, patch) {
    setEditor((previous) => ({
      ...previous,
      fields: previous.fields.map((field, fieldIndex) =>
        fieldIndex === index ? { ...field, ...patch } : field,
      ),
    }));
  }

  function removeFieldAt(index) {
    setEditor((previous) => ({
      ...previous,
      fields: previous.fields.filter((_, fieldIndex) => fieldIndex !== index),
    }));
  }

  function updateEmailTemplate(templateKey, patch) {
    setEditor((previous) => ({
      ...previous,
      emailNotifications: {
        ...(previous?.emailNotifications || {}),
        [templateKey]: {
          ...(previous?.emailNotifications?.[templateKey] || {}),
          ...patch,
        },
      },
    }));
  }

  function appendTemplateVariable(templateKey, fieldName, token) {
    const currentValue = editor?.emailNotifications?.[templateKey]?.[fieldName] || "";
    const nextValue =
      fieldName === "html"
        ? `${currentValue}${currentValue.trim() ? "" : ""}<p>${token}</p>`
        : `${currentValue}${currentValue && !currentValue.endsWith(" ") ? " " : ""}${token}`;

    updateEmailTemplate(templateKey, { [fieldName]: nextValue });
  }

  async function handleSave(event) {
    event.preventDefault();
    if (!editor || saving) {
      return;
    }

    setSaving(true);
    setError("");
    setSuccessMessage("");

    const payload = {
      ...editor,
      content: {
        ...editor.content,
        trustPoints: textareaToList(trustPointsText),
      },
    };

    try {
      const response = await fetch("/api/admin/modules/form-configurations", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ form: payload }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.form) {
        setError(data?.message || "Failed to save form configuration.");
        return;
      }

      setForms((previous) =>
        previous.map((item) => (item.key === data.form.key ? data.form : item)),
      );
      setEditor(data.form);
      setTrustPointsText(listToTextarea(data.form?.content?.trustPoints));
      setSuccessMessage(data?.message || "Form configuration saved.");
    } catch {
      setError("Failed to save form configuration.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Module: Form Configuration</h1>
        <p className="mt-1 text-sm text-slate-600">
          Manage visitor forms, authentication flows, transactional emails, support forms, and feedback sections from one place.
        </p>
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
          Loading form configurations...
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[360px_1fr]">
          <aside className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="space-y-5">
              {groupedForms.map((group) => (
                <section
                  key={group.key}
                  className={`space-y-2 rounded-2xl border p-3 ${
                    CATEGORY_STYLES[group.key]?.sectionClass || "border-slate-200 bg-slate-50"
                  }`}
                >
                  <div
                    className={`flex items-center gap-2 rounded-xl px-3 py-2 ${
                      CATEGORY_STYLES[group.key]?.headerClass || "bg-white text-slate-700"
                    }`}
                  >
                    <span
                      className={`inline-flex h-8 w-8 items-center justify-center rounded-full ${
                        CATEGORY_STYLES[group.key]?.iconClass || "bg-slate-200 text-slate-700"
                      }`}
                    >
                      <CategoryIcon categoryKey={group.key} />
                    </span>
                    <p className="text-sm font-extrabold uppercase tracking-[0.2em]">
                      {group.label}
                    </p>
                  </div>
                  <div className="space-y-1">
                    {group.items.map((item) => (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => setSelectedKey(item.key)}
                        className={`w-full rounded-xl px-4 py-3 text-left transition ${
                          item.key === selectedKey
                            ? "bg-slate-900 text-white"
                            : "text-slate-700 hover:bg-slate-100"
                        }`}
                      >
                        <p className="text-base font-semibold">{item.name}</p>
                        <p
                          className={`mt-1 text-sm ${
                            item.key === selectedKey ? "text-slate-300" : "text-slate-500"
                          }`}
                        >
                          {item.key}
                        </p>
                      </button>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          </aside>

          {editor ? (
            <form
              onSubmit={handleSave}
              className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-slate-600">
                  {(FORM_CONFIGURATION_CATEGORIES.find(
                    (item) => item.key === editor?.ui?.category,
                  ) || FORM_CONFIGURATION_CATEGORIES[0]).label}
                </span>
                <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-slate-600">
                  {(editor?.ui?.itemType || "form").replace(/_/g, " ")}
                </span>
                {editor?.ui?.fieldManagement ? (
                  <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-slate-600">
                    {String(editor.ui.fieldManagement).replace(/_/g, " ")}
                  </span>
                ) : null}
              </div>

              <section className="grid gap-3 md:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">Form Name</label>
                  <input
                    type="text"
                    value={editor.name || ""}
                    onChange={(event) => updateEditor({ name: event.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">Source</label>
                  <input
                    type="text"
                    value={editor.source || ""}
                    onChange={(event) => updateEditor({ source: event.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="mb-1 block text-sm font-medium text-slate-700">Description</label>
                  <input
                    type="text"
                    value={editor.description || ""}
                    onChange={(event) => updateEditor({ description: event.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
                  />
                </div>
              </section>

              <section className="grid gap-3 md:grid-cols-2">
                {editor?.ui?.allowRedirectPath !== false ? (
                  <div>
                    <label className="mb-1 block text-sm font-medium text-slate-700">Redirect Path</label>
                    <input
                      type="text"
                      value={editor.redirectPath || ""}
                      onChange={(event) => updateEditor({ redirectPath: event.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
                      placeholder="/thank-you"
                    />
                  </div>
                ) : null}
                <div className="grid grid-cols-2 gap-3">
                  <label className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      checked={Boolean(editor.enabled)}
                      onChange={(event) => updateEditor({ enabled: event.target.checked })}
                      className="h-4 w-4 rounded border-slate-300"
                    />
                    Enabled
                  </label>
                </div>
                {editor?.ui?.allowSubmitLabels !== false ? (
                  <>
                    <div>
                      <label className="mb-1 block text-sm font-medium text-slate-700">Submit Label</label>
                      <input
                        type="text"
                        value={editor.submitLabel || ""}
                        onChange={(event) => updateEditor({ submitLabel: event.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-sm font-medium text-slate-700">Submitting Label</label>
                      <input
                        type="text"
                        value={editor.submittingLabel || ""}
                        onChange={(event) => updateEditor({ submittingLabel: event.target.value })}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
                      />
                    </div>
                  </>
                ) : null}
                {editor?.ui?.allowSuccessMessage !== false ? (
                  <div className="md:col-span-2">
                    <label className="mb-1 block text-sm font-medium text-slate-700">Success Message</label>
                    <input
                      type="text"
                      value={editor.successMessage || ""}
                      onChange={(event) => updateEditor({ successMessage: event.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
                    />
                  </div>
                ) : null}
              </section>

              {editor?.ui?.allowContent !== false ? (
                <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <h2 className="text-sm font-semibold text-slate-900">Content</h2>
                  <div className="grid gap-3 md:grid-cols-2">
                    <input
                      type="text"
                      value={editor?.content?.heading || ""}
                      onChange={(event) =>
                        updateEditor({
                          content: {
                            ...editor.content,
                            heading: event.target.value,
                          },
                        })
                      }
                      placeholder="Heading"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
                    />
                    <input
                      type="text"
                      value={editor?.content?.formHeading || ""}
                      onChange={(event) =>
                        updateEditor({
                          content: {
                            ...editor.content,
                            formHeading: event.target.value,
                          },
                        })
                      }
                      placeholder="Form heading"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
                    />
                    <textarea
                      rows={3}
                      value={editor?.content?.description || ""}
                      onChange={(event) =>
                        updateEditor({
                          content: {
                            ...editor.content,
                            description: event.target.value,
                          },
                        })
                      }
                      placeholder="Description"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
                    />
                    <textarea
                      rows={3}
                      value={editor?.content?.formDescription || ""}
                      onChange={(event) =>
                        updateEditor({
                          content: {
                            ...editor.content,
                            formDescription: event.target.value,
                          },
                        })
                      }
                      placeholder="Form description"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
                    />
                  </div>
                  <div className="grid gap-3 md:grid-cols-2">
                    <input
                      type="text"
                      value={editor?.content?.bottomNote || ""}
                      onChange={(event) =>
                        updateEditor({
                          content: {
                            ...editor.content,
                            bottomNote: event.target.value,
                          },
                        })
                      }
                      placeholder="Bottom note"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
                    />
                    <textarea
                      rows={3}
                      value={trustPointsText}
                      onChange={(event) => setTrustPointsText(event.target.value)}
                      placeholder="Trust points (one per line)"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
                    />
                  </div>
                </section>
              ) : null}

              {editor?.ui?.allowEmailTemplates !== false &&
              Array.isArray(editor?.templateDefinitions) &&
              editor.templateDefinitions.length > 0 ? (
                <section className="space-y-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">Email Templates</h2>
                    <p className="mt-1 text-xs text-slate-500">
                      Configure the enabled email templates for this item. Dynamic fields can be inserted into the subject or body.
                    </p>
                  </div>

                  {editor.templateDefinitions.map((template) => {
                    const templateConfig = editor?.emailNotifications?.[template.key] || {};
                    return (
                      <div
                        key={template.key}
                        className="space-y-4 rounded-xl border border-slate-200 bg-white p-4"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <h3 className="text-sm font-semibold text-slate-900">{template.title}</h3>
                            <p className="mt-1 text-xs text-slate-500">{template.note}</p>
                          </div>
                          <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                            <input
                              type="checkbox"
                              checked={Boolean(templateConfig.enabled)}
                              onChange={(event) =>
                                updateEmailTemplate(template.key, { enabled: event.target.checked })
                              }
                              className="h-4 w-4 rounded border-slate-300"
                            />
                            Enabled
                          </label>
                        </div>

                        {template.recipientMode === "manual_recipients" ? (
                          <div>
                            <label className="mb-1 block text-sm font-medium text-slate-700">
                              Recipient Emails
                            </label>
                            <textarea
                              rows={3}
                              value={toTextarea(templateConfig.recipientEmails)}
                              onChange={(event) =>
                                updateEmailTemplate(template.key, {
                                  recipientEmails: textareaToList(event.target.value),
                                })
                              }
                              placeholder="One email per line or comma separated"
                              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
                            />
                          </div>
                        ) : (
                          <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                            {template.recipientMode === "submitted_email"
                              ? "Recipient is resolved from the submitted email field."
                              : template.recipientMode === "customer_email"
                                ? "Recipient is resolved from the customer/order email at runtime."
                                : "Recipient is resolved automatically at runtime."}
                          </p>
                        )}

                        <div>
                          <label className="mb-1 block text-sm font-medium text-slate-700">Email Subject</label>
                          <input
                            type="text"
                            value={templateConfig.subject || ""}
                            onChange={(event) =>
                              updateEmailTemplate(template.key, { subject: event.target.value })
                            }
                            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
                            placeholder="Email subject"
                          />
                        </div>

                        <div>
                          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                            <label className="block text-sm font-medium text-slate-700">Email Body</label>
                            <div className="flex items-center gap-2">
                              <span className="text-xs text-slate-500">Variable insert target</span>
                              <select
                                value={templateInsertTargets[template.key] || "html"}
                                onChange={(event) =>
                                  setTemplateInsertTargets((previous) => ({
                                    ...previous,
                                    [template.key]: event.target.value,
                                  }))
                                }
                                className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-700"
                              >
                                <option value="html">Email Body</option>
                                <option value="subject">Email Subject</option>
                              </select>
                            </div>
                          </div>
                          <RichTextEditor
                            value={templateConfig.html || ""}
                            onChange={(value) => updateEmailTemplate(template.key, { html: value })}
                            placeholder="Write email template..."
                            minHeightClass="min-h-[220px]"
                          />
                        </div>

                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                              Dynamic Fields
                            </p>
                            <span className="text-xs text-slate-500">
                              Click to append into the selected target, or type them manually inside subject/body.
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {templateVariables.map((item) => (
                              <button
                                key={`${template.key}:${item.token}`}
                                type="button"
                                title={item.label}
                                onClick={() =>
                                  appendTemplateVariable(
                                    template.key,
                                    templateInsertTargets[template.key] || "html",
                                    item.token,
                                  )
                                }
                                className="rounded-full border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:border-slate-400 hover:bg-slate-100"
                              >
                                {item.token}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </section>
              ) : null}

              {editor?.ui?.allowFields !== false ? (
                <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-sm font-semibold text-slate-900">Form Fields</h2>
                      <p className="mt-1 text-xs text-slate-500">
                        {editor?.ui?.fieldManagement === "labels_only"
                          ? "This form is mapped to the live frontend flow. Only field labels can be changed."
                          : "Add, remove, or update fields for this form."}
                      </p>
                    </div>
                    {editor?.ui?.fieldManagement !== "labels_only" ? (
                      <button
                        type="button"
                        onClick={() =>
                          updateEditor({
                            fields: [...(editor.fields || []), makeEmptyField()],
                          })
                        }
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        Add Field
                      </button>
                    ) : null}
                  </div>

                  <div className="space-y-3">
                    {(editor.fields || []).map((field, index) => (
                      <div
                        key={`${field.key}-${index + 1}`}
                        className="rounded-lg border border-slate-200 bg-white p-3"
                      >
                        {editor?.ui?.fieldManagement === "labels_only" ? (
                          <div className="grid gap-3 md:grid-cols-[1.2fr_1fr]">
                            <div>
                              <label className="mb-1 block text-sm font-medium text-slate-700">
                                Field Label
                              </label>
                              <input
                                type="text"
                                value={field.label}
                                onChange={(event) => updateFieldAt(index, { label: event.target.value })}
                                placeholder="Label"
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                              />
                            </div>
                            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                              <p>
                                <span className="font-semibold text-slate-900">Key:</span> {field.key}
                              </p>
                              <p className="mt-1">
                                <span className="font-semibold text-slate-900">Type:</span> {field.inputType}
                              </p>
                              <p className="mt-1">
                                <span className="font-semibold text-slate-900">Required:</span>{" "}
                                {field.required ? "Yes" : "No"}
                              </p>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="grid gap-3 md:grid-cols-3">
                              <input
                                type="text"
                                value={field.key}
                                onChange={(event) =>
                                  updateFieldAt(index, { key: normalizeText(event.target.value) })
                                }
                                placeholder="Field key"
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                              />
                              <input
                                type="text"
                                value={field.label}
                                onChange={(event) => updateFieldAt(index, { label: event.target.value })}
                                placeholder="Label"
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                              />
                              <input
                                type="text"
                                value={field.placeholder}
                                onChange={(event) =>
                                  updateFieldAt(index, { placeholder: event.target.value })
                                }
                                placeholder="Placeholder"
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                              />
                            </div>
                            <div className="mt-3 grid gap-3 md:grid-cols-5">
                              <select
                                value={field.purpose}
                                onChange={(event) =>
                                  updateFieldAt(index, { purpose: event.target.value })
                                }
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                              >
                                {FORM_FIELD_PURPOSES.map((purpose) => (
                                  <option key={purpose} value={purpose}>
                                    {purpose}
                                  </option>
                                ))}
                              </select>
                              <select
                                value={field.inputType}
                                onChange={(event) =>
                                  updateFieldAt(index, { inputType: event.target.value })
                                }
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                              >
                                {FORM_FIELD_INPUT_TYPES.map((inputType) => (
                                  <option key={inputType} value={inputType}>
                                    {inputType}
                                  </option>
                                ))}
                              </select>
                              <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                                <input
                                  type="checkbox"
                                  checked={Boolean(field.required)}
                                  onChange={(event) =>
                                    updateFieldAt(index, { required: event.target.checked })
                                  }
                                  className="h-4 w-4 rounded border-slate-300"
                                />
                                Required
                              </label>
                              <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                                <input
                                  type="checkbox"
                                  checked={field.enabled !== false}
                                  onChange={(event) =>
                                    updateFieldAt(index, { enabled: event.target.checked })
                                  }
                                  className="h-4 w-4 rounded border-slate-300"
                                />
                                Enabled
                              </label>
                              <button
                                type="button"
                                onClick={() => removeFieldAt(index)}
                                className="rounded-lg border border-rose-200 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                              >
                                Remove
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              ) : null}

              {error ? (
                <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                  {error}
                </p>
              ) : null}
              {successMessage ? (
                <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
                  {successMessage}
                </p>
              ) : null}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex h-11 items-center justify-center rounded-lg bg-slate-900 px-5 text-sm font-semibold text-white transition hover:bg-slate-700 disabled:opacity-60"
                >
                  {saving ? "Saving..." : "Save Configuration"}
                </button>
              </div>
            </form>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
              No forms available.
            </div>
          )}
        </div>
      )}
    </section>
  );
}
