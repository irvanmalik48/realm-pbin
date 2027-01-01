import { Slider } from "@/components/ui/slider";

/** One setting: what it does on the left, its control on the right or below. */
export function SettingRow({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-6">
      <div className="flex flex-col gap-1">
        <h3 className="text-sm font-medium">{title}</h3>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      {children}
    </div>
  );
}

/** A setting with a slider below it. */
export function SliderRow({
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
