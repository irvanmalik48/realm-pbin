"use client";

import { Search, X } from "lucide-react";
import * as React from "react";
import { AppearanceSettings } from "@/components/appearance-settings";
import { CursorSettings } from "@/components/cursor-settings";
import { Section } from "@/components/page";
import { ScrollSettings } from "@/components/scroll-settings";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";

export function SettingsList() {
  const [text, setText] = React.useState("");
  const query = text.trim().toLowerCase();

  return (
    <>
      <InputGroup className="mb-10 max-w-md">
        <InputGroupAddon>
          <Search aria-hidden />
        </InputGroupAddon>
        <InputGroupInput
          aria-label="Search settings"
          placeholder="Search settings"
          value={text}
          onChange={(e) => setText(e.target.value)}
          autoComplete="off"
        />
        {text && (
          <InputGroupAddon align="inline-end">
            <InputGroupButton
              size="icon-xs"
              aria-label="Clear the search"
              onClick={() => setText("")}
            >
              <X aria-hidden />
            </InputGroupButton>
          </InputGroupAddon>
        )}
      </InputGroup>

      <div className="peer empty:hidden">
        <AppearanceSettings searchQuery={query} />
        <ScrollSettings searchQuery={query} />
        <CursorSettings searchQuery={query} />
        {"storage browser privacy saved".includes(query) && (
          <Section title="Where settings are kept">
            <p className="max-w-[60ch] text-sm leading-relaxed text-muted-foreground">
              Settings are saved in this browser only. Other browsers and
              devices keep their own.
            </p>
          </Section>
        )}
      </div>
      <p className="hidden border-t py-10 text-sm text-muted-foreground peer-empty:block">
        No settings match “{text.trim()}”.
      </p>
    </>
  );
}
