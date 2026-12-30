import { Ionicons } from "@expo/vector-icons";
import type { FlashListRef } from "@shopify/flash-list";
import { useNavigation, useRouter, type Href } from "expo-router";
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
import { ArchiveLoadingScreen } from "@/components/ArchiveLoadingScreen";
import { BottomDock } from "@/components/BottomDock";
import { GroupChips } from "@/components/lookbook/GroupChips";
import { InspoActionSheet } from "@/components/lookbook/InspoActionSheet";
import { InspoDetailSheet } from "@/components/lookbook/InspoDetailSheet";
import { OutfitCard } from "@/components/outfits/OutfitCard";
import { OutfitDetailSheet } from "@/components/outfits/OutfitDetailSheet";
import {
    PHOTO_GRID_GAP,
    PhotoGrid,
    PhotoTile,
} from "@/components/PhotoGrid";
import { PhotoSourceSheet } from "@/components/PhotoSourceSheet";
import { SkeletonGrid } from "@/components/SkeletonGrid";
import { SortSheet } from "@/components/SortSheet";
import { errorMessage } from "@/lib/errorMessage";
import { pickImage, type PickedImage } from "@/media/pickImage";
import { formatDate, todayString } from "@/storage/dates";
import { fits, type Fit } from "@/storage/fits";
import { images } from "@/storage/images";
import { imageSourceForInspo, inspo, type InspoImage } from "@/storage/inspo";
import {
    inspoGroups,
    type InspoGroup,
    type InspoMemberships,
} from "@/storage/inspoGroups";
import {
    LOOKBOOK_SORT_OPTIONS,
    lookbookSort,
    sortLookbook,
    type LookbookSort,
} from "@/storage/lookbookSort";
import {
    generateOutfitId,
    generateOutfitImageId,
    imageSourceForOutfit,
    outfits,
    type Outfit,
} from "@/storage/outfits";
import { pieces, type Piece } from "@/storage/pieces";
import { photoStore } from "@/storage/photoStore";
import { profileStore, type Plan } from "@/storage/profile";
import { theme } from "@/theme/tokens";

type LookbookTab = "inspiration" | "myStyle";

/** A tile under Inspiration: a saved photo, or an outfit marked for it. */
type InspoEntry = { id: string; added: number; rating: number | null } & (
  | { photo: InspoImage; outfit?: undefined }
  | { outfit: Outfit; photo?: undefined }
);

