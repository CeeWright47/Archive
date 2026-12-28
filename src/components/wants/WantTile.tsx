import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text, View } from "react-native";

import { PhotoTile } from "@/components/PhotoGrid";
import { imageUriForWant, type Want } from "@/storage/wants";
import { theme } from "@/theme/tokens";

export function WantTile({
  want,
  onPress,
}: {
  want: Want;
  onPress: () => void;
}) {
  const uri = imageUriForWant(want);
  return (
    <PhotoTile
      id={want.id}
      source={uri ? { uri } : null}
      accessibilityLabel={`${want.item}${want.owned ? ", bought" : ""}`}
      onPress={onPress}
      fallback={
        <Ionicons
          name="bag-outline"
          size={theme.spacing.xl}
          color={theme.colors.textMuted}
        />
      }
    >
      {want.owned ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>BOUGHT</Text>
        </View>
      ) : null}
    </PhotoTile>
  );
}

const styles = StyleSheet.create({
  badge: {
    position: "absolute",
    top: theme.spacing.xs,
    left: theme.spacing.xs,
    borderRadius: theme.radii.pill,
    paddingHorizontal: theme.spacing.xs,
    paddingVertical: theme.spacing.xxs,
    backgroundColor: theme.colors.accent,
  },
  badgeText: {
    fontSize: theme.typography.caption2.fontSize,
    lineHeight: theme.typography.caption2.lineHeight,
    fontWeight: theme.typography.headline.fontWeight,
    color: theme.colors.background,
  },
});
