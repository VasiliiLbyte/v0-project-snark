"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { ZoomIn, ZoomOut } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Slider } from "@/components/ui/slider"
import {
  AVATAR_PREVIEW_SIZE,
  AVATAR_VIEWPORT_SIZE,
  cropAvatarFile,
  DEFAULT_AVATAR_CROP,
  type AvatarCropState,
} from "@/lib/image/crop-avatar"
import { cn } from "@/lib/utils"

interface AvatarImageEditorProps {
  file: File | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: (file: File) => void
}

const cropDiameter = AVATAR_VIEWPORT_SIZE / AVATAR_PREVIEW_SIZE * 100
const arrowOffsets = new Map([
  ["ArrowLeft", [-8, 0]], ["ArrowRight", [8, 0]],
  ["ArrowUp", [0, -8]], ["ArrowDown", [0, 8]],
])

export function AvatarImageEditor({ file, open, onOpenChange, onConfirm }: AvatarImageEditorProps) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [crop, setCrop] = useState<AvatarCropState>(DEFAULT_AVATAR_CROP)
  const [processing, setProcessing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const dragRef = useRef<{ startX: number; startY: number; originX: number; originY: number } | null>(null)

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null)
      return
    }
    const url = URL.createObjectURL(file)
    setPreviewUrl(url)
    setCrop(DEFAULT_AVATAR_CROP)
    setError(null)
    return () => URL.revokeObjectURL(url)
  }, [file])

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId)
    dragRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      originX: crop.offsetX,
      originY: crop.offsetY,
    }
  }

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    if (!drag) return
    const ratio = AVATAR_PREVIEW_SIZE / event.currentTarget.getBoundingClientRect().width
    setCrop((prev) => ({
      ...prev,
      offsetX: drag.originX + (event.clientX - drag.startX) * ratio,
      offsetY: drag.originY + (event.clientY - drag.startY) * ratio,
    }))
  }

  const onDragEnd = () => {
    dragRef.current = null
  }

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const offset = arrowOffsets.get(event.key)
    if (!offset) return
    event.preventDefault()
    setCrop((prev) => ({ ...prev, offsetX: prev.offsetX + offset[0], offsetY: prev.offsetY + offset[1] }))
  }

  const handleConfirm = useCallback(async () => {
    if (!file) return
    setProcessing(true)
    setError(null)
    try {
      const cropped = await cropAvatarFile(file, crop)
      onConfirm(cropped)
      onOpenChange(false)
    } catch {
      setError("Не удалось обрезать изображение")
    } finally {
      setProcessing(false)
    }
  }, [crop, file, onConfirm, onOpenChange])

  const scalePercent = Math.round(crop.scale * 100)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg" closeLabel="Закрыть">
        <DialogHeader>
          <DialogTitle>Редактирование фото</DialogTitle>
          <DialogDescription>
            Перетащите фото и измените масштаб. Область в круге будет сохранена как аватар.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div
            className={cn(
              "relative mx-auto aspect-square w-full overflow-hidden rounded-lg bg-muted ring-1 ring-inset ring-border",
              "touch-none cursor-grab focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring active:cursor-grabbing"
            )}
            style={{ maxWidth: AVATAR_PREVIEW_SIZE }}
            role="group"
            aria-label="Положение фото"
            tabIndex={0}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onLostPointerCapture={onDragEnd}
            onKeyDown={onKeyDown}
          >
            {previewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={previewUrl}
                alt="Предпросмотр"
                draggable={false}
                className="pointer-events-none absolute inset-0 size-full select-none object-contain"
                style={{
                  transform: `translate(${crop.offsetX / AVATAR_PREVIEW_SIZE * 100}%, ${crop.offsetY / AVATAR_PREVIEW_SIZE * 100}%) scale(${crop.scale})`,
                }}
              />
            ) : null}
            <div aria-hidden="true" className="pointer-events-none absolute top-1/2 left-1/2 aspect-square -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white ring-1 ring-primary"
              style={{ width: `${cropDiameter}%` }} />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Масштаб</Label>
              <span className="text-xs text-muted-foreground">{scalePercent}%</span>
            </div>
            <div className="flex items-center gap-3">
              <ZoomOut className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <Slider
                aria-label="Масштаб фото"
                min={100}
                max={300}
                step={1}
                value={[scalePercent]}
                onValueChange={(value) =>
                  setCrop((prev) => ({ ...prev, scale: (value[0] ?? 100) / 100 }))
                }
              />
              <ZoomIn className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            </div>
          </div>

          {error ? <p className="text-sm text-destructive">{error}</p> : null}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Отмена
          </Button>
          <Button
            type="button"
            className="bg-[#16223b] hover:bg-[#16223b]/90"
            disabled={!file || processing}
            onClick={() => void handleConfirm()}
          >
            {processing ? "Обработка..." : "Применить"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
