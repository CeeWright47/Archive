import { supabase } from "@/lib/supabase";

import {
    type BottomFit,
    type Cuffing,
    type Length,
    type OuterwearFit,
    type TopFit,
} from "./fitVocabulary";
import type { Units } from "./units";

// ---------- Types ----------

export const BUILD_OPTIONS = [
  "Slim",
  "Athletic",
  "Average",
  "Stocky",
  "Broad",
  "Tall",
] as const;
export type Build = (typeof BUILD_OPTIONS)[number];

export const GENDER_OPTIONS = ["Female", "Male", "Prefer not to say"] as const;
export type Gender = (typeof GENDER_OPTIONS)[number];

// Lowercase letters/digits/underscores, 3-20 chars, starting with a letter —
// mirrored by the `user_profile_username_format` check constraint in
// supabase/migrations/202610240001_add_username.sql. Keep these in sync.
export const USERNAME_PATTERN = /^[a-z][a-z0-9_]{2,19}$/;

export const LETTER_SIZES = ["XS", "S", "M", "L", "XL", "XXL"] as const;
export type LetterSize = (typeof LETTER_SIZES)[number];

export const SHOE_WIDTHS = ["D", "E", "EE"] as const;
export type ShoeWidth = (typeof SHOE_WIDTHS)[number];

// Retained only to read budgets saved before the switch to exact dollar
// entry — new writes always store a plain number.
export const BUDGET_TIERS = ["$", "$$", "$$$", "$$$$"] as const;
export type BudgetTier = (typeof BUDGET_TIERS)[number];
const LEGACY_BUDGET_TIER_AMOUNTS: Record<BudgetTier, number> = {
  $: 25,
  $$: 100,
  $$$: 225,
  $$$$: 400,
};

export const CLIMATE_ZONES = [
  "Hot / humid",
  "Warm",
  "Temperate",
  "Cool",
  "Cold",
] as const;
export type ClimateZone = (typeof CLIMATE_ZONES)[number];

export const BUDGET_CATEGORIES = [
  "Tops",
  "Bottoms",
  "Shoes",
  "Outerwear",
] as const;
export type BudgetCategory = (typeof BUDGET_CATEGORIES)[number];

export interface Sizes {
  tops: {
    letter: LetterSize | null;
    neck: number | null;
    sleeve: number | null;
  };
  bottoms: { waist: number | null; inseam: number | null };
  // `size` is the person's primary shoe size. When gender is "Female",
  // it holds the US women's size and `sizeMens` holds the US men's
  // equivalent alongside it; for everyone else only `size` is shown/used.
  shoes: { size: number | null; sizeMens: number | null; width: ShoeWidth | null };
  outerwear: { letter: LetterSize | null };
  dresses: { size: number | null };
}

export interface UserProfile {
  plan: Plan;
  name: string | null;
  username: string | null;
  mobile: string | null;
  heightCm: number | null;
  weightKg: number | null;
  birthYear: number | null;
  build: Build | null;
  gender: Gender | null;
  sizes: Sizes;
}

export interface FitPreferences {
  tops: TopFit[];
  bottoms: BottomFit[];
  outerwear: OuterwearFit[];
  cuffing: Cuffing | null;
  length: Length | null;
}

export interface ColorPreferences {
  worn: string[];
  avoid: string[];
}

export interface Preferences {
  styleText: string | null;
  fit: FitPreferences;
  colors: ColorPreferences;
  occasions: string[];
  stores: string[];
  /** Typical spend per category, in whole dollars. */
  budget: Partial<Record<BudgetCategory, number>>;
  units: Units;
  climate: {
    zone: ClimateZone | null;
    city: string | null;
    lat: number | null;
    lon: number | null;
  };
  autoTag: boolean;
  autoAssess: boolean;
  onboardingCompleted: boolean;
  assessmentPaywallShown: boolean;
}

export type Plan = "free" | "pro" | "lifetime";

export interface StyleProfile {
  id: string;
  rank: string;
  headline: string;
  read: string;
  pillars: string[];
  direction: string;
  activity: string;
}

export interface StyleAssessmentRecord {
  id: string;
  profiles: StyleProfile[];
  sharedPieces: string[];
  inputsHash: string | null;
  createdAt: string;
}

// ---------- Defaults ----------

