import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { parseCoordinatesFromText } from "@/lib/geo-helpers";
import {
  getFirstZodErrorMessage,
  sanitizedTextSchema,
} from "@/lib/validation-schemas";

const resolveMapSchema = z.object({
  input: sanitizedTextSchema({
    min: 1,
    max: 2000,
    minMessage: "Teks atau link Google Maps wajib diisi.",
    maxMessage: "Teks atau link Google Maps terlalu panjang.",
  }),
});

const ALLOWED_GOOGLE_HOSTS = new Set([
  "maps.app.goo.gl",
  "goo.gl",
  "maps.google.com",
  "www.google.com",
  "google.com",
  "g.co",
]);

function isAllowedGoogleMapsUrl(raw: string): URL | null {
  try {
    const url = new URL(raw.trim());
    if (url.protocol !== "https:" && url.protocol !== "http:") {
      return null;
    }
    const host = url.hostname.toLowerCase();
    if (
      ALLOWED_GOOGLE_HOSTS.has(host) ||
      host.endsWith(".google.com") ||
      host.endsWith(".google.co.id")
    ) {
      return url;
    }
    return null;
  } catch {
    return null;
  }
}

function extractPlaceNameFromUrl(urlString: string): string | null {
  try {
    const parsed = new URL(urlString);
    const placeMatch = parsed.pathname.match(/\/maps\/place\/([^/]+)/);
    if (placeMatch?.[1]) {
      return decodeURIComponent(placeMatch[1].replace(/\+/g, " ")).trim();
    }
    const queryParam = parsed.searchParams.get("q");
    if (queryParam && !/^-?\d+\.\d+\s*,\s*-?\d+\.\d+$/.test(queryParam)) {
      return queryParam.trim();
    }
    return null;
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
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
        { error: "Hanya admin aktif yang dapat menggunakan fitur ini." },
        { status: 403 }
      );
    }

    const rawBody = await request.json().catch(() => null);
    const parsed = resolveMapSchema.safeParse(rawBody);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: getFirstZodErrorMessage(
            parsed.error,
            "Teks atau link Google Maps wajib diisi."
          ),
        },
        { status: 400 }
      );
    }

    const rawInput = parsed.data.input;

    const directCoords = parseCoordinatesFromText(rawInput);
    if (directCoords) {
      return NextResponse.json({
        latitude: directCoords.latitude,
        longitude: directCoords.longitude,
        placeName: extractPlaceNameFromUrl(rawInput),
      });
    }

    const validUrl = isAllowedGoogleMapsUrl(rawInput);
    if (!validUrl) {
      return NextResponse.json(
        {
          error:
            "Link tidak dikenali. Tempel URL Google Maps (contoh: https://maps.app.goo.gl/...) atau angka koordinat.",
        },
        { status: 400 }
      );
    }

    const response = await fetch(validUrl.toString(), {
      method: "GET",
      redirect: "follow",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; PortalGenBIUMP/1.0; +https://onegenbi.site)",
        Accept: "text/html,application/xhtml+xml",
      },
    });

    const finalUrl = response.url || validUrl.toString();
    const urlCoords = parseCoordinatesFromText(finalUrl);
    if (urlCoords) {
      return NextResponse.json({
        latitude: urlCoords.latitude,
        longitude: urlCoords.longitude,
        resolvedUrl: finalUrl,
        placeName: extractPlaceNameFromUrl(finalUrl),
      });
    }

    const html = await response.text();
    const bodyCoords = parseCoordinatesFromText(html);
    if (bodyCoords) {
      return NextResponse.json({
        latitude: bodyCoords.latitude,
        longitude: bodyCoords.longitude,
        resolvedUrl: finalUrl,
        placeName: extractPlaceNameFromUrl(finalUrl),
      });
    }

    return NextResponse.json(
      {
        error:
          "Koordinat tidak ditemukan pada link Google Maps tersebut. Coba klik titik tempat di Google Maps hingga muncul pin merah, lalu salin URL-nya.",
      },
      { status: 422 }
    );
  } catch {
    return NextResponse.json(
      {
        error:
          "Gagal memproses link Google Maps. Periksa koneksi internet atau geser pin langsung di peta.",
      },
      { status: 500 }
    );
  }
}

