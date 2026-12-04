"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell } from "lucide-react";
import { useAutoRefresh } from "@/hooks/useAutoRefresh";
import { countUnread } from "@/server/actions/notifications";

export function NotificationBell({ className, label }: { className: string; label?: string }) {
  const pathname = usePathname();
  const [unread, setUnread] = useState(0);

  const refresh = useCallback(async () => {
    const result = await countUnread().catch(() => null);
    if (result?.ok) setUnread(result.data);
  }, []);

  useEffect(() => {
    let active = true;
    void countUnread()
      .catch(() => null)
      .then((result) => {
        if (active && result?.ok) setUnread(result.data);
      });
    return () => {
      active = false;
    };
  }, [pathname]);
  useAutoRefresh(refresh);

  const badge = unread > 99 ? "99+" : String(unread);
  return (
    <Link href="/notifikasi" aria-label={`Notifikasi, ${unread} belum dibaca`} className={`relative ${className}`}>
      <Bell className="h-5 w-5 shrink-0" />
      {label && <span>{label}</span>}
      {unread > 0 && (
        <span
          className={`flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white ${
            label ? "ml-auto" : "absolute right-0 top-0"
          }`}
        >
          {badge}
        </span>
      )}
    </Link>
  );
}
