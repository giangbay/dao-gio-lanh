import { photoSrc, photoSrcSet } from "../../photos.js";

export function Photo({
  photo,
  className,
  sizes = "(max-width: 760px) 100vw, 50vw",
  width = 1200,
  loading = "lazy",
  fetchPriority,
  alt,
}) {
  return (
    <img
      className={className}
      src={photoSrc(photo, width)}
      srcSet={photoSrcSet(photo)}
      sizes={sizes}
      width={photo.width}
      height={photo.height}
      alt={alt ?? photo.alt}
      loading={loading}
      fetchPriority={fetchPriority}
      decoding="async"
    />
  );
}
