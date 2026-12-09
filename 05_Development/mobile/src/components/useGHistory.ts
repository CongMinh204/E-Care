import { useEffect, useRef, useState } from 'react';

export function useGHistory(g: number | undefined, size = 20) {
  const buf = useRef<number[]>([]);
  const [hist, setHist] = useState<number[]>([]);
  useEffect(() => {
    if (g === undefined) return;
    buf.current = [...buf.current, g].slice(-size);
    setHist(buf.current);
  }, [g, size]);
  return hist;
}