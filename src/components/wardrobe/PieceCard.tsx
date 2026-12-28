import { PhotoTile } from "@/components/PhotoGrid";
import { imageSourceFor, type Piece } from "@/storage/pieces";

interface PieceCardProps {
  piece: Piece;
  onPress: () => void;
}

export function PieceCard({ piece, onPress }: PieceCardProps) {
  return (
    <PhotoTile
      id={piece.id}
      source={imageSourceFor(piece, "thumb")}
      accessibilityLabel={`${piece.name}, ${piece.subcategory ?? piece.category}`}
      onPress={onPress}
    />
  );
}