export const EMPTY_SIZES: Sizes = {
  tops: { letter: null, neck: null, sleeve: null },
  bottoms: { waist: null, inseam: null },
  shoes: { size: null, sizeMens: null, width: null },
  outerwear: { letter: null },
  dresses: { size: null },
};

export const EMPTY_PROFILE: UserProfile = {
  plan: "free",
  name: null,
  username: null,
  mobile: null,
  heightCm: null,
  weightKg: null,
  birthYear: null,
  build: null,
  gender: null,
  sizes: EMPTY_SIZES,
};

export const EMPTY_PREFERENCES: Preferences = {
  styleText: null,
  fit: { tops: [], bottoms: [], outerwear: [], cuffing: null, length: null },
  colors: { worn: [], avoid: [] },
  occasions: [],
  stores: [],
  budget: {},
  units: "imperial",
  climate: { zone: null, city: null, lat: null, lon: null },
  autoTag: true,
  autoAssess: false,
  onboardingCompleted: false,
  assessmentPaywallShown: false,
};

// ---------- Row shapes & validation ----------

type Json = Record<string, unknown>;

function obj(value: unknown): Json {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Json)
    : {};
}

function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function str(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function strArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((v): v is string => typeof v === "string")
    : [];
}

function oneOf<T extends string>(
  value: unknown,
  options: readonly T[],
): T | null {
  return typeof value === "string" &&
    (options as readonly string[]).includes(value)
    ? (value as T)
    : null;
}

function manyOf<T extends string>(value: unknown, options: readonly T[]): T[] {
  return strArray(value).filter((v): v is T =>
    (options as readonly string[]).includes(v),
  );
}

interface UserProfileRow {
  plan: string | null;
  name: string | null;
  username: string | null;
  mobile: string | null;
  body_info: unknown;
  sizes: unknown;
}

function mapUserProfile(row: UserProfileRow): UserProfile {
  const body = obj(row.body_info);
  const sizes = obj(row.sizes);
  const tops = obj(sizes.tops);
  const bottoms = obj(sizes.bottoms);
  const shoes = obj(sizes.shoes);
  const outerwear = obj(sizes.outerwear);
  const dresses = obj(sizes.dresses);
  return {
    plan: oneOf(row.plan, ["free", "pro", "lifetime"] as const) ?? "free",
    name: row.name,
    username: row.username,
    mobile: row.mobile,
    heightCm: num(body.height_cm),
    weightKg: num(body.weight_kg),
    birthYear: num(body.birth_year),
    build: oneOf(body.build, BUILD_OPTIONS),
    gender: oneOf(body.gender, GENDER_OPTIONS),
    sizes: {
      tops: {
        letter: oneOf(tops.letter, LETTER_SIZES),
        neck: num(tops.neck),
        sleeve: num(tops.sleeve),
      },
      bottoms: { waist: num(bottoms.waist), inseam: num(bottoms.inseam) },
      shoes: {
        size: num(shoes.size),
        sizeMens: num(shoes.size_mens),
        width: oneOf(shoes.width, SHOE_WIDTHS),
      },
      outerwear: { letter: oneOf(outerwear.letter, LETTER_SIZES) },
      dresses: { size: num(dresses.size) },
    },
  };
}

interface PreferencesRow {
  style_text: string | null;
  fit_preferences: unknown;
  colors: unknown;
  occasions: unknown;
  stores: unknown;
  budget: unknown;
  app_settings: unknown;
  climate: unknown;
}

