import { useEffect, useSyncExternalStore } from "react";
import { Badge } from "@/components/ui/badge";
import { getLlmStatus, isLlmConfigured, subscribeLlmStatus, type LlmStatus } from "@/lib/llm";

const STATUS_LABELS: Record<LlmStatus, { text: string; title: string }> = {
  checking: { text: "Overujem AI…", title: "Overujem nastavenie AI." },
  disabled: { text: "Bez AI", title: "AI nie je nastavená. Hlasové príkazy používajú kľúčové slová." },
  configured: { text: "AI neoverená", title: "AI je nastavená. Dostupnosť sa overí pri najbližšej požiadavke." },
  available: { text: "AI aktívna", title: "Posledná požiadavka na AI bola úspešná." },
  unavailable: { text: "AI nedostupná", title: "Posledné overenie alebo požiadavka na AI zlyhali. Ďalšia požiadavka ju skúsi znova." },
};

// Configuration alone does not prove that the provider can complete a request.
export function AiBadge() {
  const status = useSyncExternalStore(subscribeLlmStatus, getLlmStatus);
  useEffect(() => {
    const refresh = () => { void isLlmConfigured(); };
    refresh();
    const timer = window.setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, []);

  const { text, title } = STATUS_LABELS[status];
  return status === "available" ? (
    <Badge title={title} className="bg-success/15 text-success px-1.5 py-0 text-[10px] font-medium">
      {text}
    </Badge>
  ) : (
    <Badge title={title} variant="secondary" className="px-1.5 py-0 text-[10px] font-medium text-muted-foreground">
      {text}
    </Badge>
  );
}
