"use client";

import { useEffect, useMemo, useState } from "react";
import { FORM_FIELD_INPUT_TYPES, FORM_FIELD_PURPOSES } from "@/config/form-configurations-defaults";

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

export default function AdminFormConfigurationPage() {
  const [forms, setForms] = useState([]);
  const [selectedKey, setSelectedKey] = useState("");
  const [editor, setEditor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [trustPointsText, setTrustPointsText] = useState("");

  const selectedForm = useMemo(
    () => forms.find((item) => item.key === selectedKey) || null,
    [forms, selectedKey],
  );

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
          Manage all website forms from one place, including popup form content, fields and redirect.
        </p>
      </div>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
          Loading form configurations...
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[280px_1fr]">
          <aside className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
            <p className="mb-2 px-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
              Website Forms
            </p>
            <div className="space-y-1">
              {forms.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setSelectedKey(item.key)}
                  className={`w-full rounded-lg px-3 py-2 text-left text-sm transition ${
                    item.key === selectedKey
                      ? "bg-slate-900 text-white"
                      : "text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <p className="font-semibold">{item.name}</p>
                  <p
                    className={`mt-0.5 text-xs ${item.key === selectedKey ? "text-slate-300" : "text-slate-500"}`}
                  >
                    {item.key}
                  </p>
                </button>
              ))}
            </div>
          </aside>

          {editor ? (
            <form
              onSubmit={handleSave}
              className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            >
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
              </section>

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

              <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-slate-900">Form Fields</h2>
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
                </div>

                <div className="space-y-3">
                  {(editor.fields || []).map((field, index) => (
                    <div key={`${field.key}-${index + 1}`} className="rounded-lg border border-slate-200 bg-white p-3">
                      <div className="grid gap-3 md:grid-cols-3">
                        <input
                          type="text"
                          value={field.key}
                          onChange={(event) => updateFieldAt(index, { key: normalizeText(event.target.value) })}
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
                          onChange={(event) => updateFieldAt(index, { placeholder: event.target.value })}
                          placeholder="Placeholder"
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                        />
                      </div>
                      <div className="mt-3 grid gap-3 md:grid-cols-5">
                        <select
                          value={field.purpose}
                          onChange={(event) => updateFieldAt(index, { purpose: event.target.value })}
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
                          onChange={(event) => updateFieldAt(index, { inputType: event.target.value })}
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
                            onChange={(event) => updateFieldAt(index, { required: event.target.checked })}
                            className="h-4 w-4 rounded border-slate-300"
                          />
                          Required
                        </label>
                        <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                          <input
                            type="checkbox"
                            checked={field.enabled !== false}
                            onChange={(event) => updateFieldAt(index, { enabled: event.target.checked })}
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
                    </div>
                  ))}
                </div>
              </section>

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
                  {saving ? "Saving..." : "Save Form Configuration"}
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
