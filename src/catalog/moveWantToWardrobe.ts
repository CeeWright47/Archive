import { ai } from "@/ai";
import { prepareAiImage } from "@/ai/image";
import { AI_CATEGORY_MAP } from "@/catalog/catalogPieces";
import { pieces, type Piece } from "@/storage/pieces";
import { photoStore } from "@/storage/photoStore";
import {
    imageUriForWant,
    wants,
    type Want,
    type WantDetails,
} from "@/storage/wants";

/**
 * Turns a bought item into a wardrobe piece and takes it off Buy later. The
 * item is only removed once the piece is saved.
 */
export async function moveWantToWardrobe(
  want: Want,
  details: WantDetails,
): Promise<void> {
  const uri = imageUriForWant(want);
  if (!uri) throw new Error("This item’s photo isn’t available.");

  // Fills in what Buy later doesn't record: colour, material, seasons.
  const catalog = await ai.catalogGarment(await prepareAiImage(uri));
  // Derived from the want, so retrying after a failure can't make a duplicate.
  const id = `bought-${want.id}`;
  const imagePath = await photoStore.upload("pieces", id, uri);
  const piece: Piece = {
    id,
    name: details.item.trim() || catalog.name || "New piece",
    brand: details.store.trim() || catalog.brand?.trim() || null,
    category:
      details.category ?? AI_CATEGORY_MAP[catalog.category] ?? "Tops",
    subcategory: null,
    color: catalog.color,
    material: catalog.material,
    vibe: catalog.vibe,
    seasons: catalog.seasons,
    fit: null,
    rating: null,
    createdAt: Date.now(),
  };
  await pieces.save(piece, { imagePath });
  await photoStore.register([{ localId: id, path: imagePath }]);
  await wants.remove(want.id);
}
