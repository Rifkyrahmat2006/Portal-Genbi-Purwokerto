import Link from "next/link";

interface AuthBrandHeaderProps {
  title: string;
  subtitle: string;
}

export function AuthBrandHeader({ title, subtitle }: AuthBrandHeaderProps) {
  return (
    <div className="flex flex-col items-center text-center">
      <Link
        href="/"
        className="group flex items-center gap-3 rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-genbi-blue"
      >
        {/* Logo Placeholder GenBI */}
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-bi-navy to-genbi-blue text-sm font-extrabold tracking-tight text-white shadow-sm ring-2 ring-genbi-gold/90">
          GenBI
        </div>
        <span className="text-slate-300 font-light text-xl">/</span>
        {/* Logo Placeholder UMP */}
        <div className="flex h-12 w-12 items-center justify-center rounded-xl border-2 border-bi-navy/20 bg-white text-sm font-extrabold tracking-tight text-bi-navy shadow-sm">
          UMP
        </div>
      </Link>

      <div className="mt-4">
        <p className="text-xs font-semibold uppercase tracking-wider text-genbi-blue">
          Portal GenBI Komisariat UMP · KPwBI Purwokerto
        </p>
        <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-bi-navy">
          {title}
        </h1>
        <p className="mt-1 text-sm text-slate-600">{subtitle}</p>
      </div>
    </div>
  );
}

