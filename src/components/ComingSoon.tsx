import { Button } from "@/components/ui/button";
import { ArrowLeft, Construction } from "lucide-react";

export function ComingSoon({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-4 text-center">
      <Construction className="h-12 w-12 text-primary" />
      <h1 className="text-2xl font-black text-foreground">{title}</h1>
      <p className="text-sm text-muted-foreground">This module is coming soon.</p>
      <Button variant="outline" onClick={onBack}>
        <ArrowLeft className="h-4 w-4" />
        Back
      </Button>
    </main>
  );
}
