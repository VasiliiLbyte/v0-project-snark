"use client"

import { ChannelHeader } from "@/components/chat/channel-header"
import { ChannelSidebar } from "@/components/chat/channel-sidebar"
import { ChatDialogs } from "@/components/chat/chat-dialogs"
import { ChatShell } from "@/components/chat/chat-shell"
import { presenceFromEmployeeStatus } from "@/components/chat/chat-utils"
import { MessageComposer } from "@/components/chat/message-composer"
import { MessageList } from "@/components/chat/message-list"
import { TypingIndicator } from "@/components/chat/typing-indicator"
import { useChatPage } from "@/hooks/use-chat-page"
import type { ChatChannelsListResponse, Employee } from "@/types/portal"
import type { UserRole } from "@/types/auth"

interface ChatPageContentProps {
  initial: ChatChannelsListResponse
  employees: Employee[]
  currentUserId: string
  currentUserRole: UserRole
}

export function ChatPageContent({
  initial,
  employees,
  currentUserId,
  currentUserRole,
}: ChatPageContentProps) {
  const chat = useChatPage({ initial, employees, currentUserId, currentUserRole })

  return (
    <>
      <ChatShell
        mobileSidebarOpen={chat.mobileSidebarOpen}
        onMobileSidebarOpenChange={chat.setMobileSidebarOpen}
        sidebar={
          <ChannelSidebar
            taskChannels={chat.taskChannels}
            directChannels={chat.directChannels}
            groupChannels={chat.groupChannels}
            activeChannelId={chat.activeChannelId}
            onSelectChannel={chat.selectChannel}
            employeesByUserId={chat.employeesByUserId}
            colleagues={chat.colleagues}
            filteredColleagues={chat.filteredColleagues}
            employeeSearch={chat.employeeSearch}
            onEmployeeSearchChange={chat.setEmployeeSearch}
            openingDirect={chat.openingDirect}
            onOpenDirect={(peerId) => void chat.openDirectChat(peerId)}
            groupName={chat.groupName}
            onGroupNameChange={chat.setGroupName}
            groupMemberIds={chat.groupMemberIds}
            onRemoveGroupMember={(id) =>
              chat.setGroupMemberIds((prev) => prev.filter((item) => item !== id))
            }
            createMemberPick={chat.createMemberPick}
            onCreateMemberPickChange={chat.setCreateMemberPick}
            onAddGroupMemberPick={() => {
              if (
                chat.createMemberPick &&
                !chat.groupMemberIds.includes(chat.createMemberPick)
              ) {
                chat.setGroupMemberIds((prev) => [...prev, chat.createMemberPick!])
                chat.setCreateMemberPick(null)
              }
            }}
            onCreateGroup={() => void chat.createGroup()}
            createGroupDisabled={chat.pending}
            presenceByUserId={chat.presenceByUserId}
          />
        }
        header={
          <ChannelHeader
            channel={chat.activeChannel}
            canManageMembers={chat.canManageMembers}
            messageSearch={chat.messageSearch}
            onMessageSearchChange={chat.setMessageSearch}
            presence={
              chat.activeChannel?.peerId
                ? (chat.presenceByUserId.get(chat.activeChannel.peerId) ??
                  presenceFromEmployeeStatus(
                    chat.employeesByUserId.get(chat.activeChannel.peerId)?.status
                  ))
                : undefined
            }
            onOpenMembers={() => {
              if (!chat.activeChannelId) return
              chat.setMembersDialogOpen(true)
              void chat.loadChannelMembers(chat.activeChannelId)
            }}
            onAddMember={() => {
              chat.setMemberPickerOpen(true)
              if (chat.activeChannelId) void chat.loadChannelMembers(chat.activeChannelId)
            }}
            onOpenSidebar={() => chat.setMobileSidebarOpen(true)}
          />
        }
        messages={
          <div className="flex min-h-0 flex-1 flex-col">
            <MessageList
              messages={chat.messages}
              pinnedMessages={chat.pinnedMessages}
              loading={chat.loadingMessages}
              hasChannel={Boolean(chat.activeChannelId)}
              currentUserId={currentUserId}
              channelIsTask={chat.activeChannel?.type === "task"}
              channelIsDirect={chat.activeChannel?.type === "direct"}
              employeesByUserId={chat.employeesByUserId}
              mentionEmployees={chat.mentionEmployees}
              canEditOrDelete={chat.canEditOrDeleteMessage}
              editingMessageId={chat.editingMessageId}
              editingBody={chat.editingBody}
              onEditingBodyChange={chat.setEditingBody}
              onSaveEdit={() => void chat.saveEditedMessage()}
              onCancelEdit={() => {
                chat.setEditingMessageId(null)
                chat.setEditingBody("")
              }}
              onStartEdit={(message) => {
                chat.setEditingMessageId(message.id)
                chat.setEditingBody(message.body)
              }}
              onDelete={(messageId) => void chat.removeMessage(messageId)}
              onReply={chat.setReplyTo}
              onCreateTask={chat.openCreateTaskDialog}
              onToggleReaction={(messageId, emoji) => void chat.toggleReaction(messageId, emoji)}
              onTogglePin={(message) => void chat.togglePin(message)}
              readByUserId={chat.readByUserId}
              peerId={chat.activeChannel?.peerId ?? null}
              newDividerAfterId={chat.newDividerAfterId}
            />
            {chat.typingLabel ? (
              <div className="px-1 pb-1">
                <TypingIndicator label={chat.typingLabel} />
              </div>
            ) : null}
          </div>
        }
        composer={
          <MessageComposer
            disabled={!chat.activeChannelId}
            value={chat.messageBody}
            onChange={chat.handleComposerChange}
            onSend={() => void chat.sendMessage()}
            onAttachFile={(file) => void chat.uploadAttachment(file)}
            replyTo={chat.replyTo}
            onClearReply={() => chat.setReplyTo(null)}
            mentionOpen={chat.mentionOpen}
            mentionCandidates={chat.mentionCandidates}
            onInsertMention={chat.insertMention}
          />
        }
      />

      <ChatDialogs
        taskDialogOpen={chat.taskDialogOpen}
        onTaskDialogOpenChange={chat.setTaskDialogOpen}
        taskTitle={chat.taskTitle}
        onTaskTitleChange={chat.setTaskTitle}
        taskDescription={chat.taskDescription}
        onTaskDescriptionChange={chat.setTaskDescription}
        creatingTask={chat.creatingTask}
        onCreateTask={() => void chat.createTaskFromMessage()}
        membersDialogOpen={chat.membersDialogOpen}
        onMembersDialogOpenChange={chat.setMembersDialogOpen}
        activeChannel={chat.activeChannel}
        loadingMembers={chat.loadingMembers}
        channelMembers={chat.channelMembers}
        currentUserId={currentUserId}
        canManageMembers={chat.canManageMembers}
        addingMember={chat.addingMember}
        onRemoveMember={(userId) => void chat.removeMemberFromGroup(userId)}
        onOpenAddFromMembers={() => {
          chat.setMembersDialogOpen(false)
          chat.setMemberPickerOpen(true)
        }}
        memberPickerOpen={chat.memberPickerOpen}
        onMemberPickerOpenChange={chat.setMemberPickerOpen}
        addableEmployees={chat.colleagues.filter(
          (employee) => !chat.channelMembers.some((member) => member.userId === employee.userId)
        )}
        selectedMemberId={chat.selectedMemberId}
        onSelectedMemberIdChange={chat.setSelectedMemberId}
        onAddMember={() => void chat.addMemberToGroup()}
      />
    </>
  )
}
