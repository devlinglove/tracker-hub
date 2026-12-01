import { useEffect, useMemo, useRef, useState } from 'react';
import { Box, Typography, useTheme } from '@mui/material';

const fmt = new Intl.NumberFormat();

/** 0 → max rounded up to a 1/2/5 step, with ~4 gridlines. */
function niceTicks(max) {
  if (max <= 0) return [0, 1];
  const raw = max / 4;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw);
  const top = Math.ceil(max / step) * step;
  const ticks = [];
  for (let v = 0; v <= top + step / 2; v += step) ticks.push(v);
  return ticks;
}

function useWidth() {
  const ref = useRef(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!ref.current) return undefined;
    const ro = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, width];
}

/**
 * Vertical bar chart over time buckets, stacked when given several series.
 * Each column is one hit target (hover or keyboard focus) showing every series.
 *
 * data:   [{ t: ISO string, [series.key]: number }]
 * series: [{ key, label, color }] — bottom of the stack first
 */
export default function BarChart({ data, series, height = 220, formatTick, formatTitle, ariaLabel }) {
  const theme = useTheme();
  const [ref, width] = useWidth();
  const [active, setActive] = useState(null);

  const pad = { top: 8, right: 8, bottom: 26, left: 44 };
  const innerW = Math.max(width - pad.left - pad.right, 0);
  const innerH = height - pad.top - pad.bottom;

  const totals = useMemo(() => data.map((d) => series.reduce((s, x) => s + (d[x.key] || 0), 0)), [data, series]);
  const ticks = niceTicks(Math.max(0, ...totals));
  const yMax = ticks[ticks.length - 1] || 1;
  const y = (v) => innerH - (v / yMax) * innerH;

  const colW = data.length ? innerW / data.length : 0;
  const gap = Math.min(4, colW * 0.25);
  const barW = Math.max(colW - gap, 1);
  const r = Math.min(4, barW / 2);
  const labelEvery = Math.max(1, Math.ceil(data.length / Math.max(1, Math.floor(innerW / 64))));

  const grid = theme.palette.divider;
  const ink = theme.palette.text.secondary;
  const surface = theme.palette.background.paper;
  const activeRow = active != null ? data[active] : null;

  return (
    <Box ref={ref} sx={{ position: 'relative', width: '100%' }} onPointerLeave={() => setActive(null)}>
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label={ariaLabel} style={{ display: 'block', overflow: 'visible' }}>
          <g transform={`translate(${pad.left},${pad.top})`}>
            {ticks.map((t) => (
              <g key={t}>
                <line x1={0} x2={innerW} y1={y(t)} y2={y(t)} stroke={grid} strokeWidth={1} />
                <text x={-8} y={y(t)} dy="0.32em" textAnchor="end" fontSize={11} fill={ink}>
                  {fmt.format(t)}
                </text>
              </g>
            ))}

            {data.map((d, i) => {
              const x = i * colW + gap / 2;
              let base = 0;
              const visible = series.filter((s) => (d[s.key] || 0) > 0);
              return (
                <g key={d.t}>
                  {visible.map((s, j) => {
                    const v = d[s.key];
                    const top = y(base + v);
                    const h = y(base) - top;
                    base += v;
                    const isTop = j === visible.length - 1;
                    // 2px surface gap between stacked segments.
                    const hh = Math.max(h - (j > 0 ? 2 : 0), 1);
                    return (
                      <path
                        key={s.key}
                        d={isTop ? roundedTop(x, top, barW, hh, Math.min(r, hh)) : `M${x},${top}h${barW}v${hh}h${-barW}z`}
                        fill={s.color}
                        opacity={active == null || active === i ? 1 : 0.55}
                      />
                    );
                  })}
                  {/* Hit target: the whole column. */}
                  <rect
                    x={i * colW}
                    y={0}
                    width={colW}
                    height={innerH}
                    fill="transparent"
                    tabIndex={0}
                    aria-label={`${formatTitle(d.t)}: ${series.map((s) => `${s.label} ${fmt.format(d[s.key] || 0)}`).join(', ')}`}
                    onPointerEnter={() => setActive(i)}
                    onFocus={() => setActive(i)}
                    onBlur={() => setActive(null)}
                    style={{ outline: 'none', cursor: 'default' }}
                  />
                  {i % labelEvery === 0 && (
                    <text x={i * colW + colW / 2} y={innerH + 17} textAnchor="middle" fontSize={11} fill={ink}>
                      {formatTick(d.t)}
                    </text>
                  )}
                </g>
              );
            })}
            <line x1={0} x2={innerW} y1={innerH} y2={innerH} stroke={ink} strokeOpacity={0.5} />
            {active != null && (
              <rect x={active * colW} y={0} width={colW} height={innerH} fill="none" stroke={ink} strokeOpacity={0.35} strokeDasharray="3 3" pointerEvents="none" />
            )}
          </g>
        </svg>
      )}

      {activeRow && (
        <Box
          role="status"
          sx={{
            position: 'absolute',
            top: 0,
            left: Math.min(Math.max(pad.left + active * colW + colW / 2 - 80, 0), Math.max(width - 170, 0)),
            transform: 'translateY(-100%)',
            pointerEvents: 'none',
            bgcolor: surface,
            border: 1,
            borderColor: 'divider',
            borderRadius: 1,
            boxShadow: 3,
            px: 1.25,
            py: 0.75,
            minWidth: 160,
            zIndex: 2,
          }}
        >
          <Typography variant="caption" color="text.secondary">
            {formatTitle(activeRow.t)}
          </Typography>
          {[...series].reverse().map((s) => (
            <Box key={s.key} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Box sx={{ width: 12, height: 2, bgcolor: s.color, borderRadius: 1 }} />
              <Typography variant="body2" sx={{ fontWeight: 700, minWidth: 36 }}>
                {fmt.format(activeRow[s.key] || 0)}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {s.label}
              </Typography>
            </Box>
          ))}
        </Box>
      )}
    </Box>
  );
}

/** Rect with its top two corners rounded (data end), flat at the baseline. */
function roundedTop(x, y, w, h, r) {
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

/** Legend for a multi-series chart: swatch mirrors the mark (a rect for bars). */
export function ChartLegend({ series, values }) {
  return (
    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, mb: 1 }}>
      {series.map((s) => (
        <Box key={s.key} sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
          {s.icon ? <s.icon sx={{ fontSize: 16, color: s.color }} /> : <Box sx={{ width: 10, height: 10, borderRadius: 0.5, bgcolor: s.color }} />}
          <Typography variant="body2">{s.label}</Typography>
          {values && (
            <Typography variant="body2" sx={{ fontWeight: 700 }}>
              {fmt.format(values[s.key] || 0)}
            </Typography>
          )}
        </Box>
      ))}
    </Box>
  );
}