function mapPreferences(row: PreferencesRow): Preferences {
  const fit = obj(row.fit_preferences);
  const colors = obj(row.colors);
  const budget = obj(row.budget);
  const app = obj(row.app_settings);
  const climate = obj(row.climate);
  return {
    styleText: row.style_text,
    fit: {
      tops: strArray(fit.tops) as TopFit[],
      bottoms: strArray(fit.bottoms) as BottomFit[],
      outerwear: strArray(fit.outerwear) as OuterwearFit[],
      cuffing: str(fit.cuffing) as Cuffing | null,
      length: str(fit.length) as Length | null,
    },
    colors: { worn: strArray(colors.worn), avoid: strArray(colors.avoid) },
    occasions: strArray(row.occasions),
    stores: strArray(row.stores),
    budget: Object.fromEntries(
      BUDGET_CATEGORIES.flatMap((category) => {
        const raw = budget[category];
        // Older rows stored a $/$$/$$$/$$$$ tier; map those to a
        // representative dollar amount so existing users keep a sensible
        // starting value after the switch to exact numeric entry.
        const amount =
          num(raw) ??
          (oneOf(raw, BUDGET_TIERS) ? LEGACY_BUDGET_TIER_AMOUNTS[raw as BudgetTier] : null);
        return amount !== null ? [[category, amount]] : [];
      }),
    ),
    units:
      oneOf(app.units, ["imperial", "metric"] as const) ??
      EMPTY_PREFERENCES.units,
    climate: {
      zone: oneOf(climate.zone, CLIMATE_ZONES),
      city: str(climate.city),
      lat: num(climate.lat),
      lon: num(climate.lon),
    },
    autoTag:
      typeof app.auto_tag === "boolean"
        ? app.auto_tag
        : EMPTY_PREFERENCES.autoTag,
    autoAssess:
      typeof app.auto_assess === "boolean"
        ? app.auto_assess
        : EMPTY_PREFERENCES.autoAssess,
    onboardingCompleted:
      typeof app.onboarding_completed === "boolean"
        ? app.onboarding_completed
        : EMPTY_PREFERENCES.onboardingCompleted,
    assessmentPaywallShown:
      typeof app.assessment_paywall_shown === "boolean"
        ? app.assessment_paywall_shown
        : EMPTY_PREFERENCES.assessmentPaywallShown,
  };
}

interface StyleAssessmentRow {
  id: string;
  profiles: unknown;
  inputs_hash: string | null;
  created_at: string;
}

function mapStyleProfile(value: unknown, index: number): StyleProfile | null {
  const p = obj(value);
  const headline = str(p.headline);
  if (!headline) return null;
  return {
    id: str(p.id) ?? `profile-${index}`,
    rank: str(p.rank) ?? "",
    headline,
    read: str(p.read) ?? "",
    pillars: strArray(p.pillars),
    direction: str(p.direction) ?? "",
    activity: str(p.activity) ?? "",
  };
}

// `profiles` is stored as an array; a top-level `shared_pieces` may ride along as a
// trailing `{ shared_pieces: [...] }` entry or be absent entirely.
function mapStyleAssessment(
  row: StyleAssessmentRow,
): StyleAssessmentRecord | null {
  const raw = Array.isArray(row.profiles) ? row.profiles : [];
  const profiles: StyleProfile[] = [];
  let sharedPieces: string[] = [];
  raw.forEach((entry, index) => {
    const e = obj(entry);
    if (Array.isArray(e.shared_pieces)) {
      sharedPieces = strArray(e.shared_pieces);
      return;
    }
    const profile = mapStyleProfile(entry, index);
    if (profile) profiles.push(profile);
  });
  if (profiles.length === 0) return null;
  return {
    id: row.id,
    profiles,
    sharedPieces,
    inputsHash: row.inputs_hash,
    createdAt: row.created_at,
  };
}

// ---------- Access ----------

export class UsernameTakenError extends Error {
  constructor() {
    super("That username is taken.");
    this.name = "UsernameTakenError";
  }
}

function userProfileColumns(profile: UserProfile): Json {
  return {
    plan: profile.plan,
    name: profile.name,
    username: profile.username,
    mobile: profile.mobile,
    body_info: {
      height_cm: profile.heightCm,
      weight_kg: profile.weightKg,
      birth_year: profile.birthYear,
      build: profile.build,
      gender: profile.gender,
    },
    sizes: {
      ...profile.sizes,
      shoes: {
        size: profile.sizes.shoes.size,
        size_mens: profile.sizes.shoes.sizeMens,
        width: profile.sizes.shoes.width,
      },
    },
  };
}

function preferencesColumns(prefs: Preferences): Json {
  return {
    style_text: prefs.styleText,
    fit_preferences: prefs.fit,
    colors: prefs.colors,
    occasions: prefs.occasions,
    stores: prefs.stores,
    budget: prefs.budget,
    app_settings: {
      units: prefs.units,
      auto_tag: prefs.autoTag,
      auto_assess: prefs.autoAssess,
      onboarding_completed: prefs.onboardingCompleted,
      assessment_paywall_shown: prefs.assessmentPaywallShown,
    },
    climate: prefs.climate,
  };
}

