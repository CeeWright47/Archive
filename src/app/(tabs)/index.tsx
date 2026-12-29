import type { FlashListRef } from "@shopify/flash-list";
import { type Href, useFocusEffect, useNavigation, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    Alert,
    StyleSheet,
    Text,
    View,
    type LayoutChangeEvent,
} from "react-native";
import {
    useAnimatedScrollHandler,
    useSharedValue,
    withTiming,
} from "react-native-reanimated";

import { ai, PieceLimitError } from "@/ai";
import {
    FREE_PIECE_LIMIT,
    FREE_PIECE_WARNING_AT,
    catalogPieces,
} from "@/catalog/catalogPieces";
import { ArchiveLoadingScreen } from "@/components/ArchiveLoadingScreen";
import { BottomDock } from "@/components/BottomDock";
import {
    AnimatedPhotoGrid,
    PHOTO_GRID_GAP,
} from "@/components/PhotoGrid";
import { PhotoSourceSheet } from "@/components/PhotoSourceSheet";
import { SkeletonGrid } from "@/components/SkeletonGrid";
import { SortSheet } from "@/components/SortSheet";
import { UpgradeSheet } from "@/components/UpgradeSheet";
import { ItemActionSheet } from "@/components/wardrobe/ItemActionSheet";
import { PieceCard } from "@/components/wardrobe/PieceCard";
import { PieceDetailSheet } from "@/components/wardrobe/PieceDetailSheet";
import { WardrobeHeader } from "@/components/wardrobe/WardrobeHeader";
import { pickImage } from "@/media/pickImage";
import { fits, type Fit } from "@/storage/fits";
import {
    ALL_PIECE_FITS,
    pieceFitsFor,
    type PieceFit,
} from "@/storage/fitVocabulary";
import { outfits } from "@/storage/outfits";
import {
    brandsFrom,
    pieces,
    type Piece,
    type PieceCategory,
} from "@/storage/pieces";
import { profileStore, type Plan } from "@/storage/profile";
import type { Subcategory } from "@/storage/subcategories";
import {
    MIN_OUTFITS_FOR_WORN_SORT,
    SORT_OPTIONS,
    WORN_SORTS,
    sortPieces,
    wardrobeSort,
    wearCountsFrom,
    type WardrobeSort,
} from "@/storage/wardrobeSort";
import { theme } from "@/theme/tokens";

const HEADER_SNAP_DURATION_MS = 220;

function countBy<K extends string>(
  list: Piece[],
  key: (piece: Piece) => K | null,
) {
  const byOption = new Map<K, number>();
  for (const piece of list) {
    const k = key(piece);
    if (k !== null) byOption.set(k, (byOption.get(k) ?? 0) + 1);
  }
  return { all: list.length, byOption };
}

function matchesQuery(piece: Piece, query: string): boolean {
  if (!query) return true;
  const haystack = [
    piece.name,
    piece.brand ?? "",
    piece.color,
    piece.material,
    piece.subcategory ?? "",
  ]
    .join(" ")
    .toLowerCase();
  return query
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((term) => haystack.includes(term));
}

