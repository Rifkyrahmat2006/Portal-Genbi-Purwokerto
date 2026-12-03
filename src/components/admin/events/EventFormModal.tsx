"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Crosshair,
  Loader2,
  MapPin,
  Save,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { umpAcademicData } from "@/lib/auth-helpers";
import {
  EVENT_CATEGORIES,
  EVENT_CATEGORY_LABELS,
  fromJakartaDatetimeLocal,
  toJakartaDatetimeLocal,
} from "@/lib/event-helpers";
import { parseCoordinatesFromText } from "@/lib/geo-helpers";
import type { EventCategory, Tables } from "@/types/database";

const LocationMapPicker = dynamic(
  () =>
    import("@/components/admin/events/LocationMapPicker").then(
      (mod) => mod.LocationMapPicker
    ),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-64 w-full items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-xs text-slate-500">
        Memuat peta interaktif...
      </div>
    ),
  }
);

export type AdminEventRow = Tables<"events">;

const DEFAULT_UMP_LAT = -7.413611;
const DEFAULT_UMP_LNG = 109.2725;

interface EventFormModalProps {
  initialEvent: AdminEventRow | null;
  currentUserId: string;
  onClose: () => void;
  onSaved: (saved: AdminEventRow, isEdit: boolean) => void;
}

