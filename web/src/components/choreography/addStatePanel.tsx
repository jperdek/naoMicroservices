import { useEffect, useRef, useState } from "react";
import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ExerciseSelect } from "@/components/exercise/exerciseSelect";
import { MediaUpload } from "@/components/exercise/mediaUpload";
import { UploadQueue, type UploadItem } from "@/components/exercise/uploadQueue";
import { ApiError } from "@/lib/api";
import { createExerciseFromImage, createExerciseFromVideo, DEFAULT_VIDEO_SETTINGS, nameFromFile, type ExerciseRef, type ExerciseSummary } from "@/lib/exercises";
import type { VideoRange } from "@/lib/videoRange";

type Props = {
  // all saved exercises, same one may be added several times
  exercises: ExerciseSummary[];
  onAddExisting: (exercise: ExerciseRef) => void;
  // resolves false when state not saved
  onAddNew: (exercise: ExerciseRef) => Promise<boolean>;
  onError: (action: string, err: unknown) => void;
  onReject: () => void;
  onClose: () => void;
  // page blocks panel closing and run during processing
  onBusyChange: (busy: boolean) => void;
};

// video processed like in editor, image as single frame
async function createExercise(file: File, range: VideoRange | null): Promise<ExerciseRef> {
  const name = nameFromFile(file);
  const { id } = file.type.startsWith("video/")
    ? await createExerciseFromVideo(file, range, { name, fps: DEFAULT_VIDEO_SETTINGS.fps, max_frames: DEFAULT_VIDEO_SETTINGS.maxFrames })
    : await createExerciseFromImage(file, name);
  return { id, name };
}

// short text per file, 4xx means file itself is wrong
const uploadFailure = (err: unknown): Partial<UploadItem> => ({
  status: "error",
  error: err instanceof ApiError && err.status < 500 ? "Súbor sa nepodarilo spracovať." : "Spracovanie zlyhalo, skúste to znova.",
  detail: err instanceof Error ? err.message : String(err),
});

// new state from saved exercise, or from new videos and images, each file own state
export function AddStatePanel({ exercises, onAddExisting, onAddNew, onError, onReject, onClose, onBusyChange }: Props) {
  const [exerciseId, setExerciseId] = useState("");
  const [uploading, setUploading] = useState(false);
  const [queue, setQueue] = useState<UploadItem[] | null>(null);
  // closed panel stops queue after current file
  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => { open.current = false; };
  }, []);

  const addExisting = () => {
    const exercise = exercises.find((e) => e.id === exerciseId);
    if (!exercise) return;
    onAddExisting(exercise);
    setExerciseId("");
  };

  // single file with chosen video range
  const addNew = async (file: File, range: VideoRange | null) => {
    setUploading(true);
    try {
      return await onAddNew(await createExercise(file, range));
    } catch (err) {
      onError("Nahranie zlyhalo", err);
      return false;
    } finally {
      setUploading(false);
    }
  };

  // whole files one after another, failed file does not stop others
  const addMany = async (files: File[]) => {
    setQueue(files.map((file) => ({ file, status: "waiting" })));
    const mark = (index: number, item: Partial<UploadItem>) =>
      setQueue((list) => list && list.map((current, i) => (i === index ? { ...current, ...item } : current)));

    for (const [index, file] of files.entries()) {
      if (!open.current) return;
      mark(index, { status: "processing" });
      try {
        const added = await onAddNew(await createExercise(file, null));
        mark(index, added ? { status: "done" } : { status: "error", error: "Stav sa nepodarilo uložiť." });
      } catch (err) {
        mark(index, uploadFailure(err));
      }
    }
  };

  const busy = uploading || !!queue?.some((item) => item.status === "waiting" || item.status === "processing");
  useEffect(() => {
    onBusyChange(busy);
    return () => onBusyChange(false);
  }, [busy, onBusyChange]);

  return (
    <Card className="gap-5 px-6">
      <div className="flex items-start gap-3">
        <p className="text-sm font-medium text-foreground">Pridať stav</p>
        <Button variant="ghost" size="icon-sm" className="ml-auto -mt-1 -mr-2 shrink-0" onClick={onClose} disabled={busy} aria-label="Zavrieť">
          <X className="h-4 w-4" />
        </Button>
      </div>

      <div className="space-y-2">
        <p className="text-xs font-medium text-muted-foreground">Existujúce cvičenie</p>
        <div className="flex flex-wrap gap-2">
          <ExerciseSelect
            className="max-w-sm"
            exercises={exercises}
            value={exerciseId}
            onValueChange={setExerciseId}
            placeholder="Vyberte cvičenie…"
            emptyText="Zatiaľ žiadne cvičenia"
          />
          <Button size="sm" onClick={addExisting} disabled={!exerciseId}>
            <Plus className="h-3.5 w-3.5" />
            Pridať
          </Button>
        </div>
      </div>

      <div className="space-y-2">
        <p className="text-xs font-medium text-muted-foreground">Nové cvičenie</p>
        {queue ? (
          <UploadQueue items={queue} onClose={() => setQueue(null)} />
        ) : (
          <MediaUpload
            accept="video/*,image/*"
            formats="MP4, MOV, AVI, WEBM, JPG, PNG"
            submitLabel={uploading ? "Spracovanie…" : "Vytvoriť a pridať"}
            submitting={uploading}
            onSubmit={addNew}
            onReject={onReject}
            onMany={addMany}
          />
        )}
      </div>
    </Card>
  );
}
