import React from 'react';
import { formatINR } from '../utils/storage';

export interface BarSeriesItem {
  label: string;
  primary: number;
  secondary?: number;
  tertiary?: number;
}

interface GroupedBarChartProps {
  data: BarSeriesItem[];
  primaryLabel: string;
  secondaryLabel?: string;
  tertiaryLabel?: string;
  height?: number;
  formatValue?: (val: number) => string;
}

export const GroupedBarChart: React.FC<GroupedBarChartProps> = ({
  data,
  primaryLabel,
  secondaryLabel,
  tertiaryLabel,
  height = 200,
  formatValue = formatINR,
}) => {
  const maxVal = Math.max(
    100,
    ...data.flatMap((d) => [d.primary, d.secondary || 0, d.tertiary || 0])
  );

  return (
    <div className="w-full">
      <div className="flex flex-wrap items-center gap-4 mb-4 text-xs text-slate-600">
        <span className="inline-flex items-center gap-1.5 font-medium">
          <span className="w-2.5 h-2.5 rounded-sm bg-blue-600 inline-block" />
          {primaryLabel}
        </span>
        {secondaryLabel && (
          <span className="inline-flex items-center gap-1.5 font-medium">
            <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500 inline-block" />
            {secondaryLabel}
          </span>
        )}
        {tertiaryLabel && (
          <span className="inline-flex items-center gap-1.5 font-medium">
            <span className="w-2.5 h-2.5 rounded-sm bg-amber-500 inline-block" />
            {tertiaryLabel}
          </span>
        )}
      </div>

      <div
        className="w-full flex items-end justify-between gap-2 sm:gap-3 pt-6 pb-2 border-b border-slate-200 relative"
        style={{ height }}
      >
        {/* Subtle horizontal reference lines */}
        <div className="absolute inset-x-0 top-6 bottom-2 flex flex-col justify-between pointer-events-none">
          {[0, 1, 2].map((idx) => (
            <div key={idx} className="border-t border-dashed border-slate-100 w-full" />
          ))}
        </div>

        {data.map((item, i) => {
          const h1 = Math.max(4, Math.round((item.primary / maxVal) * (height - 44)));
          const h2 = item.secondary !== undefined ? Math.max(4, Math.round((item.secondary / maxVal) * (height - 44))) : 0;
          const h3 = item.tertiary !== undefined ? Math.max(4, Math.round((item.tertiary / maxVal) * (height - 44))) : 0;

          return (
            <div key={i} className="flex-1 flex flex-col items-center gap-1.5 z-10 group relative min-w-0">
              {/* Hover tooltip */}
              <div className="opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity absolute -top-10 left-1/2 -translate-x-1/2 bg-slate-900 text-white text-[11px] px-2 py-1 rounded shadow-md whitespace-nowrap z-20 font-mono-num">
                {item.label}: {formatValue(item.primary)}
                {item.secondary !== undefined ? ` / ${formatValue(item.secondary)}` : ''}
              </div>

              <div className="w-full flex items-end justify-center gap-1 h-full">
                <div
                  className="w-2.5 sm:w-3.5 bg-blue-600 rounded-t transition-all duration-300 group-hover:bg-blue-700"
                  style={{ height: `${h1}px` }}
                  title={`${primaryLabel}: ${formatValue(item.primary)}`}
                />
                {secondaryLabel && (
                  <div
                    className="w-2.5 sm:w-3.5 bg-emerald-500 rounded-t transition-all duration-300 group-hover:bg-emerald-600"
                    style={{ height: `${h2}px` }}
                    title={`${secondaryLabel}: ${formatValue(item.secondary || 0)}`}
                  />
                )}
                {tertiaryLabel && (
                  <div
                    className="w-2.5 sm:w-3.5 bg-amber-500 rounded-t transition-all duration-300 group-hover:bg-amber-600"
                    style={{ height: `${h3}px` }}
                    title={`${tertiaryLabel}: ${formatValue(item.tertiary || 0)}`}
                  />
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex items-center justify-between gap-2 sm:gap-3 pt-2">
        {data.map((item, i) => (
          <div key={i} className="flex-1 text-center text-[11px] font-medium text-slate-500 truncate">
            {item.label}
          </div>
        ))}
      </div>
    </div>
  );
};

interface DonutSegment {
  label: string;
  value: number;
  color: string;
}

export const DonutBreakdownChart: React.FC<{
  segments: DonutSegment[];
  centerLabel: string;
  centerValue: string;
}> = ({ segments, centerLabel, centerValue }) => {
  const total = segments.reduce((sum, s) => sum + Math.max(0, s.value), 0);
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  let accumulated = 0;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <div className="relative w-36 h-36 shrink-0 flex items-center justify-center">
        <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90">
          <circle
            cx="70"
            cy="70"
            r={radius}
            fill="none"
            stroke="#e2e8f0"
            strokeWidth="16"
          />
          {total > 0 &&
            segments.map((seg, idx) => {
              const frac = Math.max(0, seg.value) / total;
              const dashLen = frac * circumference;
              const offset = -accumulated * circumference;
              accumulated += frac;
              return (
                <circle
                  key={idx}
                  cx="70"
                  cy="70"
                  r={radius}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth="16"
                  strokeDasharray={`${dashLen} ${circumference}`}
                  strokeDashoffset={offset}
                  strokeLinecap="butt"
                />
              );
            })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
          <span className="text-[11px] text-slate-500 font-medium leading-tight">{centerLabel}</span>
          <span className="text-sm font-bold text-slate-900 font-mono-num mt-0.5">{centerValue}</span>
        </div>
      </div>

      <div className="flex-1 w-full space-y-2.5">
        {segments.map((seg, idx) => {
          const pct = total > 0 ? Math.round((seg.value / total) * 100) : 0;
          return (
            <div key={idx} className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: seg.color }} />
                <span className="text-slate-700 font-medium truncate">{seg.label}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0 font-mono-num">
                <span className="font-semibold text-slate-900">{formatINR(seg.value)}</span>
                <span className="text-slate-400 w-9 text-right">{pct}%</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
