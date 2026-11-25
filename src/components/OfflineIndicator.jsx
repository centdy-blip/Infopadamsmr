import { WifiOff } from "lucide-react";
import { useOnlineStatus } from "../hooks/useOnlineStatus";

export default function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 right-4 z-40 mx-auto flex max-w-md items-center gap-2.5 rounded-2xl border border-amber-300/90 bg-amber-50/95 px-4 py-2.5 text-xs font-medium text-amber-950 shadow-lg backdrop-blur-md sm:right-auto"
    >
      <WifiOff className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
      <span>
        Mode Offline — Menampilkan jadwal pemadaman yang tersimpan di perangkat.
      </span>
    </div>
  );
}
