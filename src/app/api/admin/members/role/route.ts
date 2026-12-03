import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import {
  getFirstZodErrorMessage,
  uuidStringSchema,
} from "@/lib/validation-schemas";
import type { UserRole } from "@/types/database";

const updateRoleSchema = z.object({
  memberId: uuidStringSchema,
  role: z.enum(["member", "admin", "super_admin"], {
    error: "Role anggota tidak valid.",
  }),
});

export async function PATCH(request: Request) {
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
        { error: "Hanya Super Admin aktif yang diizinkan mengubah role anggota." },
        { status: 403 }
      );
    }

    const rawBody = await request.json().catch(() => null);
    const parsed = updateRoleSchema.safeParse(rawBody);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: getFirstZodErrorMessage(
            parsed.error,
            "Parameter anggota atau role tidak valid."
          ),
        },
        { status: 400 }
      );
    }

    const { memberId, role: nextRole } = parsed.data;

    if (memberId === user.id && nextRole !== "super_admin") {
      return NextResponse.json(
        {
          error:
            "Anda tidak dapat menurunkan role Super Admin milik akun Anda sendiri.",
        },
        { status: 400 }
      );
    }

    const { data: updated, error } = await supabase
      .from("profiles")
      .update({ role: nextRole as UserRole })
      .eq("id", memberId)
      .select("id, role")
      .single();

    if (error || !updated) {
      return NextResponse.json(
        {
          error:
            "Gagal memperbarui role anggota. Pastikan data valid dan Anda memiliki akses Super Admin.",
        },
        { status: 400 }
      );
    }

    return NextResponse.json({ member: updated }, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: "Terjadi kesalahan saat memproses perubahan role." },
      { status: 500 }
    );
  }
}

