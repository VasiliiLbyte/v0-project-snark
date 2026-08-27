"use client"

import type { ReactNode } from "react"
import { ClipboardList, MessageSquare, Users } from "lucide-react"
import { useAutoAnimate } from "@formkit/auto-animate/react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { EmployeePicker } from "@/components/shared/employee-picker"
import { EmployeeAvatar } from "@/components/employees/employee-avatar"
import { ChannelListItem } from "@/components/chat/channel-list-item"
import {
  getInitials,
  presenceFromEmployeeStatus,
} from "@/components/chat/chat-utils"
import type { ChatChannel, Employee } from "@/types/portal"

interface ChannelSidebarProps {
  taskChannels: ChatChannel[]
  directChannels: ChatChannel[]
  groupChannels: ChatChannel[]
  activeChannelId: string | null
  onSelectChannel: (channelId: string) => void
  employeesByUserId: Map<string, Employee>
  colleagues: Employee[]
  filteredColleagues: Employee[]
  employeeSearch: string
  onEmployeeSearchChange: (value: string) => void
  openingDirect: boolean
  onOpenDirect: (peerId: string) => void
  groupName: string
  onGroupNameChange: (value: string) => void
  groupMemberIds: string[]
  onRemoveGroupMember: (userId: string) => void
  createMemberPick: string | null
  onCreateMemberPickChange: (value: string | null) => void
  onAddGroupMemberPick: () => void
  onCreateGroup: () => void
  createGroupDisabled?: boolean
  className?: string
  presenceByUserId?: Map<string, import("@/components/chat/chat-utils").PresenceStatus>
}

function SectionLabel({
  icon,
  label,
}: {
  icon: ReactNode
  label: string
}) {
  return (
    <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
      {icon}
      {label}
    </p>
  )
}

export function ChannelSidebar({
  taskChannels,
  directChannels,
  groupChannels,
  activeChannelId,
  onSelectChannel,
  employeesByUserId,
  colleagues,
  filteredColleagues,
  employeeSearch,
  onEmployeeSearchChange,
  openingDirect,
  onOpenDirect,
  groupName,
  onGroupNameChange,
  groupMemberIds,
  onRemoveGroupMember,
  createMemberPick,
  onCreateMemberPickChange,
  onAddGroupMemberPick,
  onCreateGroup,
  createGroupDisabled,
  className,
  presenceByUserId,
}: ChannelSidebarProps) {
  const [listRef] = useAutoAnimate<HTMLDivElement>()

  const renderList = (items: ChatChannel[], empty: string) => {
    if (items.length === 0) {
      return <p className="px-1 text-sm text-muted-foreground">{empty}</p>
    }
    return items.map((channel) => {
      const peer = channel.peerId ? employeesByUserId.get(channel.peerId) : undefined
      const live =
        channel.peerId && presenceByUserId ? presenceByUserId.get(channel.peerId) : undefined
      return (
        <ChannelListItem
          key={channel.id}
          channel={channel}
          active={activeChannelId === channel.id}
          onSelect={onSelectChannel}
          peerAvatarUrl={peer?.avatarUrl ?? peer?.avatar}
          presence={live ?? presenceFromEmployeeStatus(peer?.status)}
        />
      )
    })
  }

  return (
    <aside className={className ?? "flex h-full flex-col"}>
      <div className="shrink-0 px-1 pb-3">
        <h1 className="text-xl font-semibold tracking-tight">Чат</h1>
        <p className="mt-0.5 text-sm text-muted-foreground">Личные, групповые и чаты задач</p>
      </div>

      <div className="shrink-0 space-y-2 border-b border-border/60 pb-3">
        <label className="text-xs font-medium text-muted-foreground" htmlFor="employee-search">
          Написать сотруднику
        </label>
        <Input
          id="employee-search"
          value={employeeSearch}
          onChange={(event) => onEmployeeSearchChange(event.target.value)}
          placeholder="Поиск по имени или должности..."
          disabled={openingDirect}
          className="rounded-xl"
        />
        {filteredColleagues.length > 0 ? (
          <div className="max-h-36 space-y-0.5 overflow-y-auto rounded-xl border border-border/60 p-1">
            {filteredColleagues.map((employee) => (
              <button
                key={employee.userId}
                type="button"
                disabled={openingDirect}
                onClick={() => onOpenDirect(employee.userId)}
                className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-muted"
              >
                <EmployeeAvatar
                  name={employee.name}
                  initials={getInitials(employee.name)}
                  avatarUrl={employee.avatarUrl ?? employee.avatar}
                  className="size-7 text-[10px]"
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{employee.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {employee.position}
                  </span>
                </span>
              </button>
            ))}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">Сотрудники не найдены</p>
        )}
      </div>

      <div ref={listRef} className="mt-3 min-h-0 flex-1 space-y-5 overflow-y-auto pr-1">
        <div>
          <SectionLabel
            icon={<ClipboardList className="size-3.5" aria-hidden="true" />}
            label="Задачи"
          />
          <div className="space-y-0.5">{renderList(taskChannels, "Чатов задач пока нет")}</div>
        </div>
        <div>
          <SectionLabel
            icon={<MessageSquare className="size-3.5" aria-hidden="true" />}
            label="Личные"
          />
          <div className="space-y-0.5">{renderList(directChannels, "Диалогов пока нет")}</div>
        </div>
        <div>
          <SectionLabel
            icon={<Users className="size-3.5" aria-hidden="true" />}
            label="Групповые"
          />
          <div className="space-y-0.5">{renderList(groupChannels, "Групп пока нет")}</div>
        </div>
      </div>

      <div className="mt-3 shrink-0 space-y-2 border-t border-border/60 pt-3">
        <Input
          value={groupName}
          onChange={(event) => onGroupNameChange(event.target.value)}
          placeholder="Название группового чата"
          className="rounded-xl"
        />
        <div className="flex flex-wrap gap-1">
          {groupMemberIds.map((id) => {
            const employee = colleagues.find((item) => item.userId === id)
            return (
              <Badge key={id} variant="secondary" className="gap-1 rounded-lg">
                {employee?.name ?? id}
                <button type="button" onClick={() => onRemoveGroupMember(id)} aria-label="Убрать">
                  ×
                </button>
              </Badge>
            )
          })}
        </div>
        <div className="flex gap-2">
          <EmployeePicker
            employees={colleagues.filter((employee) => !groupMemberIds.includes(employee.userId))}
            value={createMemberPick}
            onChange={onCreateMemberPickChange}
            placeholder="Участники группы"
          />
          <Button type="button" variant="outline" className="rounded-xl" onClick={onAddGroupMemberPick}>
            +
          </Button>
        </div>
        <Button
          className="w-full rounded-xl"
          variant="outline"
          onClick={onCreateGroup}
          disabled={createGroupDisabled}
        >
          Создать групповой чат
        </Button>
      </div>
    </aside>
  )
}
