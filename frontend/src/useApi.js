import { useEffect, useRef, useState } from "react";

// Every panel on the dashboard fetches once on mount and otherwise sits
// still - the backend keeps ingesting/recomputing on its own schedules
// (see backend/app/scheduler.py) regardless of whether anyone has the page
// open, but without this, a browser tab left open never sees any of that:
// only a manual reload would. Re-running the same fetch on this interval
// closes that gap for every panel at once, since they all share this hook.
const REFRESH_INTERVAL_MS = 60 * 60 * 1000; // 1 hour

export function useApi(fn, deps = []) {
  const [state, setState] = useState({ data: null, loading: true, error: null });
  // fn is usually a fresh arrow function every render - stash the latest
  // version in a ref so the interval below always calls the current one
  // without needing to restart the timer (and without an exhaustive-deps
  // warning for capturing a value intentionally left out of `deps`).
  const fnRef = useRef(fn);
  fnRef.current = fn;

  useEffect(() => {
    let cancelled = false;

    function load(isInitial) {
      if (isInitial) setState((s) => ({ ...s, loading: true }));
      fnRef
        .current()
        .then((data) => {
          if (!cancelled) setState({ data, loading: false, error: null });
        })
        .catch((error) => {
          if (cancelled) return;
          // A failed background refresh shouldn't blank out a panel that
          // was working fine - only the very first load clears `data` on
          // error. Later failures keep showing the last good data, with
          // `error` set alongside it (every panel already renders both
          // independently, so this surfaces as "stale content + a small
          // failed-to-load note" rather than the whole panel disappearing).
          setState((s) => (isInitial ? { data: null, loading: false, error } : { ...s, loading: false, error }));
        });
    }

    load(true);
    const interval = setInterval(() => load(false), REFRESH_INTERVAL_MS);

    return () => {
      cancelled = true;
      clearInterval(interval);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return state;
}
