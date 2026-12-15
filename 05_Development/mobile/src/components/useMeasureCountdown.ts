import { useEffect, useState } from 'react';

export const MEASURE_DURATION_SEC = 30;

/**
 * Seconds left of a measurement: starts at MEASURE_DURATION_SEC when a finger is put on the sensor,
 * counts down to 0 and resets when the finger is lifted. Shared by the elderly and family vitals cards.
 */
export function useMeasureCountdown(fingerDetected: boolean): number {
  const [countdownStartMs, setCountdownStartMs] = useState<number | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(MEASURE_DURATION_SEC);

  useEffect(() => {
    const update = setTimeout(() => {
      if (fingerDetected) {
        if (countdownStartMs === null) {
          setCountdownStartMs(Date.now());
          setSecondsLeft(MEASURE_DURATION_SEC);
        }
      } else {
        setCountdownStartMs(null);
        setSecondsLeft(MEASURE_DURATION_SEC);
      }
    }, 0);
    return () => clearTimeout(update);
  }, [fingerDetected, countdownStartMs]);

  useEffect(() => {
    if (!fingerDetected || countdownStartMs === null) return;
    const tick = () => {
      const elapsedSec = Math.floor((Date.now() - countdownStartMs) / 1000);
      setSecondsLeft(Math.max(0, MEASURE_DURATION_SEC - elapsedSec));
    };
    tick();
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [fingerDetected, countdownStartMs]);

  return secondsLeft;
}
