import { useEffect } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, {
    useAnimatedStyle,
    useSharedValue,
    withRepeat,
    withTiming,
} from "react-native-reanimated";

import { PHOTO_GRID_GAP } from "@/components/PhotoGrid";
import { theme } from "@/theme/tokens";

const PULSE_DURATION_MS = 800;

// Varied shapes, so the placeholder reads as the staggered photo grid.
const COLUMN_RATIOS = [
  [2 / 3, 1, 3 / 4],
  [1, 2 / 3, 3 / 4],
  [3 / 4, 3 / 4, 2 / 3],
];

interface SkeletonGridProps {
  style?: StyleProp<ViewStyle>;
}

/**
 * Placeholder for a `PhotoGrid` while a tab's first fetch is in flight, so
 * the empty state only appears once the fetch has actually come back empty.
 */
export function SkeletonGrid({ style }: SkeletonGridProps) {
  const opacity = useSharedValue(1);

  useEffect(() => {
    opacity.value = withRepeat(
      withTiming(0.5, { duration: PULSE_DURATION_MS }),
      -1,
      true,
    );
  }, [opacity]);

  const pulseStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <Animated.View
      accessibilityLabel="Loading"
      style={[styles.grid, pulseStyle, style]}
    >
      {COLUMN_RATIOS.map((ratios, column) => (
        <View key={column} style={styles.column}>
          {ratios.map((aspectRatio, row) => (
            <View key={row} style={[styles.block, { aspectRatio }]} />
          ))}
        </View>
      ))}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: "row",
    gap: PHOTO_GRID_GAP,
    paddingHorizontal: PHOTO_GRID_GAP / 2,
  },
  column: {
    flex: 1,
    gap: PHOTO_GRID_GAP,
  },
  block: {
    width: "100%",
    borderRadius: theme.radii.xl,
    backgroundColor: theme.colors.backgroundElevated,
  },
});
