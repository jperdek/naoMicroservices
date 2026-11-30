import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Props = {
  title: string;
  description?: ReactNode;
  // list page of opened object, leftmost header button
  back?: { to: string; label: string };
  actions?: ReactNode;
  // last child stretched to bottom gap, only while content fills screen width
  fill?: boolean;
  children: ReactNode;
};

// Page with header, same width and spacing on every page
export function Page({ title, description, back, actions, fill, children }: Props) {
  return (
    <div
      className={cn(
        // own padding on mobile, bottom one above bottom menu, gap from app shell on desktop
        "w-full max-w-7xl mx-auto px-(--layout-gap) pt-(--layout-gap) pb-24 md:p-0 space-y-(--layout-gap)",
        fill && "fill-screen:flex fill-screen:flex-col fill-screen:min-h-[calc(100vh-2*var(--layout-gap))]",
      )}
    >
      {/* extra gap under header, first content is often name input and would stick to it */}
      <div className="flex items-center justify-between gap-4 pb-(--layout-gap)">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">{title}</h1>
          {description && <div className="text-xs text-muted-foreground mt-1">{description}</div>}
        </div>
        {(back || actions) && (
          <div className="flex items-center gap-2">
            {back && (
              <Button size="sm" variant="outline" asChild>
                <Link to={back.to}>
                  <ArrowLeft className="h-3.5 w-3.5" />
                  {back.label}
                </Link>
              </Button>
            )}
            {actions}
          </div>
        )}
      </div>
      {children}
    </div>
  );
}
