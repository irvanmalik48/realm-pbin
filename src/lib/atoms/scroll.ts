import { atomWithStorage } from "jotai/utils";

export const SCROLL_DEFAULTS = {
  smooth: true,
  lerp: 0.1,
  duration: 1.2,
  customScrollbar: true,
};

export const smoothScrollAtom = atomWithStorage<boolean>(
  "smoothScroll",
  SCROLL_DEFAULTS.smooth,
);
export const scrollLerpAtom = atomWithStorage<number>(
  "scrollLerp",
  SCROLL_DEFAULTS.lerp,
);
export const scrollDurationAtom = atomWithStorage<number>(
  "scrollDuration",
  SCROLL_DEFAULTS.duration,
);
export const customScrollbarEnabledAtom = atomWithStorage<boolean>(
  "customScrollbarEnabled",
  SCROLL_DEFAULTS.customScrollbar,
);
