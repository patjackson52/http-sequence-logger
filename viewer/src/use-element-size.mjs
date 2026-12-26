import { useEffect, useState } from 'react';

// Embedded panels can resize independently of the browser viewport.
export function useElementSize(ref, { parent = false } = {}) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const element = parent ? ref.current?.parentElement : ref.current;
    if (!element) return;
    const measure = () => {
      const width = element.clientWidth,
        height = element.clientHeight;
      // Hidden tabs retain their last layout for consistent SVG exports.
      if (!width) return;
      setSize((old) => (old.width === width && old.height === height ? old : { width, height }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref, parent]);
  return size;
}
