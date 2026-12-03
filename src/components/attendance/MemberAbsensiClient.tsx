"use client";

import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Camera, FileUp, History } from "lucide-react";
import {
  SelfieAttendanceTab,
  type SelfieEligibleEvent,
} from "@/components/attendance/SelfieAttendanceTab";
import { ManualAttendanceTab } from "@/components/attendance/ManualAttendanceTab";
import {
  AttendanceHistoryList,
  type AttendanceHistoryItem,
} from "@/components/attendance/AttendanceHistoryList";

type AbsensiTab = "selfie" | "leave" | "history";

interface MemberAbsensiClientProps {
  userId: string;
  serverNowIso: string;
  initialHistory: AttendanceHistoryItem[];
  eligibleEvents: SelfieEligibleEvent[];
}

export function MemberAbsensiClient({
  userId,
  serverNowIso,
  initialHistory,
  eligibleEvents,
}: MemberAbsensiClientProps) {
  const searchParams = useSearchParams();
  const modeParam = searchParams.get("mode") === "selfie";
  const eventParam = searchParams.get("event");

  const [activeTab, setActiveTab] = useState<AbsensiTab>(
    modeParam ? "selfie" : "selfie"
  );
  const [prevModeParam, setPrevModeParam] = useState(modeParam);
  const [history, setHistory] =
    useState<AttendanceHistoryItem[]>(initialHistory);

  if (modeParam !== prevModeParam) {
    setPrevModeParam(modeParam);
    if (modeParam) {
      setActiveTab("selfie");
    }
  }

  const attendedEventIds = useMemo(
    () => new Set(history.map((item) => item.event_id)),
    [history]
  );

  const remainingEvents = useMemo(
    () => eligibleEvents.filter((ev) => !attendedEventIds.has(ev.id)),
    [attendedEventIds, eligibleEvents]
  );

  function handleRecorded(newItem: AttendanceHistoryItem) {
    setHistory((prev) => {
      if (prev.some((row) => row.id === newItem.id)) {
        return prev;
      }
      return [newItem, ...prev];
    });
  }

  const tabs: { key: AbsensiTab; label: string; icon: typeof Camera }[] = [
    { key: "selfie", label: "Absen Selfie", icon: Camera },
    { key: "leave", label: "Izin / Sakit", icon: FileUp },
    { key: "history", label: `Riwayat (${history.length})`, icon: History },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-bi-navy sm:text-2xl">
          Absensi Kegiatan GenBI UMP
        </h1>
        <p className="mt-1 text-xs text-slate-600 sm:text-sm">
          Ambil foto selfie langsung di lokasi acara (otomatis disetujui),
          ajukan izin/sakit dari galeri, dan pantau riwayat kehadiran Anda.
        </p>
      </div>

      {/* Tab Navigation */}
      <div className="grid grid-cols-3 gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-xs font-semibold transition-colors sm:text-sm ${
                isActive
                  ? "bg-bi-navy text-white shadow-xs"
                  : "text-slate-600 hover:bg-slate-50 hover:text-bi-navy"
              }`}
            >
              <Icon
                className={`h-4 w-4 shrink-0 ${
                  isActive && tab.key === "selfie" ? "text-genbi-gold" : ""
                }`}
              />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {activeTab === "selfie" && (
        <SelfieAttendanceTab
          userId={userId}
          serverNowIso={serverNowIso}
          eligibleEvents={remainingEvents}
          initialEventId={eventParam}
          onAttendanceRecorded={handleRecorded}
        />
      )}

      {activeTab === "leave" && (
        <ManualAttendanceTab
          userId={userId}
          serverNowIso={serverNowIso}
          eligibleEvents={remainingEvents}
          onSubmitted={handleRecorded}
        />
      )}

      {activeTab === "history" && <AttendanceHistoryList items={history} />}
    </div>
  );
}
