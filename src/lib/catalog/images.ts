const fallbackImage = "photo-1500530855697-b586d89ba3ee";

export function catalogImageUrl(image: string, width: number) {
  if (image.startsWith("http://") || image.startsWith("https://")) {
    return image;
  }

  const photoId = image || fallbackImage;
  return `https://images.unsplash.com/${photoId}?auto=format&fit=crop&w=${width}&q=85`;
}

export const posterUrl = catalogImageUrl;
export const seriesImageUrl = catalogImageUrl;
