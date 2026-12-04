"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { DEGREES, parseBulkPrograms } from "@/lib/bulk-programs";
import { getCampus } from "@/lib/campuses";
import type { ActionResult } from "@/lib/action-result";
import {
  addDivision,
  addProgram,
  countDivisionMembers,
  deleteDivision,
  deleteFaculty,
  deleteProgram,
  importPrograms,
  renameDivision,
  renameFaculty,
  updateCampusProfile,
  updateProgram,
} from "@/server/actions/campus";
import type { CampusCatalog } from "@/server/services/campus";
import type { Campus } from "@/types/database";

const input =
  "min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm focus:border-genbi-blue focus:outline-none";
const primary =
  "inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-bi-navy px-4 text-sm font-semibold text-white hover:bg-genbi-blue disabled:opacity-60";
const ghost =
  "inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50";
const danger =
  "inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50";
const card = "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6";

const TABS = [
  { id: "prodi", label: "Fakultas & Prodi" },
  { id: "divisi", label: "Divisi" },
  { id: "profil", label: "Profil Komisariat" },
] as const;

type Run = <T>(work: () => Promise<ActionResult<T>>, success: string | ((data: T) => string), after?: () => void) => void;

export function CampusManagerClient({
  campus,
  data,
  isPusat,
}: {
  campus: Campus;
  data: CampusCatalog;
  isPusat: boolean;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("prodi");
  const [pending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const campusId = data.id;

  const run: Run = (work, success, after) => {
    setFeedback(null);
    startTransition(async () => {
      try {
        const result = await work();
        if (!result.ok) {
          setFeedback({ ok: false, text: result.error });
          return;
        }
        setFeedback({ ok: true, text: typeof success === "function" ? success(result.data) : success });
        after?.();
        router.refresh();
      } catch {
        setFeedback({ ok: false, text: "Terjadi gangguan jaringan. Silakan coba lagi." });
      }
    });
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-bi-navy">Kelola Kampus: {getCampus(campusId)?.shortName}</h1>
        <p className="mt-1 text-sm text-slate-600">
          Data di halaman ini dipakai pada registrasi, kegiatan, dan rapor.
        </p>
      </div>

      <div role="tablist" className="flex flex-wrap gap-2">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            className={tab === item.id ? primary : `${ghost} min-h-[44px] px-4 text-sm`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {feedback && (
        <p
          role={feedback.ok ? "status" : "alert"}
          className={`rounded-xl border px-4 py-3 text-sm ${
            feedback.ok ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-red-200 bg-red-50 text-red-800"
          }`}
        >
          {feedback.text}
        </p>
      )}

      {tab === "prodi" && <Programs data={data} run={run} pending={pending} />}
      {tab === "divisi" && <Divisions data={data} run={run} pending={pending} />}
      {tab === "profil" && <Profile campus={campus} campusId={campusId} isPusat={isPusat} run={run} pending={pending} />}
    </div>
  );
}

// ---------------------------------------------------------------- Fakultas & prodi

function Programs({ data, run, pending }: { data: CampusCatalog; run: Run; pending: boolean }) {
  const [faculty, setFaculty] = useState("");
  const [degree, setDegree] = useState<string>("S1");
  const [name, setName] = useState("");
  const [bulk, setBulk] = useState("");
  const preview = useMemo(() => parseBulkPrograms(bulk), [bulk]);

  return (
    <div className="space-y-5">
      <form
        className={card}
        onSubmit={(e) => {
          e.preventDefault();
          run(
            () => addProgram({ campusId: data.id, faculty, degree, name }),
            "Program studi ditambahkan.",
            () => setName("")
          );
        }}
      >
        <h2 className="text-base font-bold text-bi-navy">Tambah satu program studi</h2>
        <p className="mt-1 text-xs text-slate-500">Fakultas yang belum ada akan dibuat otomatis.</p>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-[1fr_8rem_1fr_auto]">
          <input
            className={input}
            list="daftar-fakultas"
            required
            value={faculty}
            onChange={(e) => setFaculty(e.target.value)}
            aria-label="Nama fakultas"
            placeholder="Nama fakultas"
          />
          <datalist id="daftar-fakultas">
            {data.faculties.map((f) => (
              <option key={f.id} value={f.name} />
            ))}
          </datalist>
          <select className={input} value={degree} onChange={(e) => setDegree(e.target.value)} aria-label="Jenjang">
            {DEGREES.map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
          <input
            className={input}
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-label="Nama program studi"
            placeholder="Nama program studi"
          />
          <button type="submit" disabled={pending} className={primary}>
            <Plus className="h-4 w-4" />
            Tambah
          </button>
        </div>
      </form>

      <form
        className={card}
        onSubmit={(e) => {
          e.preventDefault();
          run(
            () => importPrograms({ campusId: data.id, text: bulk }),
            (r) => `${r.added} program studi ditambahkan, ${r.newFaculties} fakultas baru, ${r.skipped} duplikat dilewati.`,
            () => setBulk("")
          );
        }}
      >
        <h2 className="text-base font-bold text-bi-navy">Tambah massal</h2>
        <p className="mt-1 text-xs text-slate-500">
          Satu baris satu program studi: <strong>Fakultas | Jenjang | Program Studi</strong>. Tiga kolom dari Excel bisa
          langsung ditempel.
        </p>
        <textarea
          className={`${input} mt-3 font-mono`}
          rows={7}
          value={bulk}
          onChange={(e) => setBulk(e.target.value)}
          aria-label="Daftar program studi"
          placeholder={"Fakultas Teknik | S1 | Informatika\nFakultas Teknik | S1 | Teknik Elektro"}
        />
        {bulk.trim() && (
          <div className="mt-3 text-sm">
            <p className="font-semibold text-slate-700">
              Siap diimpor: {preview.rows.length} baris
              {preview.duplicates > 0 && ` · ${preview.duplicates} duplikat dilewati`}
              {preview.errors.length > 0 && ` · ${preview.errors.length} baris bermasalah`}
            </p>
            {preview.errors.slice(0, 5).map((error) => (
              <p key={error.line} className="mt-1 text-xs text-red-700">
                Baris {error.line} ({error.text}): {error.reason}
              </p>
            ))}
            {preview.errors.length === 0 && (
              <ul className="mt-2 max-h-40 overflow-auto rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                {preview.rows.slice(0, 50).map((row) => (
                  <li key={`${row.faculty}-${row.degree}-${row.name}`}>
                    {row.faculty} · {row.degree} · {row.name}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        <button
          type="submit"
          disabled={pending || preview.rows.length === 0 || preview.errors.length > 0}
          className={`${primary} mt-3`}
        >
          Impor
        </button>
      </form>

      <div className="space-y-3">
        {data.faculties.length === 0 && (
          <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
            Belum ada fakultas. Registrasi untuk kampus ini ditandai &quot;Belum dibuka&quot;.
          </p>
        )}
        {data.faculties.map((f) => (
          <section key={f.id} className={card}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-bi-navy">
                {f.name} ({f.programs.length})
              </h3>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={pending}
                  className={ghost}
                  onClick={() => {
                    const next = window.prompt("Nama fakultas", f.name);
                    if (next && next !== f.name) run(() => renameFaculty(f.id, next), "Fakultas diperbarui.");
                  }}
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Ubah
                </button>
                <button
                  type="button"
                  disabled={pending}
                  className={danger}
                  aria-label={`Hapus ${f.name}`}
                  onClick={() => {
                    if (window.confirm(`Hapus ${f.name} beserta ${f.programs.length} program studinya?`)) {
                      run(() => deleteFaculty(f.id), "Fakultas dihapus.");
                    }
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Hapus
                </button>
              </div>
            </div>
            <ul className="mt-2 divide-y divide-slate-100">
              {f.programs.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-2 py-1.5 text-sm">
                  <span>
                    {p.degree} - {p.name}
                  </span>
                  <span className="flex shrink-0 gap-2">
                    <button
                      type="button"
                      disabled={pending}
                      className={ghost}
                      aria-label={`Ubah ${p.name}`}
                      onClick={() => {
                        const next = window.prompt("Nama program studi", p.name);
                        if (next && next !== p.name) {
                          run(() => updateProgram(p.id, { name: next, degree: p.degree }), "Program studi diperbarui.");
                        }
                      }}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={pending}
                      className={danger}
                      aria-label={`Hapus ${p.name}`}
                      onClick={() => {
                        if (window.confirm(`Hapus ${p.degree} ${p.name}?`)) {
                          run(() => deleteProgram(p.id), "Program studi dihapus.");
                        }
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- Divisi

function Divisions({ data, run, pending }: { data: CampusCatalog; run: Run; pending: boolean }) {
  const [name, setName] = useState("");
  const [removing, setRemoving] = useState<{ id: string; name: string; members: number } | null>(null);
  const [replacement, setReplacement] = useState("");

  return (
    <div className={card}>
      <form
        className="flex flex-col gap-3 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          run(
            () => addDivision({ campusId: data.id, name }),
            "Divisi ditambahkan.",
            () => setName("")
          );
        }}
      >
        <input
          className={input}
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-label="Nama divisi baru"
          placeholder="Nama divisi baru"
        />
        <button type="submit" disabled={pending} className={primary}>
          <Plus className="h-4 w-4" />
          Tambah
        </button>
      </form>

      <ul className="mt-4 divide-y divide-slate-100">
        {data.divisions.map((division) => (
          <li key={division.id} className="py-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-slate-800">{division.name}</span>
              <span className="flex shrink-0 gap-2">
                <button
                  type="button"
                  disabled={pending}
                  className={ghost}
                  onClick={() => {
                    const next = window.prompt("Nama divisi", division.name);
                    if (next && next !== division.name) {
                      run(() => renameDivision(division.id, next), "Nama divisi diperbarui, termasuk pada anggotanya.");
                    }
                  }}
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Ubah
                </button>
                <button
                  type="button"
                  disabled={pending || data.divisions.length < 2}
                  className={danger}
                  onClick={() => {
                    setReplacement("");
                    run(
                      () => countDivisionMembers(division.id),
                      (members) => {
                        setRemoving({ ...division, members });
                        return `${members} anggota berada di divisi ${division.name}.`;
                      }
                    );
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Hapus
                </button>
              </span>
            </div>

            {removing?.id === division.id && (
              <div className="mt-2 rounded-xl border border-red-200 bg-red-50 p-3">
                <p className="text-xs text-red-800">
                  {removing.members} anggota beserta target kegiatan, pengumuman, dan polling akan dipindahkan ke:
                </p>
                <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                  <select
                    className={input}
                    value={replacement}
                    onChange={(e) => setReplacement(e.target.value)}
                    aria-label="Divisi pengganti"
                  >
                    <option value="">-- Pilih divisi pengganti --</option>
                    {data.divisions
                      .filter((d) => d.id !== division.id)
                      .map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                  </select>
                  <button
                    type="button"
                    disabled={pending || !replacement}
                    className={danger}
                    onClick={() =>
                      run(
                        () => deleteDivision(division.id, replacement),
                        "Divisi dihapus dan anggotanya dipindahkan.",
                        () => setRemoving(null)
                      )
                    }
                  >
                    Pindahkan &amp; hapus
                  </button>
                  <button type="button" className={ghost} onClick={() => setRemoving(null)}>
                    Batal
                  </button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---------------------------------------------------------------- Profil komisariat

function Profile({
  campus,
  campusId,
  isPusat,
  run,
  pending,
}: {
  campus: Campus;
  campusId: string;
  isPusat: boolean;
  run: Run;
  pending: boolean;
}) {
  const [leader, setLeader] = useState(campus.leader_name ?? "");
  const [domains, setDomains] = useState((campus.email_domains ?? []).join(", "));
  const [latitude, setLatitude] = useState(String(campus.latitude ?? ""));
  const [longitude, setLongitude] = useState(String(campus.longitude ?? ""));
  const field = "block text-sm font-semibold text-slate-700";

  return (
    <form
      className={`${card} space-y-4`}
      onSubmit={(e) => {
        e.preventDefault();
        run(
          () =>
            updateCampusProfile({
              campusId,
              leader_name: leader,
              email_domains: domains.split(/[,\s]+/).filter(Boolean),
              latitude: Number(latitude),
              longitude: Number(longitude),
            }),
          "Profil komisariat disimpan."
        );
      }}
    >
      {!isPusat && <p className="text-sm text-amber-800">Hanya Super Admin pusat yang dapat mengubah bagian ini.</p>}
      <label className={field}>
        Nama ketua komisariat (tercetak di rapor)
        <input className={`${input} mt-1.5 font-normal`} disabled={!isPusat} value={leader} onChange={(e) => setLeader(e.target.value)} />
      </label>
      <label className={field}>
        Domain email mahasiswa
        <input
          className={`${input} mt-1.5 font-normal`}
          disabled={!isPusat}
          value={domains}
          onChange={(e) => setDomains(e.target.value)}
          placeholder="mhs.contoh.ac.id"
        />
        <span className="mt-1 block text-xs font-normal text-slate-500">
          Pisahkan dengan koma bila lebih dari satu. Bila kosong, email domain apa pun diterima.
        </span>
      </label>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className={field}>
          Latitude kampus
          <input className={`${input} mt-1.5 font-normal`} disabled={!isPusat} required value={latitude} onChange={(e) => setLatitude(e.target.value)} />
        </label>
        <label className={field}>
          Longitude kampus
          <input className={`${input} mt-1.5 font-normal`} disabled={!isPusat} required value={longitude} onChange={(e) => setLongitude(e.target.value)} />
        </label>
      </div>
      {isPusat && (
        <button type="submit" disabled={pending} className={primary}>
          Simpan
        </button>
      )}
    </form>
  );
}
