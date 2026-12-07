import {
  type AnyPgColumn,
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  time,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core"
import { sql } from "drizzle-orm"
import { WORKSPACE_TOOL_DEPARTMENT_SCOPES } from "@/lib/workspace/tools"
import { designTaskStatuses, type DesignTaskEventKind } from "@/types/design-tasks"
import { feedbackFileKinds, feedbackKinds, feedbackStatuses, type FeedbackImageType } from "@/types/feedback"
import {
  SHOP_REMARK_CATEGORIES,
  SHOP_REMARK_FILE_STAGES,
  SHOP_REMARK_RESULT_FILE_KINDS,
  SHOP_REMARK_STATUSES,
  type ShopRemarkEventDetails,
  type ShopRemarkEventKind,
} from "@/types/shop-remarks"

export const userRoleEnum = pgEnum("user_role", ["admin", "department_head"])
export const workspaceToolDepartmentScopeEnum = pgEnum("workspace_tool_department_scope", WORKSPACE_TOOL_DEPARTMENT_SCOPES)

export const workspaceToolRoleSettings = pgTable("workspace_tool_role_settings", {
  toolId: text("tool_id").notNull(),
  role: userRoleEnum("role").notNull(),
  enabled: boolean("enabled").notNull(),
  departmentScope: workspaceToolDepartmentScopeEnum("department_scope").notNull().default("pilot"),
  departmentIds: uuid("department_ids").array().notNull().default(sql`'{}'`),
}, (table) => [primaryKey({ columns: [table.toolId, table.role] })])

export const departments = pgTable(
  "departments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    code: text("code"),
    contactEmail: text("contact_email"),
    description: text("description"),
    externalKey: text("external_key"),
    plannedHeadcount: integer("planned_headcount"),
    isArchived: boolean("is_archived").notNull().default(false),
    headUserId: uuid("head_user_id").references((): AnyPgColumn => users.id, { onDelete: "set null" }),
    parentId: uuid("parent_id").references((): AnyPgColumn => departments.id, { onDelete: "set null" }),
    regulationsDocId: uuid("regulations_doc_id").references((): AnyPgColumn => documents.id, {
      onDelete: "set null",
    }),
    standardsDocId: uuid("standards_doc_id").references((): AnyPgColumn => documents.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("departments_external_key_unique")
      .on(table.externalKey)
      .where(sql`${table.externalKey} is not null`),
  ]
)

export const orgImportRuns = pgTable("org_import_runs", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
  fileName: text("file_name"),
  syncMode: text("sync_mode").notNull().default("merge"),
  applyDepartments: boolean("apply_departments").notNull().default(false),
  applyEmployees: boolean("apply_employees").notNull().default(false),
  stats: text("stats"),
  warningsCount: integer("warnings_count").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
})

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  mustChangePassword: boolean("must_change_password").notNull().default(false),
  firstName: text("first_name").notNull(),
  lastName: text("last_name").notNull(),
  role: userRoleEnum("role").notNull().default("department_head"),
  departmentId: uuid("department_id").references((): AnyPgColumn => departments.id, { onDelete: "set null" }),
  isActive: boolean("is_active").notNull().default(true),
  lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
  lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
},
(table) => [
  index("users_department_idx").on(table.departmentId),
  index("users_search_trgm_idx").using(
    "gin",
    sql`${table.firstName} gin_trgm_ops`,
    sql`${table.lastName} gin_trgm_ops`,
    sql`${table.email} gin_trgm_ops`
  ),
])

export const employeeProfiles = pgTable("employee_profiles", {
  userId: uuid("user_id")
    .notNull()
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  phone: text("phone"),
  middleName: text("middle_name"),
  avatarUrl: text("avatar_url"),
  positionTitle: text("position_title"),
  office: text("office"),
  birthDate: date("birth_date"),
  startDate: date("start_date"),
  welcomeNote: text("welcome_note"),
  presence: text("presence").notNull().default("office"),
  inn: text("inn"),
  snils: text("snils"),
  address: text("address"),
  citizenship: text("citizenship"),
  anniversaryYears: integer("anniversary_years"),
  professions: text("professions"),
  education: text("education"),
  managerPosition: text("manager_position"),
  contractEndDate: date("contract_end_date"),
  isContractor: boolean("is_contractor").notNull().default(false),
  annualLeaveDays: integer("annual_leave_days").notNull().default(28),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
})

