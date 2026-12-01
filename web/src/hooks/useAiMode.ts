import { useEffect, useState } from "react";
import { isLlmConfigured } from "@/lib/llm";

export function useAiMode() {
  const [usingAi, setUsingAi] = useState<boolean | null>(null);
  useEffect(() => {
    let active = true;
    isLlmConfigured().then((configured) => {
      if (active) setUsingAi((current) => current ?? configured);
    });
    return () => { active = false; };
  }, []);
  return { usingAi: usingAi ?? false, setUsingAi };
}
