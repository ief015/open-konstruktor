const images: Map<string, HTMLImageElement> = new Map();

function findImage(src: string): HTMLImageElement {
  const image = images.get(src);
  if (image) {
    return image;
  }
  const newImage = new Image();
  newImage.src = src;
  images.set(src, newImage);
  return newImage;
}

function findImageAsync(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = findImage(src);
    if (image.complete) {
      resolve(image);
    } else {
      image.onload = () => resolve(image);
      image.onerror = (err) => reject(err);
    }
  });
}

export default function useImageLoader() {
  return {
    findImage,
    findImageAsync,
  };
}
