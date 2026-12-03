"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Clock,
  Crosshair,
  ExternalLink,
  Loader2,
  Lock,
  MapPin,
  RefreshCw,
  RotateCcw,
  Send,
  SwitchCamera,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { uploadCompressedProofImage } from "@/lib/image-upload";
import { formatWibDateRange, formatWibDateTime } from "@/lib/event-helpers";
import {
  buildGoogleMapsUrl,
  calculateDistanceMeters,
  formatDistanceMeters,
} from "@/lib/geo-helpers";
import { toSafeErrorMessage } from "@/lib/security-helpers";
import type { AttendanceHistoryItem } from "@/components/attendance/AttendanceHistoryList";
import type { EventCategory } from "@/types/database";

export interface SelfieEligibleEvent {
  id: string;
  title: string;
  category: EventCategory;
  location: string;
  latitude: number | null;
  longitude: number | null;
  radius_meters: number;
  start_time: string;
  end_time: string;
}

interface SelfieAttendanceTabProps {
  userId: string;
  serverNowIso: string;
  eligibleEvents: SelfieEligibleEvent[];
  initialEventId?: string | null;
  onAttendanceRecorded: (item: AttendanceHistoryItem) => void;
}

type FacingMode = "user" | "environment";

interface GpsReading {
  latitude: number;
  longitude: number;
  accuracy: number;
}

interface VideoDeviceOption {
  deviceId: string;
  label: string;
}

function isVirtualOrIrCamera(label: string): boolean {
  const lower = label.toLowerCase();
  return (
    lower.includes("virtual") ||
    lower.includes("obs") ||
    lower.includes("snap camera") ||
    lower.includes("infrared") ||
    /\bir\b/.test(lower)
  );
}

function getFriendlyCameraError(err: unknown): string {
  const message =
    err instanceof Error ? err.message : String(err ?? "Unknown error");
  const lower = message.toLowerCase();

  if (
    lower.includes("notallowederror") ||
    lower.includes("permission denied") ||
    lower.includes("permission dismissed")
  ) {
    return "Izin akses kamera ditolak. Aktifkan izin kamera pada pengaturan browser (dan Windows Privacy → Camera), lalu coba lagi.";
  }
  if (
    lower.includes("notfounderror") ||
    lower.includes("requested device not found") ||
    lower.includes("overconstrainederror")
  ) {
    return "Kamera dengan mode tersebut tidak ditemukan pada perangkat ini. Coba ganti perangkat kamera atau mode depan/belakang.";
  }
  if (
    lower.includes("notreadableerror") ||
    lower.includes("could not start video source")
  ) {
    return "Kamera sedang digunakan oleh aplikasi lain (misal Zoom/Meet/OBS) atau diblokir sistem. Tutup aplikasi lain lalu coba lagi.";
  }
  return "Tidak dapat membuka kamera pada perangkat ini. Pastikan izin kamera aktif dan tidak sedang dipakai aplikasi lain.";
}

