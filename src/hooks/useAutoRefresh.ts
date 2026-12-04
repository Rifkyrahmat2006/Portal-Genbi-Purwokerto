import { useEffect } from "react";

/** Menyegarkan data saat tab kembali aktif dan berkala selama tab terlihat. */
export function useAutoRefresh(refresh: () => void, intervalMs = 60_000) {
  useEffect(() => {
    const run = () => {
      if (document.visibilityState === "visible") refresh();
    };
    const timer = window.setInterval(run, intervalMs);
    document.addEventListener("visibilitychange", run);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", run);
    };
  }, [refresh, intervalMs]);
}
