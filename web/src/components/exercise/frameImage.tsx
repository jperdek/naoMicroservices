import { useState } from "react";
import { Film } from "lucide-react";
import { API_BASE } from "@/lib/api";
import { poseCenter, type Frame } from "@/lib/frames";

// Frame photo, then pose image, then placeholder; cropped photo centered on body
export function FrameImage({ frame, exerciseId, className }: { frame: Frame; exerciseId: string; className: string }) {
  const sources = [
    `${API_BASE}/exercise/${exerciseId}/frame/${frame.idx}/image`,
    frame.pose_name ? `${API_BASE}/pose/${frame.pose_name}/image` : null,
  ].filter((src): src is string => src !== null);
  const [failed, setFailed] = useState(0);
  const center = poseCenter(frame);

  if (failed >= sources.length) {
    return (
      <div className={`${className} rounded-base bg-muted flex items-center justify-center`}>
        <Film className="h-5 w-5 text-muted-foreground opacity-40" />
      </div>
    );
  }
  return (
    <img
      src={sources[failed]}
      alt={frame.pose_name ?? `Snímka ${frame.idx}`}
      className={`${className} rounded-base bg-muted`}
      // point at same percent of image and box lines up, so body center stays visible when cropped
      style={center ? { objectPosition: `${center.x * 100}% ${center.y * 100}%` } : undefined}
      onError={() => setFailed((n) => n + 1)}
    />
  );
}
