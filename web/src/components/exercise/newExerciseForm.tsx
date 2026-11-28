import { useEffect, useRef, useState } from "react";
import { MediaUpload } from "@/components/exercise/mediaUpload";
import { UploadQueue, type UploadItem } from "@/components/exercise/uploadQueue";
import { VideoSettingsFields } from "@/components/exercise/videoSettingsFields";
import { ApiError } from "@/lib/api";
import { createExercise, DEFAULT_VIDEO_SETTINGS, type ExerciseRef } from "@/lib/exercises";
import type { VideoRange } from "@/lib/videoRange";

type Props = {
  submitLabel: string;
  // next step for each created exercise, many when part of batch; false marks it failed
  onCreated: (exercise: ExerciseRef, many: boolean) => Promise<boolean> | boolean;
  // queue text when onCreated returned false
  failedText?: string;
  onError: (action: string, err: unknown) => void;
  onReject: () => void;
  onSelect?: () => void;
  // parent blocks closing while files are processed
  onBusyChange: (busy: boolean) => void;
};

// short text per file, 4xx means file itself is wrong
const uploadFailure = (err: unknown): Partial<UploadItem> => ({
  status: "error",
  error: err instanceof ApiError && err.status < 500 ? "Súbor sa nepodarilo spracovať." : "Spracovanie zlyhalo, skúste to znova.",
  detail: err instanceof Error ? err.message : String(err),
});

// only place where exercise is created: video or image, one file with range or several in queue
export function NewExerciseForm({ submitLabel, onCreated, failedText, onError, onReject, onSelect, onBusyChange }: Props) {
  const [settings, setSettings] = useState(DEFAULT_VIDEO_SETTINGS);
  const [uploading, setUploading] = useState(false);
  const [queue, setQueue] = useState<UploadItem[] | null>(null);
  // unmounted form stops queue after current file
  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => { open.current = false; };
  }, []);

  // single file with chosen video range
  const addOne = async (file: File, range: VideoRange | null) => {
    setUploading(true);
    try {
      return await onCreated(await createExercise(file, range, settings), false);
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
        const added = await onCreated(await createExercise(file, null, settings), true);
        mark(index, added ? { status: "done" } : { status: "error", error: failedText });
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

  if (queue) return <UploadQueue items={queue} onClose={() => setQueue(null)} />;
  return (
    <div className="space-y-3">
      <VideoSettingsFields settings={settings} onChange={setSettings} disabled={uploading} />
      <MediaUpload
        accept="video/*,image/*"
        formats="MP4, MOV, AVI, WEBM, JPG, PNG"
        submitLabel={uploading ? "Spracovanie…" : submitLabel}
        submitting={uploading}
        onSubmit={addOne}
        onSelect={onSelect}
        onReject={onReject}
        onMany={addMany}
      />
    </div>
  );
}
