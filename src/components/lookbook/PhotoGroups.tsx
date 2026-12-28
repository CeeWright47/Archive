import { StyleSheet, Text, View } from "react-native";

import { GroupChips } from "@/components/lookbook/GroupChips";
import { type InspoGroup } from "@/storage/inspoGroups";
import { theme } from "@/theme/tokens";

export interface PhotoGroupsProps {
  groups: readonly InspoGroup[];
  /** The groups this photo is in. */
  selectedIds: readonly string[];
  onToggle: (groupId: string) => void;
  onCreate: (name: string) => Promise<void>;
}

/** Which groups a photo is in; tap to add or remove. */
export function PhotoGroups({
  groups,
  selectedIds,
  onToggle,
  onCreate,
}: PhotoGroupsProps) {
  return (
    <View style={styles.container}>
      <Text style={styles.label}>Groups</Text>
      <GroupChips
        groups={groups}
        isActive={(groupId) => selectedIds.includes(groupId)}
        onPressGroup={onToggle}
        onCreate={onCreate}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: theme.spacing.xxs,
    paddingVertical: theme.spacing.xs,
  },
  label: {
    paddingHorizontal: theme.spacing.md,
    fontSize: theme.typography.caption1.fontSize,
    lineHeight: theme.typography.caption1.lineHeight,
    color: theme.colors.textMuted,
  },
});