export function EventFormModal({
  initialEvent,
  currentUserId,
  onClose,
  onSaved,
}: EventFormModalProps) {
  const isEdit = Boolean(initialEvent);

  const [title, setTitle] = useState(initialEvent?.title ?? "");
  const [description, setDescription] = useState(
    initialEvent?.description ?? ""
  );
  const [category, setCategory] = useState<EventCategory>(
    initialEvent?.category ?? "proker"
  );
  const [location, setLocation] = useState(initialEvent?.location ?? "");
  const [latitude, setLatitude] = useState(
    initialEvent?.latitude != null
      ? String(initialEvent.latitude)
      : String(DEFAULT_UMP_LAT)
  );
  const [longitude, setLongitude] = useState(
    initialEvent?.longitude != null
      ? String(initialEvent.longitude)
      : String(DEFAULT_UMP_LNG)
  );
  const [radiusMeters, setRadiusMeters] = useState(
    String(initialEvent?.radius_meters ?? 100)
  );
  const [mapsPaste, setMapsPaste] = useState("");
  const [showManualCoords, setShowManualCoords] = useState(false);
  const [locating, setLocating] = useState(false);

  const [startTime, setStartTime] = useState(
    toJakartaDatetimeLocal(initialEvent?.start_time)
  );
  const [endTime, setEndTime] = useState(
    toJakartaDatetimeLocal(initialEvent?.end_time)
  );
  const [isMandatory, setIsMandatory] = useState(
    initialEvent?.is_mandatory ?? true
  );
  const [pointsWeight, setPointsWeight] = useState(
    String(initialEvent?.points_weight ?? 10)
  );
  const [targetType, setTargetType] = useState<"all" | "division">(
    initialEvent?.target_type === "division" ? "division" : "all"
  );
  const [targetDivisions, setTargetDivisions] = useState<string[]>(
    initialEvent?.target_divisions ?? []
  );

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const numericLat = Number.isFinite(Number.parseFloat(latitude))
    ? Number.parseFloat(latitude)
    : DEFAULT_UMP_LAT;
  const numericLng = Number.isFinite(Number.parseFloat(longitude))
    ? Number.parseFloat(longitude)
    : DEFAULT_UMP_LNG;
  const numericRadius = Number.isFinite(Number.parseInt(radiusMeters, 10))
    ? Math.max(10, Number.parseInt(radiusMeters, 10))
    : 100;

  function toggleDivision(divName: string) {
    setTargetDivisions((prev) =>
      prev.includes(divName)
        ? prev.filter((item) => item !== divName)
        : [...prev, divName]
    );
  }

  async function handleMapsPasteChange(value: string) {
    setMapsPaste(value);
    const parsed = parseCoordinatesFromText(value);
    if (parsed) {
      setLatitude(parsed.latitude.toFixed(6));
      setLongitude(parsed.longitude.toFixed(6));
      setErrorMsg(null);
      return;
    }

    if (/^https?:\/\//i.test(value.trim())) {
      try {
        const res = await fetch("/api/maps/resolve", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ input: value.trim() }),
        });
        const json = (await res.json()) as {
          latitude?: number;
          longitude?: number;
        };
        if (res.ok && json.latitude != null && json.longitude != null) {
          setLatitude(json.latitude.toFixed(6));
          setLongitude(json.longitude.toFixed(6));
          setErrorMsg(null);
        }
      } catch {
        // Biarkan admin melihat pesan atau menggeser pin secara manual
      }
    }
  }

  function handleGetCurrentLocation() {
    setErrorMsg(null);
    if (typeof window !== "undefined" && !window.isSecureContext) {
      setErrorMsg(
        "Pengambilan lokasi GPS memerlukan koneksi HTTPS atau localhost."
      );
      return;
    }
    if (!("geolocation" in navigator)) {
      setErrorMsg("Browser Anda tidak mendukung fitur GPS (Geolocation).");
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(pos.coords.latitude.toFixed(6));
        setLongitude(pos.coords.longitude.toFixed(6));
        setLocating(false);
      },
      (err) => {
        setLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          setErrorMsg(
            "Izin lokasi GPS ditolak. Aktifkan izin lokasi di browser untuk mengambil koordinat."
          );
        } else {
          setErrorMsg(
            "Gagal mendapatkan koordinat GPS saat ini. Anda bisa menggeser pin langsung pada peta."
          );
        }
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMsg(null);

    if (!title.trim()) {
      setErrorMsg("Judul kegiatan wajib diisi.");
      return;
    }
    if (!location.trim()) {
      setErrorMsg("Nama lokasi kegiatan wajib diisi.");
      return;
    }

    const parsedLat = Number.parseFloat(latitude);
    const parsedLon = Number.parseFloat(longitude);
    if (
      Number.isNaN(parsedLat) ||
      Number.isNaN(parsedLon) ||
      parsedLat < -90 ||
      parsedLat > 90 ||
      parsedLon < -180 ||
      parsedLon > 180
    ) {
      setErrorMsg(
        "Pilih titik lokasi pada peta agar koordinat absensi valid."
      );
      return;
    }

    const parsedRadius = Number.parseInt(radiusMeters, 10);
    if (Number.isNaN(parsedRadius) || parsedRadius < 10 || parsedRadius > 5000) {
      setErrorMsg("Radius toleransi lokasi harus antara 10 hingga 5000 meter.");
      return;
    }

    if (!startTime || !endTime) {
      setErrorMsg("Waktu mulai dan waktu selesai wajib diisi.");
      return;
    }

    const startIso = fromJakartaDatetimeLocal(startTime);
    const endIso = fromJakartaDatetimeLocal(endTime);
    if (new Date(endIso) <= new Date(startIso)) {
      setErrorMsg("Waktu selesai harus lebih akhir daripada waktu mulai.");
      return;
    }

    if (targetType === "division" && targetDivisions.length === 0) {
      setErrorMsg("Pilih minimal 1 divisi target.");
      return;
    }

    const parsedWeight = Number.parseInt(pointsWeight, 10);
    const payload = {
      title: title.trim(),
      description: description.trim() || null,
      category,
      location: location.trim(),
      latitude: parsedLat,
      longitude: parsedLon,
      radius_meters: parsedRadius,
      start_time: startIso,
      end_time: endIso,
      is_mandatory: isMandatory,
      points_weight: Number.isNaN(parsedWeight) ? 10 : Math.max(1, parsedWeight),
      target_type: targetType,
      target_divisions: targetType === "division" ? targetDivisions : [],
    };

    setSaving(true);
    try {
      const supabase = createClient();

      if (isEdit && initialEvent) {
        const { data, error } = await supabase
          .from("events")
          .update(payload)
          .eq("id", initialEvent.id)
          .select("*")
          .single();

        if (error || !data) {
          setErrorMsg(
            `Gagal memperbarui kegiatan: ${error?.message ?? "Unknown error"}`
          );
          return;
        }
        onSaved(data, true);
      } else {
        const { data, error } = await supabase
          .from("events")
          .insert({
            ...payload,
            created_by: currentUserId,
          })
          .select("*")
          .single();

        if (error || !data) {
          setErrorMsg(
            `Gagal membuat kegiatan: ${error?.message ?? "Unknown error"}`
          );
          return;
        }
        onSaved(data, false);
      }
    } catch {
      setErrorMsg("Terjadi gangguan koneksi saat menyimpan kegiatan.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h2 className="text-lg font-bold text-bi-navy">
            {isEdit ? "Edit Kegiatan" : "Buat Kegiatan Baru"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup form"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex-1 space-y-4 overflow-y-auto p-5"
        >
          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div>
            <label className="block text-sm font-semibold text-slate-700">
              Judul Kegiatan <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Rapat Koordinasi Proker Pendidikan"
              className="mt-1.5 block min-h-[44px] w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-genbi-blue focus:outline-none focus:ring-2 focus:ring-genbi-blue/20"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-semibold text-slate-700">
                Kategori
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as EventCategory)}
                className="mt-1.5 block min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm focus:border-genbi-blue focus:outline-none"
              >
                {EVENT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {EVENT_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700">
                Nama Lokasi <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Aula AK Anshori UMP"
                className="mt-1.5 block min-h-[44px] w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-genbi-blue focus:outline-none"
              />
            </div>
          </div>

          {/* Pemilih Titik Lokasi Interaktif (Drag & Drop Pin di Peta) */}
          <div className="space-y-3 rounded-2xl border border-blue-200/80 bg-blue-50/40 p-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-genbi-blue" />
                <p className="text-sm font-bold text-bi-navy">
                  Pilih Titik Lokasi di Peta
                </p>
              </div>
              <button
                type="button"
                onClick={handleGetCurrentLocation}
                disabled={locating}
                className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl bg-bi-navy px-3 py-1.5 text-xs font-semibold text-white hover:bg-genbi-blue disabled:opacity-60"
              >
                {locating ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Mengambil GPS...</span>
                  </>
                ) : (
                  <>
                    <Crosshair className="h-3.5 w-3.5 text-genbi-gold" />
                    <span>Ambil Lokasi Saya Saat Ini</span>
                  </>
                )}
              </button>
            </div>

            <LocationMapPicker
              latitude={numericLat}
              longitude={numericLng}
              radiusMeters={numericRadius}
              onChangeCoordinates={(lat, lng) => {
                setLatitude(String(lat));
                setLongitude(String(lng));
              }}
              onSelectPlaceName={(placeName) => {
                if (!location.trim()) {
                  setLocation(placeName);
                }
              }}
            />

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:items-center">
              <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs">
                <p className="text-[11px] font-medium text-slate-500">
                  Koordinat Pin Terpilih
                </p>
                <p className="mt-0.5 font-mono font-bold text-bi-navy">
                  {numericLat.toFixed(6)}, {numericLng.toFixed(6)}
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Radius Toleransi Absensi (meter){" "}
                  <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  min={10}
                  max={5000}
                  required
                  value={radiusMeters}
                  onChange={(e) => setRadiusMeters(e.target.value)}
                  className="mt-1 block min-h-[40px] w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-bi-navy focus:border-genbi-blue focus:outline-none"
                />
              </div>
            </div>

            <div>
              <button
                type="button"
                onClick={() => setShowManualCoords((prev) => !prev)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-genbi-blue hover:text-bi-navy"
              >
                {showManualCoords ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
                <span>
                  Atau tempel link Google Maps / ubah koordinat manual
                </span>
              </button>

              {showManualCoords && (
                <div className="mt-2.5 space-y-2.5 rounded-xl border border-slate-200 bg-white p-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600">
                      Tempel Link Google Maps / Koordinat
                    </label>
                    <input
                      type="text"
                      value={mapsPaste}
                      onChange={(e) => handleMapsPasteChange(e.target.value)}
                      placeholder="Contoh: -7.413611, 109.272500 atau URL Google Maps"
                      className="mt-1 block min-h-[38px] w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-genbi-blue focus:outline-none"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600">
                        Latitude
                      </label>
                      <input
                        type="text"
                        value={latitude}
                        onChange={(e) => setLatitude(e.target.value)}
                        className="mt-1 block min-h-[38px] w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs focus:border-genbi-blue focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600">
                        Longitude
                      </label>
                      <input
                        type="text"
                        value={longitude}
                        onChange={(e) => setLongitude(e.target.value)}
                        className="mt-1 block min-h-[38px] w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs focus:border-genbi-blue focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-semibold text-slate-700">
                Waktu Mulai (WIB) <span className="text-red-500">*</span>
              </label>
              <input
                type="datetime-local"
                required
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="mt-1.5 block min-h-[44px] w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-genbi-blue focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700">
                Waktu Selesai (WIB) <span className="text-red-500">*</span>
              </label>
              <input
                type="datetime-local"
                required
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="mt-1.5 block min-h-[44px] w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-genbi-blue focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-semibold text-slate-700">
                Sifat Kegiatan
              </label>
              <select
                value={isMandatory ? "mandatory" : "optional"}
                onChange={(e) => setIsMandatory(e.target.value === "mandatory")}
                className="mt-1.5 block min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm focus:border-genbi-blue focus:outline-none"
              >
                <option value="mandatory">Wajib</option>
                <option value="optional">Opsional</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700">
                Bobot Poin
              </label>
              <input
                type="number"
                min={1}
                max={100}
                value={pointsWeight}
                onChange={(e) => setPointsWeight(e.target.value)}
                className="mt-1.5 block min-h-[44px] w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-genbi-blue focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-700">
              Target Peserta
            </label>
            <div className="mt-1.5 flex gap-3">
              <label className="flex min-h-[44px] flex-1 cursor-pointer items-center gap-2 rounded-xl border border-slate-300 px-3.5 py-2 text-sm">
                <input
                  type="radio"
                  name="target_type"
                  checked={targetType === "all"}
                  onChange={() => setTargetType("all")}
                  className="accent-bi-navy"
                />
                <span>Semua Anggota</span>
              </label>
              <label className="flex min-h-[44px] flex-1 cursor-pointer items-center gap-2 rounded-xl border border-slate-300 px-3.5 py-2 text-sm">
                <input
                  type="radio"
                  name="target_type"
                  checked={targetType === "division"}
                  onChange={() => setTargetType("division")}
                  className="accent-bi-navy"
                />
                <span>Divisi Tertentu</span>
              </label>
            </div>

            {targetType === "division" && (
              <div className="mt-3 grid grid-cols-1 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-2">
                {umpAcademicData.divisi_genbi.map((div) => (
                  <label
                    key={div.kode}
                    className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700"
                  >
                    <input
                      type="checkbox"
                      checked={targetDivisions.includes(div.nama)}
                      onChange={() => toggleDivision(div.nama)}
                      className="h-4 w-4 accent-bi-navy"
                    />
                    <span>{div.nama}</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-700">
              Deskripsi / Catatan Kegiatan
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Dresscode, agenda singkat, atau informasi tambahan..."
              className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-genbi-blue focus:outline-none"
            />
          </div>

          <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-bi-navy px-5 py-2 text-sm font-semibold text-white hover:bg-genbi-blue disabled:opacity-60"
            >
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Menyimpan...</span>
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" />
                  <span>{isEdit ? "Simpan Perubahan" : "Simpan Kegiatan"}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
