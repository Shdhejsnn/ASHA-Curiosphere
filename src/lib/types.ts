export type Role = "asha" | "anm" | "facilitator" | "cho" | "mo";

export const ROLE_LABELS: Record<Role, { en: string; hi: string }> = {
  asha: { en: "ASHA", hi: "आशा" },
  anm: { en: "ANM", hi: "एएनएम" },
  facilitator: { en: "ASHA Facilitator", hi: "आशा संगिनी" },
  cho: { en: "Community Health Officer", hi: "सीएचओ" },
  mo: { en: "Medical Officer", hi: "चिकित्सा अधिकारी" },
};

export interface AppUser {
  id: string;
  role: Role;
  name: string;
  phone: string | null;
  language: string;
  village_id: string | null;
  supervisor_id: string | null;
}

export interface Village {
  id: string;
  name: string;
  hamlet: string | null;
  sub_centre: string;
  phc: string;
  block: string;
  district: string;
  state: string;
}

export interface Member {
  id: string;
  household_id: string;
  name: string;
  sex: "F" | "M" | "O" | null;
  date_of_birth: string | null;
  age_years: number | null;
  relation_to_head: string | null;
  residence_status: string;
  is_pregnant: boolean;
  lmp_date: string | null;
}

export interface Household {
  id: string;
  household_no: number;
  head_name: string;
  landmark: string | null;
  phone: string | null;
  members: Member[];
}
