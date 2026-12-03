import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import {
  formatWibDateLabel,
  getEventHariHStatus,
} from "@/lib/event-helpers";
import {
  getFirstZodErrorMessage,
  proofStoragePathSchema,
  sanitizedTextSchema,
  uuidStringSchema,
} from "@/lib/validation-schemas";

const leaveRequestSchema = z.object({
  eventId: uuidStringSchema,
  status: z.enum(["izin", "sakit"], {
    error: "Status pengajuan hanya boleh Izin atau Sakit.",
  }),
  notes: sanitizedTextSchema({
    min: 5,
    max: 1000,
    minMessage: "Alasan izin/sakit wajib diisi minimal 5 karakter.",
    maxMessage: "Alasan izin/sakit maksimal 1000 karakter.",
  }),
  proofPath: proofStoragePathSchema,
});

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

    const rawBody = await request.json().catch(() => null);
    const parsed = leaveRequestSchema.safeParse(rawBody);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: getFirstZodErrorMessage(
            parsed.error,
            "Data kegiatan, status izin/sakit, alasan (min. 5 karakter), dan foto surat bukti wajib diisi."
          ),
        },
        { status: 400 }
      );
    }

    const { eventId, status, notes, proofPath } = parsed.data;

    if (!proofPath.startsWith(`${user.id}/`)) {
      return NextResponse.json(
        { error: "Path file bukti tidak valid untuk akun Anda." },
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
        { error: "Akun Anda belum berstatus aktif untuk mengajukan izin/sakit." },
        { status: 403 }
      );
    }

    const { data: event } = await supabase
      .from("events")
      .select(
        "id, title, category, location, latitude, longitude, start_time, end_time, target_type, target_divisions"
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

    const now = new Date();
    const hariHStatus = getEventHariHStatus(
      event.start_time,
      event.end_time,
      now
    );

    if (hariHStatus === "before") {
      await cleanupUploadedProof();
      return NextResponse.json(
        {
          error: `Pengajuan Izin / Sakit untuk "${event.title}" hanya dapat diakses pada hari H (${formatWibDateLabel(event.start_time)}).`,
        },
        { status: 400 }
      );
    }

    if (hariHStatus === "after") {
      await cleanupUploadedProof();
      return NextResponse.json(
        {
          error: `Hari H kegiatan "${event.title}" telah berlalu (${formatWibDateLabel(event.end_time)}). Pengajuan izin/sakit sudah ditutup.`,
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

    // Cek apakah sudah ada catatan absensi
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
          error: `Anda sudah memiliki catatan absensi (${existingAttendance.status.toUpperCase()}) untuk kegiatan "${event.title}".`,
        },
        { status: 409 }
      );
    }

    const { data: inserted, error: insertError } = await supabase
      .from("attendances")
      .insert({
        event_id: event.id,
        user_id: user.id,
        status,
        method: "manual",
        proof_url: proofPath,
        notes,
        verification_status: "pending",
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
          { error: `Anda sudah memiliki catatan absensi untuk "${event.title}".` },
          { status: 409 }
        );
      }
      return NextResponse.json(
        {
          error:
            "Gagal menyimpan pengajuan izin/sakit. Silakan coba beberapa saat lagi.",
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      message: `Pengajuan ${status.toUpperCase()} untuk "${event.title}" berhasil dikirim dan menunggu verifikasi Admin.`,
      attendance: {
        ...inserted,
        event: {
          id: event.id,
          title: event.title,
          category: event.category,
          location: event.location,
          latitude: event.latitude,
          longitude: event.longitude,
          start_time: event.start_time,
          end_time: event.end_time,
        },
      },
    });
  } catch {
    return NextResponse.json(
      { error: "Terjadi kesalahan server saat mengirim pengajuan izin/sakit." },
      { status: 500 }
    );
  }
}

