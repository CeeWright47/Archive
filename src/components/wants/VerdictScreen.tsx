import { Image } from "expo-image";
import { useState } from "react";
import { Alert, Modal, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { type ScanResult } from "@/ai";
import {
    WantButton,
    WantForm,
} from "@/components/wants/WantForm";
import { errorMessage } from "@/lib/errorMessage";
import { toWantCategory, type WantDetails } from "@/storage/wants";
import { theme } from "@/theme/tokens";

export interface Scan {
  /** The photo as taken or picked, for display. */
  uri: string;
  /** The resized base64 copy that gets saved. */
  image: string;
  result: ScanResult;
}

interface VerdictScreenProps {
  scan: Scan;
  onClose: () => void;
  onArchive: (details: WantDetails) => Promise<void>;
}

/**
 * Full-screen cop or skip, then the offer to archive the item for buying
 * later. Mount one per scan.
 */
export function VerdictScreen({ scan, onClose, onArchive }: VerdictScreenProps) {
  const insets = useSafeAreaInsets();
  const { result } = scan;
  const [archiving, setArchiving] = useState(false);
  const [saving, setSaving] = useState(false);
  const [details, setDetails] = useState<WantDetails>(() => ({
    item: result.item || "Scanned item",
    category: toWantCategory(result.category),
    store: "",
    price: result.price ?? "",
    link: "",
  }));

  async function handleSave() {
    setSaving(true);
    try {
      await onArchive(details);
    } catch (error) {
      setSaving(false);
      Alert.alert("Couldn’t archive item", errorMessage(error));
    }
  }

  const frame = {
    paddingTop: insets.top + theme.spacing.sm,
    paddingBottom: insets.bottom + theme.spacing.sm,
  };

  return (
    <Modal visible animationType="fade" onRequestClose={onClose}>
      {archiving ? (
        <ScrollView
          style={styles.screen}
          contentContainerStyle={[styles.form, frame]}
          automaticallyAdjustKeyboardInsets
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        >
          <Text style={styles.heading}>Buy later</Text>
          <Image
            source={{ uri: scan.uri }}
            style={styles.thumbnail}
            contentFit="contain"
          />
          <WantForm value={details} onChange={setDetails} />
          <WantButton
            label={saving ? "Saving…" : "Save"}
            primary
            disabled={saving}
            onPress={handleSave}
          />
          <WantButton label="Cancel" disabled={saving} onPress={onClose} />
        </ScrollView>
      ) : (
        <View style={[styles.screen, styles.verdictScreen, frame]}>
          <Image
            source={{ uri: scan.uri }}
            style={styles.photo}
            contentFit="contain"
          />
          <View style={styles.summary}>
            <Text
              accessibilityRole="header"
              style={[
                styles.verdict,
                result.verdict === "skip" && styles.verdictSkip,
                result.verdict === "maybe" && styles.verdictMaybe,
              ]}
            >
              {result.verdict.toUpperCase()}
            </Text>
            <Text style={styles.score}>{result.score}/10 closet fit</Text>
            <Text style={styles.item}>{result.item}</Text>
            <Text style={styles.take}>{result.take}</Text>
            {result.price ? (
              <Text style={styles.price}>{result.price}</Text>
            ) : null}
          </View>
          <Text style={styles.question}>Archive it for buy later?</Text>
          <View style={styles.choices}>
            <View style={styles.choice}>
              <WantButton label="No thanks" onPress={onClose} />
            </View>
            <View style={styles.choice}>
              <WantButton
                label="Archive it"
                primary
                onPress={() => setArchiving(true)}
              />
            </View>
          </View>
        </View>
      )}
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  verdictScreen: {
    paddingHorizontal: theme.spacing.md,
    gap: theme.spacing.sm,
  },
  photo: {
    flex: 1,
    borderRadius: theme.radii.xl,
  },
  summary: {
    alignItems: "center",
    gap: theme.spacing.xxs,
  },
  verdict: {
    fontFamily: theme.fonts.serif,
    fontSize: theme.spacing.xxxl,
    lineHeight: theme.spacing.xxxl + theme.spacing.xs,
    color: theme.colors.accent,
  },
  verdictSkip: {
    color: theme.colors.danger,
  },
  verdictMaybe: {
    color: theme.colors.text,
  },
  score: {
    color: theme.colors.textMuted,
  },
  item: {
    textAlign: "center",
    color: theme.colors.text,
    fontSize: theme.typography.headline.fontSize,
    lineHeight: theme.typography.headline.lineHeight,
  },
  take: {
    textAlign: "center",
    color: theme.colors.textMuted,
    fontSize: theme.typography.subheadline.fontSize,
    lineHeight: theme.typography.subheadline.lineHeight,
  },
  price: {
    fontSize: theme.typography.footnote.fontSize,
    lineHeight: theme.typography.footnote.lineHeight,
    color: theme.colors.text,
  },
  question: {
    marginTop: theme.spacing.xs,
    textAlign: "center",
    color: theme.colors.text,
    fontSize: theme.typography.headline.fontSize,
    lineHeight: theme.typography.headline.lineHeight,
    fontWeight: theme.typography.headline.fontWeight,
  },
  choices: {
    flexDirection: "row",
    gap: theme.spacing.sm,
  },
  choice: {
    flex: 1,
  },
  form: {
    paddingHorizontal: theme.spacing.md,
    gap: theme.spacing.sm,
  },
  heading: {
    fontFamily: theme.fonts.serif,
    fontSize: theme.typography.title2.fontSize,
    lineHeight: theme.typography.title2.lineHeight,
    fontWeight: theme.typography.title2.fontWeight,
    color: theme.colors.text,
  },
  thumbnail: {
    height: 160,
  },
});
