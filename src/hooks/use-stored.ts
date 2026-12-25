import * as React from "react";

/** State that survives closing the app, on this device. */
export function useStored<T extends string>(key: string, fallback: T) {
  const [value, setValue] = React.useState<T>(
    () => (window.localStorage.getItem(key) as T | null) ?? fallback,
  );
  React.useEffect(() => window.localStorage.setItem(key, value), [key, value]);
  return [value, setValue] as const;
}
