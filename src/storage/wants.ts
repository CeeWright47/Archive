import { supabase } from "@/lib/supabase";

import { images } from "./images";
import { PIECE_CATEGORIES, type PieceCategory } from "./pieces";

// A "buy later" item. Scanned ones are scored against the existing wardrobe;
// ones added by hand have a score of 0.
export interface Want {
  id: string;
  item: string;
  reason: string;
  price: string;
  score: number;
  owned: boolean;
  added: number;
  category: PieceCategory | null;
  /** Where it's from. */
  store: string;
  link: string;
}

/** The fields the user can fill in or change. */
export type WantDetails = Pick<
  Want,
  "item" | "category" | "store" | "price" | "link"
>;

interface WantRow {
  id: string;
  item: string | null;
  reason: string | null;
  price: string | null;
  score: number | null;
  image: string | null;
  owned: boolean;
  added: number | string;
  category: string | null;
  store: string | null;
  link: string | null;
}

/** Matches loosely ("shoes" is "Shoes"); anything unrecognised is null. */
export function toWantCategory(value: unknown): PieceCategory | null {
  if (typeof value !== "string") return null;
  const wanted = value.trim().toLowerCase();
  return (
    PIECE_CATEGORIES.find((category) => category.toLowerCase() === wanted) ??
    null
  );
}

/** The link as an openable web address, or null if it isn't one. */
export function wantLinkUrl(link: string): string | null {
  const trimmed = link.trim();
  if (!trimmed || /\s/.test(trimmed)) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  // Pasted without the scheme, e.g. "store.com/item". Other schemes are refused.
  return /^[^/:]+\.[^/:]+(\/|$)/.test(trimmed) ? `https://${trimmed}` : null;
}

function mapRowToWant(row: WantRow): Want {
  return {
    id: row.id,
    item: row.item ?? "",
    reason: row.reason ?? "",
    price: row.price ?? "",
    score: row.score ?? 0,
    owned: row.owned,
    added: Number(row.added),
    category: toWantCategory(row.category),
    store: row.store ?? "",
    link: row.link ?? "",
  };
}

function stripDataUriPrefix(value: string): string {
  const commaIndex = value.indexOf(",");
  return value.startsWith("data:") && commaIndex !== -1
    ? value.slice(commaIndex + 1)
    : value;
}

async function cacheImageIfNeeded(
  id: string,
  base64: string | null,
): Promise<void> {
  if (!base64 || images.read(id)) return;
  images.saveFromBase64(id, stripDataUriPrefix(base64));
}

// Image for a want is cached on the filesystem under its id, same as pieces.
export function imageUriForWant(want: Pick<Want, "id">): string | null {
  return images.read(want.id);
}

export const wants = {
  async list(): Promise<Want[]> {
    const { data, error } = await supabase
      .from("wants")
      .select("*")
      .order("added", { ascending: false });
    if (error) throw error;

    const rows = (data ?? []) as WantRow[];
    await Promise.all(rows.map((row) => cacheImageIfNeeded(row.id, row.image)));
    return rows.map(mapRowToWant);
  },

  async add(want: Want, imageBase64: string): Promise<void> {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error("Not signed in");
    const { error } = await supabase.from("wants").insert({
      id: want.id,
      user_id: user.id,
      item: want.item,
      reason: want.reason,
      price: want.price,
      score: want.score,
      image: imageBase64,
      owned: want.owned,
      added: want.added,
      category: want.category,
      store: want.store,
      link: want.link,
    });
    if (error) throw error;
    images.saveFromBase64(want.id, imageBase64);
  },

  async update(id: string, details: WantDetails): Promise<void> {
    // Selecting the row back catches an update that matched nothing.
    const { data, error } = await supabase
      .from("wants")
      .update({
        item: details.item,
        category: details.category,
        store: details.store,
        price: details.price,
        link: details.link,
      })
      .eq("id", id)
      .select("id");
    if (error) throw error;
    if (!data?.length) throw new Error("That item couldn’t be updated.");
  },

  async setOwned(id: string, owned: boolean): Promise<void> {
    const { error } = await supabase
      .from("wants")
      .update({ owned })
      .eq("id", id);
    if (error) throw error;
  },

  async remove(id: string): Promise<void> {
    const { error } = await supabase.from("wants").delete().eq("id", id);
    if (error) throw error;
    images.delete(id);
  },
};
