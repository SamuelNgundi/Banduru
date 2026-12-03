import { useCallback, useEffect, useState } from 'react';

type AsyncState<T> =
  | { status: 'loading'; data: null; error: null; cause: null }
  | { status: 'success'; data: T; error: null; cause: null }
  | { status: 'error'; data: null; error: string; cause: unknown };

/** Minimal fetch-on-mount helper with a manual reload trigger. */
export function useAsync<T>(loader: () => Promise<T>, deps: unknown[] = []) {
  const [state, setState] = useState<AsyncState<T>>({
    status: 'loading',
    data: null,
    error: null,
    cause: null,
  });
  const [nonce, setNonce] = useState(0);

  // The loader is intentionally not a dependency: callers pass inline closures.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(loader, deps);

  useEffect(() => {
    let alive = true;
    setState({ status: 'loading', data: null, error: null, cause: null });
    run()
      .then((data) => {
        if (alive) setState({ status: 'success', data, error: null, cause: null });
      })
      .catch((error: unknown) => {
        if (!alive) return;
        const message = error instanceof Error ? error.message : 'Something went wrong.';
        setState({ status: 'error', data: null, error: message, cause: error });
      });
    return () => {
      alive = false;
    };
  }, [run, nonce]);

  const reload = useCallback(() => setNonce((value) => value + 1), []);

  return { ...state, reload };
}
