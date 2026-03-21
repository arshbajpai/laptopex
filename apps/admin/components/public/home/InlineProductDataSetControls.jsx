"use client";

import { useEffect, useState } from "react";
import { CityInlineEditableSelect } from "@/components/public/city/inline/CityInlineEditors";
import { usePublicAdminEdit } from "@/components/public/admin/PublicAdminEditProvider";

export default function InlineProductDataSetControls({
  dataSetSlug = "",
  limit = 8,
  resourceType = "city-page",
  resourceId = "",
  enabled = false,
  dataSetInline = null,
  limitInline = null,
}) {
  const { canEdit } = usePublicAdminEdit();
  const [dataSetOptions, setDataSetOptions] = useState([]);

  useEffect(() => {
    let ignore = false;

    if (!canEdit || !enabled || !dataSetInline?.path) {
      setDataSetOptions([]);
      return () => {
        ignore = true;
      };
    }

    (async () => {
      try {
        const response = await fetch("/api/product-datasets", {
          method: "GET",
          cache: "no-store",
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok || ignore) {
          return;
        }

        const options = Array.isArray(payload?.dataSets)
          ? payload.dataSets
              .map((item) => {
                const slug = String(item?.slug || "").trim();
                if (!slug) {
                  return null;
                }

                const name = String(item?.name || "").trim() || "Untitled";
                return {
                  value: slug,
                  label: `${name} (${slug})`,
                };
              })
              .filter(Boolean)
          : [];

        if (!ignore) {
          setDataSetOptions(options);
        }
      } catch {
        if (!ignore) {
          setDataSetOptions([]);
        }
      }
    })();

    return () => {
      ignore = true;
    };
  }, [canEdit, dataSetInline?.path, enabled]);

  if (!canEdit || !enabled || (!dataSetInline?.path && !limitInline?.path)) {
    return null;
  }

  const limitOptions = [4, 6, 8, 10, 12, 16, 20].map((value) => ({
    value,
    label: `${value} Products`,
  }));

  return (
    <div className="mb-3 flex flex-wrap items-center justify-end gap-3">
      {dataSetInline?.path ? (
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Product Data Set:
          </span>
          <CityInlineEditableSelect
            value={dataSetSlug}
            cityPageId={resourceId}
            resourceType={resourceType}
            resourceId={resourceId}
            enabled={enabled}
            scope={dataSetInline.scope || "datasets"}
            path={dataSetInline.path}
            options={
              dataSetOptions.length > 0 ? dataSetOptions : [{ value: dataSetSlug, label: dataSetSlug }]
            }
            modalTitle={dataSetInline.modalTitle || "Select product data set"}
            className="rounded bg-slate-100 px-2 py-1 text-sm font-semibold text-slate-800"
            wrapperClassName="inline-block align-middle"
            reloadOnSave
          />
        </div>
      ) : null}

      {limitInline?.path ? (
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Limit:
          </span>
          <CityInlineEditableSelect
            value={limit}
            cityPageId={resourceId}
            resourceType={resourceType}
            resourceId={resourceId}
            enabled={enabled}
            scope={limitInline.scope || "content"}
            path={limitInline.path}
            options={limitOptions}
            modalTitle={limitInline.modalTitle || "Select product limit"}
            className="rounded bg-slate-100 px-2 py-1 text-sm font-semibold text-slate-800"
            wrapperClassName="inline-block align-middle"
            valueType="number"
            reloadOnSave
          />
        </div>
      ) : null}
    </div>
  );
}