export const documents = pgTable("documents", {
  id: uuid("id").defaultRandom().primaryKey(),
  title: text("title").notNull(),
  category: text("category").notNull(),
  version: text("version").notNull().default("1.0"),
  fileName: text("file_name").notNull(),
  contentType: text("content_type").notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  filePath: text("file_path"),
  access: text("access").notNull().default("public"),
  departmentId: text("department_id"),
  docType: text("doc_type").notNull().default("general"),
  linkedPosition: text("linked_position"),
  linkedDepartmentId: uuid("linked_department_id").references(() => departments.id, {
    onDelete: "set null",
  }),
  ownerLabel: text("owner_label"),
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
},
(table) => [
  index("documents_category_created_idx").on(table.category, table.createdAt.desc().nullsFirst()),
  index("documents_created_by_idx").on(table.createdBy),
  index("documents_title_trgm_idx").using("gin", sql`${table.title} gin_trgm_ops`),
])

export const news = pgTable("news", {
  id: uuid("id").defaultRandom().primaryKey(),
  title: text("title").notNull(),
  body: text("body").notNull(),
  category: text("category").notNull().default("company"),
  coverUrl: text("cover_url"),
  isPinned: boolean("is_pinned").notNull().default(false),
  status: text("status").notNull().default("draft"),
  authorId: uuid("author_id").references(() => users.id, { onDelete: "set null" }),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
},
(table) => [
  index("news_status_pinned_published_idx").on(
    table.status,
    table.isPinned.desc().nullsFirst(),
    table.publishedAt.desc().nullsFirst(),
    table.createdAt.desc().nullsFirst()
  ),
  index("news_author_idx").on(table.authorId),
])

export const vacations = pgTable("vacations", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  startDate: date("start_date").notNull(),
  endDate: date("end_date").notNull(),
  daysTotal: integer("days_total").notNull(),
  daysRemaining: integer("days_remaining").notNull(),
  status: text("status").notNull().default("approved"),
  type: text("type").notNull().default("annual"),
  comment: text("comment"),
  approvedBy: uuid("approved_by").references((): AnyPgColumn => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
},
(table) => [
  index("vacations_user_status_type_start_idx").on(
    table.userId,
    table.status,
    table.type,
    table.startDate.desc().nullsFirst()
  ),
  index("vacations_status_created_idx").on(table.status, table.createdAt.desc().nullsFirst()),
  index("vacations_approved_by_idx").on(table.approvedBy),
])

export const refreshTokens = pgTable("refresh_tokens", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
})

export const auditLogs = pgTable("audit_logs", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
  action: text("action").notNull(),
  resourceType: text("resource_type").notNull(),
  resourceId: text("resource_id"),
  metadata: text("metadata"),
  statusCode: integer("status_code"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
})

