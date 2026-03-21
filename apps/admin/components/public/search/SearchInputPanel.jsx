"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  DEFAULT_TRENDING_SEARCHES,
  MAX_RECENT_SEARCHES,
  RECENT_SEARCHES_STORAGE_KEY,
} from "@/config/search-defaults";

function normalizeText(value) {
  return String(value || "").trim();
}

function loadRecentSearches() {
  try {
    const raw = window.localStorage.getItem(RECENT_SEARCHES_STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.map((item) => normalizeText(item)).filter(Boolean).slice(0, MAX_RECENT_SEARCHES);
  } catch {
    return [];
  }
}

function persistRecentSearches(items) {
  try {
    window.localStorage.setItem(RECENT_SEARCHES_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage write errors.
  }
}

function buildSearchHref(query) {
  const normalized = normalizeText(query);
  if (!normalized) {
    return "/search";
  }
  const params = new URLSearchParams();
  params.set("q", normalized);
  return `/search?${params.toString()}`;
}

export default function SearchInputPanel({
  initialQuery = "",
  autoFocus = true,
  mode = "page",
  trendingSearches = DEFAULT_TRENDING_SEARCHES,
  onSubmitted = null,
}) {
  const router = useRouter();
  const [query, setQuery] = useState(normalizeText(initialQuery));
  const [suggestions, setSuggestions] = useState([]);
  const [recentSearches, setRecentSearches] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const inputRef = useRef(null);
  const debounceRef = useRef(null);

  useEffect(() => {
    setQuery(normalizeText(initialQuery));
  }, [initialQuery]);

  useEffect(() => {
    setRecentSearches(loadRecentSearches());
  }, []);

  useEffect(() => {
    if (autoFocus && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [autoFocus]);

  useEffect(() => {
    return () => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
        debounceRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const text = normalizeText(query);
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }

    if (text.length < 2) {
      setSuggestions([]);
      return;
    }

    debounceRef.current = setTimeout(async () => {
      try {
        const params = new URLSearchParams();
        params.set("q", text);
        const response = await fetch(`/api/search/suggestions?${params.toString()}`, {
          method: "GET",
          cache: "no-store",
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          setSuggestions([]);
          return;
        }
        setSuggestions(Array.isArray(data?.suggestions) ? data.suggestions : []);
      } catch {
        setSuggestions([]);
      }
    }, 300);
  }, [query]);

  const visibleTrending = useMemo(() => {
    const source = Array.isArray(trendingSearches) ? trendingSearches : [];
    return source.map((item) => normalizeText(item)).filter(Boolean).slice(0, 8);
  }, [trendingSearches]);

  function submitSearch(rawValue) {
    const nextQuery = normalizeText(rawValue);
    const href = buildSearchHref(nextQuery);

    if (nextQuery) {
      const nextRecent = [nextQuery, ...recentSearches.filter((item) => item !== nextQuery)].slice(
        0,
        MAX_RECENT_SEARCHES,
      );
      setRecentSearches(nextRecent);
      persistRecentSearches(nextRecent);
    }

    setShowSuggestions(false);
    router.push(href);
    if (typeof onSubmitted === "function") {
      onSubmitted(nextQuery);
    }
  }

  function onSubmit(event) {
    event.preventDefault();
    submitSearch(query);
  }

  const compact = mode === "overlay";

  return (
    <div className="space-y-3">
      <form onSubmit={onSubmit} className="relative">
        <input
          ref={inputRef}
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onFocus={() => setShowSuggestions(true)}
          onBlur={() => {
            setTimeout(() => setShowSuggestions(false), 120);
          }}
          placeholder="Search products, blogs, guides..."
          className={`w-full rounded-xl border border-slate-300 bg-white pr-28 text-slate-900 placeholder:text-slate-400 focus:border-[#0B3C5D] focus:outline-none focus:ring-2 focus:ring-[#0B3C5D]/20 ${
            compact ? "px-4 py-3 text-base" : "px-4 py-3.5 text-base"
          }`}
          autoComplete="off"
        />
        <button
          type="submit"
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg bg-[#ead585] px-4 py-2 text-sm font-semibold text-slate-900 transition hover:bg-[#dbc56f]"
        >
          Search
        </button>

        {showSuggestions && suggestions.length > 0 ? (
          <div className="absolute left-0 right-0 top-[calc(100%+8px)] z-50 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_10px_35px_rgba(15,23,42,0.14)]">
            {suggestions.map((item) => (
              <button
                key={item}
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => submitSearch(item)}
                className="block w-full border-b border-slate-100 px-4 py-2.5 text-left text-sm text-slate-700 transition hover:bg-slate-50 last:border-b-0 [overflow-wrap:anywhere]"
              >
                {item}
              </button>
            ))}
          </div>
        ) : null}
      </form>

      {recentSearches.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Recent</span>
          {recentSearches.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => submitSearch(item)}
              className="max-w-full rounded-full border border-slate-300 px-3 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 [overflow-wrap:anywhere]"
            >
              {item}
            </button>
          ))}
        </div>
      ) : null}

      {visibleTrending.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Trending</span>
          {visibleTrending.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => submitSearch(item)}
              className="max-w-full rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700 transition hover:bg-amber-100 [overflow-wrap:anywhere]"
            >
              {item}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
