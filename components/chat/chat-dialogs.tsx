"use client"

import { UserPlus } from "lucide-react"
import { EmployeePicker } from "@/components/shared/employee-picker"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { channelTitle } from "@/components/chat/chat-utils"
import type { ChatChannel, ChatChannelMember, Employee } from "@/types/portal"

interface ChatDialogsProps {
  taskDialogOpen: boolean
  onTaskDialogOpenChange: (open: boolean) => void
  taskTitle: string
  onTaskTitleChange: (value: string) => void
  taskDescription: string
  onTaskDescriptionChange: (value: string) => void
  creatingTask: boolean
  onCreateTask: () => void

  membersDialogOpen: boolean
  onMembersDialogOpenChange: (open: boolean) => void
  activeChannel: ChatChannel | null
  loadingMembers: boolean
  channelMembers: ChatChannelMember[]
  currentUserId: string
  canManageMembers: boolean
  addingMember: boolean
  onRemoveMember: (userId: string) => void
  onOpenAddFromMembers: () => void

  memberPickerOpen: boolean
  onMemberPickerOpenChange: (open: boolean) => void
  addableEmployees: Employee[]
  selectedMemberId: string | null
  onSelectedMemberIdChange: (value: string | null) => void
  onAddMember: () => void
}

export function ChatDialogs({
  taskDialogOpen,
  onTaskDialogOpenChange,
  taskTitle,
  onTaskTitleChange,
  taskDescription,
  onTaskDescriptionChange,
  creatingTask,
  onCreateTask,
  membersDialogOpen,
  onMembersDialogOpenChange,
  activeChannel,
  loadingMembers,
  channelMembers,
  currentUserId,
  canManageMembers,
  addingMember,
  onRemoveMember,
  onOpenAddFromMembers,
  memberPickerOpen,
  onMemberPickerOpenChange,
  addableEmployees,
  selectedMemberId,
  onSelectedMemberIdChange,
  onAddMember,
}: ChatDialogsProps) {
  return (
    <>
      <Dialog open={taskDialogOpen} onOpenChange={onTaskDialogOpenChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Создать задачу из сообщения</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="task-from-msg-title">Название</Label>
              <Input
                id="task-from-msg-title"
                value={taskTitle}
                onChange={(event) => onTaskTitleChange(event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="task-from-msg-desc">Описание</Label>
              <Textarea
                id="task-from-msg-desc"
                value={taskDescription}
                onChange={(event) => onTaskDescriptionChange(event.target.value)}
                rows={5}
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onTaskDialogOpenChange(false)}>
              Отмена
            </Button>
            <Button type="button" onClick={onCreateTask} disabled={creatingTask}>
              Создать задачу
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={membersDialogOpen} onOpenChange={onMembersDialogOpenChange}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              Участники
              {activeChannel ? ` · ${channelTitle(activeChannel)}` : ""}
            </DialogTitle>
          </DialogHeader>
          <div className="max-h-[360px] space-y-2 overflow-y-auto pr-1">
            {loadingMembers ? (
              <p className="text-sm text-muted-foreground">Загрузка...</p>
            ) : channelMembers.length === 0 ? (
              <p className="text-sm text-muted-foreground">Участников нет</p>
            ) : (
              channelMembers.map((member) => {
                const isSelf = member.userId === currentUserId
                return (
                  <div
                    key={member.userId}
                    className="flex items-start justify-between gap-3 rounded-xl border px-3 py-2"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium">
                        {member.name}
                        {isSelf ? (
                          <span className="ml-1 text-xs font-normal text-muted-foreground">(вы)</span>
                        ) : null}
                      </div>
                      {(member.position || member.department) && (
                        <div className="truncate text-xs text-muted-foreground">
                          {[member.position, member.department].filter(Boolean).join(" · ")}
                        </div>
                      )}
                    </div>
                    {canManageMembers && !isSelf ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="shrink-0 text-destructive hover:text-destructive"
                        disabled={addingMember}
                        onClick={() => onRemoveMember(member.userId)}
                      >
                        Убрать
                      </Button>
                    ) : null}
                  </div>
                )
              })
            )}
          </div>
          <DialogFooter className="gap-2 sm:justify-between">
            {canManageMembers ? (
              <Button type="button" variant="outline" onClick={onOpenAddFromMembers}>
                <UserPlus className="mr-1 size-4" />
                Добавить
              </Button>
            ) : (
              <span />
            )}
            <Button type="button" onClick={() => onMembersDialogOpenChange(false)}>
              Закрыть
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={memberPickerOpen} onOpenChange={onMemberPickerOpenChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Добавить участника</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <EmployeePicker
              employees={addableEmployees}
              value={selectedMemberId}
              onChange={onSelectedMemberIdChange}
              placeholder="Выберите сотрудника"
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onMemberPickerOpenChange(false)}>
              Отмена
            </Button>
            <Button
              type="button"
              onClick={onAddMember}
              disabled={!selectedMemberId || addingMember}
            >
              Добавить
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