export default function LookbookScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const inspoListRef = useRef<FlashListRef<InspoEntry>>(null);
  const myStyleListRef = useRef<FlashListRef<Outfit>>(null);
  const [activeTab, setActiveTab] = useState<LookbookTab>("inspiration");
  const [sorts, setSorts] = useState<Record<LookbookTab, LookbookSort>>({
    inspiration: "newest",
    myStyle: "newest",
  });
  const [sortOpen, setSortOpen] = useState(false);
  const [dockHeight, setDockHeight] = useState(0);

  const [allInspo, setAllInspo] = useState<InspoImage[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [addingInspo, setAddingInspo] = useState(false);
  const [expandedInspoId, setExpandedInspoId] = useState<string | null>(null);
  const [inspoActionsId, setInspoActionsId] = useState<string | null>(null);
  const [generatingFitFor, setGeneratingFitFor] = useState<InspoImage | null>(
    null,
  );

  const [groups, setGroups] = useState<InspoGroup[]>([]);
  const [memberships, setMemberships] = useState<InspoMemberships>({});
  // null shows every photo.
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);

  const [allOutfits, setAllOutfits] = useState<Outfit[]>([]);
  const [allPieces, setAllPieces] = useState<Piece[]>([]);
  const [selectedOutfitId, setSelectedOutfitId] = useState<string | null>(null);
  const [newOutfitId, setNewOutfitId] = useState<string | null>(null);
  const [addingOutfit, setAddingOutfit] = useState(false);
  const [choosingSource, setChoosingSource] = useState(false);
  // Until the plan loads, treat the account as free: no AI suggestions.
  const [plan, setPlan] = useState<Plan>("free");

  const load = useCallback(
    () =>
      Promise.all([inspo.list(), outfits.list(), pieces.list()])
        .then(([storedInspo, storedOutfits, storedPieces]) => {
          setAllInspo(storedInspo);
          setAllOutfits(storedOutfits);
          setAllPieces(storedPieces);
          setError(null);
        })
        .catch((err) => {
          setError(
            err instanceof Error ? err.message : "Couldn’t load lookbook.",
          );
        }),
    [],
  );

  // Loaded apart from the photos, so a problem here never hides them.
  const loadGroups = useCallback(
    () =>
      inspoGroups
        .list()
        .then((data) => {
          setGroups(data.groups);
          setMemberships(data.memberships);
        })
        .catch((err) => console.warn("[inspo] couldn't load groups", err)),
    [],
  );

  useEffect(() => {
    loadGroups();
    load().finally(() => setLoading(false));
    profileStore
      .getUserProfile()
      .then((profile) => setPlan(profile.plan))
      .catch(() => {});
    Promise.all([
      lookbookSort.get("inspiration"),
      lookbookSort.get("myStyle"),
    ]).then(([inspiration, myStyle]) => setSorts({ inspiration, myStyle }));
  }, [load, loadGroups]);

  const handleSortChange = useCallback(
    (next: LookbookSort) => {
      setSorts((current) => ({ ...current, [activeTab]: next }));
      lookbookSort.set(activeTab, next).catch(() => {});
    },
    [activeTab],
  );

  // Re-tapping the Lookbook tab while already on it returns to the
  // Inspiration sub-tab and scrolls both lists back to the top.
  useEffect(() => {
    const unsubscribe = navigation.addListener("tabPress" as never, () => {
      if (!navigation.isFocused()) return;
      setActiveTab("inspiration");
      setSelectedGroupId(null);
      inspoListRef.current?.scrollToOffset({ offset: 0, animated: true });
      myStyleListRef.current?.scrollToOffset({ offset: 0, animated: true });
    });
    return unsubscribe;
  }, [navigation]);

  async function handleRefresh() {
    setRefreshing(true);
    await Promise.all([load(), loadGroups()]);
    setRefreshing(false);
  }

  async function handleRateInspo(id: string, rating: number | null) {
    const previous = allInspo;
    setAllInspo((current) =>
      current.map((entry) => (entry.id === id ? { ...entry, rating } : entry)),
    );
    try {
      await inspo.setRating(id, rating);
    } catch (error) {
      setAllInspo(previous);
      Alert.alert(
        "Couldn’t save rating",
        error instanceof Error ? error.message : "Please try again.",
      );
    }
  }

  async function handleDeleteInspo(id: string) {
    try {
      await inspo.remove(id);
      setAllInspo((current) => current.filter((entry) => entry.id !== id));
      setInspoActionsId(null);
    } catch (error) {
      Alert.alert(
        "Couldn’t remove photo",
        error instanceof Error ? error.message : "Please try again.",
      );
    }
  }

  function confirmRemoveInspo(entry: InspoImage) {
    Alert.alert("Remove this inspiration photo?", "This cannot be undone.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: () => handleDeleteInspo(entry.id),
      },
    ]);
  }

  async function setPhotoGroups(inspoId: string, groupIds: string[]) {
    const previous = memberships[inspoId] ?? [];
    setMemberships((current) => ({ ...current, [inspoId]: groupIds }));
    try {
      // Outfits marked for inspiration are grouped the same way as photos.
      if (allOutfits.some((outfit) => outfit.id === inspoId)) {
        await inspoGroups.setOutfitGroups(inspoId, groupIds);
      } else {
        await inspoGroups.setPhotoGroups(inspoId, groupIds);
      }
    } catch (error) {
      setMemberships((current) => ({ ...current, [inspoId]: previous }));
      Alert.alert("Couldn’t update groups", errorMessage(error));
    }
  }

  async function createGroup(name: string) {
    const group = await inspoGroups.create(name);
    setGroups((current) => [...current, group]);
    return group;
  }

  function photoGroupProps(inspoId: string) {
    const groupIds = memberships[inspoId] ?? [];
    return {
      groups,
      selectedIds: groupIds,
      onToggle: (groupId: string) =>
        setPhotoGroups(
          inspoId,
          groupIds.includes(groupId)
            ? groupIds.filter((id) => id !== groupId)
            : [...groupIds, groupId],
        ),
      // A group made from a photo starts with that photo in it.
      onCreate: async (name: string) => {
        const group = await createGroup(name);
        await setPhotoGroups(inspoId, [...groupIds, group.id]);
      },
    };
  }

  function confirmRemoveGroup(group: InspoGroup) {
    Alert.alert(
      `Delete “${group.name}”?`,
      "Its photos stay in your inspiration.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete group",
          style: "destructive",
          onPress: async () => {
            try {
              await inspoGroups.remove(group.id);
              setGroups((current) =>
                current.filter((entry) => entry.id !== group.id),
              );
              setSelectedGroupId((current) =>
                current === group.id ? null : current,
              );
            } catch (error) {
              Alert.alert("Couldn’t delete group", errorMessage(error));
            }
          },
        },
      ],
    );
  }

  async function handleAddInspiration() {
    setAddingInspo(true);
    try {
      const picked = await pickImage.manyFromLibrary();
      if (picked.length === 0) return;

      const added: InspoImage[] = [];
      for (const asset of picked) {
        const image = await prepareAiImage(asset.uri);
        const result = await ai.distillInspiration(image);
        added.push(await inspo.add(asset.uri, result.vibe, image));
      }
      setAllInspo((current) => [...added, ...current]);
      // Photos added while looking at a group belong to it.
      if (selectedGroupId) {
        for (const entry of added) {
          await setPhotoGroups(entry.id, [selectedGroupId]);
        }
      }
    } catch (error) {
      Alert.alert(
        "Couldn’t add inspiration",
        error instanceof Error ? error.message : "Please try again.",
      );
    } finally {
      setAddingInspo(false);
    }
  }

  async function handleGenerateFromInspo(entry: InspoImage) {
    setGeneratingFitFor(entry);
    try {
      const result = await ai.generateFit("", undefined, entry.id);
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
      setGeneratingFitFor(null);
    }
  }

  const suggestOutfitPieces = useCallback(async (outfit: Outfit) => {
    const [coverImageId] = outfit.imageIds;
    const uri = coverImageId ? await images.localUri(coverImageId) : null;
    if (!uri) return [];
    const result = await ai.matchOutfitPieces(await prepareAiImage(uri));
    return result.matches.map((match) => match.piece_id);
  }, []);

  const savePickedOutfitImages = useCallback(async (picked: PickedImage[]) => {
    if (picked.length === 0) return;
    setAddingOutfit(true);
    try {
      const selected = picked.slice(0, 3);
      const imageIds: string[] = [];
      for (const asset of selected) {
        const imageId = generateOutfitImageId();
        await photoStore.upload("outfits", imageId, asset.uri);
        imageIds.push(imageId);
      }

      const outfit: Outfit = {
        id: generateOutfitId(),
        userId: null,
        sourceType: "self-photo",
        imageIds,
        dateWorn: todayString(),
        pieceIds: [],
        profileTag: null,
        occasion: "",
        note: "",
        inInspo: false,
        rating: null,
        added: Date.now(),
      };
      await outfits.save(outfit);
      setAllOutfits((current) => [...current, outfit]);
      setNewOutfitId(outfit.id);
      setSelectedOutfitId(outfit.id);
    } catch (error) {
      Alert.alert(
        "Couldn’t add outfit",
        error instanceof Error ? error.message : "Please try again.",
      );
    } finally {
      setAddingOutfit(false);
    }
  }, []);

  const handlePickOutfitSource = useCallback(
    async (source: "camera" | "library") => {
      setChoosingSource(false);
      try {
        const picked =
          source === "camera"
            ? await pickImage.fromCamera()
            : await pickImage.manyFromLibrary();
        await savePickedOutfitImages(
          Array.isArray(picked) ? picked : picked ? [picked] : [],
        );
      } catch (error) {
        Alert.alert(
          "Couldn’t open photos",
          error instanceof Error ? error.message : "Please try again.",
        );
      }
    },
    [savePickedOutfitImages],
  );

  const handleSaveOutfit = useCallback(async (updated: Outfit) => {
    await outfits.save(updated);
    setAllOutfits((current) =>
      current.map((outfit) => (outfit.id === updated.id ? updated : outfit)),
    );
    setNewOutfitId(null);
  }, []);

  const handleDeleteOutfit = useCallback(async (id: string) => {
    await outfits.remove(id);
    setAllOutfits((current) => current.filter((outfit) => outfit.id !== id));
    setSelectedOutfitId(null);
    setNewOutfitId(null);
  }, []);

  if (loading) {
    return (
      <View style={styles.container}>
        <SkeletonGrid style={styles.grid} />
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.center}>
        <Text style={styles.emptyBody}>{error}</Text>
      </View>
    );
  }

  if (generatingFitFor) return <ArchiveLoadingScreen showTip={false} />;

  const groupCounts = new Map<string, number>();
  // Groups hold saved photos and the outfits marked for inspiration.
  const inspoEntries: InspoEntry[] = [
    ...allInspo.map((photo) => ({
      id: photo.id,
      added: photo.added,
      rating: photo.rating,
      photo,
    })),
    ...allOutfits
      .filter((outfit) => outfit.inInspo)
      .map((outfit) => ({
        id: outfit.id,
        added: outfit.added,
        rating: outfit.rating,
        outfit,
      })),
  ];
  for (const entry of inspoEntries) {
    for (const groupId of memberships[entry.id] ?? []) {
      groupCounts.set(groupId, (groupCounts.get(groupId) ?? 0) + 1);
    }
  }
  const shownInspo = selectedGroupId
    ? inspoEntries.filter((entry) =>
        memberships[entry.id]?.includes(selectedGroupId),
      )
    : inspoEntries;
  const sortedInspo = sortLookbook(shownInspo, sorts.inspiration);
  const sortedOutfits = sortLookbook(allOutfits, sorts.myStyle);
  const selectedOutfit =
    allOutfits.find((outfit) => outfit.id === selectedOutfitId) ?? null;
  const expandedInspo =
    allInspo.find((entry) => entry.id === expandedInspoId) ?? null;
  const inspoActionsEntry =
    allInspo.find((entry) => entry.id === inspoActionsId) ?? null;

  return (
    <View style={styles.container}>
      <View style={styles.tabBar}>
        <TabButton
          label="Inspiration"
          active={activeTab === "inspiration"}
          onPress={() => setActiveTab("inspiration")}
        />
        <TabButton
          label="My Style"
          active={activeTab === "myStyle"}
          onPress={() => setActiveTab("myStyle")}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Sort"
          hitSlop={theme.spacing.xs}
          onPress={() => setSortOpen(true)}
          style={styles.sortButton}
        >
          <Ionicons
            name="swap-vertical"
            size={theme.spacing.md + 2}
            color={theme.colors.text}
          />
        </Pressable>
      </View>

      <SortSheet
        visible={sortOpen}
        options={LOOKBOOK_SORT_OPTIONS}
        value={sorts[activeTab]}
        onSelect={handleSortChange}
        onClose={() => setSortOpen(false)}
      />

      {activeTab === "inspiration" ? (
        <>
          <GroupChips
            groups={groups}
            counts={groupCounts}
            all={{
              count: inspoEntries.length,
              active: selectedGroupId === null,
              onPress: () => setSelectedGroupId(null),
            }}
            isActive={(groupId) => groupId === selectedGroupId}
            onPressGroup={setSelectedGroupId}
            onLongPressGroup={confirmRemoveGroup}
            onCreate={async (name) => {
              const group = await createGroup(name);
              setSelectedGroupId(group.id);
            }}
          />
          <PhotoGrid
            ref={inspoListRef}
            data={sortedInspo}
            keyExtractor={(entry) => entry.id}
            contentContainerStyle={[
              styles.grid,
              { paddingBottom: dockHeight },
            ]}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={handleRefresh}
                tintColor={theme.colors.accent}
              />
            }
            renderItem={({ item }) =>
              item.photo ? (
                <InspoCard
                  entry={item.photo}
                  onPress={() => setExpandedInspoId(item.id)}
                  onActionsPress={() => setInspoActionsId(item.id)}
                />
              ) : (
                <PhotoTile
                  id={item.id}
                  source={imageSourceForOutfit(item.outfit, "thumb")}
                  accessibilityLabel={`My outfit from ${formatDate(item.outfit.dateWorn)}`}
                  onPress={() => setSelectedOutfitId(item.id)}
                  onLongPress={() => setSelectedOutfitId(item.id)}
                />
              )
            }
            ListEmptyComponent={
              <View style={styles.empty}>
                <Text style={styles.emptyBody}>
                  {selectedGroupId
                    ? "Nothing in this group yet. Hold a photo or one of your outfits under All to add it, or add new ones here."
                    : "No inspiration images yet."}
                </Text>
              </View>
            }
          />
          <BottomDock
            icon="images-outline"
            label="Add inspiration"
            accessibilityLabel="Add inspiration photos"
            onPress={handleAddInspiration}
            loading={addingInspo}
            onHeightChange={setDockHeight}
          />

          <InspoDetailSheet
            entry={expandedInspo}
            onClose={() => setExpandedInspoId(null)}
            onRate={handleRateInspo}
            groupProps={photoGroupProps(expandedInspo?.id ?? "")}
          />
          <InspoActionSheet
            entry={inspoActionsEntry}
            onClose={() => setInspoActionsId(null)}
            onGenerateFit={(entry) => {
              setInspoActionsId(null);
              handleGenerateFromInspo(entry);
            }}
            onRemove={confirmRemoveInspo}
            groupProps={photoGroupProps(inspoActionsEntry?.id ?? "")}
          />
        </>
      ) : (
        <>
          <Text style={styles.subtitle}>
            A photographic record of what you’ve actually worn.
          </Text>
          <PhotoGrid
            ref={myStyleListRef}
            data={sortedOutfits}
            keyExtractor={(outfit) => outfit.id}
            contentContainerStyle={[
              styles.grid,
              { paddingBottom: dockHeight },
            ]}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={handleRefresh}
                tintColor={theme.colors.accent}
              />
            }
            renderItem={({ item }) => (
              <OutfitCard
                outfit={item}
                onPress={() => setSelectedOutfitId(item.id)}
              />
            )}
            ListEmptyComponent={
              <View style={styles.empty}>
                <Text style={styles.emptyHeading}>Nothing logged yet</Text>
                <Text style={styles.emptyBody}>
                  Add your first outfit to get started.
                </Text>
              </View>
            }
          />

          <BottomDock
            icon="camera-outline"
            label="Log an outfit"
            accessibilityLabel="Log an outfit"
            onPress={() => setChoosingSource(true)}
            loading={addingOutfit}
            onHeightChange={setDockHeight}
          />

          <PhotoSourceSheet
            visible={choosingSource}
            title="Add outfit"
            onClose={() => setChoosingSource(false)}
            onPickCamera={() => handlePickOutfitSource("camera")}
            onPickLibrary={() => handlePickOutfitSource("library")}
          />
        </>
      )}

      <OutfitDetailSheet
        outfit={selectedOutfit}
        pieces={allPieces}
        startInEditMode={selectedOutfitId === newOutfitId}
        onClose={() => {
          setSelectedOutfitId(null);
          setNewOutfitId(null);
        }}
        onSave={handleSaveOutfit}
        onDelete={handleDeleteOutfit}
        onSuggestPieces={plan === "free" ? undefined : suggestOutfitPieces}
        groupProps={photoGroupProps(selectedOutfit?.id ?? "")}
      />
    </View>
  );
}

