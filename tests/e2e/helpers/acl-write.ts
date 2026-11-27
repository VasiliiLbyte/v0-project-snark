/**
 * Fixtures для ACL write mutation matrix (tasks + chat).
 * Создаёт чужую задачу, задачу с assignee=employee, приватный group-канал.
 */
import type { APIRequestContext } from "@playwright/test"
import { apiLoggedInAs } from "./auth"

export interface AclWriteFixtures {
  foreignTaskId: string
  ownedTaskId: string
  foreignChannelId: string
  adminUserId: string
  employeeUserId: string
  adminApi: APIRequestContext
  employeeApi: APIRequestContext
  disposeAll: () => Promise<void>
}

async function resolveUserId(api: APIRequestContext): Promise<string> {
  const response = await api.get("/api/users/me")
  if (!response.ok()) {
    throw new Error(`[acl-write] GET /api/users/me failed: ${response.status()} ${await response.text()}`)
  }
  const body = (await response.json()) as { profile?: { userId?: string }; userId?: string }
  const userId = body.profile?.userId ?? body.userId
  if (!userId) {
    throw new Error("[acl-write] GET /api/users/me: userId отсутствует")
  }
  return userId
}

async function createTask(
  api: APIRequestContext,
  title: string,
  assigneeId: string
): Promise<string> {
  const response = await api.post("/api/tasks", {
    data: { title, assigneeId },
  })
  if (!response.ok()) {
    throw new Error(
      `[acl-write] POST /api/tasks failed: ${response.status()} ${await response.text()}`
    )
  }
  const body = (await response.json()) as { item?: { id?: string } }
  const id = body.item?.id
  if (!id) throw new Error("[acl-write] POST /api/tasks: item.id отсутствует")
  return id
}

export async function setupAclWriteFixtures(): Promise<AclWriteFixtures> {
  const stamp = Date.now()
  const adminApi = await apiLoggedInAs("admin")
  const employeeApi = await apiLoggedInAs("department_head")

  try {
    const adminUserId = await resolveUserId(adminApi)
    const employeeUserId = await resolveUserId(employeeApi)

    const foreignTaskId = await createTask(
      adminApi,
      `ACL-foreign ${stamp}`,
      adminUserId
    )
    const ownedTaskId = await createTask(
      adminApi,
      `ACL-owned ${stamp}`,
      employeeUserId
    )

    const channelRes = await adminApi.post("/api/chat/channels", {
      data: {
        type: "group",
        name: `ACL-private ${stamp}`,
        memberIds: [],
      },
    })
    if (!channelRes.ok()) {
      throw new Error(
        `[acl-write] POST /api/chat/channels failed: ${channelRes.status()} ${await channelRes.text()}`
      )
    }
    const channelBody = (await channelRes.json()) as { item?: { id?: string } }
    const foreignChannelId = channelBody.item?.id
    if (!foreignChannelId) {
      throw new Error("[acl-write] POST /api/chat/channels: item.id отсутствует")
    }

    return {
      foreignTaskId,
      ownedTaskId,
      foreignChannelId,
      adminUserId,
      employeeUserId,
      adminApi,
      employeeApi,
      disposeAll: async () => {
        await adminApi.dispose()
        await employeeApi.dispose()
      },
    }
  } catch (error) {
    await adminApi.dispose().catch(() => undefined)
    await employeeApi.dispose().catch(() => undefined)
    throw error
  }
}
