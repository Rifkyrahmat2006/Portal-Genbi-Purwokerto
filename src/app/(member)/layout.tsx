import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  MemberNavShell,
  type MemberNavProfile,
} from "@/components/member/MemberNavShell";

function MemberLayoutSkeleton() {
  return (
    <div className="min-h-screen bg-[#F8FAFC] md:flex">
      <div className="hidden w-64 shrink-0 border-r border-slate-200 bg-white p-5 md:block">
        <div className="h-10 w-40 animate-pulse rounded-xl bg-slate-200" />
        <div className="mt-6 space-y-3">
          <div className="h-10 animate-pulse rounded-xl bg-slate-100" />
          <div className="h-10 animate-pulse rounded-xl bg-slate-100" />
          <div className="h-10 animate-pulse rounded-xl bg-slate-100" />
        </div>
      </div>
      <div className="flex-1 p-4 sm:p-6 md:p-8">
        <div className="mx-auto max-w-5xl space-y-4">
          <div className="h-24 animate-pulse rounded-2xl bg-slate-200/70" />
          <div className="h-48 animate-pulse rounded-2xl bg-slate-200/70" />
        </div>
      </div>
    </div>
  );
}

async function MemberLayoutLoader({
  children,
}: {
  children: React.ReactNode;
}) {
  await connection();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select(
      "id, nim, full_name, prodi_name, degree, division, avatar_url, role, status"
    )
    .eq("id", user.id)
    .maybeSingle();

  if (
    !profile ||
    profile.status === "pending" ||
    profile.status === "rejected"
  ) {
    redirect("/waiting-approval");
  }

  const navProfile: MemberNavProfile = profile;

  return <MemberNavShell profile={navProfile}>{children}</MemberNavShell>;
}

export default function MemberLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<MemberLayoutSkeleton />}>
      <MemberLayoutLoader>{children}</MemberLayoutLoader>
    </Suspense>
  );
}

