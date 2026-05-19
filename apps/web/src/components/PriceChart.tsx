"use client";
import { useEffect, useRef } from "react";
import { createChart, ColorType, type IChartApi, type ISeriesApi, type Time } from "lightweight-charts";

type Candle = { time: number; open: string; high: string; low: string; close: string; volume: string };

export function PriceChart({
  candles,
  height = 320,
  series = "price",
}: {
  candles: Candle[];
  height?: number;
  series?: "price" | "mcap";
}) {
  const ref = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);

  useEffect(() => {
    if (!ref.current) return;
    // Price candles are ~$0.000000040, MC candles are ~$40,000. Lightweight Charts
    // needs the priceFormat hint or it'll either truncate the price OR render
    // dollar values with 8 decimal places.
    const priceFormat =
      series === "mcap"
        ? { type: "price" as const, precision: 2, minMove: 0.01 }
        : { type: "price" as const, precision: 10, minMove: 0.0000000001 };
    const chart = createChart(ref.current, {
      width: ref.current.clientWidth,
      height,
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: "rgba(255,255,255,0.7)",
        fontFamily: "var(--font-inter), system-ui, sans-serif",
      },
      grid: {
        vertLines: { color: "rgba(255,255,255,0.04)" },
        horzLines: { color: "rgba(255,255,255,0.04)" },
      },
      timeScale: {
        borderColor: "rgba(255,255,255,0.08)",
        timeVisible: true,
        secondsVisible: false,
      },
      rightPriceScale: { borderColor: "rgba(255,255,255,0.08)" },
      crosshair: { mode: 1 },
    });
    const s = chart.addCandlestickSeries({
      upColor: "#10b981",
      downColor: "#ef4444",
      wickUpColor: "#10b981",
      wickDownColor: "#ef4444",
      borderVisible: false,
      priceFormat,
    });
    chartRef.current = chart;
    seriesRef.current = s;

    const onResize = () => {
      if (ref.current && chartRef.current) {
        chartRef.current.applyOptions({ width: ref.current.clientWidth });
      }
    };
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      chart.remove();
      chartRef.current = null;
      seriesRef.current = null;
    };
  }, [height, series]);

  useEffect(() => {
    if (!seriesRef.current) return;
    const data = candles.map((c) => ({
      time: c.time as Time,
      open: Number(c.open) / 1e6,
      high: Number(c.high) / 1e6,
      low: Number(c.low) / 1e6,
      close: Number(c.close) / 1e6,
    }));
    seriesRef.current.setData(data);
    if (data.length > 0) chartRef.current?.timeScale().fitContent();
  }, [candles]);

  if (candles.length === 0) {
    return (
      <div
        style={{ height }}
        className="flex flex-col items-center justify-center text-muted text-sm bg-ink-100/40 rounded-xl border border-dashed border-line2"
      >
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" className="mb-2 opacity-40">
          <path d="M3 3v18h18M7 14l4-4 3 3 5-5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        No trades yet — chart will populate after the first buy.
      </div>
    );
  }
  return <div ref={ref} style={{ height }} className="w-full" />;
}
