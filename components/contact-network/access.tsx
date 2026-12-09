"use client"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Checkbox } from "@/components/ui/checkbox"
import { documents, normalize, type Person, type DocumentInfo } from "@/lib/contact-network/model"
import { failure, useRequest } from "./client"

export function DocumentAccess({ doc, people, ids }: { doc: DocumentInfo; people: Person[]; ids: string[] }) {
  const [previous, remember] = useState(ids)
  const [selected, set] = useState(ids),
    [query, search] = useState(""),
    [busy, wait] = useState(false),
    [status, report] = useState("")
  const request = useRequest()
  const router = useRouter()
  const visible = people.filter((p) => normalize(p.name + " " + (p.department ?? "")).includes(normalize(query)))
  async function save() {
    wait(true)
    report("")
    try {
      await request("/api/admin/document-access?document=" + doc.id, "PUT", { previous, ids: selected })
      remember(selected)
      report("Права сохранены")
    } catch (e) {
      report(failure(e))
    } finally {
      wait(false)
    }
  }
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Link className="text-sm underline" href="/admin">
        Панель администратора
      </Link>
      <h1 className="mt-4 text-3xl text-primary">Права в документах</h1>
      <section data-feedback-private className="space-y-4 rounded-xl border bg-card p-5">
        <label className="block font-medium">
          Документ
          <select
            className="mt-2 w-full min-w-0 truncate rounded-md border bg-card p-2"
            value={doc.id}
            disabled={busy}
            onChange={(event) => {
              const changed = selected.length !== previous.length || selected.some((id) => !previous.includes(id))
              if (changed && !window.confirm("Перейти к другому документу и отменить несохранённые изменения?")) return
              router.push("/admin/document-access?document=" + event.target.value)
            }}
          >
            {documents.map((item) => (
              <option key={item.id} value={item.id}>
                {item.title} · {item.edition}
              </option>
            ))}
          </select>
        </label>
        <h2 className="text-xl font-semibold">{doc.title}</h2>
        <p>
          Все пользователи портала могут читать документ и видеть свои замечания. Отметьте сотрудников, которым
          разрешено читать все замечания к этому документу и скачивать их в JSON. Это правило действует и для
          администраторов.
        </p>
        <Input
          aria-label="Поиск сотрудников"
          placeholder="ФИО или подразделение"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <p className="text-sm font-semibold">Выбрано сотрудников · {selected.length}</p>
        <div className="max-h-80 divide-y overflow-auto rounded-lg border">
          {visible.map((p) => (
            <label key={p.id} className="flex cursor-pointer items-center gap-3 p-3 hover:bg-muted">
              <Checkbox
                disabled={busy}
                checked={selected.includes(p.id)}
                onCheckedChange={(v) => {
                  set((old) => (v ? [...old, p.id] : old.filter((id) => id !== p.id)))
                  report("")
                }}
              />
              <span>
                {p.name}
                <small className="block">{p.department}</small>
              </span>
            </label>
          ))}
          {!visible.length && <p className="p-3">Сотрудники не найдены</p>}
        </div>
        <Button disabled={busy} onClick={save}>
          Сохранить права
        </Button>
        <p role="status">{status}</p>
      </section>
    </div>
  )
}
