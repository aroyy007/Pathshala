import { useLayoutEffect, useRef, type PointerEvent, type ReactNode } from 'react';

export function SelectionGroup({ className, label, value, children }: {
  className: string;
  label: string;
  value: string;
  children: ReactNode;
}) {
  const group = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const container = group.current;
    const outline = frame.current;
    if (!container || !outline) return;

    const selected = container.querySelector<HTMLButtonElement>('button[aria-pressed="true"]');
    if (!selected) {
      outline.hidden = true;
      delete container.dataset.positioned;
      return;
    }

    const position = () => {
      const item = selected.getBoundingClientRect();
      const parent = container.getBoundingClientRect();
      outline.style.width = `${item.width}px`;
      outline.style.height = `${item.height}px`;
      outline.style.transform = `translate(${item.left - parent.left}px, ${item.top - parent.top}px)`;
      outline.hidden = false;
      container.dataset.positioned = '';
    };
    position();
    const resize = new ResizeObserver(position);
    resize.observe(container);
    container.querySelectorAll('button').forEach(button => resize.observe(button));
    return () => resize.disconnect();
  }, [value]);

  return <div ref={group} className={`selection-group ${className}`} role="group" aria-label={label}>
    <span ref={frame} className="selection-frame" aria-hidden="true" hidden/>
    {children}
  </div>;
}

export function setEntryEdge(event: PointerEvent<HTMLButtonElement>) {
  if (event.pointerType !== 'mouse') return;
  const button = event.currentTarget;
  const rect = button.getBoundingClientRect();
  const x = (event.clientX - rect.left) / rect.width - .5;
  const y = (event.clientY - rect.top) / rect.height - .5;
  button.dataset.entryEdge = Math.abs(x) > Math.abs(y)
    ? x < 0 ? 'left' : 'right'
    : y < 0 ? 'top' : 'bottom';
}