// The entries of `next` that differ from `previous` (all of them when there is
// no previous), or null when nothing changed.
function changedColumns(next: Json, previous: Json | null): Json | null {
  const changed = previous
    ? Object.fromEntries(
        Object.entries(next).filter(
          ([key, value]) =>
            JSON.stringify(value) !== JSON.stringify(previous[key]),
        ),
      )
    : next;
  return Object.keys(changed).length > 0 ? changed : null;
}

async function requireUserId(): Promise<string> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Not signed in");
  return user.id;
}

export const profileStore = {
  async getUserProfile(): Promise<UserProfile> {
    const { data, error } = await supabase
      .from("user_profile")
      .select("plan, name, username, mobile, body_info, sizes")
      .maybeSingle();
    if (error) throw error;
    return data ? mapUserProfile(data as UserProfileRow) : EMPTY_PROFILE;
  },

  // Pass `previous` (the value this edit started from) to write only the columns
  // that changed, so a screen holding a stale copy can't overwrite fields saved
  // elsewhere since it loaded.
  async saveUserProfile(
    profile: UserProfile,
    previous: UserProfile | null = null,
  ): Promise<void> {
    const userId = await requireUserId();
    const columns = changedColumns(
      userProfileColumns(profile),
      previous && userProfileColumns(previous),
    );
    if (!columns) return;
    const { error } = await supabase.from("user_profile").upsert({
      user_id: userId,
      ...columns,
      updated_at: new Date().toISOString(),
    });
    if (error) {
      // Postgres unique_violation — lost a race with someone else claiming
      // the same username between the availability check and this save.
      if (error.code === "23505") throw new UsernameTakenError();
      throw error;
    }
  },

  // Backed by a SECURITY DEFINER function so the client can check this
  // without RLS granting it read access to other users' profile rows. The
  // signed-in user's own row is excluded server-side, so re-saving their
  // current (or a just-saved) username never reports as taken.
  async checkUsernameAvailable(username: string): Promise<boolean> {
    const userId = await requireUserId();
    const { data, error } = await supabase.rpc("is_username_available", {
      check_username: username,
      exclude_user_id: userId,
    });
    if (error) throw error;
    return data === true;
  },

  async getPreferences(): Promise<Preferences> {
    const { data, error } = await supabase
      .from("preferences")
      .select(
        "style_text, fit_preferences, colors, occasions, stores, budget, app_settings, climate",
      )
      .maybeSingle();
    if (error) throw error;
    return data ? mapPreferences(data as PreferencesRow) : EMPTY_PREFERENCES;
  },

  // See saveUserProfile for `previous`. app_settings packs several independent
  // settings into one column, so changed keys are merged into the stored object
  // rather than replacing it.
  async savePreferences(
    prefs: Preferences,
    previous: Preferences | null = null,
  ): Promise<void> {
    const userId = await requireUserId();
    const columns = changedColumns(
      preferencesColumns(prefs),
      previous && preferencesColumns(previous),
    );
    if (!columns) return;
    if (previous && columns.app_settings) {
      const { data, error } = await supabase
        .from("preferences")
        .select("app_settings")
        .maybeSingle();
      if (error) throw error;
      columns.app_settings = {
        ...obj(data?.app_settings),
        ...changedColumns(
          columns.app_settings as Json,
          preferencesColumns(previous).app_settings as Json,
        ),
      };
    }
    const { error } = await supabase.from("preferences").upsert({
      user_id: userId,
      ...columns,
      updated_at: new Date().toISOString(),
    });
    if (error) throw error;
  },

  async getLatestAssessment(): Promise<StyleAssessmentRecord | null> {
    const { data, error } = await supabase
      .from("style_assessments")
      .select("id, profiles, inputs_hash, created_at")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    return data ? mapStyleAssessment(data as StyleAssessmentRow) : null;
  },

  async saveAssessment(
    profiles: StyleProfile[],
    sharedPieces: string[],
    inputsHash: string | null,
  ): Promise<void> {
    const userId = await requireUserId();
    const { error } = await supabase.from("style_assessments").insert({
      user_id: userId,
      profiles: [...profiles, { shared_pieces: sharedPieces }],
      inputs_hash: inputsHash,
    });
    if (error) throw error;
  },
};
