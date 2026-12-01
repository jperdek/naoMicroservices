import { api } from "@/lib/api";

export type LlmStatus = "checking" | "disabled" | "configured" | "available" | "unavailable";

let status: LlmStatus = "checking";
let completionStatus: "configured" | "available" | "unavailable" = "configured";
let configurationRequest: Promise<boolean> | undefined;
const listeners = new Set<() => void>();

export function getLlmStatus(): LlmStatus {
  return status;
}

export function subscribeLlmStatus(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function setStatus(next: LlmStatus) {
  status = next;
  listeners.forEach((listener) => listener());
}

// Share only concurrent checks; later calls always refresh backend configuration.
export function isLlmConfigured(): Promise<boolean> {
  return configurationRequest ??= api<{ configured: boolean }>("/llm/status")
    .then(({ configured }) => {
      if (!configured) completionStatus = "configured";
      setStatus(configured ? completionStatus : "disabled");
      return configured;
    })
    .catch(() => {
      setStatus("unavailable");
      return false;
    })
    .finally(() => {
      configurationRequest = undefined;
    });
}

// Chat completion answering with JSON object, fields not guaranteed
export async function askLlm<T>(system: string, user: string): Promise<Partial<T>> {
  if (!await isLlmConfigured()) throw new Error("LLM is not configured or the backend is unavailable");
  try {
    const result = await api<Partial<T>>("/llm/completion", {
      method: "POST",
      json: { system, user },
    });
    completionStatus = "available";
    setStatus(completionStatus);
    return result;
  } catch (error) {
    completionStatus = "unavailable";
    setStatus(completionStatus);
    throw error;
  }
}
