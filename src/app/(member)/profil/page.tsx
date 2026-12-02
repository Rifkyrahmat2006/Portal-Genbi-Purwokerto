import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { MemberProfileClient } from "@/components/profile/MemberProfileClient";

export const metadata: Metadata = {
  title: "Profil & Rapor Evaluasi",
};

async function ProfileContentLoader() {
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const [{ data: profile }, { data: scoreRow }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase
      .from("v_member_scores")
      .select("total_score")
      .eq("user_id", user.id)
      .maybeSingle(),
  ]);

  if (
    !profile ||
    profile.status === "pending" ||
    profile.status === "rejected"
  ) {
    redirect("/waiting-approval");
  }

  return (
    <MemberProfileClient
      initialProfile={profile}
      totalScore={scoreRow ? Number(scoreRow.total_score) : 0}
    />
  );
}

export default function MemberProfilPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-36 animate-pulse rounded-2xl bg-slate-200/70" />
          <div className="h-52 animate-pulse rounded-2xl bg-slate-200/70" />
          <div className="h-52 animate-pulse rounded-2xl bg-slate-200/70" />
        </div>
      }
    >
      <ProfileContentLoader />
    </Suspense>
  );
}

