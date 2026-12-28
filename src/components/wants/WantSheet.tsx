import { Image } from "expo-image";
import { useState } from "react";
import { Alert, ScrollView, StyleSheet, Text, View } from "react-native";

import { BottomSheet } from "@/components/BottomSheet";
import {
    WantButton,
    WantForm,
} from "@/components/wants/WantForm";
import { errorMessage } from "@/lib/errorMessage";
import { type Want, type WantDetails } from "@/storage/wants";
import { theme } from "@/theme/tokens";

interface WantSheetProps {
  uri: string | null;
  /** The saved item, or absent while adding one by hand. */
  want?: Want;
  onClose: () => void;
  onSave: (details: WantDetails) => Promise<void>;
  onToggleOwned?: () => void;
  onRemove?: () => void;
}

/** Details of one "buy later" item. Mount one per item. */
export function WantSheet({
  uri,
  want,
  onClose,
  onSave,
  onToggleOwned,
  onRemove,
}: WantSheetProps) {
  const [saving, setSaving] = useState(false);
  const [details, setDetails] = useState<WantDetails>(() => ({
    item: want?.item ?? "",
    category: want?.category ?? null,
    store: want?.store ?? "",
    price: want?.price ?? "",
    link: want?.link ?? "",
  }));

  async function handleSave() {
    setSaving(true);
    try {
      await onSave({ ...details, item: details.item.trim() || "Saved item" });
    } catch (error) {
      setSaving(false);
      Alert.alert("Couldn’t save item", errorMessage(error));
    }
  }

  function handleRemove() {
    Alert.alert("Remove from Buy later?", "This cannot be undone.", [
      { text: "Cancel", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: onRemove },
    ]);
  }

  return (
    <BottomSheet onClose={onClose}>
      <Text style={styles.heading}>
        {want ? "Buy later" : "Add to Buy later"}
      </Text>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        {uri ? (
          <Image source={{ uri }} style={styles.photo} contentFit="contain" />
        ) : null}
        {want && want.score > 0 ? (
          <View style={styles.verdict}>
            <Text style={styles.score}>{want.score}/10 closet fit</Text>
            {want.reason ? (
              <Text style={styles.reason}>{want.reason}</Text>
            ) : null}
          </View>
        ) : null}
        <WantForm value={details} onChange={setDetails} />
        <WantButton
          label={saving ? "Saving…" : "Save"}
          primary
          disabled={saving}
          onPress={handleSave}
        />
        {want ? (
          <>
            <WantButton
              label={want.owned ? "Mark as not bought" : "Mark as bought"}
              onPress={() => onToggleOwned?.()}
            />
            <WantButton label="Remove" destructive onPress={handleRemove} />
          </>
        ) : null}
      </ScrollView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: theme.spacing.md,
    paddingBottom: theme.spacing.md,
    gap: theme.spacing.sm,
  },
  heading: {
    paddingHorizontal: theme.spacing.md,
    paddingBottom: theme.spacing.sm,
    fontFamily: theme.fonts.serif,
    fontSize: theme.typography.title3.fontSize,
    lineHeight: theme.typography.title3.lineHeight,
    fontWeight: theme.typography.title3.fontWeight,
    color: theme.colors.text,
  },
  photo: {
    height: 200,
  },
  verdict: {
    gap: theme.spacing.xxs,
  },
  score: {
    fontSize: theme.typography.footnote.fontSize,
    lineHeight: theme.typography.footnote.lineHeight,
    fontWeight: theme.typography.headline.fontWeight,
    color: theme.colors.accent,
  },
  reason: {
    fontSize: theme.typography.subheadline.fontSize,
    lineHeight: theme.typography.subheadline.lineHeight,
    color: theme.colors.textMuted,
  },
});
