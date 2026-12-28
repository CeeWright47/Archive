import {
  FlashList,
  type FlashListProps,
  type FlashListRef,
} from "@shopify/flash-list";
import { Image, type ImageLoadEventData, type ImageSource } from "expo-image";
import { useState, type ReactNode, type Ref } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated from "react-native-reanimated";

import { theme } from "@/theme/tokens";

export const PHOTO_GRID_COLUMNS = 3;
/** Space between neighbouring photos, and between the grid and screen edges. */
export const PHOTO_GRID_GAP = theme.spacing.xs;

// Used until a photo has loaded once and its real shape is known.
const DEFAULT_ASPECT_RATIO = 3 / 4;
// Remembered for the session so recycled and revisited cells don't jump.
const aspectRatios = new Map<string, number>();

/**
 * The app's default photo layout: a virtualized three-column masonry where
 * each photo keeps its own shape. Cells should be `PhotoTile`s.
 */
export function PhotoGrid<T>(
  props: FlashListProps<T> & { ref?: Ref<FlashListRef<T>> },
) {
  return (
    <FlashList
      masonry
      numColumns={PHOTO_GRID_COLUMNS}
      // Re-sorting and filtering should show the new order from where you
      // are, not chase the item that used to be at the top.
      maintainVisibleContentPosition={{ disabled: true }}
      showsVerticalScrollIndicator={false}
      {...props}
    />
  );
}

/** For grids that drive an animation from their scroll position. */
export const AnimatedPhotoGrid = Animated.createAnimatedComponent(
  PhotoGrid,
) as typeof PhotoGrid;

interface PhotoTileProps {
  /** Stable per photo, so its measured shape can be remembered. */
  id: string;
  source: ImageSource | null;
  accessibilityLabel: string;
  onPress: () => void;
  onLongPress?: () => void;
  /** Shown in place of a missing photo. */
  fallback?: ReactNode;
  /** Overlays such as badges. */
  children?: ReactNode;
}

export function PhotoTile({
  id,
  source,
  accessibilityLabel,
  onPress,
  onLongPress,
  fallback,
  children,
}: PhotoTileProps) {
  // Cells are recycled, so a measurement only counts for the photo it was
  // taken from. It lives in state (not just the map) so the compiled render
  // sees it change.
  const [measured, setMeasured] = useState<{ id: string; ratio: number }>();
  const aspectRatio =
    measured?.id === id
      ? measured.ratio
      : (aspectRatios.get(id) ?? DEFAULT_ASPECT_RATIO);

  function handleLoad(event: ImageLoadEventData) {
    const { width, height } = event.source;
    if (!width || !height) return;
    const ratio = width / height;
    aspectRatios.set(id, ratio);
    setMeasured({ id, ratio });
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityActions={
        onLongPress ? [{ name: "longpress", label: "More actions" }] : undefined
      }
      onAccessibilityAction={onLongPress}
      onPress={onPress}
      onLongPress={onLongPress}
      style={styles.cell}
    >
      <View style={[styles.tile, { aspectRatio }]}>
        {source ? (
          <Image
            source={source}
            recyclingKey={id}
            onLoad={handleLoad}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
          />
        ) : (
          <View style={styles.fallback}>{fallback}</View>
        )}
        {children}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // Half a gap on each side of every cell; the list adds the other half at
  // the screen edges.
  cell: {
    paddingHorizontal: PHOTO_GRID_GAP / 2,
    paddingBottom: PHOTO_GRID_GAP,
  },
  tile: {
    width: "100%",
    borderRadius: theme.radii.xl,
    overflow: "hidden",
    backgroundColor: theme.colors.backgroundElevated,
  },
  fallback: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
});