export const tickets = pgTable("tickets", {
  id: uuid("id").defaultRandom().primaryKey(),
  authorId: uuid("author_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  category: text("category").notNull().default("it"),
  subject: text("subject").notNull(),
  description: text("description"),
  status: text("status").notNull().default("new"),
  priority: text("priority").notNull().default("medium"),
  assigneeId: uuid("assignee_id").references((): AnyPgColumn => users.id, { onDelete: "set null" }),
  resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
},
(table) => [
  index("tickets_author_status_created_idx").on(table.authorId, table.status, table.createdAt.desc().nullsFirst()),
  index("tickets_assignee_idx").on(table.assigneeId),
])

export const ticketCategories = pgTable("ticket_categories", {
  id: uuid("id").defaultRandom().primaryKey(),
  slug: text("slug").notNull().unique(),
  label: text("label").notNull(),
  description: text("description"),
  isActive: boolean("is_active").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
})

export const events = pgTable("events", {
  id: uuid("id").defaultRandom().primaryKey(),
  title: text("title").notNull(),
  description: text("description"),
  startAt: timestamp("start_at", { withTimezone: true }).notNull(),
  endAt: timestamp("end_at", { withTimezone: true }),
  location: text("location"),
  category: text("category").notNull().default("corporate"),
  isAllDay: boolean("is_all_day").notNull().default(false),
  createdBy: uuid("created_by").references((): AnyPgColumn => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
})

export const knowledgeArticles = pgTable("knowledge_articles", {
  id: uuid("id").defaultRandom().primaryKey(),
  title: text("title").notNull(),
  content: text("content").notNull(),
  category: text("category").notNull().default("general"),
  tags: text("tags"),
  authorId: uuid("author_id").references((): AnyPgColumn => users.id, { onDelete: "set null" }),
  isPublished: boolean("is_published").notNull().default(false),
  viewsCount: integer("views_count").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
},
(table) => [
  index("knowledge_articles_pub_cat_updated_idx").on(
    table.isPublished,
    table.category,
    table.updatedAt.desc().nullsFirst(),
    table.createdAt.desc().nullsFirst()
  ),
  index("knowledge_articles_title_trgm_idx").using("gin", sql`${table.title} gin_trgm_ops`),
])

export const taskStatusEnum = pgEnum("task_status", [
  "new",
  "in_progress",
  "review",
  "done",
  "cancelled",
])

export const taskPriorityEnum = pgEnum("task_priority", ["low", "medium", "high", "critical"])

export const tasks = pgTable(
  "tasks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    title: text("title").notNull(),
    description: text("description"),
    status: taskStatusEnum("status").notNull().default("new"),
    priority: taskPriorityEnum("priority").notNull().default("medium"),
    assigneeId: uuid("assignee_id").references((): AnyPgColumn => users.id, { onDelete: "set null" }),
    creatorId: uuid("creator_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    departmentId: uuid("department_id").references((): AnyPgColumn => departments.id, {
      onDelete: "set null",
    }),
    dueDate: date("due_date"),
    parentTaskId: uuid("parent_task_id").references((): AnyPgColumn => tasks.id, {
      onDelete: "cascade",
    }),
    protocolActionItemId: integer("protocol_action_item_id"),
    sourceMessageId: uuid("source_message_id"),
    sourceChannelId: uuid("source_channel_id"),
    isImportant: boolean("is_important").notNull().default(false),
    boardOrder: integer("board_order").notNull().default(0),
    completionResult: text("completion_result"),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("tasks_assignee_status_idx").on(table.assigneeId, table.status),
    index("tasks_parent_task_id_idx").on(table.parentTaskId),
    index("tasks_creator_updated_idx").on(table.creatorId, table.updatedAt.desc().nullsFirst()),
    index("tasks_status_board_order_idx").on(table.status, table.boardOrder),
    index("tasks_title_trgm_idx").using("gin", sql`${table.title} gin_trgm_ops`),
  ]
)

export const taskParticipants = pgTable(
  "task_participants",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    taskId: uuid("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: text("role").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique("task_participants_task_user_role_idx").on(table.taskId, table.userId, table.role),
    index("task_participants_task_idx").on(table.taskId),
    index("task_participants_user_idx").on(table.userId),
  ]
)

export const taskChecklistItems = pgTable(
  "task_checklist_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    taskId: uuid("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    isDone: boolean("is_done").notNull().default(false),
    assigneeId: uuid("assignee_id").references((): AnyPgColumn => users.id, { onDelete: "set null" }),
    sortOrder: integer("sort_order").notNull().default(0),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("task_checklist_items_task_idx").on(table.taskId, table.sortOrder)]
)