function TabButton({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[styles.tabButton, active && styles.tabButtonActive]}
    >
      <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>
        {label}
      </Text>
    </Pressable>
  );
}

function InspoCard({
  entry,
  onPress,
  onActionsPress,
}: {
  entry: InspoImage;
  onPress: () => void;
  onActionsPress: () => void;
}) {
  return (
    <PhotoTile
      id={entry.id}
      source={imageSourceForInspo(entry, "thumb")}
      accessibilityLabel={entry.vibe || "Inspiration photo"}
      onPress={onPress}
      onLongPress={onActionsPress}
    />
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  tabBar: {
    flexDirection: "row",
    gap: theme.spacing.xs,
    paddingHorizontal: theme.spacing.md,
    paddingTop: theme.spacing.sm,
    paddingBottom: theme.spacing.xs,
  },
  // Same look as the Wardrobe sort button, sized to sit beside the tab pills.
  sortButton: {
    width: 36,
    height: 36,
    borderRadius: theme.radii.pill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.colors.backgroundElevated,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: theme.colors.border,
  },
  tabButton: {
    flex: 1,
    alignItems: "center",
    paddingVertical: theme.spacing.xs,
    borderRadius: theme.radii.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.backgroundElevated,
  },
  tabButtonActive: {
    backgroundColor: theme.colors.accent,
    borderColor: theme.colors.accent,
  },
  tabLabel: {
    fontSize: theme.typography.subheadline.fontSize,
    lineHeight: theme.typography.subheadline.lineHeight,
    color: theme.colors.textMuted,
    fontWeight: theme.typography.headline.fontWeight,
  },
  tabLabelActive: {
    color: theme.colors.background,
  },
  subtitle: {
    fontSize: theme.typography.footnote.fontSize,
    lineHeight: theme.typography.footnote.lineHeight,
    color: theme.colors.textMuted,
    paddingHorizontal: theme.spacing.md,
    paddingBottom: theme.spacing.xs,
  },
  grid: {
    paddingHorizontal: PHOTO_GRID_GAP / 2,
    paddingTop: PHOTO_GRID_GAP,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.colors.background,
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
