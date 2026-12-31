"use client";

import { Laptop, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { Section } from "@/components/page";
import { Button } from "@/components/ui/button";
import { useMounted } from "@/lib/use-mounted";

const themes = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "Same as system", icon: Laptop },
];

export function AppearanceSettings({ searchQuery }: { searchQuery: string }) {
  const { theme, setTheme } = useTheme();
  const mounted = useMounted();

  if (!"appearance theme light dark system colors".includes(searchQuery))
    return null;

  return (
    <Section
      title="Appearance"
      description="The colors of the pages and of highlighted code."
    >
      <fieldset aria-label="Theme" className="flex flex-wrap gap-2">
        {themes.map(({ value, label, icon: Icon }) => {
          // The server does not know the theme
          const active = mounted && theme === value;
          return (
            <Button
              key={value}
              type="button"
              variant={active ? "default" : "outline"}
              aria-pressed={active}
              onClick={() => setTheme(value)}
            >
              <Icon aria-hidden />
              {label}
            </Button>
          );
        })}
      </fieldset>
    </Section>
  );
}
