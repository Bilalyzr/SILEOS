import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";

/**
 * Filter values kept in the address bar, so a reload, the back button and a copied link
 * all show the same view. A value equal to its default is left out of the URL.
 * Every value is a string; an empty string means "no filter".
 */
export function useUrlFilters<K extends string>(defaults: Record<K, string>) {
  const [params, setParams] = useSearchParams();
  const keys = useMemo(() => Object.keys(defaults) as K[], [defaults]);
  const values = useMemo(
    () => Object.fromEntries(keys.map((key) => [key, params.get(key) ?? defaults[key]])) as Record<K, string>,
    [keys, params, defaults],
  );
  const set = useCallback(
    (patch: Partial<Record<K, string>>) =>
      setParams(
        (previous) => {
          const next = new URLSearchParams(previous);
          for (const key of Object.keys(patch) as K[]) {
            const value = patch[key] ?? "";
            if (value === defaults[key]) next.delete(key);
            else next.set(key, value);
          }
          return next;
        },
        { replace: true },
      ),
    [setParams, defaults],
  );
  const clear = useCallback(() => set(defaults), [set, defaults]);
  const active = keys.filter((key) => values[key] !== defaults[key]);
  return { values, set, clear, active };
}
