"use client"

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { formatTime } from "@/components/chat/chat-utils"
import type { PresenceStatus } from "@/components/chat/chat-utils"
import { toast } from "@/hooks/use-toast"
import { useRealtimeEvents } from "@/hooks/use-realtime-events"
import { extractMentionUserIds } from "@/lib/mentions/parse"
import type {
  ChatChannel,
  ChatChannelMember,
  ChatChannelsListResponse,
  ChatMessage,
  Employee,
  PortalTask,
} from "@/types/portal"
import type { UserRole } from "@/types/auth"

function toastError(description: string) {
  toast({ variant: "destructive", title: "Ошибка", description })
}

export interface UseChatPageArgs {
  initial: ChatChannelsListResponse
  employees: Employee[]
  currentUserId: string
  currentUserRole: UserRole
}

export function useChatPage({
  initial,
  employees,
  currentUserId,
  currentUserRole,
}: UseChatPageArgs) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [pending, startTransition] = useTransition()
  const [channels, setChannels] = useState(initial.items)
  const [activeChannelId, setActiveChannelId] = useState<string | null>(initial.items[0]?.id ?? null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [newDividerAfterId, setNewDividerAfterId] = useState<string | null>(null)
  const [messageBody, setMessageBody] = useState("")
  const [groupName, setGroupName] = useState("")
  const [groupMemberIds, setGroupMemberIds] = useState<string[]>([])
  const [employeeSearch, setEmployeeSearch] = useState("")
  const [loadingMessages, setLoadingMessages] = useState(false)
  const [openingDirect, setOpeningDirect] = useState(false)
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null)
  const [taskDialogOpen, setTaskDialogOpen] = useState(false)
  const [taskFromMessage, setTaskFromMessage] = useState<ChatMessage | null>(null)
  const [taskTitle, setTaskTitle] = useState("")
  const [taskDescription, setTaskDescription] = useState("")
  const [creatingTask, setCreatingTask] = useState(false)
  const [memberPickerOpen, setMemberPickerOpen] = useState(false)
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null)
  const [addingMember, setAddingMember] = useState(false)
  const [createMemberPick, setCreateMemberPick] = useState<string | null>(null)
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null)
  const [editingBody, setEditingBody] = useState("")
  const [membersDialogOpen, setMembersDialogOpen] = useState(false)
  const [channelMembers, setChannelMembers] = useState<ChatChannelMember[]>([])
  const [loadingMembers, setLoadingMembers] = useState(false)
  const [mentionOpen, setMentionOpen] = useState(false)
  const [mentionQuery, setMentionQuery] = useState("")
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false)
  const [messageSearch, setMessageSearch] = useState("")
  const [typingUsers, setTypingUsers] = useState<Map<string, { userName: string; until: number }>>(
    () => new Map()
  )
  const [presenceByUserId, setPresenceByUserId] = useState<Map<string, PresenceStatus>>(() => new Map())
  const [readByUserId, setReadByUserId] = useState<Map<string, string>>(() => new Map())
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastTypingSentRef = useRef(0)

  const employeesByUserId = useMemo(() => {
    const map = new Map<string, Employee>()
    for (const employee of employees) map.set(employee.userId, employee)
    return map
  }, [employees])

  const colleagues = useMemo(
    () => employees.filter((employee) => employee.userId !== currentUserId),
    [employees, currentUserId]
  )

  const filteredColleagues = useMemo(() => {
    const query = employeeSearch.trim().toLowerCase()
    if (!query) return colleagues.slice(0, 8)
    return colleagues
      .filter(
        (employee) =>
          employee.name.toLowerCase().includes(query) ||
          employee.position.toLowerCase().includes(query) ||
          employee.email.toLowerCase().includes(query)
      )
      .slice(0, 12)
  }, [colleagues, employeeSearch])

  const directChannels = useMemo(() => channels.filter((c) => c.type === "direct"), [channels])
  const taskChannels = useMemo(() => channels.filter((c) => c.type === "task"), [channels])
  const groupChannels = useMemo(
    () => channels.filter((c) => c.type === "group" || c.type === "department"),
    [channels]
  )

  const loadMessages = useCallback(async (channelId: string, silent = false) => {
    if (!silent) setLoadingMessages(true)
    try {
      const response = await fetch(`/api/chat/channels/${channelId}/messages`)
      if (!response.ok) {
        if (!silent) toastError("Не удалось загрузить сообщения")
        return
      }
      const data = (await response.json()) as {
        items: ChatMessage[]
        previousLastReadAt?: string | null
      }
      setMessages(data.items)
      if (!silent) {
        const cutoff = data.previousLastReadAt
          ? new Date(data.previousLastReadAt).getTime()
          : null
        let dividerAfter: string | null = null
        if (cutoff != null) {
          for (let i = 0; i < data.items.length; i++) {
            const item = data.items[i]!
            if (new Date(item.createdAt).getTime() > cutoff && item.authorId !== currentUserId) {
              dividerAfter = i > 0 ? data.items[i - 1]!.id : "__start__"
              break
            }
          }
        } else if (data.items.some((item) => item.authorId !== currentUserId)) {
          const idx = data.items.findIndex((item) => item.authorId !== currentUserId)
          if (idx >= 0) dividerAfter = idx > 0 ? data.items[idx - 1]!.id : "__start__"
        }
        setNewDividerAfterId(dividerAfter)
      }
    } finally {
      if (!silent) setLoadingMessages(false)
    }
  }, [currentUserId])

  useEffect(() => {
    if (activeChannelId) void loadMessages(activeChannelId)
    else {
      setMessages([])
      setNewDividerAfterId(null)
    }
    setMessageSearch("")
    setTypingUsers(new Map())
  }, [activeChannelId, loadMessages])

  const refreshChannels = useCallback(async () => {
    const response = await fetch("/api/chat/channels")
    if (!response.ok) return
    const data = (await response.json()) as ChatChannelsListResponse
    setChannels(data.items)
    return data.items
  }, [])

  const loadChannelMembers = useCallback(
    async (channelId: string) => {
      setLoadingMembers(true)
      try {
        const response = await fetch(`/api/chat/channels/${channelId}/members`)
        if (!response.ok) {
          const body = (await response.json().catch(() => ({}))) as { error?: string }
          toastError(body.error ?? "Не удалось загрузить участников")
          setChannelMembers([])
          return
        }
        const data = (await response.json()) as { items: ChatChannelMember[] }
        const enriched = data.items.map((member) => {
          const employee = employeesByUserId.get(member.userId)
          if (!employee) return member
          return {
            ...member,
            name: employee.name || member.name,
            position: member.position ?? employee.position ?? null,
            department: member.department ?? employee.department ?? null,
          }
        })
        setChannelMembers(enriched)
        setReadByUserId((prev) => {
          const next = new Map(prev)
          for (const member of enriched) {
            if (member.lastReadAt) next.set(member.userId, member.lastReadAt)
          }
          return next
        })
      } finally {
        setLoadingMembers(false)
      }
    },
    [employeesByUserId]
  )

  useEffect(() => {
    if (activeChannelId) void loadChannelMembers(activeChannelId)
  }, [activeChannelId, loadChannelMembers])

  useEffect(() => {
    void fetch("/api/chat/presence", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status: "online" }),
    }).catch(() => undefined)
  }, [])

  useEffect(() => {
    const tick = setInterval(() => {
      setTypingUsers((prev) => {
        const now = Date.now()
        let changed = false
        const next = new Map(prev)
        for (const [userId, entry] of next) {
          if (entry.until <= now) {
            next.delete(userId)
            changed = true
          }
        }
        return changed ? next : prev
      })
    }, 1000)
    return () => clearInterval(tick)
  }, [])

  useRealtimeEvents({
    onEvent: (event) => {
      if (event.type === "connected") return
      if (event.type === "presence") {
        setPresenceByUserId((prev) => {
          const next = new Map(prev)
          next.set(event.userId, event.status)
          return next
        })
        return
      }
      if (event.type === "typing") {
        if (event.userId === currentUserId) return
        if (event.channelId !== activeChannelId) return
        setTypingUsers((prev) => {
          const next = new Map(prev)
          next.set(event.userId, { userName: event.userName, until: Date.now() + 3000 })
          return next
        })
        return
      }
      if (event.type === "read") {
        setReadByUserId((prev) => {
          const next = new Map(prev)
          next.set(event.userId, event.lastReadAt)
          return next
        })
        if (event.channelId === activeChannelId) void refreshChannels()
        return
      }
      if (event.type === "reaction") {
        if (event.channelId !== activeChannelId) return
        setMessages((prev) =>
          prev.map((item) =>
            item.id === event.messageId ? { ...item, reactions: event.reactions } : item
          )
        )
        return
      }
      if (event.type === "channel.updated" || event.type === "notification.new") {
        void refreshChannels()
        return
      }
      if (!("channelId" in event) || event.channelId !== activeChannelId) {
        if (event.type === "message.new") void refreshChannels()
        return
      }
      if (event.type === "message.new") {
        setMessages((prev) =>
          prev.some((item) => item.id === event.message.id) ? prev : [...prev, event.message]
        )
        void refreshChannels()
      } else if (event.type === "message.updated") {
        setMessages((prev) =>
          prev.map((item) => (item.id === event.message.id ? event.message : item))
        )
      } else if (event.type === "message.deleted") {
        setMessages((prev) => prev.filter((item) => item.id !== event.messageId))
      }
    },
    onFallbackPoll: () => {
      if (activeChannelId) void loadMessages(activeChannelId, true)
      void refreshChannels()
    },
  })

  const mentionCandidates = useMemo(() => {
    const query = mentionQuery.trim().toLowerCase()
    return colleagues
      .filter((employee) => !query || employee.name.toLowerCase().includes(query))
      .slice(0, 8)
  }, [colleagues, mentionQuery])

  const mentionEmployees = useMemo(
    () => colleagues.map((employee) => ({ userId: employee.userId, name: employee.name })),
    [colleagues]
  )

  const pingTyping = useCallback(() => {
    if (!activeChannelId) return
    const now = Date.now()
    if (now - lastTypingSentRef.current < 1500) return
    lastTypingSentRef.current = now
    void fetch(`/api/chat/channels/${activeChannelId}/typing`, { method: "POST" }).catch(
      () => undefined
    )
  }, [activeChannelId])

  const handleComposerChange = (value: string) => {
    setMessageBody(value)
    if (value.trim()) pingTyping()
    const at = value.lastIndexOf("@")
    if (at >= 0 && (at === 0 || /\s/.test(value[at - 1] ?? ""))) {
      const after = value.slice(at + 1)
      if (!after.includes(" ") || after.split(" ").length <= 2) {
        setMentionOpen(true)
        setMentionQuery(after)
        return
      }
    }
    setMentionOpen(false)
    setMentionQuery("")
  }

  const insertMention = (name: string) => {
    const at = messageBody.lastIndexOf("@")
    if (at < 0) return
    setMessageBody(`${messageBody.slice(0, at)}@${name} `)
    setMentionOpen(false)
    setMentionQuery("")
  }

  const openDirectChat = useCallback(
    async (peerId: string) => {
      if (peerId === currentUserId) return
      setOpeningDirect(true)
      try {
        const response = await fetch("/api/chat/direct", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ peerId }),
        })
        const body = (await response.json().catch(() => ({}))) as {
          item?: ChatChannel
          error?: string
        }
        if (!response.ok || !body.item) {
          toastError(body.error ?? "Не удалось открыть диалог")
          return
        }
        const updated = await refreshChannels()
        setActiveChannelId(body.item.id)
        if (!updated?.some((channel) => channel.id === body.item?.id)) {
          setChannels((prev) => [body.item!, ...prev])
        }
        setEmployeeSearch("")
        setMobileSidebarOpen(false)
        startTransition(() => router.replace("/chat"))
      } catch {
        toastError("Сетевая ошибка при открытии диалога")
      } finally {
        setOpeningDirect(false)
      }
    },
    [currentUserId, refreshChannels, router]
  )

  useEffect(() => {
    const peerId = searchParams.get("peer")
    const channelId = searchParams.get("channel")
    if (channelId) {
      setActiveChannelId(channelId)
      startTransition(() => router.replace("/chat"))
      return
    }
    if (peerId && peerId !== currentUserId) void openDirectChat(peerId)
  }, [searchParams, currentUserId, openDirectChat, router])

  const createGroup = async () => {
    const response = await fetch("/api/chat/channels", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        type: "group",
        name: groupName.trim() || "Общий чат",
        memberIds: groupMemberIds,
      }),
    })
    if (!response.ok) {
      const body = (await response.json().catch(() => ({}))) as { error?: string }
      toastError(body.error ?? "Не удалось создать чат")
      return
    }
    const body = (await response.json()) as { item: ChatChannel }
    setGroupName("")
    setGroupMemberIds([])
    setCreateMemberPick(null)
    await refreshChannels()
    setActiveChannelId(body.item.id)
    setMobileSidebarOpen(false)
    startTransition(() => router.refresh())
  }

  const addMemberToGroup = async () => {
    if (!activeChannelId || !selectedMemberId) return
    setAddingMember(true)
    try {
      const response = await fetch(`/api/chat/channels/${activeChannelId}/members`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ memberIds: [selectedMemberId] }),
      })
      const body = (await response.json().catch(() => ({}))) as { error?: string }
      if (!response.ok) {
        toastError(body.error ?? "Не удалось добавить участника")
        return
      }
      setSelectedMemberId(null)
      setMemberPickerOpen(false)
      await refreshChannels()
      if (membersDialogOpen) await loadChannelMembers(activeChannelId)
    } finally {
      setAddingMember(false)
    }
  }

  const removeMemberFromGroup = async (userId: string) => {
    if (!activeChannelId || !userId) return
    setAddingMember(true)
    try {
      const response = await fetch(`/api/chat/channels/${activeChannelId}/members`, {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ memberIds: [userId] }),
      })
      const body = (await response.json().catch(() => ({}))) as { error?: string }
      if (!response.ok) {
        toastError(body.error ?? "Не удалось удалить участника")
        return
      }
      setChannelMembers((prev) => prev.filter((item) => item.userId !== userId))
      await refreshChannels()
    } finally {
      setAddingMember(false)
    }
  }

  const canEditOrDeleteMessage = (message: ChatMessage) => {
    if (message.authorId !== currentUserId) return false
    if (currentUserRole === "admin" || currentUserRole === "hr_manager") return true
    return Date.now() - new Date(message.createdAt).getTime() <= 15 * 60 * 1000
  }

  const saveEditedMessage = async () => {
    if (!activeChannelId || !editingMessageId || !editingBody.trim()) return
    const response = await fetch(
      `/api/chat/channels/${activeChannelId}/messages/${editingMessageId}`,
      {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ body: editingBody.trim() }),
      }
    )
    if (!response.ok) {
      const body = (await response.json().catch(() => ({}))) as { error?: string }
      toastError(body.error ?? "Не удалось изменить сообщение")
      return
    }
    setEditingMessageId(null)
    setEditingBody("")
    await loadMessages(activeChannelId, true)
  }

  const removeMessage = async (messageId: string) => {
    if (!activeChannelId) return
    if (!confirm("Удалить сообщение?")) return
    const response = await fetch(`/api/chat/channels/${activeChannelId}/messages/${messageId}`, {
      method: "DELETE",
    })
    if (!response.ok) {
      const body = (await response.json().catch(() => ({}))) as { error?: string }
      toastError(body.error ?? "Не удалось удалить сообщение")
      return
    }
    await loadMessages(activeChannelId, true)
  }

  const sendMessage = async (attachments?: ChatMessage["attachments"]) => {
    if (!activeChannelId) return
    if (!messageBody.trim() && !(attachments && attachments.length > 0)) return
    const mentionIds = extractMentionUserIds(messageBody.trim(), mentionEmployees)
    const response = await fetch(`/api/chat/channels/${activeChannelId}/messages`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        body: messageBody.trim() || (attachments?.[0]?.name ?? "Файл"),
        replyToId: replyTo?.id ?? null,
        mentionIds,
        attachments,
      }),
    })
    if (!response.ok) {
      const body = (await response.json().catch(() => ({}))) as { error?: string }
      toastError(body.error ?? "Не удалось отправить сообщение")
      return
    }
    setMessageBody("")
    setReplyTo(null)
    setMentionOpen(false)
    await loadMessages(activeChannelId, true)
    await refreshChannels()
  }

  const toggleReaction = async (messageId: string, emoji: string) => {
    if (!activeChannelId) return
    const response = await fetch(
      `/api/chat/channels/${activeChannelId}/messages/${messageId}/reactions`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ emoji }),
      }
    )
    if (!response.ok) {
      const body = (await response.json().catch(() => ({}))) as { error?: string }
      toastError(body.error ?? "Не удалось поставить реакцию")
      return
    }
    const data = (await response.json()) as { item?: ChatMessage }
    if (data.item) {
      setMessages((prev) => prev.map((item) => (item.id === data.item!.id ? data.item! : item)))
    }
  }

  const togglePin = async (message: ChatMessage) => {
    if (!activeChannelId) return
    const response = await fetch(
      `/api/chat/channels/${activeChannelId}/messages/${message.id}`,
      {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ isPinned: !message.isPinned }),
      }
    )
    if (!response.ok) {
      const body = (await response.json().catch(() => ({}))) as { error?: string }
      toastError(body.error ?? "Не удалось закрепить сообщение")
      return
    }
    await loadMessages(activeChannelId, true)
  }

  const uploadAttachment = async (file: File) => {
    if (!activeChannelId) return
    const response = await fetch(`/api/chat/channels/${activeChannelId}/attachments/presign`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        fileName: file.name,
        contentType: file.type || "application/octet-stream",
        sizeBytes: file.size,
      }),
    })
    const body = (await response.json().catch(() => ({}))) as {
      uploadUrl?: string
      objectKey?: string
      error?: string
    }
    if (!response.ok || !body.uploadUrl || !body.objectKey) {
      toastError(body.error ?? "Не удалось подготовить загрузку")
      return
    }
    if (!body.uploadUrl.includes("mock-storage.local")) {
      const put = await fetch(body.uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": file.type || "application/octet-stream" },
        body: file,
      })
      if (!put.ok) {
        toastError("Не удалось загрузить файл")
        return
      }
    }
    await sendMessage([
      {
        key: body.objectKey,
        name: file.name,
        size: file.size,
        mimeType: file.type || "application/octet-stream",
      },
    ])
  }

  const openCreateTaskDialog = (message: ChatMessage) => {
    setTaskFromMessage(message)
    setTaskTitle(message.body.slice(0, 120))
    setTaskDescription(
      `Цитата (${message.authorName}, ${formatTime(message.createdAt)}):\n${message.body}`
    )
    setTaskDialogOpen(true)
  }

  const createTaskFromMessage = async () => {
    if (!taskFromMessage || !activeChannelId || !taskTitle.trim()) return
    setCreatingTask(true)
    try {
      const response = await fetch("/api/tasks/from-message", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          title: taskTitle.trim(),
          description: taskDescription.trim() || null,
          sourceMessageId: taskFromMessage.id,
          sourceChannelId: activeChannelId,
        }),
      })
      const body = (await response.json().catch(() => ({}))) as {
        item?: PortalTask
        error?: string
      }
      if (!response.ok || !body.item) {
        toastError(body.error ?? "Не удалось создать задачу")
        return
      }
      setTaskDialogOpen(false)
      setTaskFromMessage(null)
      toast({ title: "Задача создана", description: taskTitle.trim() })
      await loadMessages(activeChannelId, true)
      await refreshChannels()
      router.push(`/tasks/${body.item.id}`)
    } finally {
      setCreatingTask(false)
    }
  }

  const activeChannel = channels.find((channel) => channel.id === activeChannelId) ?? null
  const canManageMembers =
    activeChannel?.type === "group" || activeChannel?.type === "department"

  const selectChannel = (channelId: string) => {
    setActiveChannelId(channelId)
    setMobileSidebarOpen(false)
  }

  const typingLabel = useMemo(() => {
    const names = [...typingUsers.values()].map((item) => item.userName)
    if (names.length === 0) return null
    if (names.length === 1) return `${names[0]} печатает`
    return `${names.length} чел. печатают`
  }, [typingUsers])

  const filteredMessages = useMemo(() => {
    const q = messageSearch.trim().toLowerCase()
    if (!q) return messages
    return messages.filter((message) => message.body.toLowerCase().includes(q))
  }, [messages, messageSearch])

  const pinnedMessages = useMemo(
    () => messages.filter((message) => message.isPinned),
    [messages]
  )

  void typingTimerRef

  return {
    pending,
    channels,
    activeChannelId,
    activeChannel,
    canManageMembers,
    messages: filteredMessages,
    allMessages: messages,
    newDividerAfterId,
    pinnedMessages,
    messageBody,
    groupName,
    setGroupName,
    groupMemberIds,
    employeeSearch,
    setEmployeeSearch,
    loadingMessages,
    openingDirect,
    replyTo,
    setReplyTo,
    taskDialogOpen,
    setTaskDialogOpen,
    taskTitle,
    setTaskTitle,
    taskDescription,
    setTaskDescription,
    creatingTask,
    memberPickerOpen,
    setMemberPickerOpen,
    selectedMemberId,
    setSelectedMemberId,
    addingMember,
    createMemberPick,
    setCreateMemberPick,
    editingMessageId,
    editingBody,
    setEditingBody,
    membersDialogOpen,
    setMembersDialogOpen,
    channelMembers,
    loadingMembers,
    mentionOpen,
    mentionCandidates,
    mentionEmployees,
    mobileSidebarOpen,
    setMobileSidebarOpen,
    messageSearch,
    setMessageSearch,
    employeesByUserId,
    colleagues,
    filteredColleagues,
    directChannels,
    taskChannels,
    groupChannels,
    presenceByUserId,
    readByUserId,
    typingLabel,
    selectChannel,
    openDirectChat,
    createGroup,
    addMemberToGroup,
    removeMemberFromGroup,
    loadChannelMembers,
    canEditOrDeleteMessage,
    saveEditedMessage,
    removeMessage,
    sendMessage,
    handleComposerChange,
    insertMention,
    openCreateTaskDialog,
    createTaskFromMessage,
    setEditingMessageId,
    setGroupMemberIds,
    toggleReaction,
    togglePin,
    uploadAttachment,
  }
}
