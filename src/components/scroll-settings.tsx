"use client";

import { useAtom } from "jotai";
import { Section } from "@/components/page";
import { SettingRow } from "@/components/setting-row";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import {
  customScrollbarEnabledAtom,
  SCROLL_DEFAULTS,
  scrollDurationAtom,
  scrollLerpAtom,
  smoothScrollAtom,
} from "@/lib/atoms/scroll";
import { useMounted } from "@/lib/use-mounted";

function SliderRow({
  title,
  description,
  shown,
  ...props
}: Omit<React.ComponentProps<typeof Slider>, "aria-label"> & {
  title: string;
  description: string;
  /** The value as text. */
  shown: string;
}) {
  return (
    <div className="flex flex-col gap-3">
      <SettingRow title={title} description={description}>
        <span className="text-sm tabular-nums">{shown}</span>
      </SettingRow>
      <Slider aria-label={title} {...props} />
    </div>
  );
}

export function ScrollSettings({ searchQuery }: { searchQuery: string }) {
  const mounted = useMounted();
  const [storedSmooth, setSmooth] = useAtom(smoothScrollAtom);
  const [storedLerp, setLerp] = useAtom(scrollLerpAtom);
  const [storedDuration, setDuration] = useAtom(scrollDurationAtom);
  const [storedScrollbar, setScrollbar] = useAtom(customScrollbarEnabledAtom);
  // The server only knows the defaults
  const { smooth, lerp, duration, customScrollbar } = mounted
    ? {
        smooth: storedSmooth,
        lerp: storedLerp,
        duration: storedDuration,
        customScrollbar: storedScrollbar,
      }
    : SCROLL_DEFAULTS;

  const all = "scrolling".includes(searchQuery);
  const matches = (words: string) => all || words.includes(searchQuery);
  const showSmooth = matches("smooth scrolling lenis inertia");
  const showLerp = smooth && matches("speed velocity lerp");
  const showDuration = smooth && matches("duration acceleration");
  const showScrollbar = matches("slim custom scrollbar");
  if (!showSmooth && !showLerp && !showDuration && !showScrollbar) return null;

  const reset = () => {
    setSmooth(SCROLL_DEFAULTS.smooth);
    setLerp(SCROLL_DEFAULTS.lerp);
    setDuration(SCROLL_DEFAULTS.duration);
    setScrollbar(SCROLL_DEFAULTS.customScrollbar);
  };

  return (
    <Section title="Scrolling" description="How pages move under the wheel.">
      <div className="flex max-w-xl flex-col gap-8">
        {showSmooth && (
          <SettingRow
            title="Smooth scrolling"
            description="Pages glide to a stop instead of moving in steps."
          >
            <Switch
              checked={smooth}
              onCheckedChange={setSmooth}
              aria-label="Smooth scrolling"
            />
          </SettingRow>
        )}
        {showLerp && (
          <SliderRow
            title="Speed"
            description="How quickly the page catches up with the wheel. Lower is softer."
            shown={lerp.toFixed(2)}
            min={0.01}
            max={0.4}
            step={0.01}
            value={lerp}
            onValueChange={setLerp}
          />
        )}
        {showDuration && (
          <SliderRow
            title="Duration"
            description="How long the page takes to come to rest."
            shown={`${duration.toFixed(1)} s`}
            min={0.2}
            max={3}
            step={0.1}
            value={duration}
            onValueChange={setDuration}
          />
        )}
        {showScrollbar && (
          <SettingRow
            title="Slim scrollbar"
            description="A thin bar that hides itself, in place of the browser's."
          >
            <Switch
              checked={customScrollbar}
              onCheckedChange={setScrollbar}
              aria-label="Slim scrollbar"
            />
          </SettingRow>
        )}
        <Button
          type="button"
          variant="outline"
          className="self-start"
          onClick={reset}
        >
          Reset scrolling
        </Button>
      </div>
    </Section>
  );
}
