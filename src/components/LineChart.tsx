import React, { useState } from 'react';
import { cn } from '../lib/utils';
import { Card } from './ui/card';

interface LineChartProps {
  title: string;
  badgeText: string;
  metricValue: string;
  changePercent: number | null;
  changeLabel: string;
  data: number[];
  labels: string[];
  strokeColor: string;
  fillGradientId: string;
}

/** A small line chart with a total and the change since the period before. */
export const LineChart: React.FC<LineChartProps> = ({
  title,
  badgeText,
  metricValue,
  changePercent,
  changeLabel,
  data,
  labels,
  strokeColor,
  fillGradientId,
}) => {
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);

  const width = 360;
  const height = 140;
  const paddingX = 24;
  const paddingTop = 20;
  const paddingBottom = 28;

  const minVal = Math.min(...data) * 0.9;
  const maxVal = Math.max(...data) * 1.1;
  const range = maxVal - minVal || 1;

  const points = data.map((val, index) => {
    const x = paddingX + (index / (data.length - 1)) * (width - paddingX * 2);
    const y =
      height -
      paddingBottom -
      ((val - minVal) / range) * (height - paddingTop - paddingBottom);
    return { x, y, val };
  });

  // Generate SVG path string with smooth curves
  const pathD = points.reduce((acc, point, i) => {
    if (i === 0) return `M ${point.x},${point.y}`;
    const prev = points[i - 1];
    const cp1x = prev.x + (point.x - prev.x) / 2;
    const cp1y = prev.y;
    const cp2x = prev.x + (point.x - prev.x) / 2;
    const cp2y = point.y;
    return `${acc} C ${cp1x},${cp1y} ${cp2x},${cp2y} ${point.x},${point.y}`;
  }, '');

  const areaD = `${pathD} L ${points[points.length - 1].x},${height - paddingBottom} L ${points[0].x},${height - paddingBottom} Z`;

  return (
    <Card className="p-5 hover:border-primary/30 transition-all flex flex-col justify-between gap-0 overflow-visible">
      <div className="flex items-start justify-between mb-2">
        <div>
          <span className="text-2xs font-bold text-muted-foreground uppercase tracking-wider block">
            {badgeText}
          </span>
          <h4 className="text-sm font-bold text-foreground font-display mt-0.5">{title}</h4>
        </div>
        <div className="text-right">
          <div className="text-base font-bold text-foreground">{metricValue}</div>
          {changePercent !== null && (
            <span className={cn('text-2xs font-bold', changePercent < 0 ? 'text-destructive' : 'text-success')}>
              {changePercent < 0 ? '↓' : '↑'} {Math.abs(changePercent)}% {changeLabel}
            </span>
          )}
        </div>
      </div>

      {/* SVG Canvas */}
      <div className="relative w-full h-[140px] pt-1">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-full overflow-visible">
          <defs>
            <linearGradient id={fillGradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={strokeColor} stopOpacity="0.28" />
              <stop offset="100%" stopColor={strokeColor} stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {/* Grid lines */}
          <line
            x1={paddingX}
            y1={paddingTop}
            x2={width - paddingX}
            y2={paddingTop}
            stroke="var(--border)"
            strokeDasharray="3 3"
          />
          <line
            x1={paddingX}
            y1={height - paddingBottom}
            x2={width - paddingX}
            y2={height - paddingBottom}
            stroke="var(--border)"
          />

          {/* Area under curve */}
          <path d={areaD} fill={`url(#${fillGradientId})`} />

          {/* Stroke path */}
          <path
            d={pathD}
            fill="none"
            stroke={strokeColor}
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Points & Interactive Tooltip */}
          {points.map((pt, i) => (
            <g key={i} className="cursor-pointer">
              <circle
                cx={pt.x}
                cy={pt.y}
                r={hoverIndex === i ? 5 : 3}
                fill={hoverIndex === i ? 'var(--card)' : strokeColor}
                stroke={strokeColor}
                strokeWidth={hoverIndex === i ? 2.5 : 1.5}
                onMouseEnter={() => setHoverIndex(i)}
                onMouseLeave={() => setHoverIndex(null)}
              />
              {/* X-axis labels */}
              <text
                x={pt.x}
                y={height - 8}
                textAnchor="middle"
                fontSize="9"
                fontWeight={hoverIndex === i ? 'bold' : '500'}
                fill={hoverIndex === i ? strokeColor : 'var(--muted-foreground)'}
              >
                {labels[i]}
              </text>
            </g>
          ))}
        </svg>

        {/* Hover Tooltip Value */}
        {hoverIndex !== null && (
          <div
            className="absolute -top-1 bg-foreground text-background text-2xs font-bold px-2 py-0.5 rounded shadow-md pointer-events-none transform -translate-x-1/2"
            style={{
              left: `${(points[hoverIndex].x / width) * 100}%`,
            }}
          >
            {points[hoverIndex].val.toLocaleString()}
          </div>
        )}
      </div>
    </Card>
  );
};
