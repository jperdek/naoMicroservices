import { CircleAlert, CircleCheck, CircleDashed, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

// detail: full server text, shown on hover
export type UploadItem = { file: File; status: "waiting" | "processing" | "done" | "error"; error?: string; detail?: string };

const ICONS = {
  waiting: <CircleDashed className="h-4 w-4 shrink-0 text-muted-foreground" />,
  processing: <Loader2 className="h-4 w-4 shrink-0 animate-spin text-muted-foreground" />,
  done: <CircleCheck className="h-4 w-4 shrink-0 text-success" />,
  error: <CircleAlert className="h-4 w-4 shrink-0 text-destructive" />,
};

// files processed one by one, each with own status and error
export function UploadQueue({ items, onClose }: { items: UploadItem[]; onClose: () => void }) {
  const finished = items.filter((item) => item.status === "done" || item.status === "error").length;

  return (
    <Card className="gap-3 px-6">
      <div className="flex items-center gap-3">
        <p className="text-sm font-medium text-foreground tabular-nums">Spracované {finished} / {items.length}</p>
        <Button
          variant="ghost"
          size="icon-sm"
          className="ml-auto -mr-2 shrink-0"
          onClick={onClose}
          disabled={finished < items.length}
          aria-label="Zavrieť"
        >
          <X className="h-4 w-4" />
        </Button>
      </div>
      <ul className="space-y-2">
        {items.map((item, index) => (
          <li key={index} className="space-y-0.5">
            <p className="flex items-center gap-2 text-sm text-foreground">
              {ICONS[item.status]}
              <span className="truncate">{item.file.name}</span>
            </p>
            {item.error && <p className="pl-6 text-xs text-destructive" title={item.detail}>{item.error}</p>}
          </li>
        ))}
      </ul>
    </Card>
  );
}