export function SelfieAttendanceTab({
  userId,
  serverNowIso,
  eligibleEvents,
  initialEventId,
  onAttendanceRecorded,
}: SelfieAttendanceTabProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [nowMs, setNowMs] = useState<number>(() => Date.parse(serverNowIso));

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 15000);
    return () => window.clearInterval(id);
  }, []);

  const defaultEventId = useMemo(() => {
    if (
      initialEventId &&
      eligibleEvents.some((ev) => ev.id === initialEventId)
    ) {
      return initialEventId;
    }
    const ongoing = eligibleEvents.find((ev) => {
      const start = Date.parse(ev.start_time);
      const end = Date.parse(ev.end_time);
      return nowMs >= start && nowMs <= end;
    });
    return ongoing?.id ?? eligibleEvents[0]?.id ?? "";
  }, [eligibleEvents, initialEventId, nowMs]);

  const [selectedEventId, setSelectedEventId] = useState(defaultEventId);
  const selectedEvent = useMemo(
    () => eligibleEvents.find((ev) => ev.id === selectedEventId) ?? null,
    [eligibleEvents, selectedEventId]
  );

  const [gpsReading, setGpsReading] = useState<GpsReading | null>(null);
  const [locating, setLocating] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  const [facingMode, setFacingMode] = useState<FacingMode>("user");
  const [videoDevices, setVideoDevices] = useState<VideoDeviceOption[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>("");
  const [activeCameraLabel, setActiveCameraLabel] = useState<string>("");
  const [cameraActive, setCameraActive] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [startingCamera, setStartingCamera] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const [capturedFile, setCapturedFile] = useState<File | null>(null);
  const [capturedPreviewUrl, setCapturedPreviewUrl] = useState<string | null>(
    null
  );
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
    setVideoReady(false);
    setActiveCameraLabel("");
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  useEffect(() => {
    return () => {
      if (capturedPreviewUrl) {
        URL.revokeObjectURL(capturedPreviewUrl);
      }
    };
  }, [capturedPreviewUrl]);

  // Attach active MediaStream whenever video element renders or device changes
  useEffect(() => {
    const videoEl = videoRef.current;
    const stream = streamRef.current;
    if (cameraActive && videoEl && stream) {
      videoEl.srcObject = stream;
      void videoEl.play().catch(() => {});
    }
  }, [cameraActive, selectedDeviceId, facingMode]);

  const distanceMeters = useMemo(() => {
    if (
      !gpsReading ||
      !selectedEvent ||
      selectedEvent.latitude == null ||
      selectedEvent.longitude == null
    ) {
      return null;
    }
    return calculateDistanceMeters(
      gpsReading.latitude,
      gpsReading.longitude,
      selectedEvent.latitude,
      selectedEvent.longitude
    );
  }, [gpsReading, selectedEvent]);

  const hasEventCoords =
    selectedEvent?.latitude != null && selectedEvent?.longitude != null;

  const isBeforeStart =
    selectedEvent != null && nowMs < Date.parse(selectedEvent.start_time);
  const isAfterEnd =
    selectedEvent != null && nowMs > Date.parse(selectedEvent.end_time);
  const isEventOpenNow =
    selectedEvent != null && !isBeforeStart && !isAfterEnd;

  const isWithinRadius =
    distanceMeters != null &&
    selectedEvent != null &&
    distanceMeters <= selectedEvent.radius_meters;

  function clearCapturedPhoto() {
    if (capturedPreviewUrl) {
      URL.revokeObjectURL(capturedPreviewUrl);
    }
    setCapturedFile(null);
    setCapturedPreviewUrl(null);
  }

  function handleSelectEvent(nextId: string) {
    setSelectedEventId(nextId);
    stopCamera();
    clearCapturedPhoto();
    setSubmitError(null);
    setSubmitSuccess(null);
  }

  function checkGpsLocation() {
    setGpsError(null);
    setCameraError(null);
    setSubmitError(null);
    setSubmitSuccess(null);

    if (!isEventOpenNow && selectedEvent) {
      setGpsError(
        isBeforeStart
          ? `Absensi belum dibuka. Kegiatan dimulai pada ${formatWibDateTime(selectedEvent.start_time)}.`
          : `Waktu absensi telah berakhir pada ${formatWibDateTime(selectedEvent.end_time)}.`
      );
      return;
    }

    if (typeof window !== "undefined" && !window.isSecureContext) {
      setGpsError(
        "Akses GPS & kamera memerlukan koneksi HTTPS yang aman (atau localhost saat pengembangan)."
      );
      return;
    }

    if (!("geolocation" in navigator)) {
      setGpsError("Perangkat atau browser Anda tidak mendukung layanan GPS.");
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setGpsReading({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy,
        });
        setLocating(false);
      },
      (err) => {
        setLocating(false);
        setGpsReading(null);
        stopCamera();
        if (err.code === err.PERMISSION_DENIED) {
          setGpsError(
            "Izin lokasi GPS ditolak. Anda wajib mengaktifkan izin lokasi di browser untuk melakukan absensi."
          );
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          setGpsError(
            "Sinyal lokasi GPS tidak tersedia. Pastikan GPS/Lokasi perangkat Anda aktif."
          );
        } else {
          setGpsError(
            "Waktu pencarian lokasi GPS habis. Coba bergerak ke area dengan sinyal lebih baik lalu ulangi."
          );
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0,
      }
    );
  }

  async function refreshVideoDeviceList(currentTrack?: MediaStreamTrack) {
    if (!navigator.mediaDevices?.enumerateDevices) return [];
    const allDevices = await navigator.mediaDevices.enumerateDevices();
    const cams = allDevices
      .filter((d) => d.kind === "videoinput")
      .map((d, idx) => ({
        deviceId: d.deviceId,
        label: d.label || `Kamera ${idx + 1}`,
      }));
    setVideoDevices(cams);

    const activeSettingsId = currentTrack?.getSettings().deviceId ?? "";
    if (activeSettingsId) {
      setSelectedDeviceId(activeSettingsId);
    } else if (cams.length > 0 && !selectedDeviceId) {
      setSelectedDeviceId(cams[0].deviceId);
    }
    return cams;
  }

  async function startCamera(options: {
    targetFacing?: FacingMode;
    explicitDeviceId?: string;
  }) {
    const nextFacing = options.targetFacing ?? facingMode;
    setCameraError(null);
    setSubmitError(null);
    clearCapturedPhoto();

    if (!isEventOpenNow) {
      setCameraError(
        "Absensi belum dibuka atau waktu kegiatan sudah berakhir. Kamera hanya terbuka selama jadwal acara berlangsung."
      );
      return;
    }

    if (!isWithinRadius) {
      setCameraError(
        "Kamera hanya dapat dibuka apabila Anda berada di dalam radius lokasi acara."
      );
      return;
    }

    if (typeof window !== "undefined" && !window.isSecureContext) {
      setCameraError(
        "Akses kamera memerlukan koneksi HTTPS yang aman (atau localhost)."
      );
      return;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError("Browser ini tidak mendukung akses kamera langsung.");
      return;
    }

    setStartingCamera(true);
    stopCamera();

    try {
      let stream: MediaStream;

      const constraints: MediaStreamConstraints = options.explicitDeviceId
        ? {
            video: { deviceId: { exact: options.explicitDeviceId } },
            audio: false,
          }
        : {
            video: {
              facingMode: { ideal: nextFacing },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
            audio: false,
          };

      try {
        stream = await navigator.mediaDevices.getUserMedia(constraints);
      } catch {
        // Fallback paling kompatibel untuk webcam laptop / kamera lama
        stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        });
      }

      const track = stream.getVideoTracks()[0];
      const cams = await refreshVideoDeviceList(track);

      // Jika di laptop default terpilih kamera virtual/IR dan ada webcam fisik lain, otomatis pindah ke webcam fisik
      if (
        !options.explicitDeviceId &&
        track &&
        isVirtualOrIrCamera(track.label)
      ) {
        const physicalCam = cams.find((c) => !isVirtualOrIrCamera(c.label));
        if (physicalCam && physicalCam.deviceId) {
          stream.getTracks().forEach((t) => t.stop());
          stream = await navigator.mediaDevices.getUserMedia({
            video: { deviceId: { exact: physicalCam.deviceId } },
            audio: false,
          });
          setSelectedDeviceId(physicalCam.deviceId);
        }
      }

      const finalTrack = stream.getVideoTracks()[0];
      streamRef.current = stream;
      setActiveCameraLabel(finalTrack?.label || "Kamera Aktif");
      setFacingMode(nextFacing);
      setCameraActive(true);
    } catch (err) {
      stopCamera();
      setCameraError(getFriendlyCameraError(err));
    } finally {
      setStartingCamera(false);
    }
  }

  function handleSwitchCamera() {
    const nextFacing: FacingMode =
      facingMode === "user" ? "environment" : "user";
    void startCamera({ targetFacing: nextFacing });
  }

  function handleDeviceChange(nextDeviceId: string) {
    setSelectedDeviceId(nextDeviceId);
    if (cameraActive) {
      void startCamera({ explicitDeviceId: nextDeviceId });
    }
  }

  function handleCapturePhoto() {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
      setCameraError(
        "Stream kamera masih hitam/belum mengirim gambar. Coba pilih kamera lain di dropdown, tutup aplikasi kamera lain (Zoom/OBS), atau periksa penutup lensa laptop."
      );
      return;
    }

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    if (facingMode === "user") {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setCameraError("Gagal mengambil gambar dari kamera.");
          return;
        }
        const file = new File([blob], "selfie-absensi.jpg", {
          type: "image/jpeg",
        });
        clearCapturedPhoto();
        setCapturedFile(file);
        setCapturedPreviewUrl(URL.createObjectURL(blob));
        stopCamera();
      },
      "image/jpeg",
      0.92
    );
  }

  async function handleSubmitSelfie() {
    if (!selectedEvent || !gpsReading || !capturedFile) return;

    setSubmitting(true);
    setSubmitError(null);
    setSubmitSuccess(null);

    try {
      const supabase = createClient();
      const { path } = await uploadCompressedProofImage(supabase, {
        bucket: "attendance-proofs",
        userId,
        file: capturedFile,
      });

      const response = await fetch("/api/attendance/selfie", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventId: selectedEvent.id,
          latitude: gpsReading.latitude,
          longitude: gpsReading.longitude,
          proofPath: path,
        }),
      });

      const payload = (await response.json()) as {
        message?: string;
        error?: string;
        attendance?: AttendanceHistoryItem;
      };

      if (!response.ok) {
        setSubmitError(payload.error ?? "Gagal mengirim absensi selfie.");
        return;
      }

      setSubmitSuccess(
        payload.message ??
          "Absensi selfie berhasil dicatat dan otomatis disetujui."
      );
      clearCapturedPhoto();
      if (payload.attendance) {
        onAttendanceRecorded(payload.attendance);
      }
    } catch (err) {
      setSubmitError(
        toSafeErrorMessage(
          err,
          "Terjadi gangguan jaringan saat mengirim absensi."
        )
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="text-base font-bold text-bi-navy">
          Absensi Hadir (Foto Kamera di Lokasi Acara)
        </h2>
        <p className="mt-1 text-xs text-slate-600 sm:text-sm">
          Ambil foto langsung di lokasi menggunakan kamera depan atau belakang
          agar wajah dan suasana acara terlihat. Kamera hanya terbuka bila GPS
          Anda berada di dalam radius lokasi acara.
        </p>

        {submitSuccess && (
          <div
            role="status"
            className="mt-4 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <span>{submitSuccess}</span>
          </div>
        )}

        {eligibleEvents.length === 0 ? (
          <div className="mt-5 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
            Tidak ada kegiatan aktif yang perlu diabsen saat ini.
          </div>
        ) : (
          <div className="mt-5 space-y-5">
            {/* Pilih Kegiatan */}
            <div>
              <label className="block text-sm font-semibold text-slate-700">
                1. Pilih Kegiatan <span className="text-red-500">*</span>
              </label>
              <select
                value={selectedEventId}
                onChange={(e) => handleSelectEvent(e.target.value)}
                className="mt-1.5 block min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm focus:border-genbi-blue focus:outline-none"
              >
                {eligibleEvents.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.title} ({formatWibDateRange(ev.start_time, ev.end_time)})
                  </option>
                ))}
              </select>
              {selectedEvent && (
                <div className="mt-2 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="inline-flex items-center gap-1.5 text-xs text-slate-600">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-genbi-blue" />
                      <span>
                        {selectedEvent.location} · Radius maksimal{" "}
                        <strong>{selectedEvent.radius_meters} m</strong>
                      </span>
                    </p>

                    {(() => {
                      const mapsUrl = buildGoogleMapsUrl(
                        selectedEvent.latitude,
                        selectedEvent.longitude,
                        selectedEvent.location
                      );
                      if (!mapsUrl) return null;
                      return (
                        <a
                          href={mapsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-genbi-blue transition-colors hover:bg-blue-100 hover:text-bi-navy"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          <span>Buka Lokasi di Google Maps</span>
                        </a>
                      );
                    })()}
                  </div>

                  {isBeforeStart && (
                    <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                      <Clock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                      <span>
                        <strong>Absensi Belum Dibuka.</strong> Absensi selfie
                        hanya dapat dilakukan saat acara berlangsung, mulai{" "}
                        <strong>
                          {formatWibDateTime(selectedEvent.start_time)}
                        </strong>
                        .
                      </span>
                    </div>
                  )}

                  {isAfterEnd && (
                    <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
                      <Clock className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                      <span>
                        <strong>Waktu Absensi Telah Berakhir.</strong> Kegiatan
                        ini selesai pada{" "}
                        <strong>
                          {formatWibDateTime(selectedEvent.end_time)}
                        </strong>
                        .
                      </span>
                    </div>
                  )}

                  {isEventOpenNow && (
                    <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
                      <Clock className="h-3.5 w-3.5" />
                      <span>
                        Absensi sedang dibuka hingga{" "}
                        {formatWibDateTime(selectedEvent.end_time)}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Langkah 2: Cek Lokasi GPS */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-bold text-bi-navy">
                    2. Verifikasi Lokasi GPS
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Pastikan GPS perangkat aktif dan izinkan akses lokasi
                    browser.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={checkGpsLocation}
                  disabled={!isEventOpenNow || locating || !hasEventCoords}
                  className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-bi-navy px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-genbi-blue disabled:opacity-60"
                >
                  {locating ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Mencari Lokasi...</span>
                    </>
                  ) : gpsReading ? (
                    <>
                      <RefreshCw className="h-4 w-4 text-genbi-gold" />
                      <span>Perbarui Lokasi GPS</span>
                    </>
                  ) : (
                    <>
                      <Crosshair className="h-4 w-4 text-genbi-gold" />
                      <span>Cek Lokasi Saya</span>
                    </>
                  )}
                </button>
              </div>

              {!hasEventCoords && selectedEvent && (
                <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <span>
                    Panitia belum mengatur koordinat GPS untuk kegiatan ini.
                    Hubungi Admin untuk melengkapi titik lokasi kegiatan.
                  </span>
                </div>
              )}

              {gpsError && (
                <div
                  role="alert"
                  className="mt-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                  <span>{gpsError}</span>
                </div>
              )}

              {gpsReading && distanceMeters != null && selectedEvent && (
                <div
                  className={`mt-3 rounded-xl border px-3.5 py-3 text-xs ${
                    isWithinRadius
                      ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                      : "border-red-200 bg-red-50 text-red-800"
                  }`}
                >
                  <p className="font-bold">
                    {isWithinRadius
                      ? `Lokasi Sesuai! Jarak Anda ${formatDistanceMeters(distanceMeters)} dari titik acara (batas ${selectedEvent.radius_meters} m).`
                      : `Di Luar Area Acara! Jarak Anda ${formatDistanceMeters(distanceMeters)} dari titik acara (maksimal ${selectedEvent.radius_meters} m).`}
                  </p>
                  <p className="mt-1 opacity-85">
                    Koordinat Anda: {gpsReading.latitude.toFixed(6)},{" "}
                    {gpsReading.longitude.toFixed(6)} (akurasi &plusmn;
                    {Math.round(gpsReading.accuracy)} m)
                  </p>
                </div>
              )}
            </div>

            {/* Langkah 3: Kamera Selfie Depan/Belakang */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-bold text-bi-navy">
                    3. Ambil Foto Wajah di Lokasi Acara
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Foto harus diambil langsung melalui kamera (tidak bisa dari
                    galeri).
                  </p>
                </div>

                {isEventOpenNow && isWithinRadius && !capturedPreviewUrl && (
                  <div className="flex flex-wrap gap-2">
                    {cameraActive && (
                      <button
                        type="button"
                        onClick={handleSwitchCamera}
                        disabled={startingCamera}
                        className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <SwitchCamera className="h-4 w-4 text-genbi-blue" />
                        <span>
                          {facingMode === "user"
                            ? "Pakai Kamera Belakang"
                            : "Pakai Kamera Depan"}
                        </span>
                      </button>
                    )}

                    {!cameraActive && (
                      <button
                        type="button"
                        onClick={() =>
                          void startCamera({ targetFacing: facingMode })
                        }
                        disabled={startingCamera}
                        className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-genbi-blue px-4 py-2 text-xs font-bold text-white hover:bg-bi-navy disabled:opacity-60"
                      >
                        {startingCamera ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            <span>Membuka Kamera...</span>
                          </>
                        ) : (
                          <>
                            <Camera className="h-4 w-4" />
                            <span>Buka Kamera</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Pilihan Perangkat Kamera (berguna di Laptop yang punya >1 kamera / OBS Virtual Camera) */}
              {isEventOpenNow &&
                isWithinRadius &&
                cameraActive &&
                videoDevices.length > 1 &&
                !capturedPreviewUrl && (
                  <div className="mt-3">
                    <label className="block text-xs font-semibold text-slate-600">
                      Pilih Perangkat Kamera
                    </label>
                    <select
                      value={selectedDeviceId}
                      onChange={(e) => handleDeviceChange(e.target.value)}
                      className="mt-1 block min-h-[40px] w-full max-w-md rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-genbi-blue focus:outline-none"
                    >
                      {videoDevices.map((dev) => (
                        <option key={dev.deviceId} value={dev.deviceId}>
                          {dev.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

              {cameraError && (
                <div
                  role="alert"
                  className="mt-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                  <span>{cameraError}</span>
                </div>
              )}

              {submitError && (
                <div
                  role="alert"
                  className="mt-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                  <span>{submitError}</span>
                </div>
              )}

              {!isEventOpenNow || !isWithinRadius ? (
                <div className="mt-4 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-slate-500">
                  <Lock className="h-8 w-8 text-slate-400" />
                  <p className="mt-2 text-sm font-semibold text-slate-700">
                    {!isEventOpenNow
                      ? isBeforeStart
                        ? "Absensi Belum Dibuka"
                        : "Absensi Sudah Ditutup"
                      : "Kamera Terkunci"}
                  </p>
                  <p className="mt-1 max-w-sm text-xs">
                    {!isEventOpenNow && selectedEvent
                      ? isBeforeStart
                        ? `Kamera dan verifikasi GPS baru dibuka saat waktu kegiatan dimulai (${formatWibDateTime(selectedEvent.start_time)}).`
                        : `Kegiatan sudah berakhir pada ${formatWibDateTime(selectedEvent.end_time)}, sehingga absensi selfie tidak tersedia.`
                      : gpsReading
                        ? "Anda berada di luar radius lokasi acara, sehingga absensi tidak diizinkan."
                        : "Tekan tombol Cek Lokasi Saya terlebih dahulu untuk memastikan Anda berada di sekitar lokasi acara."}
                  </p>
                </div>
              ) : capturedPreviewUrl ? (
                <div className="mt-4 flex flex-col items-center space-y-4">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={capturedPreviewUrl}
                    alt="Pratinjau foto selfie absensi"
                    className="max-h-96 w-full max-w-md rounded-2xl border border-slate-200 object-cover shadow-sm"
                  />

                  <div className="flex w-full max-w-md flex-col gap-2.5 sm:flex-row">
                    <button
                      type="button"
                      onClick={() =>
                        void startCamera({
                          targetFacing: facingMode,
                          explicitDeviceId: selectedDeviceId || undefined,
                        })
                      }
                      disabled={submitting}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                    >
                      <RotateCcw className="h-4 w-4" />
                      <span>Foto Ulang</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleSubmitSelfie()}
                      disabled={submitting}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
                    >
                      {submitting ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>Mengirim...</span>
                        </>
                      ) : (
                        <>
                          <Send className="h-4 w-4" />
                          <span>Kirim Absensi Hadir</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              ) : cameraActive ? (
                <div className="mt-4 flex flex-col items-center space-y-3">
                  <div className="w-full max-w-md overflow-hidden rounded-2xl border-2 border-genbi-blue bg-black">
                    <video
                      ref={videoRef}
                      playsInline
                      autoPlay
                      muted
                      onLoadedMetadata={(e) => {
                        const vid = e.currentTarget;
                        void vid.play().catch(() => {});
                        if (vid.videoWidth > 0) {
                          setVideoReady(true);
                        }
                      }}
                      className={`aspect-[4/3] w-full object-cover ${
                        facingMode === "user" ? "-scale-x-100" : ""
                      }`}
                    />
                  </div>

                  {activeCameraLabel && (
                    <p className="text-[11px] text-slate-500">
                      Kamera aktif: <strong>{activeCameraLabel}</strong>
                    </p>
                  )}

                  {!videoReady && (
                    <p className="max-w-md text-center text-[11px] text-amber-700">
                      Jika tampilan kamera hitam di laptop: pastikan penutup
                      lensa (<em>privacy shutter</em>) terbuka, kamera tidak
                      dipakai aplikasi lain (Zoom/Meet/OBS), atau ganti
                      perangkat kamera jika muncul pilihan di atas.
                    </p>
                  )}

                  <button
                    type="button"
                    onClick={handleCapturePhoto}
                    className="inline-flex min-h-[48px] w-full max-w-md items-center justify-center gap-2 rounded-xl bg-bi-navy px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-genbi-blue"
                  >
                    <Camera className="h-5 w-5 text-genbi-gold" />
                    <span>Ambil Foto Selfie</span>
                  </button>
                </div>
              ) : (
                <div className="mt-4 rounded-xl border border-dashed border-emerald-300 bg-emerald-50/40 p-6 text-center text-xs text-slate-600">
                  Lokasi terverifikasi! Tekan <strong>Buka Kamera</strong> di
                  atas untuk mengambil foto diri di lokasi acara.
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
