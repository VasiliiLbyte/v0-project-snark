export const AVATAR_PREVIEW_SIZE = 360
export const AVATAR_VIEWPORT_SIZE = 280
const OUTPUT_SIZE = 512

export interface AvatarCropState {
  scale: number
  offsetX: number
  offsetY: number
}

export const DEFAULT_AVATAR_CROP: AvatarCropState = {
  scale: 1,
  offsetX: 0,
  offsetY: 0,
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const image = new Image()
    image.onload = () => {
      URL.revokeObjectURL(url)
      resolve(image)
    }
    image.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error("Не удалось загрузить изображение"))
    }
    image.src = url
  })
}

export async function cropAvatarFile(
  file: File,
  crop: AvatarCropState,
  outputSize = OUTPUT_SIZE
): Promise<File> {
  const image = await loadImage(file)
  const fit = Math.min(AVATAR_PREVIEW_SIZE / image.naturalWidth, AVATAR_PREVIEW_SIZE / image.naturalHeight)
  const scale = fit * crop.scale
  const drawWidth = image.naturalWidth * scale
  const drawHeight = image.naturalHeight * scale
  const radius = AVATAR_VIEWPORT_SIZE / 2
  const x = radius - drawWidth / 2 + crop.offsetX
  const y = radius - drawHeight / 2 + crop.offsetY

  const output = document.createElement("canvas")
  output.width = outputSize
  output.height = outputSize
  const outputCtx = output.getContext("2d")
  if (!outputCtx) throw new Error("Canvas не поддерживается")

  const outputScale = outputSize / AVATAR_VIEWPORT_SIZE
  outputCtx.scale(outputScale, outputScale)
  outputCtx.beginPath()
  outputCtx.arc(radius, radius, radius, 0, Math.PI * 2)
  outputCtx.clip()
  outputCtx.drawImage(image, x, y, drawWidth, drawHeight)

  const blob = await new Promise<Blob>((resolve, reject) => {
    output.toBlob(
      (result) => {
        if (result) resolve(result)
        else reject(new Error("Не удалось обработать изображение"))
      },
      "image/png"
    )
  })

  const baseName = file.name.replace(/\.[^.]+$/, "") || "avatar"
  return new File([blob], `${baseName}-cropped.png`, { type: "image/png" })
}
