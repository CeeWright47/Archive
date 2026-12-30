import { supabase } from "@/lib/supabase";

/** A named collection of inspiration photos and outfits. */
export interface InspoGroup {
  id: string;
  name: string;
}

/** Group ids per inspiration photo or outfit id. Those in no group are absent. */
export type InspoMemberships = Record<string, string[]>;

export interface InspoGroupData {
  groups: InspoGroup[];
  memberships: InspoMemberships;
}

async function setGroupIds(
  table: "inspo" | "outfits",
  id: string,
  groupIds: string[],
): Promise<void> {
  // Selecting the row back catches an update that matched nothing.
  const { data, error } = await supabase
    .from(table)
    .update({ group_ids: groupIds })
    .eq("id", id)
    .select("id");
  if (error) throw error;
  if (!data?.length) throw new Error("Those groups couldn’t be saved.");
}

export const inspoGroups = {
  async list(): Promise<InspoGroupData> {
    const [groups, photos, looks] = await Promise.all([
      supabase.from("inspo_groups").select("id, name").order("added"),
      supabase.from("inspo").select("id, group_ids").neq("group_ids", "{}"),
      supabase.from("outfits").select("id, group_ids").neq("group_ids", "{}"),
    ]);
    if (groups.error) throw groups.error;
    if (photos.error) throw photos.error;
    if (looks.error) throw looks.error;
    const rows = [...(photos.data ?? []), ...(looks.data ?? [])] as {
      id: string;
      group_ids: string[];
    }[];
    return {
      groups: (groups.data ?? []) as InspoGroup[],
      memberships: Object.fromEntries(
        rows.map((row) => [row.id, row.group_ids]),
      ),
    };
  },

  async create(name: string): Promise<InspoGroup> {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error("Not signed in");
    const added = Date.now();
    const group = {
      id: `g${added.toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      name,
    };
    const { error } = await supabase
      .from("inspo_groups")
      .insert({ ...group, user_id: user.id, added });
    if (error) throw error;
    return group;
  },

  /** Deletes the group only; what was in it stays. */
  async remove(id: string): Promise<void> {
    const { error } = await supabase.from("inspo_groups").delete().eq("id", id);
    if (error) throw error;
  },

  setPhotoGroups(inspoId: string, groupIds: string[]): Promise<void> {
    return setGroupIds("inspo", inspoId, groupIds);
  },

  setOutfitGroups(outfitId: string, groupIds: string[]): Promise<void> {
    return setGroupIds("outfits", outfitId, groupIds);
  },
};
