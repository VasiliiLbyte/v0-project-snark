"use client"

import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { formatShopRemarkDate, remarkFormValue, type ShopRemarkRequestResult } from "@/lib/shop-remarks/ui"
import { SHOP_REMARK_CATEGORIES, SHOP_REMARK_CATEGORY_LABEL, SHOP_REMARK_TIME_PATTERN, type ShopRemarkCategory, type ShopRemarkDetail } from "@/types/shop-remarks"

export function RemarkDateField({ id, name, label, value, min, max, required, onChange }: {
  id: string; name: string; label: string; value?: string; min?: string; max?: string; required?: boolean;
  onChange?: (value: string) => void;
}) {
  return (
    <div className="grid min-w-0 gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} type="date" lang="ru" name={name} defaultValue={value} min={min} max={max} required={required}
        onChange={onChange ? (event) => onChange(event.target.value) : undefined} className="bg-card" />
    </div>
  )
}

export function RemarkCategoryField({ id, value, required }: { id: string; value?: ShopRemarkCategory; required?: boolean }) {
  return (
    <div className="grid min-w-0 gap-2">
      <Label htmlFor={id}>Тип замечания</Label>
      <Select name="category" defaultValue={value ?? (required ? undefined : "all")} required={required}>
        <SelectTrigger id={id} className="w-full bg-card">
          <SelectValue placeholder="Выберите тип" />
        </SelectTrigger>
        <SelectContent>
          {!required && <SelectItem value="all">Все типы</SelectItem>}
          {SHOP_REMARK_CATEGORIES.map((category) => (
            <SelectItem key={category} value={category}>{SHOP_REMARK_CATEGORY_LABEL[category]}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

export function RemarkFields({ prefix, today, defaultReceivedTime, remark }: {
  prefix: string; today: string; defaultReceivedTime?: string; remark?: ShopRemarkDetail;
}) {
  return (
    <div className="grid gap-4">
      <div className="grid gap-2">
        <Label htmlFor={`${prefix}-article`}>Артикул или объект</Label>
        <Input id={`${prefix}-article`} name="article" defaultValue={remark?.article} maxLength={200} required className="bg-card" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor={`${prefix}-received`}>Дата поступления</Label>
          <Input id={`${prefix}-received`} value={formatShopRemarkDate(remark?.receivedDate ?? today)} readOnly
            aria-describedby={!remark ? `${prefix}-received-hint` : undefined} className="bg-muted tabular-nums" />
          {!remark && <p id={`${prefix}-received-hint`} className="text-xs text-muted-foreground">Фиксируется при регистрации по Москве.</p>}
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`${prefix}-received-time`}>Время поступления (МСК)</Label>
          <Input id={`${prefix}-received-time`} name="receivedTime" type="text" className="bg-card tabular-nums"
            placeholder="ЧЧ:ММ" title="24-часовой формат ЧЧ:ММ" pattern={SHOP_REMARK_TIME_PATTERN} maxLength={5}
            defaultValue={remark?.receivedTime ?? defaultReceivedTime} required={!remark} />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <RemarkCategoryField id={`${prefix}-category`} value={remark?.category} required />
        <div className="grid gap-2">
          <Label htmlFor={`${prefix}-reporter`}>Кто сообщил</Label>
          <Input id={`${prefix}-reporter`} name="reporter" placeholder="ФИО"
            aria-describedby={`${prefix}-reporter-hint`} defaultValue={remark?.reporter ?? undefined} maxLength={150} className="bg-card" />
          <p id={`${prefix}-reporter-hint`} className="text-xs text-muted-foreground">
            Укажите ФИО человека, который сообщил о замечании, если оно известно. Кто зарегистрировал запись, портал зафиксирует автоматически.
          </p>
        </div>
      </div>
      <div className="grid gap-2">
        <Label htmlFor={`${prefix}-description`}>Описание замечания</Label>
        <Textarea id={`${prefix}-description`} name="description" rows={4} defaultValue={remark?.description}
          required maxLength={4000} className="min-h-24 bg-card" />
      </div>
    </div>
  )
}

export function readRemarkFields(form: FormData) {
  return {
    article: remarkFormValue(form, "article"), reporter: remarkFormValue(form, "reporter"),
    category: remarkFormValue(form, "category"), description: remarkFormValue(form, "description"),
    receivedTime: remarkFormValue(form, "receivedTime") || null,
  }
}

export function RemarkFormError({ result }: { result: Extract<ShopRemarkRequestResult, { ok: false }> }) {
  const messages = [...new Set(result.issues?.map(({ message }) => message) ?? [])]
  return (
    <div role="alert" className="space-y-1 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-foreground">
      {messages.length ? messages.map((message) => <p key={message}>{message}</p>) : <p>{result.message}</p>}
    </div>
  )
}
