import { supabase } from "@/lib/supabase";

/** A named collection of inspiration photos. */
export interface InspoGroup {
  id: string;
  name: string;
}

/** Group ids per inspiration photo id. Photos in no group are absent. */
export type InspoMemberships = Record<string, string[]>;

export interface InspoGroupData {
  groups: InspoGroup[];
  memberships: InspoMemberships;
}

export const inspoGroups = {
  async list(): Promise<InspoGroupData> {
    const [groups, tagged] = await Promise.all([
      supabase.from("inspo_groups").select("id, name").order("added"),
      supabase.from("inspo").select("id, group_ids").neq("group_ids", "{}"),
    ]);
    if (groups.error) throw groups.error;
    if (tagged.error) throw tagged.error;
    const rows = (tagged.data ?? []) as { id: string; group_ids: string[] }[];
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

  /** Deletes the group only; its photos stay. */
  async remove(id: string): Promise<void> {
    const { error } = await supabase.from("inspo_groups").delete().eq("id", id);
    if (error) throw error;
  },

  async setPhotoGroups(inspoId: string, groupIds: string[]): Promise<void> {
    // Selecting the row back catches an update that matched nothing.
    const { data, error } = await supabase
      .from("inspo")
      .update({ group_ids: groupIds })
      .eq("id", inspoId)
      .select("id");
    if (error) throw error;
    if (!data?.length) throw new Error("That photo couldn’t be updated.");
  },
};
