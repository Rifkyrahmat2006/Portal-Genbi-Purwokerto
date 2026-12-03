import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  getFirstZodErrorMessage,
  pinOrPasswordSchema,
  uuidStringSchema,
} from "@/lib/validation-schemas";

const resetPinSchema = z.object({
  memberId: uuidStringSchema,
  newPin: pinOrPasswordSchema,
});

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

    const { data: callerProfile } = await supabase
      .from("profiles")
      .select("id, role, status")
      .eq("id", user.id)
      .maybeSingle();

    if (
      !callerProfile ||
      callerProfile.status !== "active" ||
      callerProfile.role !== "super_admin"
    ) {
      return NextResponse.json(
        { error: "Hanya Super Admin aktif yang diizinkan mereset PIN anggota." },
        { status: 403 }
      );
    }

    const rawBody = await request.json().catch(() => null);
    const parsed = resetPinSchema.safeParse(rawBody);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: getFirstZodErrorMessage(
            parsed.error,
            "Parameter reset PIN tidak valid."
          ),
        },
        { status: 400 }
      );
    }

    const { memberId, newPin } = parsed.data;

    if (memberId === user.id) {
      return NextResponse.json(
        {
          error:
            "Gunakan menu Profil & Rapor untuk mengubah PIN akun Anda sendiri.",
        },
        { status: 400 }
      );
    }

    const { data: targetProfile } = await supabase
      .from("profiles")
      .select("id, full_name, nim")
      .eq("id", memberId)
      .maybeSingle();

    if (!targetProfile) {
      return NextResponse.json(
        { error: "Data anggota tidak ditemukan." },
        { status: 404 }
      );
    }

    const adminClient = createAdminClient();
    if (!adminClient) {
      return NextResponse.json(
        {
          error:
            "Fitur Reset PIN belum aktif karena SUPABASE_SERVICE_ROLE_KEY belum diatur di environment server (.env.local).",
        },
        { status: 503 }
      );
    }

    const { error: resetError } =
      await adminClient.auth.admin.updateUserById(memberId, {
        password: newPin,
      });

    if (resetError) {
      return NextResponse.json(
        {
          error:
            "Gagal mereset PIN / Password anggota. Pastikan akun auth anggota masih tersedia.",
        },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: `PIN / Password login untuk ${targetProfile.full_name} (${targetProfile.nim}) berhasil direset.`,
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { error: "Terjadi kesalahan saat memproses reset PIN anggota." },
      { status: 500 }
    );
  }
}

