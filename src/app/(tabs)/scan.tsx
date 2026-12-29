import { Ionicons } from "@expo/vector-icons";
import { type FlashListRef } from "@shopify/flash-list";
import { useNavigation } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
    Alert,
    Pressable,
    RefreshControl,
    StyleSheet,
    Text,
    View,
} from "react-native";

import { ai } from "@/ai";
import { prepareAiImage } from "@/ai/image";
import { moveWantToWardrobe } from "@/catalog/moveWantToWardrobe";
import { BottomDock } from "@/components/BottomDock";
import { PageTitle } from "@/components/PageTitle";
import { PHOTO_GRID_GAP, PhotoGrid } from "@/components/PhotoGrid";
import { PhotoSourceSheet } from "@/components/PhotoSourceSheet";
import { SkeletonGrid } from "@/components/SkeletonGrid";
import { CategoryChips } from "@/components/wardrobe/CategoryChips";
import { VerdictScreen, type Scan } from "@/components/wants/VerdictScreen";
import { WantSheet } from "@/components/wants/WantSheet";
import { WantTile } from "@/components/wants/WantTile";
import { errorMessage } from "@/lib/errorMessage";
import { pickImage } from "@/media/pickImage";
import { PIECE_CATEGORIES, type PieceCategory } from "@/storage/pieces";
import {
    imageUriForWant,
    wants as wantsStore,
    type Want,
    type WantDetails,
} from "@/storage/wants";
import { theme } from "@/theme/tokens";

/** Why the photo source sheet is open. */
type PickPurpose = "scan" | "add";

