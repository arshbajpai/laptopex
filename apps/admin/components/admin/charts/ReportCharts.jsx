"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { colorForKey, formatNumber, formatPercent, formatShortDate } from "./chartTheme";

/**
 * Charts drawn as plain SVG rather than through a charting library.
 *
 * The admin app ships no chart dependency today, and the four shapes this
 * report needs - a trend line, a donut, a ranked bar list and a composition
 * strip - are a few hundred lines between them. Adding ~500KB of library to a
 * production bundle to draw them would cost more than it saves, and hand-drawn
 * SVG keeps the palette and typography identical to the rest of the admin.
 *
 * Everything measures its own container instead of using a fixed viewBox, so
 * text and stroke widths stay at their intended size at any width rather than
 * being scaled by preserveAspectRatio.
 */

function useElementWidth(fallback = 720) {
  const ref = useRef(null);
  const [width, setWidth] = useState(fallback);

  useEffect(() => {
    const node = ref.current;
    if (!node || typeof ResizeObserver === "undefined") {
      return undefined;
    }
    const observer = new ResizeObserver((entries) => {
      const next = Math.round(entries[0]?.contentRect?.width || 0);
      if (next > 0) {
        setWidth(next);
      }
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return [ref, width];
}

/** Rounded "nice" ceiling so the top gridline is a number people recognise. */
function niceCeiling(value) {
  const max = Math.max(1, Number(value) || 0);
  const magnitude = 10 ** Math.floor(Math.log10(max));
  const normalized = max / magnitude;
  const step = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10;
  return step * magnitude;
}

export function ChartEmpty({ message = "No data in this range." }) {
  return (
    <div className="flex h-40 items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/60 text-sm text-slate-500">
      {message}
    </div>
  );
}

/* ------------------------------------------------------------------ trend --- */

export function TrendChart({ data = [], series = [], height = 260, valueFormat = formatNumber }) {
  const [ref, width] = useElementWidth();
  const [hoverIndex, setHoverIndex] = useState(-1);

  const padding = { top: 16, right: 16, bottom: 28, left: 44 };
  const innerWidth = Math.max(1, width - padding.left - padding.right);
  const innerHeight = Math.max(1, height - padding.top - padding.bottom);

  const maxValue = useMemo(() => {
    const peak = data.reduce((max, point) => {
      const rowMax = series.reduce((current, item) => Math.max(current, Number(point[item.key]) || 0), 0);
      return Math.max(max, rowMax);
    }, 0);
    return niceCeiling(peak);
  }, [data, series]);

  const pointAt = useCallback(
    (index, key) => {
      const x =
        data.length === 1
          ? padding.left + innerWidth / 2
          : padding.left + (index / (data.length - 1)) * innerWidth;
      const value = Number(data[index]?.[key]) || 0;
      const y = padding.top + innerHeight - (value / maxValue) * innerHeight;
      return { x, y };
    },
    [data, innerHeight, innerWidth, maxValue, padding.left, padding.top],
  );

  const handleMove = useCallback(
    (event) => {
      if (data.length === 0) {
        return;
      }
      const bounds = event.currentTarget.getBoundingClientRect();
      const relativeX = event.clientX - bounds.left - padding.left;
      const ratio = Math.min(1, Math.max(0, relativeX / innerWidth));
      setHoverIndex(Math.round(ratio * (data.length - 1)));
    },
    [data.length, innerWidth, padding.left],
  );

  if (data.length === 0) {
    return <ChartEmpty />;
  }

  const gridLines = [0, 0.25, 0.5, 0.75, 1];
  // At most eight date labels; beyond that they overlap and stop being readable.
  const labelStep = Math.max(1, Math.ceil(data.length / 8));
  const hovered = hoverIndex >= 0 ? data[hoverIndex] : null;

  return (
    <div ref={ref} className="relative w-full">
      <svg
        width={width}
        height={height}
        role="img"
        aria-label="Leads over time"
        onMouseMove={handleMove}
        onMouseLeave={() => setHoverIndex(-1)}
      >
        {gridLines.map((ratio) => {
          const y = padding.top + innerHeight * ratio;
          const value = Math.round(maxValue * (1 - ratio));
          return (
            <g key={ratio}>
              <line
                x1={padding.left}
                x2={width - padding.right}
                y1={y}
                y2={y}
                stroke="#e2e8f0"
                strokeWidth={1}
              />
              <text x={padding.left - 8} y={y + 4} textAnchor="end" fontSize={11} fill="#94a3b8">
                {formatNumber(value)}
              </text>
            </g>
          );
        })}

        {data.map((point, index) =>
          index % labelStep === 0 ? (
            <text
              key={point.date}
              x={pointAt(index, series[0]?.key).x}
              y={height - 8}
              textAnchor="middle"
              fontSize={11}
              fill="#94a3b8"
            >
              {formatShortDate(point.date)}
            </text>
          ) : null,
        )}

        {series.map((item) => {
          const linePoints = data.map((_, index) => pointAt(index, item.key));
          const linePath = linePoints
            .map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`)
            .join(" ");
          const areaPath =
            `${linePath} L ${linePoints[linePoints.length - 1].x} ${padding.top + innerHeight}` +
            ` L ${linePoints[0].x} ${padding.top + innerHeight} Z`;

          return (
            <g key={item.key}>
              {item.fill === false ? null : (
                <path d={areaPath} fill={item.color} opacity={0.1} />
              )}
              <path
                d={linePath}
                fill="none"
                stroke={item.color}
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            </g>
          );
        })}

        {hovered ? (
          <g>
            <line
              x1={pointAt(hoverIndex, series[0].key).x}
              x2={pointAt(hoverIndex, series[0].key).x}
              y1={padding.top}
              y2={padding.top + innerHeight}
              stroke="#94a3b8"
              strokeWidth={1}
              strokeDasharray="4 3"
            />
            {series.map((item) => {
              const point = pointAt(hoverIndex, item.key);
              return (
                <circle
                  key={item.key}
                  cx={point.x}
                  cy={point.y}
                  r={4}
                  fill="#ffffff"
                  stroke={item.color}
                  strokeWidth={2}
                />
              );
            })}
          </g>
        ) : null}
      </svg>

      {hovered ? (
        <div
          className="pointer-events-none absolute top-2 z-10 min-w-[150px] rounded-lg border border-slate-200 bg-white/95 p-2.5 text-xs shadow-lg backdrop-blur"
          style={{
            left: Math.min(
              Math.max(pointAt(hoverIndex, series[0].key).x - 75, 4),
              Math.max(4, width - 160),
            ),
          }}
        >
          <p className="mb-1.5 font-semibold text-slate-900">{formatShortDate(hovered.date)}</p>
          {series.map((item) => (
            <p key={item.key} className="flex items-center justify-between gap-3 text-slate-600">
              <span className="flex items-center gap-1.5">
                <span
                  className="inline-block h-2 w-2 rounded-full"
                  style={{ backgroundColor: item.color }}
                />
                {item.label}
              </span>
              <span className="font-semibold text-slate-900">
                {(item.format || valueFormat)(hovered[item.key])}
              </span>
            </p>
          ))}
        </div>
      ) : null}

      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
        {series.map((item) => (
          <span key={item.key} className="flex items-center gap-1.5 text-xs text-slate-600">
            <span className="inline-block h-2 w-4 rounded-full" style={{ backgroundColor: item.color }} />
            {item.label}
          </span>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ donut --- */

function arcPath(cx, cy, outerRadius, innerRadius, startAngle, endAngle) {
  const largeArc = endAngle - startAngle > Math.PI ? 1 : 0;
  const x1 = cx + outerRadius * Math.cos(startAngle);
  const y1 = cy + outerRadius * Math.sin(startAngle);
  const x2 = cx + outerRadius * Math.cos(endAngle);
  const y2 = cy + outerRadius * Math.sin(endAngle);
  const x3 = cx + innerRadius * Math.cos(endAngle);
  const y3 = cy + innerRadius * Math.sin(endAngle);
  const x4 = cx + innerRadius * Math.cos(startAngle);
  const y4 = cy + innerRadius * Math.sin(startAngle);
  return [
    `M ${x1} ${y1}`,
    `A ${outerRadius} ${outerRadius} 0 ${largeArc} 1 ${x2} ${y2}`,
    `L ${x3} ${y3}`,
    `A ${innerRadius} ${innerRadius} 0 ${largeArc} 0 ${x4} ${y4}`,
    "Z",
  ].join(" ");
}

export function DonutChart({ data = [], size = 190, centerLabel = "", centerValue = "" }) {
  const [hoverKey, setHoverKey] = useState("");
  const total = data.reduce((sum, item) => sum + (Number(item.count) || 0), 0);

  if (total === 0) {
    return <ChartEmpty />;
  }

  const radius = size / 2;
  const outerRadius = radius - 4;
  const innerRadius = outerRadius * 0.62;
  let angle = -Math.PI / 2;

  const segments = data
    .filter((item) => (Number(item.count) || 0) > 0)
    .map((item) => {
      const value = Number(item.count) || 0;
      const sweep = (value / total) * Math.PI * 2;
      const segment = { ...item, value, startAngle: angle, endAngle: angle + sweep };
      angle += sweep;
      return segment;
    });

  const active = segments.find((item) => item.key === hoverKey);

  return (
    <div className="flex flex-wrap items-center gap-5">
      <div className="relative flex-none" style={{ width: size, height: size }}>
        <svg width={size} height={size} role="img" aria-label={centerLabel || "Breakdown"}>
          {segments.length === 1 ? (
            // A single 100% segment cannot be drawn as an arc - the start and end
            // points coincide and the path collapses. A stroked circle is the ring.
            <circle
              cx={radius}
              cy={radius}
              r={(outerRadius + innerRadius) / 2}
              fill="none"
              stroke={segments[0].color}
              strokeWidth={outerRadius - innerRadius}
            />
          ) : (
            segments.map((segment) => (
              <path
                key={segment.key}
                d={arcPath(
                  radius,
                  radius,
                  hoverKey === segment.key ? outerRadius : outerRadius - 2,
                  innerRadius,
                  segment.startAngle,
                  segment.endAngle,
                )}
                fill={segment.color}
                opacity={hoverKey && hoverKey !== segment.key ? 0.35 : 1}
                onMouseEnter={() => setHoverKey(segment.key)}
                onMouseLeave={() => setHoverKey("")}
                className="cursor-default transition-opacity"
              />
            ))
          )}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <p className="text-lg font-bold text-slate-900">
            {active ? formatNumber(active.value) : centerValue || formatNumber(total)}
          </p>
          <p className="max-w-[90px] text-[11px] leading-tight text-slate-500">
            {active ? active.label : centerLabel}
          </p>
        </div>
      </div>

      <ul className="min-w-[150px] flex-1 space-y-1.5">
        {segments.map((segment) => (
          <li
            key={segment.key}
            onMouseEnter={() => setHoverKey(segment.key)}
            onMouseLeave={() => setHoverKey("")}
            className={`flex items-center justify-between gap-3 rounded-md px-1.5 py-1 text-xs transition-colors ${
              hoverKey === segment.key ? "bg-slate-100" : ""
            }`}
          >
            <span className="flex min-w-0 items-center gap-2">
              <span
                className="inline-block h-2.5 w-2.5 flex-none rounded-sm"
                style={{ backgroundColor: segment.color }}
              />
              <span className="truncate text-slate-700">{segment.label}</span>
            </span>
            <span className="flex flex-none items-center gap-2">
              <span className="font-semibold text-slate-900">{formatNumber(segment.value)}</span>
              <span className="w-11 text-right text-slate-400">
                {formatPercent((segment.value / total) * 100)}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* --------------------------------------------------------------- bar list --- */

/**
 * A ranked list where each row shows total volume as the full bar and the
 * qualified share as a solid inner bar. Reading both on one row is the point:
 * a campaign with many leads and a short inner bar is exactly what the report
 * exists to make obvious.
 */
export function BarList({ rows = [], valueKey = "leads", overlayKey = "qualified", limit = 8, formatValue }) {
  const visible = rows.slice(0, limit);
  const maxValue = visible.reduce((max, row) => Math.max(max, Number(row[valueKey]) || 0), 0);

  if (visible.length === 0) {
    return <ChartEmpty />;
  }

  const format = formatValue || formatNumber;

  return (
    <ul className="space-y-2.5">
      {visible.map((row, index) => {
        const value = Number(row[valueKey]) || 0;
        const overlay = Number(row[overlayKey]) || 0;
        const barWidth = maxValue ? Math.max(2, (value / maxValue) * 100) : 2;
        const overlayWidth = value ? (overlay / value) * 100 : 0;
        const color = row.color || colorForKey(row.key || row.label, index);

        return (
          <li key={row.key || row.label || index}>
            <div className="mb-1 flex items-baseline justify-between gap-3 text-xs">
              <span className="truncate font-medium text-slate-700" title={row.label}>
                {row.label}
              </span>
              <span className="flex flex-none items-baseline gap-2">
                <span className="font-semibold text-slate-900">{format(value)}</span>
                {overlayKey ? (
                  <span className="text-emerald-600">{formatNumber(overlay)} won</span>
                ) : null}
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div className="h-full rounded-full" style={{ width: `${barWidth}%`, backgroundColor: `${color}33` }}>
                <div
                  className="h-full rounded-full"
                  style={{ width: `${overlayWidth}%`, backgroundColor: color }}
                />
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/* ------------------------------------------------------- composition strip --- */

/**
 * The status mix of one row, as a single strip. Used inside tables where a
 * separate chart per row would not fit but the mix is the whole story.
 */
export function CompositionBar({ parts = [], total = 0, height = 8 }) {
  const sum = total || parts.reduce((accumulator, part) => accumulator + (Number(part.count) || 0), 0);
  if (!sum) {
    return <div className="h-2 w-full rounded-full bg-slate-100" style={{ height }} />;
  }

  return (
    <div className="flex w-full overflow-hidden rounded-full bg-slate-100" style={{ height }}>
      {parts
        .filter((part) => (Number(part.count) || 0) > 0)
        .map((part) => (
          <span
            key={part.key}
            title={`${part.label}: ${formatNumber(part.count)}`}
            style={{
              width: `${((Number(part.count) || 0) / sum) * 100}%`,
              backgroundColor: part.color,
            }}
          />
        ))}
    </div>
  );
}

/* ---------------------------------------------------------------- kpi card --- */

export function StatCard({ label, value, hint = "", accent = "slate", trend = null }) {
  const accents = {
    slate: "text-slate-900",
    emerald: "text-emerald-600",
    rose: "text-rose-600",
    indigo: "text-indigo-600",
    amber: "text-amber-600",
    violet: "text-violet-600",
  };

  return (
    <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-slate-300 hover:shadow">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className={`mt-1.5 text-2xl font-bold ${accents[accent] || accents.slate}`}>{value}</p>
      {hint ? <p className="mt-1 text-xs text-slate-500">{hint}</p> : null}
      {trend ? <div className="mt-2">{trend}</div> : null}
    </article>
  );
}

/* ------------------------------------------------------------ mini sparkline */

export function Sparkline({ data = [], valueKey = "leads", color = "#6366f1", width = 96, height = 24 }) {
  if (data.length < 2) {
    return null;
  }
  const values = data.map((row) => Number(row[valueKey]) || 0);
  const max = Math.max(...values, 1);
  const path = values
    .map((value, index) => {
      const x = (index / (values.length - 1)) * width;
      const y = height - (value / max) * (height - 2) - 1;
      return `${index === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <svg width={width} height={height} aria-hidden="true">
      <path d={path} fill="none" stroke={color} strokeWidth={1.5} strokeLinejoin="round" />
    </svg>
  );
}
