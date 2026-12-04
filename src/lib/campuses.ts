// Identitas tetap tiap kampus. Data yang bisa diubah (ketua, divisi, fakultas, domain email) ada di database.
export const CAMPUSES = [
  {
    id: "ump",
    shortName: "UMP",
    name: "Universitas Muhammadiyah Purwokerto",
    logo: "/icons/logo%20ump.png",
    latitude: -7.413611,
    longitude: 109.2725,
  },
  {
    id: "uinsaizu",
    shortName: "UIN Saizu",
    name: "UIN Prof. K.H. Saifuddin Zuhri Purwokerto",
    logo: "/icons/logo-uinsaizu.png",
    latitude: -7.4245,
    longitude: 109.2301,
  },
  {
    id: "unsoed",
    shortName: "Unsoed",
    name: "Universitas Jenderal Soedirman",
    logo: "/icons/logo-unsoed-resmi.png",
    latitude: -7.4041,
    longitude: 109.2474,
  },
] as const;

export type CampusId = (typeof CAMPUSES)[number]["id"];
export const CAMPUS_IDS = CAMPUSES.map((c) => c.id) as [CampusId, ...CampusId[]];

export const getCampus = (id: string | null | undefined) => CAMPUSES.find((c) => c.id === id) ?? null;

/** Label untuk data yang berlaku di semua kampus. */
export const JOINT_LABEL = "Gabungan (semua kampus)";
export const campusLabel = (id: string | null | undefined) => getCampus(id)?.shortName ?? "Gabungan";
export const komisariatName = (id: string | null | undefined) => {
  const campus = getCampus(id);
  return campus ? `GenBI Komisariat ${campus.shortName}` : "GenBI Purwokerto";
};
