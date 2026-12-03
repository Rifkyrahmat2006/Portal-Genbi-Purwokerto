import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import {
  getFirstZodErrorMessage,
  sanitizedTextSchema,
} from "@/lib/validation-schemas";

const mapSearchQuerySchema = z.object({
  q: sanitizedTextSchema({
    min: 0,
    max: 120,
    maxMessage: "Kata kunci pencarian lokasi maksimal 120 karakter.",
  }),
});

export interface MapSearchResultItem {
  id: string;
  title: string;
  subtitle: string;
  latitude: number;
  longitude: number;
}

interface PhotonFeature {
  geometry?: { coordinates?: [number, number] };
  properties?: {
    osm_id?: number;
    name?: string;
    street?: string;
    city?: string;
    county?: string;
    state?: string;
  };
}

interface NominatimItem {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
}

export async function GET(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Sesi login tidak ditemukan." },
        { status: 401 }
      );
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("role, status")
      .eq("id", user.id)
      .maybeSingle();

    if (
      !profile ||
      profile.status !== "active" ||
      (profile.role !== "admin" && profile.role !== "super_admin")
    ) {
      return NextResponse.json(
        { error: "Hanya admin aktif yang dapat mencari lokasi." },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(request.url);
    const parsed = mapSearchQuerySchema.safeParse({
      q: searchParams.get("q") ?? "",
    });

    if (!parsed.success) {
      return NextResponse.json(
        { error: getFirstZodErrorMessage(parsed.error, "Query lokasi tidak valid.") },
        { status: 400 }
      );
    }

    const q = parsed.data.q;

    if (q.length < 2) {
      return NextResponse.json({ results: [] });
    }

    // Gabungkan Photon (dengan bias lokasi Purwokerto/Banyumas) + Nominatim Indonesia
    const photonUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(
      q
    )}&lat=-7.424&lon=109.239&limit=6&lang=default`;
    const nominatimUrl = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&countrycodes=id&viewbox=108.9,-7.1,109.6,-7.7&q=${encodeURIComponent(
      q
    )}`;

    const [photonRes, nominatimRes] = await Promise.allSettled([
      fetch(photonUrl, {
        headers: { Accept: "application/json" },
        cache: "no-store",
      }),
      fetch(nominatimUrl, {
        headers: {
          Accept: "application/json",
          "User-Agent": "PortalGenBIUMP/1.0 (https://onegenbi.site)",
          "Accept-Language": "id,en",
        },
        cache: "no-store",
      }),
    ]);

    const combined: MapSearchResultItem[] = [];
    const seenCoords = new Set<string>();

    const pushUnique = (item: MapSearchResultItem) => {
      const key = `${item.latitude.toFixed(4)},${item.longitude.toFixed(4)}`;
      if (seenCoords.has(key)) return;
      seenCoords.add(key);
      combined.push(item);
    };

    if (photonRes.status === "fulfilled" && photonRes.value.ok) {
      const json = (await photonRes.value.json()) as {
        features?: PhotonFeature[];
      };
      for (const feat of json.features ?? []) {
        const coords = feat.geometry?.coordinates;
        if (!coords || coords.length < 2) continue;
        const lng = coords[0];
        const lat = coords[1];
        const props = feat.properties ?? {};
        const title = props.name || props.street || q;
        const subtitle = [props.street, props.city, props.county, props.state]
          .filter(Boolean)
          .join(", ");
        pushUnique({
          id: `photon-${props.osm_id ?? `${lat}-${lng}`}`,
          title,
          subtitle: subtitle || `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
          latitude: Number(lat.toFixed(6)),
          longitude: Number(lng.toFixed(6)),
        });
      }
    }

    if (nominatimRes.status === "fulfilled" && nominatimRes.value.ok) {
      const list = (await nominatimRes.value.json()) as NominatimItem[];
      for (const item of list) {
        const lat = Number.parseFloat(item.lat);
        const lng = Number.parseFloat(item.lon);
        if (Number.isNaN(lat) || Number.isNaN(lng)) continue;
        const parts = item.display_name.split(",");
        pushUnique({
          id: `nom-${item.place_id}`,
          title: parts[0]?.trim() || item.display_name,
          subtitle: parts.slice(1, 4).join(",").trim() || item.display_name,
          latitude: Number(lat.toFixed(6)),
          longitude: Number(lng.toFixed(6)),
        });
      }
    }

    return NextResponse.json({ results: combined.slice(0, 8) });
  } catch {
    return NextResponse.json(
      { error: "Gagal mencari lokasi. Coba tempel link Google Maps." },
      { status: 500 }
    );
  }
}

