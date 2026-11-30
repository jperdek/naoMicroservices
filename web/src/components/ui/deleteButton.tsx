import { Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";

type Props = { label: string; deleting: boolean; onClick: () => void };

// trash icon in list cards, spinner while request runs
export function DeleteButton({ label, deleting, onClick }: Props) {
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      onClick={onClick}
      disabled={deleting}
      aria-label={label}
      title={label}
      className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
    >
      {deleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
    </Button>
  );
}
