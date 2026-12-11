import { useEffect, useMemo, useRef, useState } from 'react';
import type { Dashboard, MinuteSample } from '../api/common/watch';

export const ONE_MINUTE_MS = 60_000;
export const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;
export const MAX_24H_POINTS = 2880;

export function getHrStats(values: number[]) {
  if (values.length === 0) {
    return { min: null, max: null, avg: null };
  }
  let min = values[0];
  let max = values[0];
  let sum = 0;
  for (const v of values) {
    if (v < min) min = v;
    if (v > max) max = v;
    sum += v;
  }
  return {
    min,
    max,
    avg: Math.round(sum / values.length),
  };
}

export function useRecentHeartRate(d?: Dashboard | null) {
  const [persistedSamples, setPersistedSamples] = useState<MinuteSample[]>([]);
  const lastAnchorRef = useRef<number>(0);

  useEffect(() => {
    const incoming: MinuteSample[] = [];

    if (Array.isArray(d?.lastMinuteHr?.samples)) {
      for (const s of d.lastMinuteHr.samples) {
        if (s && typeof s.t === 'number' && typeof s.bpm === 'number' && s.bpm > 0) {
          incoming.push({ t: s.t, bpm: s.bpm, spo2: s.spo2 ?? 0 });
        }
      }
    }

    if (d?.online && d?.fingerOn && d?.heartRate && d.heartRate.value > 0) {
      const ts = typeof d.updatedAt === 'number' ? d.updatedAt : Date.now();
      incoming.push({
        t: ts,
        bpm: d.heartRate.value,
        spo2: d.spo2 && d.spo2.value > 0 ? d.spo2.value : 0,
      });
    }

    if (incoming.length === 0) return;

    setPersistedSamples(prev => {
      const map = new Map<number, MinuteSample>();
      for (const item of prev) map.set(item.t, item);
      for (const item of incoming) map.set(item.t, item);

      const sorted = Array.from(map.values()).sort((a, b) => a.t - b.t);
      const newestT = sorted[sorted.length - 1].t;
      lastAnchorRef.current = Math.max(lastAnchorRef.current, newestT);

      const cutoff24h = lastAnchorRef.current - TWENTY_FOUR_HOURS_MS;
      return sorted.filter(s => s.t >= cutoff24h).slice(-MAX_24H_POINTS);
    });
  }, [d]);

  const samples1m = useMemo(() => {
    if (persistedSamples.length === 0) return [];
    const anchor = lastAnchorRef.current || persistedSamples[persistedSamples.length - 1].t;
    return persistedSamples.filter(s => s.t >= anchor - ONE_MINUTE_MS && s.bpm > 0);
  }, [persistedSamples]);

  const stats1m = useMemo(
    () => getHrStats(samples1m.map(s => s.bpm)),
    [samples1m],
  );

  return {
    persistedSamples,
    samples1m,
    stats1m,
    lastAnchorRef,
  };
}