export default function WardrobeScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const listRef = useRef<FlashListRef<Piece>>(null);
  const [allPieces, setAllPieces] = useState<Piece[]>([]);
  // Until the first fetch resolves, show a skeleton rather than "No pieces yet".
  const [piecesLoaded, setPiecesLoaded] = useState(false);
  const [selectedCategory, setSelectedCategory] =
    useState<PieceCategory | null>(null);
  const [selectedSubcategory, setSelectedSubcategory] =
    useState<Subcategory | null>(null);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<WardrobeSort>("newest");
  const [fitFilter, setFitFilter] = useState<PieceFit | null>(null);
  const [sortOpen, setSortOpen] = useState(false);
  const [outfitPieceIds, setOutfitPieceIds] = useState<string[][]>([]);
  const [editingPieceId, setEditingPieceId] = useState<string | null>(null);
  const [actionsPieceId, setActionsPieceId] = useState<string | null>(null);
  const [replacingPhoto, setReplacingPhoto] = useState(false);
  const [choosingSource, setChoosingSource] = useState(false);
  const [buildingFitFor, setBuildingFitFor] = useState<Piece | null>(null);
  const [adding, setAdding] = useState(false);
  const [plan, setPlan] = useState<Plan>("free");
  const [upgradeOpen, setUpgradeOpen] = useState(false);

  const [headerHeight, setHeaderHeight] = useState(0);
  const [dockHeight, setDockHeight] = useState(0);

  // 0 = header fully visible, -headerHeight = fully hidden. Driven entirely
  // on the UI thread: translateY tracks the scroll delta 1:1 while clamped
  // to that range, overscroll (contentOffset.y < 0 or past the bottom) is
  // ignored rather than fed in as a delta, and a release/momentum-end snaps
  // to whichever end is closer instead of resting mid-way.
  const headerTranslateY = useSharedValue(0);
  const headerHeightShared = useSharedValue(0);
  const lastScrollY = useSharedValue(0);

  // A chip toggle (category/subcategory) can only happen while the header is
  // at least partly visible, and it can change the header's own height (the
  // subcategory row appearing/disappearing). Without this, headerTranslateY
  // keeps whatever pixel offset it had under the OLD height, so the newly
  // resized header no longer lines up with that offset — on the next scroll
  // it can settle mid-way, leaving it overlapping the grid instead of fully
  // shown or fully hidden. Snapping back to fully shown whenever the height
  // changes keeps the two in sync; it's a no-op when already fully shown.
  useEffect(() => {
    headerHeightShared.set(headerHeight);
    headerTranslateY.set(withTiming(0, {
      duration: HEADER_SNAP_DURATION_MS,
    }));
  }, [headerHeight, headerHeightShared, headerTranslateY]);

  const snapHeader = () => {
    "worklet";
    const max = headerHeightShared.get();
    if (max <= 0) return;
    const shouldHide = headerTranslateY.get() < -max / 2;
    headerTranslateY.set(withTiming(shouldHide ? -max : 0, {
      duration: HEADER_SNAP_DURATION_MS,
    }));
  };

  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (event) => {
      const y = event.contentOffset.y;
      const maxOffset = Math.max(
        0,
        event.contentSize.height - event.layoutMeasurement.height,
      );
      if (y <= 0) {
        // At or past the top (including pull-down bounce) — fully shown.
        headerTranslateY.set(0);
        lastScrollY.set(0);
        return;
      }
      if (y >= maxOffset) {
        // Bottom bounce — don't move the header, but keep the baseline
        // current so the next real delta (once the bounce settles) is sane.
        lastScrollY.set(maxOffset);
        return;
      }
      const delta = y - lastScrollY.get();
      lastScrollY.set(y);
      const max = headerHeightShared.get();
      const next = headerTranslateY.get() - delta;
      headerTranslateY.set(Math.min(0, Math.max(-max, next)));
    },
    onEndDrag: () => {
      snapHeader();
    },
    onMomentumEnd: () => {
      snapHeader();
    },
  });

  // Reloaded on each visit: bought items are added from the Scan tab.
  useFocusEffect(
    useCallback(() => {
      pieces
        .list()
        .then(setAllPieces)
        .catch(() => {
          // Keep showing whatever was already loaded.
        })
        .finally(() => setPiecesLoaded(true));
    }, []),
  );

  useEffect(() => {
    profileStore.getUserProfile().then((profile) => setPlan(profile.plan));
    wardrobeSort.get().then(setSort);
    outfits
      .list()
      .then((list) => setOutfitPieceIds(list.map((o) => o.pieceIds)));
  }, []);

  // Re-tapping the Wardrobe tab while already on it clears the search/filter
  // state and scrolls back to the top, rather than leaving the screen as-is.
  useEffect(() => {
    const unsubscribe = navigation.addListener("tabPress" as never, () => {
      if (!navigation.isFocused()) return;
      setQuery("");
      setSelectedCategory(null);
      setSelectedSubcategory(null);
      setFitFilter(null);
      headerTranslateY.set(withTiming(0, {
        duration: HEADER_SNAP_DURATION_MS,
      }));
      listRef.current?.scrollToOffset({ offset: 0, animated: true });
    });
    return unsubscribe;
  }, [navigation, headerTranslateY]);

  const showWornSorts = outfitPieceIds.length >= MIN_OUTFITS_FOR_WORN_SORT;
  const sortOptions = useMemo(
    () =>
      SORT_OPTIONS.filter(
        (option) => showWornSorts || !WORN_SORTS.includes(option.value),
      ),
    [showWornSorts],
  );

  // Worn sorts need enough logged outfits; until then fall back to newest
  // without discarding the saved choice, since outfits load after it does.
  const activeSort =
    !showWornSorts && WORN_SORTS.includes(sort) ? "newest" : sort;

  const handleSortChange = useCallback((next: WardrobeSort) => {
    setSort(next);
    wardrobeSort.set(next).catch(() => {});
  }, []);

  // With no category, every fit word is offered; Shoes/Accessories have none.
  const fitOptions = useMemo<readonly PieceFit[]>(
    () =>
      selectedCategory === null
        ? ALL_PIECE_FITS
        : (pieceFitsFor(selectedCategory) ?? []),
    [selectedCategory],
  );

  // A chip toggle changes the result set (and can change the header's
  // height), so reset scroll alongside the header snap in the effect above.
  const scrollToTop = useCallback(() => {
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, []);

  const handleHeaderLayout = useCallback((event: LayoutChangeEvent) => {
    setHeaderHeight(Math.ceil(event.nativeEvent.layout.height));
  }, []);

  const handleAddPieces = useCallback(() => {
    if (plan === "free" && allPieces.length >= FREE_PIECE_LIMIT) {
      setUpgradeOpen(true);
      return;
    }
    setChoosingSource(true);
  }, [allPieces.length, plan]);

  const handlePickSource = useCallback(async (source: "camera" | "library") => {
    setChoosingSource(false);
    setAdding(true);
    try {
      const created = await catalogPieces(source, (piece) =>
        setAllPieces((current) => [...current, piece]),
      );
      if (created[0]) {
        setEditingPieceId(created[0].id);
      }
    } catch (error) {
      if (error instanceof PieceLimitError) {
        setUpgradeOpen(true);
        return;
      }
      Alert.alert(
        "Couldn’t add photos",
        error instanceof Error ? error.message : "Please try again.",
      );
    } finally {
      setAdding(false);
    }
  }, []);

  const handleSavePiece = useCallback(async (updated: Piece) => {
    await pieces.save(updated);
    setAllPieces((current) =>
      current.map((p) => (p.id === updated.id ? updated : p)),
    );
  }, []);

  const handleDeletePiece = useCallback(async (id: string) => {
    await pieces.remove(id);
    setAllPieces((current) => current.filter((p) => p.id !== id));
    setEditingPieceId(null);
  }, []);

  const confirmRemoveFromActions = useCallback(
    (piece: Piece) => {
      Alert.alert(
        `Remove ${piece.name}?`,
        "This also removes it from any saved fits.",
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Remove",
            style: "destructive",
            onPress: () => handleDeletePiece(piece.id),
          },
        ],
      );
    },
    [handleDeletePiece],
  );

  const handleReplacePhoto = useCallback(async (piece: Piece) => {
    try {
      const picked = await pickImage.fromLibrary();
      if (!picked) return;
      setReplacingPhoto(true);
      await pieces.replacePhoto(piece.id, picked.uri);
      // The photo changed but the piece record didn't; re-render the grid.
      setAllPieces((current) => [...current]);
    } catch (error) {
      Alert.alert(
        "Couldn’t replace photo",
        error instanceof Error ? error.message : "Please try again.",
      );
    } finally {
      setReplacingPhoto(false);
    }
  }, []);

  const handleEditFromActions = useCallback((piece: Piece) => {
    setEditingPieceId(piece.id);
  }, []);

  const handleShowPairings = useCallback(
    async (piece: Piece) => {
      try {
        const result = await ai.suggestPairings(piece.id);
        const names = allPieces
          .filter((candidate) => result.pair_ids.includes(candidate.id))
          .map((candidate) => candidate.name)
          .join(" · ");
        Alert.alert(
          "What it pairs with",
          [result.sentence, names].filter(Boolean).join("\n\n"),
        );
      } catch (error) {
        Alert.alert(
          "Couldn’t find pairings",
          error instanceof Error ? error.message : "Please try again.",
        );
      }
    },
    [allPieces],
  );

  const handleBuildFitAround = useCallback(
    async (piece: Piece) => {
      setBuildingFitFor(piece);
      try {
        const result = await ai.generateFit("", piece.id);
        const fit: Fit = {
          id: `fit_${Date.now().toString(36)}`,
          title: result.title,
          occasion: "Everyday",
          pieceIds: [...result.piece_ids, ...result.optional_piece_ids],
          why: result.why,
          missing: result.missing ?? "",
          styleProfileId: result.style_profile_id,
          styleProfileName: result.style_profile_name,
          rating: null,
          saved: Date.now(),
        };
        await fits.save(fit);
        router.push(`/outfits/${fit.id}` as Href);
      } catch (error) {
        Alert.alert(
          "Couldn’t generate a fit",
          error instanceof Error ? error.message : "Please try again.",
        );
      } finally {
        setBuildingFitFor(null);
      }
    },
    [router],
  );

  const searched = useMemo(
    () => allPieces.filter((piece) => matchesQuery(piece, query.trim())),
    [allPieces, query],
  );
  const inCategory = useMemo(
    () =>
      selectedCategory === null
        ? searched
        : searched.filter((piece) => piece.category === selectedCategory),
    [searched, selectedCategory],
  );
  const wearCounts = useMemo(
    () => wearCountsFrom(outfitPieceIds),
    [outfitPieceIds],
  );
  const filteredPieces = useMemo(
    () =>
      sortPieces(
        inCategory.filter(
          (piece) =>
            (selectedSubcategory === null ||
              piece.subcategory === selectedSubcategory) &&
            (fitFilter === null || piece.fit === fitFilter),
        ),
        activeSort,
        wearCounts,
      ),
    [inCategory, selectedSubcategory, fitFilter, activeSort, wearCounts],
  );

  const categoryCounts = useMemo(
    () => countBy(searched, (p) => p.category),
    [searched],
  );
  const subcategoryCounts = useMemo(
    () => countBy(inCategory, (p) => p.subcategory),
    [inCategory],
  );

  const brandOptions = useMemo(() => brandsFrom(allPieces), [allPieces]);
  const editingPiece =
    allPieces.find((piece) => piece.id === editingPieceId) ?? null;
  const actionsPiece =
    allPieces.find((piece) => piece.id === actionsPieceId) ?? null;

  if (buildingFitFor || replacingPhoto) {
    return <ArchiveLoadingScreen showTip={false} />;
  }

  return (
    <View style={styles.container}>
      <WardrobeHeader
        query={query}
        onQueryChange={setQuery}
        category={selectedCategory}
        onCategoryChange={(next) => {
          setSelectedCategory(next);
          // Drop a fit filter the new category doesn't offer.
          if (
            fitFilter &&
            next !== null &&
            !(pieceFitsFor(next) ?? []).includes(fitFilter)
          ) {
            setFitFilter(null);
          }
          scrollToTop();
        }}
        subcategory={selectedSubcategory}
        onSubcategoryChange={(next) => {
          setSelectedSubcategory(next);
          scrollToTop();
        }}
        categoryCounts={categoryCounts}
        subcategoryCounts={subcategoryCounts}
        onSortPress={() => setSortOpen(true)}
        filterActive={fitFilter !== null}
        freeRemaining={
          plan === "free" && allPieces.length >= FREE_PIECE_WARNING_AT
            ? Math.max(FREE_PIECE_LIMIT - allPieces.length, 0)
            : undefined
        }
        translateY={headerTranslateY}
        onLayout={handleHeaderLayout}
      />

      <AnimatedPhotoGrid
        ref={listRef}
        data={filteredPieces}
        keyExtractor={(piece) => piece.id}
        contentContainerStyle={[
          styles.grid,
          // The header overlays the grid, so the first row starts below it.
          {
            paddingTop: headerHeight + theme.spacing.sm,
            paddingBottom: dockHeight,
          },
        ]}
        scrollEventThrottle={16}
        onScroll={scrollHandler}
        keyboardDismissMode="on-drag"
        renderItem={({ item }) => (
          <PieceCard
            piece={item}
            onPress={() => setActionsPieceId(item.id)}
          />
        )}
        ListEmptyComponent={
          !piecesLoaded ? (
            <SkeletonGrid style={styles.skeleton} />
          ) : (
            <View style={styles.empty}>
              <Text style={styles.emptyHeading}>
                {allPieces.length === 0 ? "No pieces yet" : "Nothing matches"}
              </Text>
              <Text style={styles.emptyBody}>
                {allPieces.length === 0
                  ? "Add pieces from photos to start building your wardrobe."
                  : "Try a different search or filter."}
              </Text>
            </View>
          )
        }
      />

      <BottomDock
        icon="add-circle-outline"
        label="Add pieces from photos"
        accessibilityLabel="Add pieces from photos"
        onPress={handleAddPieces}
        loading={adding}
        onHeightChange={setDockHeight}
      />

      <SortSheet
        visible={sortOpen}
        options={sortOptions}
        value={activeSort}
        onSelect={handleSortChange}
        fitOptions={fitOptions}
        fitValue={fitFilter}
        onFitChange={setFitFilter}
        onClose={() => setSortOpen(false)}
      />

      <PieceDetailSheet
        piece={editingPiece}
        brandOptions={brandOptions}
        onClose={() => setEditingPieceId(null)}
        onSave={handleSavePiece}
        onDelete={handleDeletePiece}
      />
      <ItemActionSheet
        piece={actionsPiece}
        onClose={() => setActionsPieceId(null)}
        onBuildFit={(piece) => {
          setActionsPieceId(null);
          handleBuildFitAround(piece);
        }}
        onShowPairings={(piece) => {
          setActionsPieceId(null);
          handleShowPairings(piece);
        }}
        onEdit={(piece) => {
          setActionsPieceId(null);
          handleEditFromActions(piece);
        }}
        onReplacePhoto={(piece) => {
          setActionsPieceId(null);
          handleReplacePhoto(piece);
        }}
        onRemove={(piece) => {
          setActionsPieceId(null);
          confirmRemoveFromActions(piece);
        }}
      />
      <PhotoSourceSheet
        visible={choosingSource}
        title="Add pieces"
        onClose={() => setChoosingSource(false)}
        onPickCamera={() => handlePickSource("camera")}
        onPickLibrary={() => handlePickSource("library")}
      />
      <UpgradeSheet
        visible={upgradeOpen}
        onClose={() => setUpgradeOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  grid: {
    paddingHorizontal: PHOTO_GRID_GAP / 2,
  },
  // The list's content container already provides the grid's padding.
  skeleton: {
    paddingHorizontal: 0,
  },
  empty: {
    paddingTop: theme.spacing.xxl,
    alignItems: "center",
    justifyContent: "center",
    gap: theme.spacing.xxs,
    paddingHorizontal: theme.spacing.lg,
  },
  emptyHeading: {
    fontSize: theme.typography.subheadline.fontSize,
    lineHeight: theme.typography.subheadline.lineHeight,
    fontWeight: theme.typography.headline.fontWeight,
    color: theme.colors.text,
    textAlign: "center",
  },
  emptyBody: {
    fontSize: theme.typography.body.fontSize,
    lineHeight: theme.typography.body.lineHeight,
    color: theme.colors.textMuted,
    textAlign: "center",
  },
});
