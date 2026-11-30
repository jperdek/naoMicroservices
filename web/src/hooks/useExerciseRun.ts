import { useState } from "react";
import { robotCommandFailureText } from "@/lib/errors";
import { runExercise } from "@/lib/exercises";
import type { StatusType } from "@/hooks/useStatus";

// exercise sent to robot from list and editor, id of one being sent
export function useExerciseRun(showStatus: (type: StatusType, text: string) => void) {
  const [running, setRunning] = useState<string | null>(null);

  const run = async (id: string) => {
    setRunning(id);
    try {
      await runExercise(id);
      showStatus("success", "Cvičenie odoslané robotovi!");
    } catch (err) {
      showStatus("error", robotCommandFailureText("Spustenie zlyhalo", err));
    } finally {
      setRunning(null);
    }
  };

  return { running, run };
}
