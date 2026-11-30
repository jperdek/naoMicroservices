import type { ReactNode } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

type Props = {
  title: ReactNode;
  description?: ReactNode;
  onClose: () => void;
  // e.g. while files are processed
  closeDisabled?: boolean;
  className?: string;
  children: ReactNode;
};

// opened panel with title and close button, same look everywhere
export function Panel({ title, description, onClose, closeDisabled, className, children }: Props) {
  return (
    <Card className={cn("gap-5 p-(--layout-gap)", className)}>
      <div className="flex items-start gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-foreground tabular-nums">{title}</p>
          {description && <div className="mt-0.5 text-xs text-muted-foreground">{description}</div>}
        </div>
        <Button variant="ghost" size="icon-sm" className="ml-auto -mt-1 -mr-2 shrink-0" onClick={onClose} disabled={closeDisabled} aria-label="Zavrieť">
          <X className="h-4 w-4" />
        </Button>
      </div>
      {children}
    </Card>
  );
}
