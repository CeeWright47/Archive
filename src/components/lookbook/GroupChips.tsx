import { useState } from "react";
import {
    Alert,
    KeyboardAvoidingView,
    Modal,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
} from "react-native";

import { FilterChip } from "@/components/wardrobe/CategoryChips";
import { errorMessage } from "@/lib/errorMessage";
import { type InspoGroup } from "@/storage/inspoGroups";
import { theme } from "@/theme/tokens";

const MAX_NAME_LENGTH = 40;

interface GroupChipsProps {
  groups: readonly InspoGroup[];
  isActive: (groupId: string) => boolean;
  onPressGroup: (groupId: string) => void;
  onLongPressGroup?: (group: InspoGroup) => void;
  /** Creates the group; a rejection is shown to the user. */
  onCreate: (name: string) => Promise<void>;
  /** Adds a leading "All" chip, for filtering. */
  all?: { count: number; active: boolean; onPress: () => void };
  counts?: ReadonlyMap<string, number>;
}

/** A side-scrolling row of inspiration groups, ending in "+ New". */
export function GroupChips({
  groups,
  isActive,
  onPressGroup,
  onLongPressGroup,
  onCreate,
  all,
  counts,
}: GroupChipsProps) {
  const [naming, setNaming] = useState(false);

  return (
    <>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.scroll}
        contentContainerStyle={styles.row}
      >
        {all ? (
          <FilterChip
            label="All"
            count={all.count}
            active={all.active}
            onPress={all.onPress}
          />
        ) : null}
        {groups.map((group) => (
          <FilterChip
            key={group.id}
            label={group.name}
            count={counts ? (counts.get(group.id) ?? 0) : undefined}
            active={isActive(group.id)}
            onPress={() => onPressGroup(group.id)}
            onLongPress={
              onLongPressGroup ? () => onLongPressGroup(group) : undefined
            }
          />
        ))}
        <FilterChip label="+ New" active={false} onPress={() => setNaming(true)} />
      </ScrollView>
      {naming ? (
        <NewGroupDialog
          groups={groups}
          onCreate={onCreate}
          onClose={() => setNaming(false)}
        />
      ) : null}
    </>
  );
}

// A dialog rather than a bottom sheet, so the keyboard never covers it.
function NewGroupDialog({
  groups,
  onCreate,
  onClose,
}: {
  groups: readonly InspoGroup[];
  onCreate: (name: string) => Promise<void>;
  onClose: () => void;
}) {
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const trimmed = name.trim();
  const taken = groups.some(
    (group) => group.name.toLowerCase() === trimmed.toLowerCase(),
  );
  const disabled = saving || !trimmed || taken;

  async function handleCreate() {
    if (disabled) return;
    setSaving(true);
    try {
      await onCreate(trimmed);
      onClose();
    } catch (error) {
      setSaving(false);
      Alert.alert("Couldn’t create group", errorMessage(error));
    }
  }

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.backdrop}
      >
        <View style={styles.dialog}>
          <Text style={styles.title}>New group</Text>
          <TextInput
            autoFocus
            accessibilityLabel="Group name"
            value={name}
            onChangeText={setName}
            onSubmitEditing={handleCreate}
            placeholder="Footwear, Gym fits…"
            placeholderTextColor={theme.colors.textMuted}
            autoCapitalize="sentences"
            returnKeyType="done"
            maxLength={MAX_NAME_LENGTH}
            style={styles.input}
          />
          {taken ? (
            <Text style={styles.hint}>You already have that group.</Text>
          ) : null}
          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              onPress={onClose}
              style={styles.button}
            >
              <Text style={styles.buttonLabel}>Cancel</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled }}
              disabled={disabled}
              onPress={handleCreate}
              style={[
                styles.button,
                styles.buttonPrimary,
                disabled && styles.buttonDisabled,
              ]}
            >
              <Text style={[styles.buttonLabel, styles.buttonLabelPrimary]}>
                Create
              </Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  // Keeps the row from collapsing beside a list.
  scroll: {
    flexGrow: 0,
    flexShrink: 0,
  },
  row: {
    gap: theme.spacing.xs,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.xxs,
    alignItems: "flex-start",
  },
  backdrop: {
    flex: 1,
    justifyContent: "center",
    padding: theme.spacing.lg,
    backgroundColor: "rgba(0, 0, 0, 0.6)",
  },
  dialog: {
    gap: theme.spacing.sm,
    padding: theme.spacing.md,
    borderRadius: theme.radii.xl,
    backgroundColor: theme.colors.backgroundElevated,
  },
  title: {
    fontFamily: theme.fonts.serif,
    fontSize: theme.typography.title3.fontSize,
    lineHeight: theme.typography.title3.lineHeight,
    fontWeight: theme.typography.title3.fontWeight,
    color: theme.colors.text,
  },
  // No lineHeight: iOS pushes a single-line input's text off centre with one.
  input: {
    minHeight: 44,
    fontSize: theme.typography.body.fontSize,
    color: theme.colors.text,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: theme.colors.border,
    borderRadius: theme.radii.md,
    paddingHorizontal: theme.spacing.sm,
    backgroundColor: theme.colors.background,
  },
  hint: {
    fontSize: theme.typography.footnote.fontSize,
    lineHeight: theme.typography.footnote.lineHeight,
    color: theme.colors.textMuted,
  },
  actions: {
    flexDirection: "row",
    gap: theme.spacing.sm,
  },
  button: {
    flex: 1,
    alignItems: "center",
    paddingVertical: theme.spacing.sm,
    borderRadius: theme.radii.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: theme.colors.border,
  },
  buttonPrimary: {
    backgroundColor: theme.colors.accent,
    borderColor: theme.colors.accent,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonLabel: {
    fontSize: theme.typography.headline.fontSize,
    lineHeight: theme.typography.headline.lineHeight,
    fontWeight: theme.typography.headline.fontWeight,
    color: theme.colors.text,
  },
  buttonLabelPrimary: {
    color: theme.colors.background,
  },
});
