import { api } from "@/lib/api";
import type { Frame } from "@/lib/frames";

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

// Task requests contain data only; the backend constructs and validates prompts.
async function requestLlm<T>(path: string, input: unknown): Promise<T> {
  if (!await isLlmConfigured()) throw new Error("LLM is not configured or the backend is unavailable");
  try {
    const result = await api<T>(path, {
      method: "POST",
      json: input,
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

export function interpretVoiceCommands(transcript: string): Promise<{ commands: string[] }> {
  return requestLlm("/llm/voice-commands", { transcript });
}

export type LlmEditCommand = { pose: string | null; frame: number | null; side: "before" | "after" | null };

export function interpretEditCommand(transcript: string, frameCount: number): Promise<LlmEditCommand> {
  return requestLlm("/llm/edit-command", { transcript, frame_count: frameCount });
}

export function generateExerciseDescription(frames: Pick<Frame, "angles">[]): Promise<{ description: string }> {
  return requestLlm("/llm/exercise-description", { frames: frames.map(({ angles }) => ({ angles })) });
}

export function estimateExerciseCalories(frames: Pick<Frame, "angles">[]): Promise<{ calories: number }> {
  return requestLlm("/llm/calorie-estimate", { frames: frames.map(({ angles }) => ({ angles })) });
}
