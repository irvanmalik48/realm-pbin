import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/** False on the server and while hydrating, when only the browser knows what to show. */
export function useMounted() {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}
