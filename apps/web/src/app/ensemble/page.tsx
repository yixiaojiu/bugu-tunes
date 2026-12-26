import { EnsemblePlayer } from "@/features/ensemble/ensemble-player";
import { DynamicPage } from "@/i18n/provider";
import { SITE_NAME } from "@/lib/site";

export default function EnsemblePage() {
  return (
    <DynamicPage title={`合奏 · ${SITE_NAME}`}>
      <EnsemblePlayer />
    </DynamicPage>
  );
}
