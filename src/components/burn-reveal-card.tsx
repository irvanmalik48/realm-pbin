"use client";

import { Eye, Flame } from "lucide-react";
import * as React from "react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface BurnRevealCardProps {
  /** Resolves to an error message, or null once the paste is open. */
  onReveal: () => Promise<string | null>;
}

export function BurnRevealCard({ onReveal }: BurnRevealCardProps) {
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const handleReveal = async () => {
    setLoading(true);
    setError(null);
    try {
      setError(await onReveal());
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="max-w-md mx-auto my-12 border-border/80 shadow-md">
      <CardHeader className="text-center pb-4">
        <div className="mx-auto mb-2 flex size-12 items-center justify-center rounded-full bg-rose-500/10 text-rose-500">
          <Flame className="size-6" />
        </div>
        <CardTitle className="text-xl">This paste can be read once</CardTitle>
        <CardDescription>
          It is deleted as soon as you open it. Make sure you can save what you
          need first.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {error && (
          <Alert variant="destructive" className="mb-4">
            <AlertTitle>Could not open</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        <Button
          type="button"
          onClick={handleReveal}
          disabled={loading}
          className="w-full"
        >
          <Eye className="size-4" data-icon="inline-start" />
          {loading ? "Opening..." : "Open Paste"}
        </Button>
      </CardContent>
    </Card>
  );
}
