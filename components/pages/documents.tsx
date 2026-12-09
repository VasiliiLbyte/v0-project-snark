'use client'

import Link from "next/link"
import { BookOpen, ArrowRight } from "lucide-react"
import { documents } from "@/lib/contact-network/model"
import { useEffect, useMemo, useState, useTransition } from 'react'
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { toast } from '@/hooks/use-toast'
import { Search, Download, Eye, FileText, Lock, Upload, Loader2 } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useAuth } from '@/hooks/use-auth'
import type {
  DepartmentTreeNode,
  DepartmentsTreeResponse,
  DocumentMetadataCreateResponse,
  DocumentsData,
} from '@/types/portal'

export function Documents({ data }: { data: DocumentsData }) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [isPending, startTransition] = useTransition()
  const [searchTerm, setSearchTerm] = useState(searchParams.get("search") ?? "")
  const selectedCategory = searchParams.get("category") ?? "Все"
  const page = Number(searchParams.get("page") ?? data.page ?? 1)
  const total = data.total ?? data.documents.length
  const limit = data.limit ?? 20
  const totalPages = Math.max(1, Math.ceil(total / limit))

  const { role } = useAuth()
  const canUpload = role !== null

  const [uploadOpen, setUploadOpen] = useState(false)
  const [title, setTitle] = useState("")
  const [category, setCategory] = useState("")
  const [access, setAccess] = useState<"public" | "restricted">("public")
  const [departmentId, setDepartmentId] = useState("")
  const [file, setFile] = useState<File | null>(null)
  const [departments, setDepartments] = useState<DepartmentTreeNode[]>([])
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [uploadSuccess, setUploadSuccess] = useState(false)

  useEffect(() => {
    if (uploadOpen) {
      setTitle("")
      setCategory("")
      setAccess("public")
      setDepartmentId("")
      setFile(null)
      setUploadError(null)
      setUploadSuccess(false)
    }
  }, [uploadOpen])

  // Дерево отделов — только для формы «Ограниченный доступ» (не критично, если не загрузится).
  useEffect(() => {
    if (!canUpload) return
    let cancelled = false
    fetch("/api/departments/tree")
      .then((response) => (response.ok ? response.json() : null))
      .then((body: DepartmentsTreeResponse | null) => {
        if (!cancelled && body?.departments) setDepartments(body.departments)
      })
      .catch(() => {
        /* структура недоступна — селект отдела останется пустым */
      })
    return () => {
      cancelled = true
    }
  }, [canUpload])

  const flatDepartments = useMemo(() => {
    const out: { id: string; name: string }[] = []
    const walk = (nodes: DepartmentTreeNode[], depth: number) => {
      for (const node of nodes) {
        out.push({ id: node.id, name: `${depth > 0 ? "— ".repeat(depth) : ""}${node.name}` })
        walk(node.children ?? [], depth + 1)
      }
    }
    walk(departments, 0)
    return out
  }, [departments])

  const submitUpload = async () => {
    if (!file) {
      setUploadError("Выберите файл для загрузки")
      return
    }
    if (!title.trim() || !category.trim()) {
      setUploadError("Заполните название и категорию")
      return
    }
    setUploading(true)
    setUploadError(null)
    setUploadSuccess(false)
    try {
      // Шаг 1: создать запись метаданных → получить presigned URL на PUT.
      const metadataResponse = await fetch("/api/documents/metadata", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          category: category.trim(),
          access,
          ...(access === "restricted" && departmentId ? { departmentId } : {}),
          fileName: file.name,
          contentType: file.type || "application/octet-stream",
          sizeBytes: file.size,
        }),
      })
      const metadata = (await metadataResponse.json()) as DocumentMetadataCreateResponse & {
        error?: string
      }
      if (!metadataResponse.ok) {
        throw new Error(metadata.error ?? "Не удалось подготовить загрузку")
      }

      // Шаг 2: PUT файла по presigned URL. В mock-режиме (file-storage.mock.ts)
      // URL фиктивный — файл никуда не загружается, пропускаем.
      if (!metadata.uploadUrl.includes("mock-storage.local")) {
        const putResponse = await fetch(metadata.uploadUrl, {
          method: "PUT",
          headers: { "Content-Type": file.type || "application/octet-stream" },
          body: file,
        })
        if (!putResponse.ok) {
          throw new Error("Не удалось загрузить файл в хранилище")
        }
      }

      setUploadSuccess(true)
      setUploading(false)
      toast({ title: "Документ загружен", description: title.trim() })
      router.refresh()
    } catch (error) {
      setUploading(false)
      const message = error instanceof Error ? error.message : "Не удалось загрузить документ"
      setUploadError(message)
      toast({ variant: "destructive", title: "Ошибка загрузки", description: message })
    }
  }

  const applyQuery = (next: { category?: string; search?: string; page?: number }) => {
    const params = new URLSearchParams(searchParams.toString())
    if (next.category !== undefined) {
      if (!next.category || next.category === "Все") params.delete("category")
      else params.set("category", next.category)
    }
    if (next.search !== undefined) {
      if (!next.search.trim()) params.delete("search")
      else params.set("search", next.search.trim())
    }
    if (next.page !== undefined) {
      if (next.page <= 1) params.delete("page")
      else params.set("page", String(next.page))
    }
    startTransition(() => {
      router.replace(`${pathname}${params.toString() ? `?${params.toString()}` : ""}`)
    })
  }

  const pageRange = useMemo(() => {
    if (totalPages <= 1) return []
    return Array.from({ length: totalPages }, (_, idx) => idx + 1)
  }, [totalPages])

  return (
    <div className="min-h-screen bg-background p-6">
      {/* Header */}
      <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-heading text-3xl font-bold text-primary">
            Документы
          </h1>
          <p className="mt-2 text-muted-foreground">
            Вся необходимая корпоративная документация в одном месте
          </p>
        </div>

        {canUpload && (
          <Dialog open={uploadOpen} onOpenChange={setUploadOpen}>
            <DialogTrigger asChild>
              <Button>
                <Upload className="h-4 w-4" />
                Загрузить документ
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-lg">
              <DialogHeader>
                <DialogTitle>Загрузка документа</DialogTitle>
                <DialogDescription>
                  Документ появится в общем списке после загрузки файла в хранилище.
                </DialogDescription>
              </DialogHeader>

              <div className="grid gap-4 py-2">
                <div className="grid gap-2">
                  <Label htmlFor="document-title">Название</Label>
                  <Input
                    id="document-title"
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                    placeholder="Например: Политика информационной безопасности"
                  />
                </div>

                <div className="grid gap-2">
                  <Label htmlFor="document-category">Категория</Label>
                  <Input
                    id="document-category"
                    list="document-categories"
                    value={category}
                    onChange={(event) => setCategory(event.target.value)}
                    placeholder="Например: Политики"
                  />
                  <datalist id="document-categories">
                    {data.categories
                      .filter((item) => item !== "Все")
                      .map((item) => (
                        <option key={item} value={item} />
                      ))}
                  </datalist>
                </div>

                <div className="grid gap-2">
                  <Label>Доступ</Label>
                  <Select
                    value={access}
                    onValueChange={(value) => setAccess(value as "public" | "restricted")}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Выберите доступ" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="public">Публичный — видят все сотрудники</SelectItem>
                      <SelectItem value="restricted">Ограниченный — только отдел</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {access === "restricted" && (
                  <div className="grid gap-2">
                    <Label>Отдел</Label>
                    <Select value={departmentId} onValueChange={setDepartmentId}>
                      <SelectTrigger>
                        <SelectValue placeholder="Выберите отдел" />
                      </SelectTrigger>
                      <SelectContent>
                        {flatDepartments.length === 0 ? (
                          <SelectItem value="__none__" disabled>
                            Отделы недоступны
                          </SelectItem>
                        ) : (
                          flatDepartments.map((item) => (
                            <SelectItem key={item.id} value={item.id}>
                              {item.name}
                            </SelectItem>
                          ))
                        )}
                      </SelectContent>
                    </Select>
                  </div>
                )}

                <div className="grid gap-2">
                  <Label htmlFor="document-file">Файл</Label>
                  <Input
                    id="document-file"
                    type="file"
                    onChange={(event) => setFile(event.target.files?.[0] ?? null)}
                  />
                  {file && (
                    <p className="text-xs text-muted-foreground">
                      {file.name} · {(file.size / 1024 / 1024).toFixed(2)} МБ
                    </p>
                  )}
                </div>

                {uploadError && (
                  <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                    {uploadError}
                  </p>
                )}
                {uploadSuccess && (
                  <p className="rounded-md border border-success/30 bg-success/10 px-3 py-2 text-sm text-success">
                    Документ успешно загружен
                  </p>
                )}
              </div>

              <DialogFooter>
                <Button variant="outline" onClick={() => setUploadOpen(false)} disabled={uploading}>
                  Отмена
                </Button>
                <Button onClick={submitUpload} disabled={uploading || !file}>
                  {uploading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Загрузка...
                    </>
                  ) : (
                    <>
                      <Upload className="h-4 w-4" />
                      Загрузить
                    </>
                  )}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}
      </div>

      <section aria-label="Интерактивные документы" className="mb-6 grid gap-4 lg:grid-cols-2">
        {documents.map(doc => (
          <Link key={doc.id} href={doc.path} className="flex flex-col gap-3 rounded-xl border bg-card p-5 text-primary shadow-sm hover:border-accent focus-visible:ring-2">
            <div className="flex items-center gap-2 text-sm">
              <BookOpen className="size-5 shrink-0" aria-hidden />
              {"count" in doc ? "Редакция" : "Макет"} {doc.edition} от {doc.date}
            </div>
            <h2 className="text-xl font-semibold">{doc.title}</h2>
            <div className="mt-auto flex flex-wrap items-center justify-between gap-2 text-sm">
              <span>{"count" in doc ? "Карточек для обсуждения · "+doc.count : "Альбом изделий"}</span>
              <span className="inline-flex items-center gap-2 font-semibold">{"count" in doc ? "Открыть документ" : "Открыть альбом"} <ArrowRight className="size-4" /></span>
            </div>
          </Link>
        ))}
      </section>

      {/* Search and Filter */}
      <Card className="mb-6 p-6">
        <div className="grid gap-4">
          <form
            className="relative"
            onSubmit={(event) => {
              event.preventDefault()
              applyQuery({ search: searchTerm, page: 1 })
            }}
          >
            <Search className="absolute left-3 top-3 h-5 w-5 text-muted-foreground" />
            <Input
              placeholder="Поиск документов..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10"
            />
          </form>

          <div className="flex gap-2 overflow-x-auto pb-2">
            {data.categories.map((cat) => (
              <button
                key={cat}
                onClick={() => applyQuery({ category: cat, page: 1 })}
                className={`whitespace-nowrap rounded-lg px-4 py-2 font-medium transition-colors ${
                  selectedCategory === cat
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted text-foreground hover:bg-border'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>
      </Card>

      {/* Documents List */}
      <div className="space-y-3">
        {data.documents.map((doc) => (
          <Card
            key={doc.id}
            className="p-6 hover:shadow-lg transition-all cursor-pointer hover:border-secondary/50"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex flex-1 items-start gap-4">
                <div className="mt-1 rounded-lg bg-secondary/10 p-3">
                  <FileText className="h-6 w-6 text-secondary" />
                </div>

                <div className="flex-1 min-w-0">
                  <h3 className="font-heading font-semibold text-foreground">
                    {doc.title}
                  </h3>
                  <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
                    <span className="rounded-full bg-secondary/10 px-2.5 py-1 text-secondary">
                      {doc.category}
                    </span>
                    <span>v{doc.version}</span>
                    <span>{doc.date}</span>
                    <span>{doc.size}</span>
                    <span className="text-muted-foreground">{doc.owner}</span>
                    {doc.access === 'restricted' && (
                      <span className="flex items-center gap-1 text-destructive">
                        <Lock className="h-3 w-3" />
                        Ограничен
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex gap-2">
                <button className="rounded-lg border border-border p-2 hover:bg-muted transition-colors text-muted-foreground hover:text-foreground">
                  <Eye className="h-5 w-5" />
                </button>
                <button className="rounded-lg border border-border p-2 hover:bg-muted transition-colors text-muted-foreground hover:text-foreground">
                  <Download className="h-5 w-5" />
                </button>
              </div>
            </div>
          </Card>
        ))}
      </div>

      {data.documents.length === 0 && (
        <Card className="p-12 text-center">
          <p className="text-lg text-muted-foreground">
            {searchTerm || selectedCategory !== "Все" ? "Документы не найдены" : "Загруженных файлов пока нет"}
          </p>
        </Card>
      )}

      {pageRange.length > 0 && (
        <div className="mt-6 flex flex-wrap items-center gap-2">
          {pageRange.map((pageNum) => (
            <button
              key={pageNum}
              type="button"
              onClick={() => applyQuery({ page: pageNum })}
              className={`rounded-md px-3 py-1.5 text-sm ${
                pageNum === page
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-foreground hover:bg-border"
              }`}
            >
              {pageNum}
            </button>
          ))}
        </div>
      )}

      {isPending && <p className="mt-4 text-sm text-muted-foreground">Загрузка данных...</p>}
    </div>
  )
}
