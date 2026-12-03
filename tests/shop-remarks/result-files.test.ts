import { describe, expect, it } from "vitest"
import { matchesShopRemarkResultFileHeader } from "@/lib/shop-remarks/result-file-format"
import { shopRemarkFilesSchema, shopRemarkRegistrationUploadSchema, shopRemarkResultUploadSchema } from "@/lib/validators/shop-remark-result-files"
import { createShopRemarkSchema, shopRemarkActionSchema } from "@/lib/validators/shop-remarks"
import { SHOP_REMARK_RESULT_FILE_MAX_BYTES } from "@/types/shop-remarks"

const uploadId = "11111111-1111-4111-8111-111111111111"
const drawing = { kind: "drawing", fileName: "Кронштейн А.pdf", revision: "А.02", uploadId }
const resolve = { action: "resolve", version: 3, actualDate: "2026-11-26", resolution: "Уточнили чертёж" }

describe("вложения результата отработки", () => {
  it("сохраняет совместимость с завершением текстом и требует ревизию каждого файла", () => {
    expect(shopRemarkActionSchema.safeParse(resolve).success).toBe(true)
    expect(shopRemarkActionSchema.safeParse({ ...resolve, resultFiles: [drawing] }).success).toBe(true)
    expect(shopRemarkFilesSchema.safeParse([{ ...drawing, revision: "  " }]).success).toBe(false)
    expect(shopRemarkFilesSchema.safeParse([drawing, drawing]).success).toBe(false)
  })

  it("разрешает при регистрации чертёж или модель и требует ревизию выбранного файла", () => {
    const remark = { article: "Корпус", description: "Уточнить отверстия", category: "technology", receivedDate: "2026-11-26", requestId: uploadId }
    const model = { ...drawing, kind: "model", fileName: "bracket.step" }
    expect(createShopRemarkSchema.safeParse(remark).success).toBe(true)
    expect(createShopRemarkSchema.safeParse({ ...remark, registrationFiles: [drawing, model] }).success).toBe(true)
    expect(createShopRemarkSchema.safeParse({ ...remark, registrationFiles: [{ ...model, revision: "" }] }).success).toBe(false)
    expect(shopRemarkRegistrationUploadSchema.safeParse({ kind: "model", fileName: model.fileName, requestId: uploadId, sizeBytes: 100 }).success).toBe(true)
  })

  it("принимает JPEG и PNG как единственный файл КД при регистрации и завершении", () => {
    for (const fileName of ["Чертёж.JPG", "Чертёж.jpeg", "Чертёж.PNG"]) {
      const file = { ...drawing, fileName }
      expect(shopRemarkRegistrationUploadSchema.safeParse({ kind: "drawing", fileName, requestId: uploadId, sizeBytes: 100 }).success).toBe(true)
      expect(shopRemarkActionSchema.safeParse({ ...resolve, resultFiles: [file] }).success).toBe(true)
      expect(shopRemarkFilesSchema.safeParse([{ ...file, kind: "model" }]).success).toBe(false)
    }
  })

  it("проверяет расширение, безопасное имя и лимит 50 МБ", () => {
    const model = { kind: "model", fileName: "Bracket.STP", sizeBytes: SHOP_REMARK_RESULT_FILE_MAX_BYTES, version: 3 }
    expect(shopRemarkResultUploadSchema.safeParse(model).success).toBe(true)
    expect(shopRemarkResultUploadSchema.safeParse({ ...model, fileName: "Bracket.step" }).success).toBe(true)
    expect(shopRemarkResultUploadSchema.safeParse({ ...model, fileName: "../Bracket.step" }).success).toBe(false)
    expect(shopRemarkResultUploadSchema.safeParse({ ...model, fileName: "Bracket.pdf" }).success).toBe(false)
    expect(shopRemarkResultUploadSchema.safeParse({ ...model, sizeBytes: 0 }).success).toBe(false)
    expect(shopRemarkResultUploadSchema.safeParse({ ...model, sizeBytes: model.sizeBytes + 1 }).success).toBe(false)
  })

  it("проверяет содержимое PDF и STEP отдельно от расширения", () => {
    const bytes = (data: string) => new TextEncoder().encode(data)
    expect(matchesShopRemarkResultFileHeader("drawing", bytes("%PDF-1.7\n"))).toBe(true)
    expect(matchesShopRemarkResultFileHeader("model", bytes("\uFEFFISO-10303-21;\nHEADER;"))).toBe(true)
    expect(matchesShopRemarkResultFileHeader("drawing", bytes("ISO-10303-21;"))).toBe(false)
    expect(matchesShopRemarkResultFileHeader("model", bytes("%PDF-1.7"))).toBe(false)
  })
})
