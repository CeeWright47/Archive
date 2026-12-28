import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text, View } from "react-native";

import { PhotoTile } from "@/components/PhotoGrid";

import { formatDate } from "@/storage/dates";
import { imageSourceForOutfit, type Outfit } from "@/storage/outfits";
import { theme } from "@/theme/tokens";

interface OutfitCardProps {
  outfit: Outfit;
  onPress: () => void;
}

export function OutfitCard({ outfit, onPress }: OutfitCardProps) {
  const source = imageSourceForOutfit(outfit, "thumb");
  const extraImageCount = outfit.imageIds.length - 1;

  return (
    <PhotoTile
      id={outfit.id}
      source={source}
      accessibilityLabel={`Outfit from ${formatDate(outfit.dateWorn)}`}
      onPress={onPress}
      fallback={
        <Ionicons
          name="shirt-outline"
          size={theme.spacing.xl}
          color={theme.colors.textMuted}
        />
      }
    >
      {extraImageCount > 0 ? (
        <View style={styles.countBadge}>
          <Text style={styles.countText}>+{extraImageCount}</Text>
        </View>
      ) : null}
      {outfit.inInspo ? (
        <View style={styles.inspoBadge}>
          <Text style={styles.inspoText}>INSPO</Text>
        </View>
      ) : null}
    </PhotoTile>
  );
}

const styles = StyleSheet.create({
  countBadge: {
    position: "absolute",
    top: theme.spacing.xs,
    right: theme.spacing.xs,
    borderRadius: theme.radii.pill,
    paddingHorizontal: theme.spacing.xs,
    paddingVertical: theme.spacing.xxs,
    backgroundColor: theme.colors.backgroundElevated,
  },
  countText: {
    fontSize: theme.typography.caption2.fontSize,
    lineHeight: theme.typography.caption2.lineHeight,
    color: theme.colors.text,
  },
  inspoBadge: {
    position: "absolute",
    top: theme.spacing.xs,
    left: theme.spacing.xs,
    borderRadius: theme.radii.pill,
    paddingHorizontal: theme.spacing.xs,
    paddingVertical: theme.spacing.xxs,
    backgroundColor: theme.colors.accent,
  },
  inspoText: {
    fontSize: theme.typography.caption2.fontSize,
    lineHeight: theme.typography.caption2.lineHeight,
    fontWeight: theme.typography.headline.fontWeight,
    color: theme.colors.background,
  },
});
