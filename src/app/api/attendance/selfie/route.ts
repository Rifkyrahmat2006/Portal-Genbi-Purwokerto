import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { formatWibDateTime } from "@/lib/event-helpers";
import { calculateDistanceMeters } from "@/lib/geo-helpers";

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Sesi login Anda telah berakhir. Silakan masuk kembali." },
        { status: 401 }
      );
    }

    const body = (await request.json().catch(() => null)) as {
      eventId?: unknown;
      latitude?: unknown;
      longitude?: unknown;
      proofPath?: unknown;
    } | null;

    const eventId = typeof body?.eventId === "string" ? body.eventId.trim() : "";
    const latitude =
      typeof body?.latitude === "number" ? body.latitude : Number.NaN;
    const longitude =
      typeof body?.longitude === "number" ? body.longitude : Number.NaN;
    const proofPath =
      typeof body?.proofPath === "string" ? body.proofPath.trim() : "";

    if (
      !eventId ||
      Number.isNaN(latitude) ||
      Number.isNaN(longitude) ||
      latitude < -90 ||
      latitude > 90 ||
      longitude < -180 ||
      longitude > 180 ||
      !proofPath
    ) {
      return NextResponse.json(
        { error: "Data lokasi GPS, kegiatan, atau foto selfie tidak lengkap." },
        { status: 400 }
      );
    }

    if (!proofPath.startsWith(`${user.id}/`)) {
      return NextResponse.json(
        { error: "Path foto bukti tidak valid untuk akun Anda." },
        { status: 403 }
      );
    }

    const cleanupUploadedProof = async () => {
      await supabase.storage
        .from("attendance-proofs")
        .remove([proofPath])
        .catch(() => {});
    };

    const { data: profile } = await supabase
      .from("profiles")
      .select("id, status, division")
      .eq("id", user.id)
      .maybeSingle();

    if (!profile || profile.status !== "active") {
      await cleanupUploadedProof();
      return NextResponse.json(
        { error: "Akun Anda belum berstatus aktif untuk melakukan absensi." },
        { status: 403 }
      );
    }

    const { data: event } = await supabase
      .from("events")
      .select(
        "id, title, category, location, latitude, longitude, radius_meters, start_time, end_time, target_type, target_divisions"
      )
      .eq("id", eventId)
      .maybeSingle();

    if (!event) {
      await cleanupUploadedProof();
      return NextResponse.json(
        { error: "Kegiatan tidak ditemukan." },
        { status: 404 }
      );
    }

    if (event.latitude == null || event.longitude == null) {
      await cleanupUploadedProof();
      return NextResponse.json(
        {
          error:
            "Panitia belum mengatur titik koordinat lokasi GPS untuk kegiatan ini.",
        },
        { status: 400 }
      );
    }

    const now = new Date();
    const startTime = new Date(event.start_time);
    const endTime = new Date(event.end_time);

    if (now < startTime) {
      await cleanupUploadedProof();
      return NextResponse.json(
        {
          error: `Absensi untuk "${event.title}" belum dibuka. Kegiatan dimulai pada ${formatWibDateTime(event.start_time)}.`,
        },
        { status: 400 }
      );
    }

    if (now > endTime) {
      await cleanupUploadedProof();
      return NextResponse.json(
        {
          error: `Waktu absensi untuk "${event.title}" telah berakhir pada ${formatWibDateTime(event.end_time)}.`,
        },
        { status: 400 }
      );
    }

    // Validasi target peserta
    if (event.target_type === "division") {
      if (!(event.target_divisions ?? []).includes(profile.division)) {
        await cleanupUploadedProof();
        return NextResponse.json(
          { error: "Kegiatan ini ditujukan khusus untuk divisi tertentu." },
          { status: 403 }
        );
      }
    } else if (event.target_type === "specific") {
      const { data: targetRow } = await supabase
        .from("event_targets")
        .select("event_id")
        .eq("event_id", event.id)
        .eq("user_id", user.id)
        .maybeSingle();

      if (!targetRow) {
        await cleanupUploadedProof();
        return NextResponse.json(
          { error: "Anda tidak termasuk peserta khusus kegiatan ini." },
          { status: 403 }
        );
      }
    }

    // Hitung ulang jarak di sisi server menggunakan rumus Haversine
    const distanceMeters = calculateDistanceMeters(
      latitude,
      longitude,
      event.latitude,
      event.longitude
    );

    if (distanceMeters > event.radius_meters) {
      await cleanupUploadedProof();
      return NextResponse.json(
        {
          error: `Anda berada di luar area lokasi acara (${Math.round(distanceMeters)} m dari titik acara, batas maksimal ${event.radius_meters} m). Absensi tidak diizinkan.`,
        },
        { status: 403 }
      );
    }

    // Cek apakah sudah pernah absen
    const { data: existingAttendance } = await supabase
      .from("attendances")
      .select("id, status")
      .eq("event_id", event.id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (existingAttendance) {
      await cleanupUploadedProof();
      return NextResponse.json(
        {
          error: `Anda sudah tercatat absen (${existingAttendance.status.toUpperCase()}) pada kegiatan "${event.title}".`,
        },
        { status: 409 }
      );
    }

    const roundedDistance = Number(distanceMeters.toFixed(2));
    const { data: inserted, error: insertError } = await supabase
      .from("attendances")
      .insert({
        event_id: event.id,
        user_id: user.id,
        status: "hadir",
        method: "selfie_gps",
        proof_url: proofPath,
        checkin_latitude: latitude,
        checkin_longitude: longitude,
        distance_meters: roundedDistance,
        verification_status: "approved",
        checked_in_at: now.toISOString(),
      })
      .select(
        "id, event_id, status, method, verification_status, checked_in_at, distance_meters, notes, admin_notes, proof_url"
      )
      .single();

    if (insertError || !inserted) {
      await cleanupUploadedProof();
      if (insertError?.code === "23505") {
        return NextResponse.json(
          { error: `Anda sudah tercatat absen pada kegiatan "${event.title}".` },
          { status: 409 }
        );
      }
      return NextResponse.json(
        {
          error: `Gagal mencatat absensi: ${insertError?.message ?? "Unknown error"}`,
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      message: `Absensi berhasil! Kehadiran Anda pada "${event.title}" (jarak ${Math.round(roundedDistance)} m) otomatis disetujui.`,
      attendance: {
        ...inserted,
        event: {
          id: event.id,
          title: event.title,
          category: event.category,
          location: event.location,
          start_time: event.start_time,
          end_time: event.end_time,
        },
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Terjadi kesalahan server saat memproses absensi selfie." },
      { status: 500 }
    );
  }
}

