import type { CSSProperties, ReactNode } from "react";
import { TYPEFACES, type DesignPage, type DesignSize, type Piece } from "@catervas/core";

/**
 * How one piece is drawn. Every place a design is shown uses this: the stage,
 * the strip of pages, the presentation and the exported pictures. That is
 * what makes a design look the same in all of them.
 */
export function pieceStyle(piece: Piece): CSSProperties {
  if (piece.kind === "line") {
    const length = Math.hypot(piece.x2 - piece.x1, piece.y2 - piece.y1);
    return {
      position: "absolute",
      left: piece.x1,
      top: piece.y1 - piece.thickness / 2,
      width: length,
      height: piece.thickness,
      background: piece.color,
      transformOrigin: "0 50%",
      transform: `rotate(${Math.atan2(piece.y2 - piece.y1, piece.x2 - piece.x1)}rad)`,
    };
  }
  const place: CSSProperties = { position: "absolute", left: piece.x, top: piece.y, width: piece.w };
  if (piece.kind === "text") {
    return {
      ...place,
      fontFamily: `${TYPEFACES[piece.font].css}, sans-serif`,
      fontSize: piece.size,
      fontWeight: piece.weight,
      color: piece.color,
      textAlign: piece.align,
      lineHeight: piece.lineHeight,
      letterSpacing: 0,
      whiteSpace: "pre-wrap",
      overflowWrap: "break-word",
      margin: 0,
    };
  }
  if (piece.kind === "shape") {
    return {
      ...place,
      height: piece.h,
      boxSizing: "border-box",
      background: piece.fill ?? "transparent",
      border: piece.border && piece.borderWidth > 0 ? `${piece.borderWidth}px solid ${piece.border}` : undefined,
      borderRadius: piece.shape === "ellipse" ? "50%" : piece.radius,
    };
  }
  return { ...place, height: piece.h, borderRadius: piece.radius, overflow: "hidden" };
}

/** One piece's own content: its words or its picture. A shape and a line have none. */
export function PieceContent({ piece, pictureUrl }: { piece: Piece; pictureUrl: (fileId: string) => string }) {
  if (piece.kind === "text") return <>{piece.text}</>;
  if (piece.kind !== "picture") return null;
  return (
    <img
      src={pictureUrl(piece.file)}
      alt=""
      draggable={false}
      style={{ display: "block", width: "100%", height: "100%", objectFit: piece.fit === "fill" ? "cover" : "contain" }}
    />
  );
}

/**
 * A page drawn at a scale. The page keeps its own units inside and is shrunk
 * or grown as a whole, so nothing is ever laid out differently at another size.
 */
export function PageView({
  page,
  size,
  scale,
  pictureUrl,
  children,
  renderPiece,
}: {
  page: DesignPage;
  size: DesignSize;
  scale: number;
  pictureUrl: (fileId: string) => string;
  /** Drawn inside the page, in its units, above the pieces. */
  children?: ReactNode;
  /** The stage draws each piece itself, to make it something that can be selected. */
  renderPiece?: (piece: Piece) => ReactNode;
}) {
  return (
    <div style={{ width: size.w * scale, height: size.h * scale, overflow: "hidden", position: "relative" }}>
      <div
        style={{
          width: size.w,
          height: size.h,
          position: "relative",
          overflow: "hidden",
          background: page.background,
          transform: `scale(${scale})`,
          transformOrigin: "0 0",
        }}
      >
        {page.pieces.map((piece) =>
          renderPiece ? (
            renderPiece(piece)
          ) : (
            <div key={piece.id} style={pieceStyle(piece)}>
              <PieceContent piece={piece} pictureUrl={pictureUrl} />
            </div>
          ),
        )}
        {children}
      </div>
    </div>
  );
}
