import type { Metadata } from "next";
import { Page } from "@/components/page";
import { SettingsList } from "@/components/settings-list";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <Page title="Settings" description="How the pastebin looks and scrolls.">
      <SettingsList />
    </Page>
  );
}
