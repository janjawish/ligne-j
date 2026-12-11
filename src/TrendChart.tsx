import { useLayoutEffect, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";
import { difference, formatGap, formatMonth, formatRate, formatTick } from "./dashboard-data";
import type { MonthlyRates } from "./dashboard-data";

type Props = {
  rows: MonthlyRates[];
  worst: (MonthlyRates & { line: number })[];
  referenceLabel: string;
  threshold: number | null;
  selectedMonth: string | null;
  onSelectMonth: (month: string | null) => void;
};

const margin = { top: 10, right: 29, bottom: 28, left: 47 };
const tooltipHeight = 96;

function getScale(rows: MonthlyRates[], threshold: number | null) {
  const rates = rows.flatMap(({ line, reference }) => [line, reference]).filter((rate) => rate !== null);
  if (threshold !== null) rates.push(threshold);
  const low = rates.length ? Math.min(...rates) : 80;
  const high = rates.length ? Math.max(...rates) : 100;
  const padding = Math.max(1, (high - low) * 0.08);
  const interval = (high - low + padding * 2) / 4;
  const step = [1, 2, 2.5, 5, 10, 20, 25, 50].find((candidate) => candidate >= interval) ?? 50;
  const min = Math.max(0, Math.floor((low - padding) / step) * step);
  const max = Math.min(100, Math.ceil((high + padding) / step) * step);
  const ticks = Array.from({ length: Math.floor((max - min) / step) + 1 }, (_, i) => min + i * step);
  return { min, max, ticks };
}

function getMonthTicks(length: number, plotWidth: number) {
  const last = length - 1;
  const step = Math.ceil(last / Math.max(1, Math.floor(plotWidth / 80)));
  const ticks = [0];
  for (let index = step; index < last; index += step) {
    if ((last - index) * plotWidth / last >= 62) ticks.push(index);
  }
  return [...ticks, last];
}

function seriesPath(
  rows: MonthlyRates[],
  series: "line" | "reference",
  x: (index: number) => number,
  y: (rate: number) => number,
) {
  return rows.map((row, i) => {
    const value = row[series];
    if (value === null) return "";
    const command = rows[i - 1]?.[series] != null ? "L" : "M";
    return `${command}${x(i)} ${y(value)}`;
  }).join(" ");
}

function placeWorstLabels(
  worst: Props["worst"],
  rows: MonthlyRates[],
  x: (index: number) => number,
  y: (rate: number) => number,
  width: number,
  bottom: number,
) {
  const placed: { month: string; rate: number; cx: number; cy: number; labelX: number; labelY: number }[] = [];
  for (const { month, line } of worst) {
    const cx = x(rows.findIndex((row) => row.month === month));
    const cy = y(line);
    const labelX = Math.min(width - 26, Math.max(margin.left + 18, cx));
    const labelY = [17, -10, 31, -24].map((offset) => cy + offset).find((candidate) =>
      candidate <= bottom - 2 && candidate >= margin.top + 10 &&
      placed.every((label) => Math.abs(label.labelX - labelX) >= 50 || Math.abs(label.labelY - candidate) >= 14),
    ) ?? Math.min(bottom - 2, cy + 17);
    placed.push({ month, rate: line, cx, cy, labelX, labelY });
  }
  return placed;
}

export function TrendChart({ rows, worst, referenceLabel, threshold, selectedMonth, onSelectMonth }: Props) {
  const plot = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [index, setIndex] = useState(rows.length - 1);
  const [showCursor, setShowCursor] = useState(false);

  useLayoutEffect(() => {
    const element = plot.current!;
    const measure = () => setSize({ width: element.clientWidth, height: element.clientHeight });
    const observer = new ResizeObserver(measure);
    measure();
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const { width, height } = size;
  const plotWidth = width - margin.left - margin.right;
  const plotHeight = height - margin.top - margin.bottom;
  const bottom = height - margin.bottom;
  const right = width - margin.right;
  const scale = getScale(rows, threshold);
  const x = (i: number) => margin.left + (i / (rows.length - 1)) * plotWidth;
  const y = (rate: number) => bottom - ((rate - scale.min) / (scale.max - scale.min)) * plotHeight;
  const active = rows[index];
  const selectedIndex = rows.findIndex((row) => row.month === selectedMonth);
  const cursorX = x(index);
  const tooltipWidth = Math.min(206, Math.max(145, Math.floor(width / 2) - 10));
  const tooltipTarget = cursorX > width / 2 ? cursorX - tooltipWidth - 8 : cursorX + 8;
  const tooltipLeft = Math.min(width - tooltipWidth - 4, Math.max(4, tooltipTarget));
  const activePoints = [active.line, active.reference].filter((rate) => rate !== null).map(y);
  const tooltipOverlapsCursor = tooltipLeft < cursorX + 6 && tooltipLeft + tooltipWidth > cursorX - 6;
  const tooltipTop = tooltipOverlapsCursor && activePoints.some((point) => point <= tooltipHeight + 10)
    ? Math.min(height - tooltipHeight - 4, Math.max(...activePoints) + 8)
    : 4;

  function select(index: number) {
    setIndex(Math.max(0, Math.min(rows.length - 1, index)));
    setShowCursor(true);
  }

  function selectFromPointer(event: PointerEvent<HTMLDivElement>) {
    select(getPointerIndex(event.clientX, event.currentTarget));
  }

  function getPointerIndex(clientX: number, element: HTMLDivElement) {
    const bounds = element.getBoundingClientRect();
    const position = (clientX - bounds.left) / bounds.width;
    return Math.max(0, Math.min(rows.length - 1, Math.round(position * (rows.length - 1))));
  }

  function handleKey(event: KeyboardEvent<HTMLDivElement>) {
    switch (event.key) {
      case "ArrowRight":
      case "ArrowUp":
        select(index + 1);
        break;
      case "ArrowLeft":
      case "ArrowDown":
        select(index - 1);
        break;
      case "Home":
        select(0);
        break;
      case "End":
        select(rows.length - 1);
        break;
      case "Enter":
      case " ":
        onSelectMonth(active.month);
        setShowCursor(false);
        break;
      case "Escape":
        setShowCursor(false);
        onSelectMonth(null);
        break;
      default:
        return;
    }
    event.preventDefault();
  }

  return (
    <div ref={plot} className="trend-plot">
      {plotWidth > 0 && plotHeight > 0 && (
        <>
          <svg className="trend-svg" viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
            {scale.ticks.map((rate) => (
              <g key={rate}>
                <line className="gridline" x1={margin.left} x2={right} y1={y(rate)} y2={y(rate)} />
                <text className="axis-label" x={margin.left - 10} y={y(rate)} textAnchor="end" dominantBaseline="central">
                  {formatTick(rate)}
                </text>
              </g>
            ))}
            {getMonthTicks(rows.length, plotWidth).map((i) => (
              <g key={rows[i].month}>
                <line className="gridline gridline-month" x1={x(i)} x2={x(i)} y1={margin.top} y2={bottom} />
                <text className="axis-label" x={x(i)} y={bottom + 18} textAnchor="middle">
                  {formatMonth(rows[i].month, true)}
                </text>
              </g>
            ))}
            {threshold !== null && (
              <line className="threshold-line" x1={margin.left} x2={right} y1={y(threshold)} y2={y(threshold)} />
            )}
            {selectedIndex !== -1 && (
              <line className="selection-line" x1={x(selectedIndex)} x2={x(selectedIndex)} y1={margin.top} y2={bottom} />
            )}
            <path className="series series-mean" d={seriesPath(rows, "reference", x, y)} />
            <path className="series series-line" d={seriesPath(rows, "line", x, y)} />
            {rows.map((row, i) => row.line === null ? null : (
              <circle key={row.month} className="series-dot" cx={x(i)} cy={y(row.line)} r="2" />
            ))}
            {threshold !== null && rows.map((row, i) => row.line !== null && row.line < threshold ? (
              <rect key={row.month} className="threshold-marker" x={x(i) - 6} y={y(row.line) - 6} width="12" height="12" />
            ) : null)}
            {rows.map((row, i) => row.reference !== null && rows[i - 1]?.reference == null && rows[i + 1]?.reference == null ? (
              <circle key={row.month} className="series-mean-dot" cx={x(i)} cy={y(row.reference)} r="2" />
            ) : null)}
            {showCursor && (
              <g>
                <line className="crosshair" x1={cursorX} x2={cursorX} y1={margin.top} y2={bottom} />
                {active.line !== null && (
                  <>
                    <line className="crosshair" x1={margin.left} x2={right} y1={y(active.line)} y2={y(active.line)} />
                    <circle className="series-dot cursor-dot" cx={cursorX} cy={y(active.line)} r="4" />
                  </>
                )}
                {active.reference !== null && (
                  <circle className="series-mean-dot cursor-dot" cx={cursorX} cy={y(active.reference)} r="4" />
                )}
              </g>
            )}
            {placeWorstLabels(worst, rows, x, y, width, bottom).map(({ month, rate, cx, cy, labelX, labelY }) => (
              <g key={month} className="worst-marker">
                <circle cx={cx} cy={cy} r="4.25" />
                <text x={labelX} y={labelY} textAnchor="middle">{formatRate(rate)}</text>
              </g>
            ))}
          </svg>
          <div
            className="trend-slider"
            style={{ inset: `${margin.top}px ${margin.right}px ${margin.bottom}px ${margin.left}px` }}
            role="slider"
            tabIndex={0}
            aria-label="Mois du graphique"
            aria-describedby="chart-instructions"
            aria-valuemin={1}
            aria-valuemax={rows.length}
            aria-valuenow={index + 1}
            aria-valuetext={`${formatMonth(active.month)}, ligne J ${formatRate(active.line)}, ${referenceLabel.toLowerCase()} ${formatRate(active.reference)}${selectedMonth === active.month ? ", mois sélectionné" : ""}`}
            onFocus={() => setShowCursor(true)}
            onBlur={() => setShowCursor(false)}
            onKeyDown={handleKey}
            onPointerMove={(event) => {
              if (event.pointerType !== "touch") selectFromPointer(event);
            }}
            onPointerDown={selectFromPointer}
            onClick={(event) => {
              const next = getPointerIndex(event.clientX, event.currentTarget);
              setIndex(next);
              onSelectMonth(rows[next].month);
              setShowCursor(false);
            }}
            onPointerLeave={(event) => {
              if (event.pointerType !== "touch" && !event.currentTarget.matches(":focus-visible")) setShowCursor(false);
            }}
            onPointerCancel={() => setShowCursor(false)}
          />
          {showCursor && (
            <div
              className="chart-tooltip"
              style={{ left: tooltipLeft, top: tooltipTop, width: tooltipWidth }}
              aria-hidden="true"
            >
              <time dateTime={active.month}>{formatMonth(active.month)}</time>
              <dl>
                <div><dt>Ligne J</dt><dd className="text-line">{formatRate(active.line)}</dd></div>
                <div><dt>{referenceLabel === "Moyenne des autres lignes" ? "Autres lignes" : referenceLabel}</dt><dd>{formatRate(active.reference)}</dd></div>
                <div><dt>Écart</dt><dd>{formatGap(difference(active.line, active.reference))}</dd></div>
              </dl>
            </div>
          )}
        </>
      )}
    </div>
  );
}
