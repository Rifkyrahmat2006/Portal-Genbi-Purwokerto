import Link from "next/link";
import { getCampus, komisariatName } from "@/lib/campuses";

interface AuthBrandHeaderProps {
  title: string;
  subtitle: string;
  campusId?: string | null;
}

export function AuthBrandHeader({ title, subtitle, campusId }: AuthBrandHeaderProps) {
  const campus = getCampus(campusId);
  return (
    <div className="flex flex-col items-center text-center">
      <Link
        href="/"
        className="group flex items-center gap-3 rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-genbi-blue"
      >
        {/* Logo GenBI */}
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/icons/logo%20genbi.png"
            alt="Logo GenBI"
            className="h-full w-full object-contain"
          />
        </div>
        {campus && (
          <>
            <span className="text-xl font-light text-slate-300">/</span>
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={campus.logo} alt={`Logo ${campus.name}`} className="h-full w-full object-contain" />
            </div>
          </>
        )}
      </Link>

      <div className="mt-4">
        <p className="text-xs font-semibold uppercase tracking-wider text-genbi-blue">
          Portal {komisariatName(campusId)} · KPwBI Purwokerto
        </p>
        <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-bi-navy">
          {title}
        </h1>
        <p className="mt-1 text-sm text-slate-600">{subtitle}</p>
      </div>
    </div>
  );
}
