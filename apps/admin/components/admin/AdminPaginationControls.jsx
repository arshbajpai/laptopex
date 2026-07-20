"use client";

function toSafePositiveInt(value, fallback = 1) {
  const parsed = Number.parseInt(String(value || ""), 10);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return fallback;
  }
  return parsed;
}

function buildPageItems(currentPage, totalPages) {
  if (totalPages <= 1) {
    return [1];
  }

  const items = [];
  const start = Math.max(1, currentPage - 1);
  const end = Math.min(totalPages, currentPage + 1);

  if (start > 1) {
    items.push(1);
  }
  if (start > 2) {
    items.push("ellipsis-left");
  }

  for (let page = start; page <= end; page += 1) {
    items.push(page);
  }

  if (end < totalPages - 1) {
    items.push("ellipsis-right");
  }
  if (end < totalPages) {
    items.push(totalPages);
  }

  return items;
}

export default function AdminPaginationControls({
  currentPage = 1,
  totalPages = 1,
  onPageChange = () => {},
  disabled = false,
  className = "",
  size = "sm",
}) {
  const safeTotalPages = Math.max(1, toSafePositiveInt(totalPages, 1));
  const safeCurrentPage = Math.min(
    safeTotalPages,
    Math.max(1, toSafePositiveInt(currentPage, 1)),
  );
  const pageItems = buildPageItems(safeCurrentPage, safeTotalPages);

  const compactClass = size === "xs" ? "px-2.5 py-1 text-xs" : "px-3 py-1.5 text-sm";
  const buttonClass = `rounded-lg border border-slate-300 font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 ${compactClass}`;

  function triggerPageChange(nextPage) {
    if (disabled) {
      return;
    }
    const safeNextPage = Math.min(
      safeTotalPages,
      Math.max(1, toSafePositiveInt(nextPage, safeCurrentPage)),
    );
    if (safeNextPage === safeCurrentPage) {
      return;
    }
    onPageChange(safeNextPage);
  }

  const canGoPrev = !disabled && safeCurrentPage > 1;
  const canGoNext = !disabled && safeCurrentPage < safeTotalPages;

  return (
    <div className={`flex flex-wrap items-center gap-2 ${className}`.trim()}>
      <button
        type="button"
        disabled={!canGoPrev}
        onClick={() => triggerPageChange(1)}
        className={buttonClass}
      >
        First
      </button>
      <button
        type="button"
        disabled={!canGoPrev}
        onClick={() => triggerPageChange(safeCurrentPage - 1)}
        className={buttonClass}
      >
        Previous
      </button>

      <div className="flex flex-wrap items-center gap-1">
        {pageItems.map((item) => {
          if (typeof item !== "number") {
            return (
              <span
                key={item}
                className={`inline-flex items-center justify-center text-slate-500 ${compactClass}`}
              >
                ...
              </span>
            );
          }

          const active = item === safeCurrentPage;
          return (
            <button
              key={`page-${item}`}
              type="button"
              disabled={disabled}
              onClick={() => triggerPageChange(item)}
              aria-current={active ? "page" : undefined}
              className={
                active
                  ? `rounded-lg border border-slate-900 bg-slate-900 font-semibold text-white ${compactClass}`
                  : buttonClass
              }
            >
              {item}
            </button>
          );
        })}
      </div>

      <button
        type="button"
        disabled={!canGoNext}
        onClick={() => triggerPageChange(safeCurrentPage + 1)}
        className={buttonClass}
      >
        Next
      </button>
      <button
        type="button"
        disabled={!canGoNext}
        onClick={() => triggerPageChange(safeTotalPages)}
        className={buttonClass}
      >
        Last
      </button>
    </div>
  );
}
