"use client";

import { useEffect, useRef, useState } from "react";
import type L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  ExternalLink,
  Layers,
  Loader2,
  MapPin,
  Search,
} from "lucide-react";
import { parseCoordinatesFromText } from "@/lib/geo-helpers";
import { SafeAppError, toSafeErrorMessage } from "@/lib/security-helpers";
import type { MapSearchResultItem } from "@/app/api/maps/search/route";

interface LocationMapPickerProps {
  latitude: number;
  longitude: number;
  radiusMeters: number;
  onChangeCoordinates: (lat: number, lng: number) => void;
  onSelectPlaceName?: (placeName: string) => void;
}

type TileMode = "street" | "satellite";

function looksLikeUrl(text: string): boolean {
  return /^https?:\/\//i.test(text.trim());
}

export function LocationMapPicker({
  latitude,
  longitude,
  radiusMeters,
  onChangeCoordinates,
  onSelectPlaceName,
}: LocationMapPickerProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const circleRef = useRef<L.Circle | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const leafletRef = useRef<typeof L | null>(null);

  const onChangeRef = useRef(onChangeCoordinates);
  useEffect(() => {
    onChangeRef.current = onChangeCoordinates;
  }, [onChangeCoordinates]);

  const [tileMode, setTileMode] = useState<TileMode>("street");
  const [searchQuery, setSearchQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<MapSearchResultItem[]>([]);
  const [searchInfo, setSearchInfo] = useState<string | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);

  // Inisialisasi peta Leaflet hanya di client
  useEffect(() => {
    let disposed = false;

    async function initMap() {
      if (!mapContainerRef.current || mapRef.current) return;
      const leaflet = (await import("leaflet")).default;
      if (disposed || !mapContainerRef.current) return;
      leafletRef.current = leaflet;

      const map = leaflet.map(mapContainerRef.current, {
        center: [latitude, longitude],
        zoom: 17,
        zoomControl: true,
      });

      const streetLayer = leaflet.tileLayer(
        "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
        {
          attribution: "&copy; OpenStreetMap",
          maxZoom: 19,
        }
      );
      streetLayer.addTo(map);
      tileLayerRef.current = streetLayer;

      const pinIcon = leaflet.divIcon({
        className: "genbi-map-pin",
        html: `<div style="display:flex;flex-direction:column;align-items:center;cursor:grab;">
          <svg width="34" height="42" viewBox="0 0 34 42" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M17 0C7.611 0 0 7.611 0 17C0 29.75 17 42 17 42C17 42 34 29.75 34 17C34 7.611 26.389 0 17 0Z" fill="#003366"/>
            <circle cx="17" cy="17" r="7" fill="#F59E0B" stroke="#FFFFFF" stroke-width="2.5"/>
          </svg>
        </div>`,
        iconSize: [34, 42],
        iconAnchor: [17, 40],
      });

      const marker = leaflet.marker([latitude, longitude], {
        draggable: true,
        icon: pinIcon,
      });
      marker.addTo(map);

      const circle = leaflet.circle([latitude, longitude], {
        radius: Math.max(10, radiusMeters),
        color: "#0066B3",
        weight: 2,
        fillColor: "#0066B3",
        fillOpacity: 0.16,
      });
      circle.addTo(map);

      marker.on("drag", (event) => {
        const pos = (event.target as L.Marker).getLatLng();
        circle.setLatLng(pos);
      });

      marker.on("dragend", (event) => {
        const pos = (event.target as L.Marker).getLatLng();
        circle.setLatLng(pos);
        onChangeRef.current(
          Number(pos.lat.toFixed(6)),
          Number(pos.lng.toFixed(6))
        );
      });

      map.on("click", (event: L.LeafletMouseEvent) => {
        const { lat, lng } = event.latlng;
        marker.setLatLng([lat, lng]);
        circle.setLatLng([lat, lng]);
        onChangeRef.current(Number(lat.toFixed(6)), Number(lng.toFixed(6)));
      });

      mapRef.current = map;
      markerRef.current = marker;
      circleRef.current = circle;

      window.setTimeout(() => {
        map.invalidateSize();
      }, 180);
    }

    void initMap();

    return () => {
      disposed = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        markerRef.current = null;
        circleRef.current = null;
        tileLayerRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sinkronisasi marker & radius jika koordinat diubah dari luar (GPS / paste / search)
  useEffect(() => {
    const map = mapRef.current;
    const marker = markerRef.current;
    const circle = circleRef.current;
    if (!map || !marker || !circle) return;

    const current = marker.getLatLng();
    const moved =
      Math.abs(current.lat - latitude) > 0.000001 ||
      Math.abs(current.lng - longitude) > 0.000001;

    if (moved) {
      marker.setLatLng([latitude, longitude]);
      circle.setLatLng([latitude, longitude]);
      map.panTo([latitude, longitude], { animate: true });
    }
    circle.setRadius(Math.max(10, radiusMeters));
  }, [latitude, longitude, radiusMeters]);

  function handleToggleTileMode() {
    const map = mapRef.current;
    const leaflet = leafletRef.current;
    if (!map || !leaflet) return;

    const nextMode: TileMode = tileMode === "street" ? "satellite" : "street";
    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }

    const nextLayer =
      nextMode === "satellite"
        ? leaflet.tileLayer(
            "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
            {
              attribution: "&copy; Esri World Imagery",
              maxZoom: 19,
            }
          )
        : leaflet.tileLayer(
            "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
            {
              attribution: "&copy; OpenStreetMap",
              maxZoom: 19,
            }
          );

    nextLayer.addTo(map);
    tileLayerRef.current = nextLayer;
    setTileMode(nextMode);
  }

  async function resolveUrlOrCoords(rawValue: string): Promise<boolean> {
    const direct = parseCoordinatesFromText(rawValue);
    if (direct) {
      onChangeCoordinates(
        Number(direct.latitude.toFixed(6)),
        Number(direct.longitude.toFixed(6))
      );
      mapRef.current?.setView([direct.latitude, direct.longitude], 17, {
        animate: true,
      });
      setSearchResults([]);
      setSearchError(null);
      setSearchInfo("Titik pin peta diperbarui dari koordinat/link Google Maps.");
      return true;
    }

    if (!looksLikeUrl(rawValue)) {
      return false;
    }

    setSearching(true);
    setSearchError(null);
    setSearchInfo(null);
    setSearchResults([]);

    try {
      const res = await fetch("/api/maps/resolve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ input: rawValue }),
      });
      const json = (await res.json()) as {
        latitude?: number;
        longitude?: number;
        placeName?: string | null;
        error?: string;
      };

      if (!res.ok || json.latitude == null || json.longitude == null) {
        setSearchError(
          json.error ?? "Gagal membaca titik lokasi dari link Google Maps."
        );
        return true;
      }

      onChangeCoordinates(
        Number(json.latitude.toFixed(6)),
        Number(json.longitude.toFixed(6))
      );
      mapRef.current?.setView([json.latitude, json.longitude], 17, {
        animate: true,
      });
      if (json.placeName && onSelectPlaceName) {
        onSelectPlaceName(json.placeName);
      }
      setSearchInfo(
        "Link Google Maps berhasil dibaca! Pin peta otomatis dipindahkan ke lokasi tersebut."
      );
      return true;
    } catch {
      setSearchError(
        "Gagal memproses link Google Maps. Periksa koneksi internet Anda."
      );
      return true;
    } finally {
      setSearching(false);
    }
  }

  async function handleSmartInputChange(nextVal: string) {
    setSearchQuery(nextVal);
    setSearchError(null);
    setSearchInfo(null);

    if (looksLikeUrl(nextVal) || parseCoordinatesFromText(nextVal)) {
      await resolveUrlOrCoords(nextVal);
    }
  }

  async function handleSearchPlace() {
    const q = searchQuery.trim();
    if (!q) return;

    const handledAsLink = await resolveUrlOrCoords(q);
    if (handledAsLink) return;

    setSearching(true);
    setSearchError(null);
    setSearchInfo(null);
    setSearchResults([]);

    try {
      const res = await fetch(`/api/maps/search?q=${encodeURIComponent(q)}`);
      const data = (await res.json()) as {
        results?: MapSearchResultItem[];
        error?: string;
      };

      if (!res.ok) {
        throw new SafeAppError(data.error ?? "Gagal mencari lokasi.");
      }

      const results = data.results ?? [];
      if (results.length === 0) {
        setSearchError(
          "Tempat spesifik tidak ditemukan di database peta terbuka. Gunakan tombol 'Buka Google Maps' di sebelah kanan lalu tempel link lokasinya ke kotak ini."
        );
      } else {
        setSearchResults(results);
      }
    } catch (err) {
      setSearchError(
        toSafeErrorMessage(
          err,
          "Pencarian lokasi gagal terhubung. Anda tetap dapat menempel link Google Maps atau menggeser pin di peta."
        )
      );
    } finally {
      setSearching(false);
    }
  }

  function handleSelectResult(item: MapSearchResultItem) {
    onChangeCoordinates(item.latitude, item.longitude);
    mapRef.current?.setView([item.latitude, item.longitude], 17, {
      animate: true,
    });
    if (item.title && onSelectPlaceName) {
      onSelectPlaceName(item.title);
    }
    setSearchResults([]);
    setSearchInfo(`Pin dipindahkan ke: ${item.title}`);
  }

  const googleMapsSearchHref = searchQuery.trim() && !looksLikeUrl(searchQuery)
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
        searchQuery.trim()
      )}`
    : `https://www.google.com/maps/@${latitude},${longitude},17z`;

  return (
    <div className="space-y-2.5">
      {/* Kotak Pintar: Cari Nama Tempat ATAU Tempel Link Google Maps */}
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => void handleSmartInputChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void handleSearchPlace();
              }
            }}
            placeholder="Cari tempat ATAU tempel link Google Maps (maps.app.goo.gl/...)"
            className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-white pr-3 pl-8 text-xs focus:border-genbi-blue focus:outline-none"
          />
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void handleSearchPlace()}
            disabled={searching || !searchQuery.trim()}
            className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-genbi-blue px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-bi-navy disabled:opacity-50 sm:flex-initial"
          >
            {searching ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Search className="h-3.5 w-3.5" />
            )}
            <span>Cari</span>
          </button>

          <a
            href={googleMapsSearchHref}
            target="_blank"
            rel="noopener noreferrer"
            title="Cari di Google Maps lalu salin & tempel link-nya ke kotak pencarian"
            className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-bi-navy hover:bg-slate-50"
          >
            <ExternalLink className="h-3.5 w-3.5 text-genbi-blue" />
            <span>Buka Google Maps</span>
          </a>
        </div>
      </div>

      {searchInfo && (
        <p className="text-[11px] font-medium text-emerald-700">
          {searchInfo}
        </p>
      )}

      {searchError && (
        <p className="text-[11px] font-medium text-rose-600">{searchError}</p>
      )}

      {searchResults.length > 0 && (
        <ul className="max-h-44 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-md">
          {searchResults.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => handleSelectResult(item)}
                className="flex w-full items-start gap-2 px-3 py-2 text-left text-xs hover:bg-blue-50/70"
              >
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-genbi-blue" />
                <div className="min-w-0">
                  <p className="truncate font-semibold text-slate-800">
                    {item.title}
                  </p>
                  <p className="truncate text-[11px] text-slate-500">
                    {item.subtitle}
                  </p>
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}

      {/* Kontainer Peta Interaktif */}
      <div className="relative overflow-hidden rounded-xl border border-slate-300 bg-slate-100">
        <div ref={mapContainerRef} className="z-0 h-64 w-full sm:h-72" />

        <button
          type="button"
          onClick={handleToggleTileMode}
          className="absolute top-2.5 right-2.5 z-[400] inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white/95 px-2.5 py-1 text-[11px] font-bold text-bi-navy shadow-sm backdrop-blur-xs hover:bg-white"
        >
          <Layers className="h-3.5 w-3.5 text-genbi-blue" />
          <span>{tileMode === "street" ? "Mode Satelit" : "Peta Jalan"}</span>
        </button>
      </div>

      <p className="text-[11px] leading-relaxed text-slate-600">
        Tip: Jika tempat spesifik (seperti kafe/butik/aula) tidak muncul saat
        dicari, klik <strong>Buka Google Maps</strong>, salin link bagikan (
        <code className="font-mono">maps.app.goo.gl/...</code>), lalu tempel di
        kotak atas — pin peta dan lingkaran radius{" "}
        <strong>{radiusMeters} meter</strong> langsung pindah otomatis.
      </p>
    </div>
  );
}
