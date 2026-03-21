"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

const INITIAL_FILTERS = {
  search: "",
  categorySlug: "",
  isActive: "",
};
const PAGE_LIMIT = 20;

function toDateText(value) {
  if (!value) {
    return "-";
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "-";
  }

  return date.toLocaleDateString();
}

function getStatusBadge(blog) {
  if (blog.isDeleted) {
    return "border border-rose-200 bg-rose-100 text-rose-700";
  }
  if (blog.isActive === false) {
    return "border border-slate-200 bg-slate-100 text-slate-700";
  }
  return "border border-emerald-200 bg-emerald-100 text-emerald-700";
}

function getStatusLabel(blog) {
  if (blog.isDeleted) {
    return "Deleted";
  }
  if (blog.isActive === false) {
    return "Inactive";
  }
  return "Active";
}

function normalizeList(values) {
  if (!Array.isArray(values)) {
    return [];
  }
  return values.map((item) => String(item || "").trim()).filter(Boolean);
}

export default function AdminBlogsPage() {
  const [blogs, setBlogs] = useState([]);
  const [categories, setCategories] = useState([]);
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [loading, setLoading] = useState(true);
  const [rowLoadingId, setRowLoadingId] = useState("");
  const [totalCount, setTotalCount] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);

  const [listError, setListError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const loadBlogs = useCallback(async (
    showLoader = false,
    nextFilters = INITIAL_FILTERS,
    page = 1,
  ) => {
    if (showLoader) {
      setLoading(true);
    }

    setListError("");

    try {
      const searchParams = new URLSearchParams();
      searchParams.set("includeDeleted", "true");
      searchParams.set("limit", String(PAGE_LIMIT));
      searchParams.set("page", String(page));

      if (nextFilters.search.trim()) {
        searchParams.set("search", nextFilters.search.trim());
      }
      if (nextFilters.categorySlug) {
        searchParams.set("categorySlug", nextFilters.categorySlug);
      }
      if (nextFilters.isActive) {
        searchParams.set("isActive", nextFilters.isActive);
      }

      const response = await fetch(`/api/admin/blogs?${searchParams.toString()}`, {
        method: "GET",
        cache: "no-store",
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setListError(data?.message || "Failed to fetch blogs.");
        return;
      }

      setBlogs(Array.isArray(data?.blogs) ? data.blogs : []);
      setCategories(Array.isArray(data?.categories) ? data.categories : []);
      setTotalCount(Number.isFinite(data?.totalCount) ? data.totalCount : 0);
      setTotalPages(Number.isFinite(data?.totalPages) ? data.totalPages : 0);
      setCurrentPage(Number.isFinite(data?.currentPage) ? data.currentPage : page);
    } catch {
      setListError("Failed to fetch blogs.");
    } finally {
      if (showLoader) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    loadBlogs(true, INITIAL_FILTERS, 1);
  }, [loadBlogs]);

  async function handleDelete(blog) {
    const confirmed = window.confirm("Are you sure you want to delete this blog?");
    if (!confirmed) {
      return;
    }

    setRowLoadingId(blog._id);
    setSuccessMessage("");
    setListError("");

    try {
      const response = await fetch(`/api/admin/blogs/${blog._id}`, {
        method: "DELETE",
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setListError(data?.message || "Failed to delete blog.");
        return;
      }

      setSuccessMessage("Blog deleted successfully.");
      await loadBlogs(false, filters, currentPage);
    } catch {
      setListError("Failed to delete blog.");
    } finally {
      setRowLoadingId("");
    }
  }

  async function handleRestore(blog) {
    setRowLoadingId(blog._id);
    setSuccessMessage("");
    setListError("");

    try {
      const response = await fetch(`/api/admin/blogs/${blog._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isDeleted: false }),
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setListError(data?.message || "Failed to restore blog.");
        return;
      }

      setSuccessMessage("Blog restored successfully.");
      await loadBlogs(false, filters, currentPage);
    } catch {
      setListError("Failed to restore blog.");
    } finally {
      setRowLoadingId("");
    }
  }

  async function handleToggleActive(blog) {
    setRowLoadingId(blog._id);
    setSuccessMessage("");
    setListError("");

    try {
      const response = await fetch(`/api/admin/blogs/${blog._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: blog.isActive === false }),
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setListError(data?.message || "Failed to update blog status.");
        return;
      }

      setSuccessMessage("Blog status updated successfully.");
      await loadBlogs(false, filters, currentPage);
    } catch {
      setListError("Failed to update blog status.");
    } finally {
      setRowLoadingId("");
    }
  }

  async function applyFilters(event) {
    event.preventDefault();
    setSuccessMessage("");
    await loadBlogs(false, filters, 1);
  }

  async function resetFilters() {
    setFilters(INITIAL_FILTERS);
    setSuccessMessage("");
    setCurrentPage(1);
    await loadBlogs(false, INITIAL_FILTERS, 1);
  }

  async function handlePageChange(nextPage) {
    if (nextPage < 1 || nextPage > totalPages || nextPage === currentPage) {
      return;
    }
    setCurrentPage(nextPage);
    await loadBlogs(false, filters, nextPage);
  }

  const listMeta = useMemo(() => {
    const activeCount = blogs.filter((blog) => !blog.isDeleted).length;
    return {
      total: totalCount,
      visible: blogs.length,
      active: activeCount,
    };
  }, [blogs, totalCount]);

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Blogs</h1>
          <p className="mt-1 text-sm text-slate-600">
            View and manage blog posts with categories, tags, and status.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/admin/blogs/new"
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
          >
            Create Blog
          </Link>
          <Link
            href="/admin/blogs/categories"
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            Manage Blog Categories
          </Link>
        </div>
      </div>

      {successMessage ? (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          {successMessage}
        </p>
      ) : null}

      {listError ? (
        <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {listError}
        </p>
      ) : null}

      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <form onSubmit={applyFilters} className="grid gap-3 border-b border-slate-200 p-4 md:grid-cols-4">
          <input
            type="text"
            value={filters.search}
            onChange={(event) =>
              setFilters((previous) => ({ ...previous, search: event.target.value }))
            }
            placeholder="Search title or slug"
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
          />

          <select
            value={filters.categorySlug}
            onChange={(event) =>
              setFilters((previous) => ({ ...previous, categorySlug: event.target.value }))
            }
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
          >
            <option value="">All Categories</option>
            {categories.map((category) => (
              <option key={category.slug} value={category.slug}>
                {category.name}
              </option>
            ))}
          </select>

          <select
            value={filters.isActive}
            onChange={(event) =>
              setFilters((previous) => ({ ...previous, isActive: event.target.value }))
            }
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20"
          >
            <option value="">Status: All</option>
            <option value="true">Active</option>
            <option value="false">Inactive</option>
          </select>

          <div className="flex gap-2">
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
            >
              Filter
            </button>
            <button
              type="button"
              onClick={resetFilters}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              Reset
            </button>
          </div>
        </form>

        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 text-sm text-slate-600">
          <span>Total Blogs: {listMeta.total}</span>
          <span>
            Showing {listMeta.visible} (Active: {listMeta.active}) | Page {totalPages === 0 ? 0 : currentPage} of{" "}
            {totalPages}
          </span>
        </div>

        {loading ? <p className="p-6 text-sm text-slate-600">Loading blogs...</p> : null}

        {!loading ? (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Title
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Categories
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Tags
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Published
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Status
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {blogs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-6 text-sm text-slate-500">
                      No blogs found.
                    </td>
                  </tr>
                ) : (
                  blogs.map((blog) => {
                    const isRowLoading = rowLoadingId === blog._id;
                    const categoryNames = normalizeList(blog.categories);
                    const fallbackCategory = blog.category ? [blog.category] : [];
                    const categoriesText = (categoryNames.length > 0 ? categoryNames : fallbackCategory)
                      .join(", ")
                      .trim();
                    const tagsText = normalizeList(blog.tags).join(", ");

                    return (
                      <tr key={blog._id} className="transition-colors hover:bg-slate-50">
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-900">{blog.title}</p>
                          <p className="text-xs text-slate-500">{blog.slug}</p>
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          {categoriesText || "-"}
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          {tagsText || "-"}
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {toDateText(blog.publishedAt)}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`rounded-full px-2 py-1 text-xs font-medium ${getStatusBadge(blog)}`}
                          >
                            {getStatusLabel(blog)}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <Link
                              href={`/admin/blogs/${blog._id}`}
                              className="text-xs font-semibold text-slate-900 hover:underline"
                            >
                              Edit
                            </Link>
                            <button
                              type="button"
                              onClick={() => handleToggleActive(blog)}
                              disabled={isRowLoading}
                              className="text-xs font-semibold text-slate-700 hover:underline disabled:opacity-60"
                            >
                              {blog.isActive === false ? "Activate" : "Deactivate"}
                            </button>
                            {!blog.isDeleted ? (
                              <button
                                type="button"
                                onClick={() => handleDelete(blog)}
                                disabled={isRowLoading}
                                className="text-xs font-semibold text-rose-700 hover:underline disabled:opacity-60"
                              >
                                {isRowLoading ? "Deleting..." : "Delete"}
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleRestore(blog)}
                                disabled={isRowLoading}
                                className="text-xs font-semibold text-emerald-700 hover:underline disabled:opacity-60"
                              >
                                {isRowLoading ? "Restoring..." : "Restore"}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        ) : null}

        {!loading && totalPages > 1 ? (
          <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-sm">
            <button
              type="button"
              onClick={() => handlePageChange(currentPage - 1)}
              disabled={currentPage <= 1}
              className="rounded-lg border border-slate-300 px-3 py-1.5 font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Previous
            </button>
            <span className="text-slate-600">
              Page {currentPage} of {totalPages}
            </span>
            <button
              type="button"
              onClick={() => handlePageChange(currentPage + 1)}
              disabled={currentPage >= totalPages}
              className="rounded-lg border border-slate-300 px-3 py-1.5 font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Next
            </button>
          </div>
        ) : null}
      </div>
    </section>
  );
}
