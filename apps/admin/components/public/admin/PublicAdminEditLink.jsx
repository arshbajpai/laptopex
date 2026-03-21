"use client";

import Link from "next/link";
import { usePublicAdminEdit } from "@/components/public/admin/PublicAdminEditProvider";

export default function PublicAdminEditLink({ href = "", label = "Edit Page" }) {
  const { canEdit } = usePublicAdminEdit();

  if (!canEdit || !href) {
    return null;
  }

  return (
    <div className="fixed right-4 top-24 z-40">
      <Link
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center rounded-full border border-[#ead585] bg-[#ead585] px-4 py-2 text-sm font-semibold text-slate-900 shadow-lg transition hover:bg-[#dbc56f]"
      >
        {label}
      </Link>
    </div>
  );
}
