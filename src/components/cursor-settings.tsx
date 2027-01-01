"use client";

import { useAtom } from "jotai";
import {
  CURSOR_DEFAULTS,
  useCursorSupported,
} from "@/components/custom-cursor";
import { Section } from "@/components/page";
import { SettingRow, SliderRow } from "@/components/setting-row";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  cursorEnabledAtom,
  cursorHoverScaleAtom,
  cursorPointerSizeAtom,
  cursorSpeedAtom,
  cursorTrailSizeAtom,
} from "@/lib/atoms/cursor";
import { useMounted } from "@/lib/use-mounted";

export function CursorSettings({ searchQuery }: { searchQuery: string }) {
  const mounted = useMounted();
  const supported = useCursorSupported();
  const [storedEnabled, setEnabled] = useAtom(cursorEnabledAtom);
  const [storedSpeed, setSpeed] = useAtom(cursorSpeedAtom);
  const [storedHoverScale, setHoverScale] = useAtom(cursorHoverScaleAtom);
  const [storedTrailSize, setTrailSize] = useAtom(cursorTrailSizeAtom);
  const [storedPointerSize, setPointerSize] = useAtom(cursorPointerSizeAtom);
  // The server only knows the defaults
  const { enabled, speed, hoverScale, trailSize, pointerSize } = mounted
    ? {
        enabled: storedEnabled,
        speed: storedSpeed,
        hoverScale: storedHoverScale,
        trailSize: storedTrailSize,
        pointerSize: storedPointerSize,
      }
    : CURSOR_DEFAULTS;
  const unavailable = mounted && !supported;

  if (
    !"cursor custom orb mouse pointer trail speed hover size".includes(
      searchQuery,
    )
  )
    return null;

  const reset = () => {
    setEnabled(CURSOR_DEFAULTS.enabled);
    setSpeed(CURSOR_DEFAULTS.speed);
    setHoverScale(CURSOR_DEFAULTS.hoverScale);
    setTrailSize(CURSOR_DEFAULTS.trailSize);
    setPointerSize(CURSOR_DEFAULTS.pointerSize);
  };

  return (
    <Section title="Cursor" description="What follows your mouse.">
      <div className="flex max-w-xl flex-col gap-8">
        <SettingRow
          title="Custom cursor"
          description={
            unavailable
              ? "Needs a mouse, a wide window and animations turned on in your system."
              : "A dot with a larger one trailing behind it, in place of the system's cursor."
          }
        >
          <Switch
            checked={enabled}
            onCheckedChange={setEnabled}
            disabled={unavailable}
            aria-label="Custom cursor"
          />
        </SettingRow>
        {enabled && !unavailable && (
          <>
            <SliderRow
              title="Trail speed"
              description="How quickly the trail catches up with the mouse."
              shown={speed.toFixed(2)}
              min={0.05}
              max={0.4}
              step={0.01}
              value={speed}
              onValueChange={setSpeed}
            />
            <SliderRow
              title="Hover size"
              description="How much the trail grows over links and buttons."
              shown={`${hoverScale.toFixed(2)}×`}
              min={0.75}
              max={2}
              step={0.05}
              value={hoverScale}
              onValueChange={setHoverScale}
            />
            <SliderRow
              title="Dot size"
              description="The dot at the tip of the pointer."
              shown={`${pointerSize} px`}
              min={4}
              max={40}
              step={1}
              value={pointerSize}
              onValueChange={setPointerSize}
            />
            <SliderRow
              title="Trail size"
              description="The larger dot that follows."
              shown={`${trailSize} px`}
              min={8}
              max={80}
              step={1}
              value={trailSize}
              onValueChange={setTrailSize}
            />
          </>
        )}
        <Button
          type="button"
          variant="outline"
          className="self-start"
          onClick={reset}
        >
          Reset cursor
        </Button>
      </div>
    </Section>
  );
}
