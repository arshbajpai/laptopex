"use client";

import { useMemo, useRef, useState } from "react";
import { formatDateTime } from "@/utils/inventoryFormat";

/**
 * Renders a note body with @mentions highlighted. Matching is done against the people
 * actually mentioned on the note, so a stray "@" in ordinary text stays plain.
 */
function NoteBody({ body, mentions }) {
  const names = (mentions || []).map((mention) => mention.name).filter(Boolean);
  if (names.length === 0) {
    return <p className="whitespace-pre-wrap text-sm text-slate-700">{body}</p>;
  }

  const escaped = names
    .slice()
    .sort((a, b) => b.length - a.length)
    .map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const pattern = new RegExp(`(@(?:${escaped.join("|")}))`, "g");

  return (
    <p className="whitespace-pre-wrap text-sm text-slate-700">
      {body.split(pattern).map((chunk, index) =>
        pattern.test(chunk) && chunk.startsWith("@") ? (
          <span
            key={`${chunk}-${index}`}
            className="rounded bg-sky-100 px-1 font-medium text-sky-800"
          >
            {chunk}
          </span>
        ) : (
          <span key={`${chunk}-${index}`}>{chunk}</span>
        ),
      )}
    </p>
  );
}

/**
 * Notes left on a unit. Whoever is holding the machine can flag something here and
 * @mention the people who need to act on it - the common case being an operation team
 * member telling an admin that a part is bad.
 */
export default function UnitNotes({ notes, people, saving, onSubmit, onToggleResolve }) {
  const [body, setBody] = useState("");
  const [mentioned, setMentioned] = useState([]);
  const [mentionQuery, setMentionQuery] = useState(null);
  const [showResolved, setShowResolved] = useState(false);
  const textareaRef = useRef(null);

  const suggestions = useMemo(() => {
    if (mentionQuery === null) {
      return [];
    }
    const term = mentionQuery.toLowerCase();
    return (people || [])
      .filter((person) => person.name && person.name.toLowerCase().includes(term))
      .slice(0, 6);
  }, [people, mentionQuery]);

  const visibleNotes = useMemo(
    () => (notes || []).filter((note) => showResolved || !note.isResolved),
    [notes, showResolved],
  );
  const openCount = useMemo(() => (notes || []).filter((note) => !note.isResolved).length, [notes]);

  function handleBodyChange(event) {
    const nextValue = event.target.value;
    setBody(nextValue);

    // Offer suggestions while the caret is still inside the @word being typed.
    const caret = event.target.selectionStart ?? nextValue.length;
    const upToCaret = nextValue.slice(0, caret);
    const match = upToCaret.match(/@([\w .'-]*)$/);
    setMentionQuery(match ? match[1] : null);
  }

  function insertMention(person) {
    const element = textareaRef.current;
    const caret = element?.selectionStart ?? body.length;
    const upToCaret = body.slice(0, caret);
    const match = upToCaret.match(/@([\w .'-]*)$/);
    if (!match) {
      return;
    }

    const start = caret - match[0].length;
    const nextBody = `${body.slice(0, start)}@${person.name} ${body.slice(caret)}`;
    setBody(nextBody);
    setMentionQuery(null);
    setMentioned((previous) =>
      previous.some((row) => row.id === person.id) ? previous : [...previous, person],
    );

    requestAnimationFrame(() => {
      const position = start + person.name.length + 2;
      element?.focus();
      element?.setSelectionRange(position, position);
    });
  }

  async function handleSubmit() {
    const trimmed = body.trim();
    if (!trimmed) {
      return;
    }
    // Someone may have deleted an @name after inserting it; only send who is still named.
    const stillMentioned = mentioned.filter((person) => trimmed.includes(`@${person.name}`));
    const ok = await onSubmit({
      body: trimmed,
      mentionUserIds: stillMentioned.map((person) => person.id),
    });
    if (ok) {
      setBody("");
      setMentioned([]);
      setMentionQuery(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="relative">
        <textarea
          ref={textareaRef}
          rows={3}
          value={body}
          onChange={handleBodyChange}
          onBlur={() => window.setTimeout(() => setMentionQuery(null), 150)}
          placeholder="Write a note. Type @ to mention someone, e.g. @Arsh RAM is faulty, needs replacement."
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-500"
        />

        {suggestions.length > 0 ? (
          <ul className="absolute z-20 mt-1 w-full max-w-sm overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg">
            {suggestions.map((person) => (
              <li key={person.id}>
                <button
                  type="button"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => insertMention(person)}
                  className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-slate-50"
                >
                  <span className="font-medium text-slate-900">{person.name}</span>
                  <span className="text-[11px] text-slate-500">{person.roleName || person.role}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={handleSubmit}
          disabled={saving || !body.trim()}
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
        >
          {saving ? "Posting..." : "Post Note"}
        </button>
        {mentioned.length > 0 ? (
          <span className="text-xs text-slate-500">
            Notifying {mentioned.map((person) => person.name).join(", ")}
          </span>
        ) : null}
      </div>

      <div className="flex items-center justify-between border-t border-slate-100 pt-3">
        <span className="text-xs font-medium text-slate-600">
          {openCount} open note{openCount === 1 ? "" : "s"}
        </span>
        <label className="flex items-center gap-2 text-xs text-slate-600">
          <input
            type="checkbox"
            checked={showResolved}
            onChange={(event) => setShowResolved(event.target.checked)}
          />
          Show resolved
        </label>
      </div>

      <ul className="space-y-3">
        {visibleNotes.length === 0 ? (
          <li className="rounded-xl border border-dashed border-slate-300 px-4 py-6 text-sm text-slate-500">
            {openCount === 0 && (notes || []).length > 0
              ? "All notes on this unit are resolved."
              : "No notes on this unit yet."}
          </li>
        ) : (
          visibleNotes.map((note) => (
            <li
              key={note.id}
              className={`rounded-xl border px-4 py-3 ${
                note.isResolved ? "border-slate-200 bg-slate-50 opacity-70" : "border-slate-200 bg-white"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="text-xs text-slate-500">
                  <span className="font-semibold text-slate-800">{note.author?.name || "Unknown"}</span>
                  {" · "}
                  {formatDateTime(note.createdAt)}
                </div>
                <button
                  type="button"
                  onClick={() => onToggleResolve(note)}
                  className="rounded-lg border border-slate-300 px-2.5 py-1 text-[11px] font-semibold text-slate-700"
                >
                  {note.isResolved ? "Reopen" : "Mark resolved"}
                </button>
              </div>
              <div className="mt-2">
                <NoteBody body={note.body} mentions={note.mentions} />
              </div>
              {note.isResolved && note.resolvedBy?.name ? (
                <div className="mt-2 text-[11px] text-emerald-700">
                  Resolved by {note.resolvedBy.name} · {formatDateTime(note.resolvedAt)}
                </div>
              ) : null}
            </li>
          ))
        )}
      </ul>
    </div>
  );
}
