import { VoiceCommander } from "@/components/voice/voiceCommander";
import { AiBadge } from "@/components/voice/aiBadge";
import { Page } from "@/components/layout/page";
import { useAiMode } from "@/hooks/useAiMode";

export default function VoicePage() {
  const { usingAi, setUsingAi } = useAiMode();
  return (
    <Page
      title="Hlasové príkazy"
      description={<span className="flex items-center gap-2">Povedzte názov pózy a robot ju vykoná. <AiBadge enabled={usingAi} /></span>}
    >
      <VoiceCommander onAiUsed={setUsingAi} />
    </Page>
  );
}
