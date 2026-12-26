import React, { useEffect, useRef, useState } from 'react';
import Inspector from './Inspector.jsx';

export function trapTab(e) {
  if (e.key !== 'Tab') return;
  const controls = [
    ...e.currentTarget.querySelectorAll(
      'button,input:not([type=file]),select,textarea,summary,a[href],[tabindex="0"]',
    ),
  ].filter((x) => !x.disabled && x.tabIndex !== -1 && x.getClientRects().length);
  const i = controls.indexOf(document.activeElement);
  if (e.shiftKey && i === 0) {
    e.preventDefault();
    controls.at(-1)?.focus();
  } else if (!e.shiftKey && i === controls.length - 1) {
    e.preventDefault();
    controls[0]?.focus();
  }
}

const MIN_WIDTH = 320;
const MAX_WIDTH = 680;
const MIN_STAGE = 430;

// Limit drag and keyboard resize by the room to the right of the navigator.
// Measure the actual panels rather than coupling JavaScript to sidebar CSS.
export function InspectorPane({ overlay, width, setWidth, item, ...props }) {
  const panel = useRef(null);
  const handle = useRef(null);
  const [maximum, setMaximum] = useState(MAX_WIDTH);
  useEffect(() => {
    if (overlay) panel.current?.querySelector('button')?.focus();
  }, [overlay, item.id]);
  useEffect(() => {
    if (overlay) return;
    const separator = handle.current;
    const stage = separator.previousElementSibling;
    const inspector = panel.current;
    const measure = () =>
      setMaximum(
        Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, stage.clientWidth + inspector.offsetWidth - MIN_STAGE)),
      );
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [overlay]);

  const current = Math.min(width, maximum);
  const resize = (next) => setWidth(Math.max(MIN_WIDTH, Math.min(maximum, next)));
  return (
    <>
      <div
        ref={handle}
        className="resize-handle"
        role="separator"
        aria-label="Resize inspector"
        aria-orientation="vertical"
        aria-valuemin={MIN_WIDTH}
        aria-valuemax={maximum}
        aria-valuenow={current}
        tabIndex={0}
        onKeyDown={(e) => {
          const next = { ArrowLeft: current + 20, ArrowRight: current - 20, Home: MIN_WIDTH, End: maximum }[
            e.key
          ];
          if (typeof next === 'number') {
            e.preventDefault();
            resize(next);
          }
        }}
        onPointerDown={(e) => {
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) resize(window.innerWidth - e.clientX);
        }}
      />
      <aside
        ref={panel}
        style={{ '--inspector-width': `${current}px` }}
        className="inspector-wrap"
        role={overlay ? 'dialog' : undefined}
        aria-modal={overlay ? true : undefined}
        aria-label={overlay ? 'Request and invocation details' : undefined}
        onKeyDown={overlay ? trapTab : undefined}
      >
        <Inspector key={item.id} item={item} {...props} />
      </aside>
    </>
  );
}