export const taskLinks = pgTable(
  "task_links",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    taskId: uuid("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique("task_links_unique_idx").on(table.taskId, table.entityType, table.entityId)]
)

export const taskComments = pgTable(
  "task_comments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    taskId: uuid("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    authorId: uuid("author_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("task_comments_task_created_idx").on(table.taskId, table.createdAt)]
)

export const taskAttachments = pgTable(
  "task_attachments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    taskId: uuid("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    fileName: text("file_name").notNull(),
    fileUrl: text("file_url").notNull(),
    mimeType: text("mime_type"),
    sizeBytes: integer("size_bytes"),
    attachmentType: text("attachment_type").notNull().default("general"),
    uploadedBy: uuid("uploaded_by").references((): AnyPgColumn => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("task_attachments_task_idx").on(table.taskId, table.createdAt)]
)

export const taskActivityLog = pgTable(
  "task_activity_log",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    taskId: uuid("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    actorId: uuid("actor_id").references((): AnyPgColumn => users.id, { onDelete: "set null" }),
    action: text("action").notNull(),
    field: text("field"),
    oldValue: text("old_value"),
    newValue: text("new_value"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("task_activity_log_task_created_idx").on(table.taskId, table.createdAt)]
)

export const designTaskSettings = pgTable("design_task_settings", {
  id: text("id").primaryKey(),
  authorIds: uuid("author_ids").array().notNull(),
  departmentIds: uuid("department_ids").array().notNull(),
})

export const designTaskQueues = pgTable("design_task_queues", {
  assigneeId: uuid("assignee_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  version: integer("version").notNull().default(0),
})

export const designTaskStatus = pgEnum("design_task_status", designTaskStatuses)

export const designTasks = pgTable("design_tasks", {
  id: uuid("id").defaultRandom().primaryKey(),
  number: integer("number").generatedAlwaysAsIdentity().unique(),
  requestId: uuid("request_id").notNull(),
  title: text("title").notNull(),
  description: text("description"),
  dueDate: date("due_date"),
  authorId: uuid("author_id").references(() => users.id, { onDelete: "set null" }),
  authorName: text("author_name").notNull(),
  assigneeId: uuid("assignee_id").references(() => users.id, { onDelete: "set null" }),
  assigneeName: text("assignee_name").notNull(),
  status: designTaskStatus("status").notNull().default("assigned"),
  queuePosition: integer("queue_position"),
  version: integer("version").notNull().default(1),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  unique("design_tasks_author_request_key").on(table.authorId, table.requestId),
  index("design_tasks_assignee_position_idx").on(table.assigneeId, table.queuePosition),
  index("design_tasks_status_updated_idx").on(table.status, table.updatedAt, table.number),
])

export const designTaskEvents = pgTable("design_task_events", {
  id: uuid("id").defaultRandom().primaryKey(),
  sequence: integer("sequence").generatedAlwaysAsIdentity(),
  taskId: uuid("task_id").notNull().references(() => designTasks.id, { onDelete: "cascade" }),
  requestId: uuid("request_id").notNull(),
  kind: text("kind").$type<DesignTaskEventKind>().notNull(),
  actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
  actorName: text("actor_name").notNull(),
  text: text("text"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  unique("design_task_events_request_key").on(table.taskId, table.requestId),
  index("design_task_events_task_sequence_idx").on(table.taskId, table.sequence),
])

export const designTaskFiles = pgTable("design_task_files", {
  id: uuid("id").primaryKey(),
  eventId: uuid("event_id").notNull().references(() => designTaskEvents.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  size: integer("size").notNull(),
  objectKey: text("object_key").notNull(),
}, (table) => [index("design_task_files_event_idx").on(table.eventId)])

export const chatChannelTypeEnum = pgEnum("chat_channel_type", [
  "direct",
  "group",
  "department",
  "task",
])

export const chatChannels = pgTable(
  "chat_channels",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name"),
    type: chatChannelTypeEnum("type").notNull().default("direct"),
    taskId: uuid("task_id").references((): AnyPgColumn => tasks.id, { onDelete: "cascade" }),
    departmentId: uuid("department_id").references((): AnyPgColumn => departments.id, {
      onDelete: "set null",
    }),
    createdBy: uuid("created_by").references((): AnyPgColumn => users.id, { onDelete: "set null" }),
    directKey: text("direct_key"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("chat_channels_task_id_idx")
      .on(table.taskId)
      .where(sql`${table.taskId} is not null`),
    uniqueIndex("chat_channels_direct_key_idx")
      .on(table.directKey)
      .where(sql`${table.directKey} is not null`),
    uniqueIndex("chat_channels_department_unique_idx")
      .on(table.departmentId)
      .where(sql`${table.type} = 'department' and ${table.departmentId} is not null`),
  ]
)

export const chatChannelMembers = pgTable(
  "chat_channel_members",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    channelId: uuid("channel_id")
      .notNull()
      .references(() => chatChannels.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
    lastReadAt: timestamp("last_read_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("chat_channel_members_channel_user_idx").on(table.channelId, table.userId),
    index("chat_channel_members_user_idx").on(table.userId),
  ]
)

export const chatMessages = pgTable(
  "chat_messages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    channelId: uuid("channel_id")
      .notNull()
      .references(() => chatChannels.id, { onDelete: "cascade" }),
    authorId: uuid("author_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    messageType: text("message_type").notNull().default("user"),
    replyToId: uuid("reply_to_id").references((): AnyPgColumn => chatMessages.id, {
      onDelete: "set null",
    }),
    metadata: jsonb("metadata"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    editedAt: timestamp("edited_at", { withTimezone: true }),
  },
  (table) => [
    index("chat_messages_channel_created_idx").on(table.channelId, table.createdAt),
    index("chat_messages_author_idx").on(table.authorId),
    index("chat_messages_reply_to_idx").on(table.replyToId),
  ]
)

export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    title: text("title").notNull(),
    entityType: text("entity_type"),
    entityId: text("entity_id"),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("notifications_user_read_created_idx").on(table.userId, table.readAt, table.createdAt)]
)

export const taskReminders = pgTable(
  "task_reminders",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    taskId: uuid("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique("task_reminders_unique_idx").on(table.taskId, table.userId, table.kind),
    index("task_reminders_task_idx").on(table.taskId),
  ]
)

export const taskLabels = pgTable(
  "task_labels",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    color: text("color").notNull().default("#64748b"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique("task_labels_name_idx").on(table.name)]
)

export const taskLabelAssignments = pgTable(
  "task_label_assignments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    taskId: uuid("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    labelId: uuid("label_id")
      .notNull()
      .references(() => taskLabels.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique("task_label_assignments_unique_idx").on(table.taskId, table.labelId),
    index("task_label_assignments_task_idx").on(table.taskId),
    index("task_label_assignments_label_idx").on(table.labelId),
  ]
)

export const shopRemarkStatus = pgEnum("shop_remark_status", SHOP_REMARK_STATUSES)
export const shopRemarkCategory = pgEnum("shop_remark_category", SHOP_REMARK_CATEGORIES)
export const shopRemarkResultFileKind = pgEnum("shop_remark_result_file_kind", SHOP_REMARK_RESULT_FILE_KINDS)
export const shopRemarkFileStage = pgEnum("shop_remark_file_stage", SHOP_REMARK_FILE_STAGES)

export const shopRemarks = pgTable(
  "shop_remarks",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    number: integer("number").generatedAlwaysAsIdentity().unique(),
    departmentId: uuid("department_id").references(() => departments.id, { onDelete: "set null" }),
    registeredById: uuid("registered_by_id").references(() => users.id, { onDelete: "set null" }),
    registeredByName: text("registered_by_name").notNull(),
    requestId: uuid("request_id").notNull(),
    article: text("article").notNull(),
    launch: text("launch"),
    reporter: text("reporter"),
    category: shopRemarkCategory("category").notNull(),
    description: text("description").notNull(),
    receivedDate: date("received_date").notNull(),
    receivedTime: time("received_time", { precision: 0 }),
    status: shopRemarkStatus("status").notNull().default("new"),
    decision: text("decision"),
    assigneeId: uuid("assignee_id").references(() => users.id, { onDelete: "set null" }),
    assigneeName: text("assignee_name"),
    assigneeDepartmentId: uuid("assignee_department_id").references(() => departments.id, { onDelete: "set null" }),
    assigneeDepartmentName: text("assignee_department_name"),
    plannedDate: date("planned_date"),
    actualDate: date("actual_date"),
    resolution: text("resolution"),
    rejectionReason: text("rejection_reason"),
    handoffDate: date("handoff_date"),
    noticeNumber: text("notice_number"),
    version: integer("version").notNull().default(1),
  },
  (table) => [
    unique("shop_remarks_registration_request_key").on(table.departmentId, table.registeredById, table.requestId),
    index("shop_remarks_register_idx").on(table.departmentId, table.receivedDate.desc(), table.number.desc()),
    index("shop_remarks_assignee_idx").on(table.departmentId, table.assigneeId),
  ],
)

export const shopRemarkEvents = pgTable(
  "shop_remark_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    remarkId: uuid("remark_id").notNull().references(() => shopRemarks.id, { onDelete: "cascade" }),
    version: integer("version").notNull(),
    actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
    actorName: text("actor_name").notNull(),
    kind: text("kind").$type<ShopRemarkEventKind>().notNull(),
    details: jsonb("details").$type<ShopRemarkEventDetails>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique("shop_remark_events_version_key").on(table.remarkId, table.version)],
)

export const shopRemarkResultFiles = pgTable(
  "shop_remark_result_files",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    remarkId: uuid("remark_id").notNull().references(() => shopRemarks.id, { onDelete: "cascade" }),
    stage: shopRemarkFileStage("stage").default("result").notNull(),
    kind: shopRemarkResultFileKind("kind").notNull(),
    fileName: text("file_name").notNull(),
    revision: text("revision").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    objectKey: text("object_key").notNull(),
  },
  (table) => [unique("shop_remark_files_stage_kind_key").on(table.remarkId, table.stage, table.kind)],
)

export const portalFeedbackKind = pgEnum("portal_feedback_kind", feedbackKinds)
export const portalFeedbackStatus = pgEnum("portal_feedback_status", feedbackStatuses)
export const portalFeedbackFileKind = pgEnum("portal_feedback_file_kind", feedbackFileKinds)

export const portalFeedback = pgTable("portal_feedback", {
  id: uuid("id").defaultRandom().primaryKey(),
  number: integer("number").generatedAlwaysAsIdentity().unique(),
  authorId: uuid("author_id").references(() => users.id, { onDelete: "set null" }),
  requestId: uuid("request_id").notNull(),
  kind: portalFeedbackKind("kind").notNull(),
  description: text("description").notNull(),
  pagePath: text("page_path").notNull(),
  status: portalFeedbackStatus("status").notNull().default("new"),
  reply: text("reply").notNull().default(""),
  version: integer("version").notNull().default(1),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  unique("portal_feedback_author_request_key").on(table.authorId, table.requestId),
  index("portal_feedback_author_number_idx").on(table.authorId, table.number),
])

export const portalFeedbackFiles = pgTable("portal_feedback_files", {
  id: uuid("id").defaultRandom().primaryKey(),
  feedbackId: uuid("feedback_id").notNull().references(() => portalFeedback.id, { onDelete: "cascade" }),
  kind: portalFeedbackFileKind("kind").notNull(),
  contentType: text("content_type").$type<FeedbackImageType>().notNull(),
  objectKey: text("object_key").notNull(),
}, (table) => [unique("portal_feedback_files_kind_key").on(table.feedbackId, table.kind)])

export const portalFeedbackEvents = pgTable("portal_feedback_events", {
  id: uuid("id").defaultRandom().primaryKey(),
  feedbackId: uuid("feedback_id").notNull().references(() => portalFeedback.id, { onDelete: "cascade" }),
  actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
  version: integer("version").notNull(),
  status: portalFeedbackStatus("status").notNull(),
  replyChanged: boolean("reply_changed").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [unique("portal_feedback_events_version_key").on(table.feedbackId, table.version)])

export const documentReviewers = pgTable("document_reviewers", {
  document: text("document").notNull(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
}, table => [primaryKey({ columns: [table.document, table.userId] })])

export const documentRemarks = pgTable("document_remarks", {
  id: uuid("id").defaultRandom().primaryKey(),
  document: text("document").notNull(),
  edition: text("edition").notNull(),
  page: integer("page"),
  point: jsonb("point").$type<{ figure: number; x: number; y: number }>(),
  kind: text("kind").notNull(),
  message: text("message").notNull(),
  authorId: uuid("author_id").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, table => [
  index("document_remarks_edition_idx").on(table.document, table.edition, table.createdAt),
  index("document_remarks_author_idx").on(table.authorId),
])
