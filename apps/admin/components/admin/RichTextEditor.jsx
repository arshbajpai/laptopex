"use client";

import { useEffect, useMemo, useRef, useState } from "react";

function normalizeHtml(value) {
  return typeof value === "string" ? value : "";
}

function isSameHtml(a, b) {
  return normalizeHtml(a).trim() === normalizeHtml(b).trim();
}

function ToolbarButton({ label, title, onClick, disabled = false }) {
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      disabled={disabled}
      className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
    >
      {label}
    </button>
  );
}

export default function RichTextEditor({
  value,
  onChange,
  placeholder = "Write content...",
  minHeightClass = "min-h-[260px]",
  disabled = false,
}) {
  const editorRef = useRef(null);
  const [isFocused, setIsFocused] = useState(false);
  const [showHtml, setShowHtml] = useState(false);

  const safeValue = useMemo(() => normalizeHtml(value), [value]);

  useEffect(() => {
    if (showHtml || !editorRef.current) {
      return;
    }

    const currentHtml = editorRef.current.innerHTML || "";
    if (!isSameHtml(currentHtml, safeValue)) {
      editorRef.current.innerHTML = safeValue;
    }
  }, [safeValue, showHtml]);

  function emitChange(nextValue) {
    if (typeof onChange === "function") {
      onChange(normalizeHtml(nextValue));
    }
  }

  function execute(command, commandValue) {
    if (disabled || showHtml || typeof document === "undefined") {
      return;
    }

    if (!editorRef.current) {
      return;
    }

    editorRef.current.focus();
    document.execCommand(command, false, commandValue);
    emitChange(editorRef.current.innerHTML || "");
  }

  function onEditorInput() {
    if (!editorRef.current) {
      return;
    }
    emitChange(editorRef.current.innerHTML || "");
  }

  function insertLink() {
    const url = window.prompt("Enter URL");
    if (!url) {
      return;
    }
    execute("createLink", url.trim());
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 p-2">
        <ToolbarButton label="B" title="Bold" onClick={() => execute("bold")} disabled={disabled} />
        <ToolbarButton
          label="I"
          title="Italic"
          onClick={() => execute("italic")}
          disabled={disabled}
        />
        <ToolbarButton
          label="U"
          title="Underline"
          onClick={() => execute("underline")}
          disabled={disabled}
        />
        <ToolbarButton
          label="H2"
          title="Heading 2"
          onClick={() => execute("formatBlock", "H2")}
          disabled={disabled}
        />
        <ToolbarButton
          label="H3"
          title="Heading 3"
          onClick={() => execute("formatBlock", "H3")}
          disabled={disabled}
        />
        <ToolbarButton
          label="P"
          title="Paragraph"
          onClick={() => execute("formatBlock", "P")}
          disabled={disabled}
        />
        <ToolbarButton
          label="UL"
          title="Bullet List"
          onClick={() => execute("insertUnorderedList")}
          disabled={disabled}
        />
        <ToolbarButton
          label="OL"
          title="Numbered List"
          onClick={() => execute("insertOrderedList")}
          disabled={disabled}
        />
        <ToolbarButton label="Link" title="Insert Link" onClick={insertLink} disabled={disabled} />
        <ToolbarButton
          label="Clear"
          title="Remove Formatting"
          onClick={() => execute("removeFormat")}
          disabled={disabled}
        />
        <button
          type="button"
          onClick={() => setShowHtml((previous) => !previous)}
          disabled={disabled}
          className={`ml-auto rounded-md border px-2.5 py-1 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
            showHtml
              ? "border-slate-900 bg-slate-900 text-white"
              : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
          }`}
        >
          {showHtml ? "Visual" : "HTML"}
        </button>
      </div>

      {showHtml ? (
        <textarea
          value={safeValue}
          disabled={disabled}
          onChange={(event) => emitChange(event.target.value)}
          className={`w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20 ${minHeightClass}`}
        />
      ) : (
        <div className="relative">
          {!safeValue.trim() && !isFocused ? (
            <span className="pointer-events-none absolute left-3 top-2.5 text-sm text-slate-400">
              {placeholder}
            </span>
          ) : null}
          <div
            ref={editorRef}
            contentEditable={!disabled}
            onInput={onEditorInput}
            onBlur={() => setIsFocused(false)}
            onFocus={() => setIsFocused(true)}
            className={`${minHeightClass} w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20 ${disabled ? "cursor-not-allowed bg-slate-100 text-slate-500" : "bg-white"} prose prose-slate max-w-none`}
            suppressContentEditableWarning
          />
        </div>
      )}
    </div>
  );
}