export default function ScanScreen() {
  const navigation = useNavigation();
  const listRef = useRef<FlashListRef<Want>>(null);
  const [dockHeight, setDockHeight] = useState(0);
  const [pickPurpose, setPickPurpose] = useState<PickPurpose | null>(null);
  const [busy, setBusy] = useState(false);
  const [scan, setScan] = useState<Scan | null>(null);
  // A photo being added by hand, without a scan.
  const [adding, setAdding] = useState<{ uri: string; image: string } | null>(
    null,
  );

  const [allWants, setAllWants] = useState<Want[]>([]);
  const [loadingWants, setLoadingWants] = useState(true);
  const [category, setCategory] = useState<PieceCategory | null>(null);
  const [openWantId, setOpenWantId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const loadWants = useCallback(
    () =>
      wantsStore
        .list()
        .then(setAllWants)
        .catch(() => {
          // Keep showing whatever was already loaded.
        }),
    [],
  );

  useEffect(() => {
    loadWants().finally(() => setLoadingWants(false));
  }, [loadWants]);

  // Re-tapping the Scan tab while already on it clears the filter and scrolls
  // back to the top.
  useEffect(() => {
    const unsubscribe = navigation.addListener("tabPress" as never, () => {
      if (!navigation.isFocused()) return;
      setCategory(null);
      listRef.current?.scrollToOffset({ offset: 0, animated: true });
    });
    return unsubscribe;
  }, [navigation]);

  async function handleRefresh() {
    setRefreshing(true);
    await loadWants();
    setRefreshing(false);
  }

  async function handlePickSource(source: "camera" | "library") {
    const purpose = pickPurpose;
    setPickPurpose(null);
    setBusy(true);
    try {
      const picked =
        source === "camera"
          ? await pickImage.fromCamera()
          : await pickImage.fromLibrary();
      if (!picked) return;
      const image = await prepareAiImage(picked.uri);
      if (purpose === "add") {
        setAdding({ uri: picked.uri, image });
        return;
      }
      const result = await ai.scanItem(image);
      setScan({ uri: picked.uri, image, result });
    } catch (error) {
      Alert.alert(
        purpose === "add" ? "Couldn’t add photo" : "Scan failed",
        errorMessage(error),
      );
    } finally {
      setBusy(false);
    }
  }

  async function saveWant(
    details: WantDetails,
    image: string,
    verdict: { score: number; reason: string },
  ) {
    const want: Want = {
      ...details,
      ...verdict,
      id: `want_${Date.now().toString(36)}`,
      owned: false,
      added: Date.now(),
    };
    await wantsStore.add(want, image);
    setAllWants((current) => [want, ...current]);
    // Make sure the new item is visible under the current filter.
    setCategory((current) => (current === want.category ? current : null));
  }

  async function handleUpdate(id: string, details: WantDetails) {
    await wantsStore.update(id, details);
    setAllWants((current) =>
      current.map((w) => (w.id === id ? { ...w, ...details } : w)),
    );
    setOpenWantId(null);
  }

  async function handleUnmarkBought(want: Want) {
    const setOwned = (owned: boolean) =>
      setAllWants((current) =>
        current.map((w) => (w.id === want.id ? { ...w, owned } : w)),
      );
    setOwned(false);
    try {
      await wantsStore.setOwned(want.id, false);
    } catch (error) {
      setOwned(true);
      Alert.alert("Couldn’t update item", errorMessage(error));
    }
  }

  async function handleMoveToWardrobe(want: Want, details: WantDetails) {
    await moveWantToWardrobe(want, details);
    setOpenWantId(null);
    setAllWants((current) => current.filter((w) => w.id !== want.id));
  }

  async function handleRemove(id: string) {
    const previous = allWants;
    setOpenWantId(null);
    setAllWants((current) => current.filter((w) => w.id !== id));
    try {
      await wantsStore.remove(id);
    } catch (error) {
      setAllWants(previous);
      Alert.alert("Couldn’t remove item", errorMessage(error));
    }
  }

  const boughtCount = allWants.filter((want) => want.owned).length;
  const categoryCounts = new Map<PieceCategory, number>();
  for (const want of allWants) {
    if (want.category) {
      categoryCounts.set(
        want.category,
        (categoryCounts.get(want.category) ?? 0) + 1,
      );
    }
  }
  const shownWants = category
    ? allWants.filter((want) => want.category === category)
    : allWants;
  const openWant = allWants.find((want) => want.id === openWantId);

  return (
    <View style={styles.container}>
      <PhotoGrid
        ref={listRef}
        data={shownWants}
        keyExtractor={(want) => want.id}
        contentContainerStyle={{
          paddingHorizontal: PHOTO_GRID_GAP / 2,
          paddingBottom: dockHeight,
        }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={theme.colors.accent}
          />
        }
        renderItem={({ item }) => (
          <WantTile want={item} onPress={() => setOpenWantId(item.id)} />
        )}
        ListHeaderComponent={
          <View style={styles.header}>
            <View style={styles.headerText}>
              <PageTitle>Cop or skip?</PageTitle>
              <Text style={styles.subtitle}>
                See something in a store or online? Snap it and get a verdict
                against your actual closet.
              </Text>
              <View style={styles.sectionHeader}>
                <View style={styles.sectionHeading}>
                  <Text style={styles.sectionTitle}>Buy later</Text>
                  {boughtCount > 0 ? (
                    <Text style={styles.sectionCount}>
                      {boughtCount} bought
                    </Text>
                  ) : null}
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Add an item without scanning"
                  disabled={busy}
                  onPress={() => setPickPurpose("add")}
                  hitSlop={theme.spacing.xs}
                  style={styles.addButton}
                >
                  <Ionicons
                    name="add"
                    size={theme.spacing.md}
                    color={theme.colors.accent}
                  />
                  <Text style={styles.addLabel}>Add</Text>
                </Pressable>
              </View>
            </View>
            <CategoryChips
              categories={PIECE_CATEGORIES}
              selected={category}
              onSelect={setCategory}
              counts={{ all: allWants.length, byOption: categoryCounts }}
            />
          </View>
        }
        ListEmptyComponent={
          loadingWants ? (
            <SkeletonGrid />
          ) : (
            <Text style={styles.emptyBody}>
              {allWants.length === 0
                ? "Nothing saved yet."
                : "Nothing in this category."}
            </Text>
          )
        }
      />

      <BottomDock
        icon="camera-outline"
        label="Scan an item"
        accessibilityLabel="Scan an item"
        onPress={() => setPickPurpose("scan")}
        loading={busy}
        onHeightChange={setDockHeight}
      />

      <PhotoSourceSheet
        visible={pickPurpose !== null}
        title={pickPurpose === "add" ? "Add to Buy later" : "Scan an item"}
        onClose={() => setPickPurpose(null)}
        onPickCamera={() => handlePickSource("camera")}
        onPickLibrary={() => handlePickSource("library")}
      />

      {scan ? (
        <VerdictScreen
          scan={scan}
          onClose={() => setScan(null)}
          onArchive={async (details) => {
            await saveWant(details, scan.image, {
              score: scan.result.score,
              reason: scan.result.take,
            });
            setScan(null);
          }}
        />
      ) : null}

      {adding ? (
        <WantSheet
          uri={adding.uri}
          onClose={() => setAdding(null)}
          onSave={async (details) => {
            await saveWant(details, adding.image, { score: 0, reason: "" });
            setAdding(null);
          }}
        />
      ) : null}

      {openWant ? (
        <WantSheet
          key={openWant.id}
          uri={imageUriForWant(openWant)}
          want={openWant}
          onClose={() => setOpenWantId(null)}
          onSave={(details) => handleUpdate(openWant.id, details)}
          onUnmarkBought={() => handleUnmarkBought(openWant)}
          onMoveToWardrobe={(details) =>
            handleMoveToWardrobe(openWant, details)
          }
          onRemove={() => handleRemove(openWant.id)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  // Cancels the grid's side padding so the chips scroll edge to edge.
  header: {
    marginHorizontal: -PHOTO_GRID_GAP / 2,
  },
  headerText: {
    paddingHorizontal: theme.spacing.md,
    paddingTop: theme.spacing.md,
    gap: theme.spacing.sm,
  },
  subtitle: {
    fontSize: theme.typography.body.fontSize,
    lineHeight: theme.typography.body.lineHeight,
    color: theme.colors.textMuted,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: theme.spacing.sm,
  },
  sectionHeading: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: theme.spacing.xs,
  },
  sectionTitle: {
    fontSize: theme.typography.title3.fontSize,
    lineHeight: theme.typography.title3.lineHeight,
    fontWeight: theme.typography.title3.fontWeight,
    color: theme.colors.text,
  },
  sectionCount: {
    fontSize: theme.typography.footnote.fontSize,
    lineHeight: theme.typography.footnote.lineHeight,
    color: theme.colors.accent,
  },
  addButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.spacing.xxs,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.xxs,
    borderRadius: theme.radii.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: theme.colors.border,
  },
  addLabel: {
    fontSize: theme.typography.footnote.fontSize,
    lineHeight: theme.typography.footnote.lineHeight,
    color: theme.colors.accent,
  },
  emptyBody: {
    // Lines up with the heading; the grid already pads by half a gap.
    paddingHorizontal: theme.spacing.md - PHOTO_GRID_GAP / 2,
    fontSize: theme.typography.body.fontSize,
    lineHeight: theme.typography.body.lineHeight,
    color: theme.colors.textMuted,
  },
});
