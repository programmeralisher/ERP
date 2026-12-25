import * as React from "react";

/**
 * Draws a long list a screenful at a time, so it appears at once however long it
 * is. Put `sentinel` on an element after the list to load more on scroll.
 */
export function useProgressive<T>(items: T[], step = 60) {
  const [count, setCount] = React.useState(step);
  const [node, sentinel] = React.useState<Element | null>(null);
  const more = count < items.length;

  React.useEffect(() => {
    if (!node || !more) return;
    const observer = new IntersectionObserver(
      (entries) => entries[0]?.isIntersecting && setCount((c) => c + step),
      { rootMargin: "600px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [node, more, step, count]);

  return { visible: more ? items.slice(0, count) : items, sentinel, more };
}
