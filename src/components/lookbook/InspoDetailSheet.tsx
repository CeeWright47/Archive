import { Image } from "expo-image";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { BottomSheet } from "@/components/BottomSheet";
import {
    PhotoGroups,
    type PhotoGroupsProps,
} from "@/components/lookbook/PhotoGroups";
import { StarRating } from "@/components/StarRating";
import { imageSourceForInspo, type InspoImage } from "@/storage/inspo";
import { theme } from "@/theme/tokens";

interface InspoDetailSheetProps {
  entry: InspoImage | null;
  onClose: () => void;
  onRate: (id: string, rating: number | null) => void;
  groupProps: PhotoGroupsProps;
}

// Full, uncropped view of an inspiration photo — the grid thumbnail crops to
// a 3:4 card, this shows the whole outfit.
export function InspoDetailSheet({
  entry,
  onClose,
  onRate,
  groupProps,
}: InspoDetailSheetProps) {
  if (!entry) return null;
  const source = imageSourceForInspo(entry, "full");

  return (
    <BottomSheet onClose={onClose}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.imageWrapper}>
          {source ? (
            <Image source={source} style={styles.image} contentFit="contain" />
          ) : (
            <View style={[styles.image, styles.imageFallback]} />
          )}
        </View>
        <StarRating
          value={entry.rating}
          onChange={(rating) => onRate(entry.id, rating)}
        />
        {/* The chips scroll edge to edge, past the sheet's padding. */}
        <View style={styles.groups}>
          <PhotoGroups {...groupProps} />
        </View>
        {entry.vibe.length > 0 && (
          <Text style={styles.vibe}>{entry.vibe}</Text>
        )}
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
  imageWrapper: {
    width: "100%",
    height: 420,
    borderRadius: theme.radii.lg,
    overflow: "hidden",
    backgroundColor: theme.colors.background,
  },
  image: {
    width: "100%",
    height: "100%",
  },
  imageFallback: {
    backgroundColor: theme.colors.background,
  },
  groups: {
    marginHorizontal: -theme.spacing.md,
  },
  vibe: {
    fontSize: theme.typography.body.fontSize,
    lineHeight: theme.typography.body.lineHeight,
    color: theme.colors.textMuted,
  },
});
