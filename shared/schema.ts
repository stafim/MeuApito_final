import { sql, relations } from "drizzle-orm";
import {
  pgTable,
  text,
  varchar,
  timestamp,
  index,
  jsonb,
  integer,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Session storage table for Replit Auth
export const sessions = pgTable(
  "sessions",
  {
    sid: varchar("sid").primaryKey(),
    sess: jsonb("sess").notNull(),
    expire: timestamp("expire").notNull(),
  },
  (table) => [index("IDX_session_expire").on(table.expire)]
);

// User type enum
export const userTypes = ["jogador", "moderador", "empresa", "admin"] as const;
export type UserType = (typeof userTypes)[number];

// Field type enum - types of sports fields
export const fieldTypes = [
  "futebol",
  "volei",
  "basquete",
  "squash",
  "padel",
  "beach_tennis",
  "tenis",
  "futsal",
  "outro"
] as const;
export type FieldType = (typeof fieldTypes)[number];

// Users table for local authentication
export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  email: varchar("email").notNull().unique(),
  firstName: varchar("first_name").notNull(),
  lastName: varchar("last_name"),
  profileImageUrl: varchar("profile_image_url"),
  userType: varchar("user_type").notNull().default("jogador"),
  passwordHash: varchar("password_hash").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Courts table - sports courts with multiple fields
export const courts = pgTable("courts", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: varchar("name").notNull(),
  location: varchar("location"),
  address: varchar("address"),
  phone: varchar("phone"),
  responsible: varchar("responsible"),
  cameraId: varchar("camera_id"), // Legacy field - kept for backwards compatibility
  thumbnailUrl: varchar("thumbnail_url"),
  isFreeMode: varchar("is_free_mode").default("false"),
  slotPriceCents: integer("slot_price_cents").default(0),
  createdAt: timestamp("created_at").defaultNow(),
});

// Fields table - sports fields within a court (e.g., soccer field, volleyball court)
export const fields = pgTable(
  "fields",
  {
    id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
    courtId: varchar("court_id")
      .notNull()
      .references(() => courts.id, { onDelete: "cascade" }),
    name: varchar("name").notNull(),
    type: varchar("type").notNull(),
    createdAt: timestamp("created_at").defaultNow(),
  },
  (table) => [index("IDX_fields_court_id").on(table.courtId)]
);

// Cameras table - multiple cameras per field
export const cameras = pgTable(
  "cameras",
  {
    id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
    fieldId: varchar("field_id")
      .notNull()
      .references(() => fields.id, { onDelete: "cascade" }),
    cameraId: varchar("camera_id").notNull(), // Device/hardware identifier
    name: varchar("name").notNull(),
    ipAddress: varchar("ip_address").notNull(),
    isActive: varchar("is_active").default("true"),
    positionX: varchar("position_x"), // X position on virtual field (0-100%)
    positionY: varchar("position_y"), // Y position on virtual field (0-100%)
    createdAt: timestamp("created_at").defaultNow(),
  },
  (table) => [index("IDX_cameras_field_id").on(table.fieldId)]
);

// Replays table - video recordings from fields
export const replays = pgTable(
  "replays",
  {
    id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
    courtId: varchar("court_id")
      .notNull()
      .references(() => courts.id, { onDelete: "cascade" }),
    fieldId: varchar("field_id")
      .references(() => fields.id, { onDelete: "cascade" }),
    cameraId: varchar("camera_id")
      .references(() => cameras.id, { onDelete: "set null" }),
    startTime: timestamp("start_time").notNull(),
    endTime: timestamp("end_time").notNull(),
    videoUrl: varchar("video_url").notNull(),
    thumbnailUrl: varchar("thumbnail_url"),
    createdAt: timestamp("created_at").defaultNow(),
    // AI analysis fields
    aiProcessed: varchar("ai_processed").default("false"),
    aiIsGoal: varchar("ai_is_goal"),
    aiPlayType: varchar("ai_play_type"),
    aiSummary: text("ai_summary"),
  },
  (table) => [
    index("IDX_replays_court_id").on(table.courtId),
    index("IDX_replays_field_id").on(table.fieldId),
    index("IDX_replays_start_time").on(table.startTime),
    index("IDX_replays_camera_id").on(table.cameraId),
  ]
);

// Plans table - subscription plans
export const plans = pgTable("plans", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: varchar("name").notNull(),
  usageDays: varchar("usage_days").notNull(),
  cost: varchar("cost").notNull(),
  isRecurring: varchar("is_recurring").default("false"),
  recurringInterval: varchar("recurring_interval"),
  stripePriceId: varchar("stripe_price_id"),
  isPremium: varchar("is_premium").default("false"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Subscriptions table - active user subscriptions
export const subscriptions = pgTable(
  "subscriptions",
  {
    id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
    userId: varchar("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    planId: varchar("plan_id")
      .notNull()
      .references(() => plans.id, { onDelete: "cascade" }),
    stripeSubscriptionId: varchar("stripe_subscription_id").notNull().unique(),
    stripeCustomerId: varchar("stripe_customer_id").notNull(),
    status: varchar("status").notNull().default("active"),
    currentPeriodStart: timestamp("current_period_start").notNull(),
    currentPeriodEnd: timestamp("current_period_end").notNull(),
    cancelAtPeriodEnd: varchar("cancel_at_period_end").default("false"),
    createdAt: timestamp("created_at").defaultNow(),
    updatedAt: timestamp("updated_at").defaultNow(),
  },
  (table) => [
    index("IDX_subscriptions_user_id").on(table.userId),
    index("IDX_subscriptions_stripe_subscription_id").on(table.stripeSubscriptionId),
    index("IDX_subscriptions_status").on(table.status),
  ]
);

// User Plans table - tracks user plan purchases
export const userPlans = pgTable(
  "user_plans",
  {
    id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
    userId: varchar("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    planId: varchar("plan_id")
      .notNull()
      .references(() => plans.id, { onDelete: "cascade" }),
    selectedDate: timestamp("selected_date").notNull(),
    expiresAt: timestamp("expires_at").notNull(),
    purchasedAt: timestamp("purchased_at").defaultNow(),
    stripeSessionId: varchar("stripe_session_id"),
    paymentMethod: varchar("payment_method").default("card"),
    amountPaid: varchar("amount_paid"),
    courtId: varchar("court_id"),
    fieldId: varchar("field_id"),
  },
  (table) => [
    index("IDX_user_plans_user_id").on(table.userId),
    index("IDX_user_plans_plan_id").on(table.planId),
    index("IDX_user_plans_selected_date").on(table.selectedDate),
  ]
);

// Saved replays table - user favorites
export const savedReplays = pgTable(
  "saved_replays",
  {
    id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
    userId: varchar("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    replayId: varchar("replay_id")
      .notNull()
      .references(() => replays.id, { onDelete: "cascade" }),
    savedAt: timestamp("saved_at").defaultNow(),
  },
  (table) => [
    index("IDX_saved_replays_user_id").on(table.userId),
    index("IDX_saved_replays_replay_id").on(table.replayId),
  ]
);

// Saved courts table - user favorite courts
export const savedCourts = pgTable(
  "saved_courts",
  {
    id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
    userId: varchar("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    courtId: varchar("court_id")
      .notNull()
      .references(() => courts.id, { onDelete: "cascade" }),
    savedAt: timestamp("saved_at").defaultNow(),
  },
  (table) => [
    index("IDX_saved_courts_user_id").on(table.userId),
    index("IDX_saved_courts_court_id").on(table.courtId),
  ]
);

// Settings table - system configuration
export const settings = pgTable("settings", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  key: varchar("key").notNull().unique(),
  value: text("value"),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Password resets table - for password reset flow
export const passwordResets = pgTable(
  "password_resets",
  {
    id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
    userId: varchar("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    code: varchar("code").notNull(), // 4-digit code
    expiresAt: timestamp("expires_at").notNull(),
    used: varchar("used").default("false"),
    createdAt: timestamp("created_at").defaultNow(),
  },
  (table) => [index("IDX_password_resets_user_id").on(table.userId)]
);

// Highlight status enum
export const highlightStatuses = ["pending", "processing", "completed", "failed"] as const;
export type HighlightStatus = (typeof highlightStatuses)[number];

// Highlight music tracks
export const musicTracks = ["energetic", "epic", "chill", "motivational", "none"] as const;
export type MusicTrack = (typeof musicTracks)[number];

// Highlights table - user-generated highlight reels
export const highlights = pgTable(
  "highlights",
  {
    id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
    userId: varchar("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: varchar("title").notNull(),
    status: varchar("status").notNull().default("pending"),
    videoUrl: varchar("video_url"),
    thumbnailUrl: varchar("thumbnail_url"),
    duration: varchar("duration"),
    replayIds: jsonb("replay_ids").notNull().$type<string[]>(),
    editedVideoIds: jsonb("edited_video_ids").$type<string[]>(),
    musicTrack: varchar("music_track").default("none"),
    includeEmojis: varchar("include_emojis").default("false"),
    transitionStyle: varchar("transition_style").default("fade"),
    errorMessage: text("error_message"),
    createdAt: timestamp("created_at").defaultNow(),
    completedAt: timestamp("completed_at"),
  },
  (table) => [
    index("IDX_highlights_user_id").on(table.userId),
    index("IDX_highlights_status").on(table.status),
  ]
);

// Video effects enum
export const videoFilters = ["none", "grayscale", "sepia", "high_contrast", "vivid", "vintage", "cool", "warm"] as const;
export type VideoFilter = (typeof videoFilters)[number];

// Video effects enum
export const videoEffects = ["none", "lightning", "fire", "sparkles", "glow", "explosion", "energy", "smoke", "rain"] as const;
export type VideoEffect = (typeof videoEffects)[number];

// Edited videos status
export const editedVideoStatuses = ["pending", "processing", "completed", "failed"] as const;
export type EditedVideoStatus = (typeof editedVideoStatuses)[number];

// Edited videos table - user-edited videos with cuts, filters, and effects
export const editedVideos = pgTable(
  "edited_videos",
  {
    id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
    userId: varchar("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    replayId: varchar("replay_id")
      .notNull()
      .references(() => replays.id, { onDelete: "cascade" }),
    title: varchar("title").notNull(),
    status: varchar("status").notNull().default("pending"),
    videoUrl: varchar("video_url"),
    thumbnailUrl: varchar("thumbnail_url"),
    duration: varchar("duration"),
    trimStart: varchar("trim_start").default("0"),
    trimEnd: varchar("trim_end"),
    filter: varchar("filter").default("none"),
    effects: jsonb("effects").$type<{type: string; timestamp: number; duration: number}[]>(),
    errorMessage: text("error_message"),
    createdAt: timestamp("created_at").defaultNow(),
    completedAt: timestamp("completed_at"),
  },
  (table) => [
    index("IDX_edited_videos_user_id").on(table.userId),
    index("IDX_edited_videos_replay_id").on(table.replayId),
    index("IDX_edited_videos_status").on(table.status),
  ]
);

// Advertisements table - for video ads/overlays
export const advertisements = pgTable(
  "advertisements",
  {
    id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
    name: varchar("name").notNull(),
    imageUrl: varchar("image_url").notNull(),
    text: varchar("text"),
    position: varchar("position").notNull().default("bottom-right"),
    duration: varchar("duration").default("5"),
    displayOrder: varchar("display_order").default("1"),
    isActive: varchar("is_active").default("true"),
    createdAt: timestamp("created_at").defaultNow(),
    updatedAt: timestamp("updated_at").defaultNow(),
  },
  (table) => [index("IDX_advertisements_is_active").on(table.isActive)]
);

// Activity types for user activity logs
export const activityTypes = [
  "login",
  "logout",
  "replay_view",
  "replay_save",
  "replay_unsave",
  "video_edit",
  "highlight_create",
  "plan_purchase",
  "plan_grant",
  "subscription_create",
  "subscription_cancel",
  "password_change",
  "profile_update",
] as const;
export type ActivityType = (typeof activityTypes)[number];

// User activity logs table - tracks user actions
export const userActivityLogs = pgTable(
  "user_activity_logs",
  {
    id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
    userId: varchar("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    activityType: varchar("activity_type").notNull(),
    entityType: varchar("entity_type"), // e.g., "replay", "highlight", "plan"
    entityId: varchar("entity_id"),
    description: text("description"),
    metadata: jsonb("metadata").$type<Record<string, unknown>>(),
    ipAddress: varchar("ip_address"),
    userAgent: text("user_agent"),
    occurredAt: timestamp("occurred_at").notNull().defaultNow(),
  },
  (table) => [
    index("IDX_user_activity_logs_user_id").on(table.userId),
    index("IDX_user_activity_logs_occurred_at").on(table.occurredAt),
    index("IDX_user_activity_logs_activity_type").on(table.activityType),
  ]
);

// Replay classification types
export const replayClassificationTypes = ["gol", "golaco", "boa_jogada", "bizarro", "jogada_forte", "defesaca"] as const;
export type ReplayClassificationType = (typeof replayClassificationTypes)[number];

// Replay classifications table — user ratings per replay
export const replayClassifications = pgTable(
  "replay_classifications",
  {
    id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
    userId: varchar("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    replayId: varchar("replay_id")
      .notNull()
      .references(() => replays.id, { onDelete: "cascade" }),
    classification: varchar("classification").notNull(),
    createdAt: timestamp("created_at").defaultNow(),
  },
  (table) => [
    uniqueIndex("UQ_replay_classifications_user_replay").on(table.userId, table.replayId),
    index("IDX_replay_classifications_replay_id").on(table.replayId),
    index("IDX_replay_classifications_user_id").on(table.userId),
  ]
);

export type ReplayClassification = typeof replayClassifications.$inferSelect;
export type InsertReplayClassification = typeof replayClassifications.$inferInsert;

// Access Codes table — purchased time slots for non-free courts
export const accessCodes = pgTable(
  "access_codes",
  {
    id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
    code: varchar("code", { length: 12 }).notNull().unique(),
    courtId: varchar("court_id")
      .notNull()
      .references(() => courts.id, { onDelete: "cascade" }),
    fieldId: varchar("field_id").references(() => fields.id, { onDelete: "set null" }),
    accessDate: varchar("access_date").notNull(), // "YYYY-MM-DD"
    startHour: integer("start_hour").notNull(), // 0-23
    purchasedByUserId: varchar("purchased_by_user_id").references(() => users.id, { onDelete: "set null" }),
    paymentId: varchar("payment_id"),
    paymentGateway: varchar("payment_gateway", { length: 20 }),
    amountCents: integer("amount_cents"),
    status: varchar("status", { length: 20 }).default("active"),
    createdAt: timestamp("created_at").defaultNow(),
  },
  (table) => [
    index("IDX_access_codes_court_id").on(table.courtId),
    index("IDX_access_codes_code").on(table.code),
    index("IDX_access_codes_date_hour").on(table.accessDate, table.startHour),
  ]
);

// Coupons table — discount codes for checkout
export const coupons = pgTable(
  "coupons",
  {
    id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
    code: varchar("code", { length: 50 }).notNull().unique(),
    discountType: varchar("discount_type", { length: 20 }).notNull().default("percentage"), // "percentage" | "fixed"
    discountValue: integer("discount_value").notNull(), // percent (0-100) or cents
    courtId: varchar("court_id").references(() => courts.id, { onDelete: "set null" }), // null = all courts
    expiresAt: timestamp("expires_at"), // null = never expires
    maxUses: integer("max_uses"), // null = unlimited
    usedCount: integer("used_count").notNull().default(0),
    isActive: varchar("is_active", { length: 5 }).notNull().default("true"),
    createdAt: timestamp("created_at").defaultNow(),
  },
  (table) => [
    uniqueIndex("UQ_coupons_code").on(table.code),
    index("IDX_coupons_court_id").on(table.courtId),
  ]
);

export type Coupon = typeof coupons.$inferSelect;
export const insertCouponSchema = createInsertSchema(coupons).omit({ id: true, usedCount: true, createdAt: true });
export type InsertCoupon = z.infer<typeof insertCouponSchema>;

// Access Code Grants — tracks which users have access to which codes
export const accessCodeGrants = pgTable(
  "access_code_grants",
  {
    id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
    codeId: varchar("code_id")
      .notNull()
      .references(() => accessCodes.id, { onDelete: "cascade" }),
    userId: varchar("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    grantedAt: timestamp("granted_at").defaultNow(),
  },
  (table) => [
    uniqueIndex("UQ_access_code_grants_code_user").on(table.codeId, table.userId),
    index("IDX_access_code_grants_user_id").on(table.userId),
  ]
);

// Relations
export const usersRelations = relations(users, ({ many }) => ({
  savedReplays: many(savedReplays),
}));

export const courtsRelations = relations(courts, ({ many }) => ({
  replays: many(replays),
  fields: many(fields),
}));

export const fieldsRelations = relations(fields, ({ one, many }) => ({
  court: one(courts, {
    fields: [fields.courtId],
    references: [courts.id],
  }),
  cameras: many(cameras),
  replays: many(replays),
}));

export const camerasRelations = relations(cameras, ({ one }) => ({
  field: one(fields, {
    fields: [cameras.fieldId],
    references: [fields.id],
  }),
}));

export const replaysRelations = relations(replays, ({ one, many }) => ({
  court: one(courts, {
    fields: [replays.courtId],
    references: [courts.id],
  }),
  field: one(fields, {
    fields: [replays.fieldId],
    references: [fields.id],
  }),
  camera: one(cameras, {
    fields: [replays.cameraId],
    references: [cameras.id],
  }),
  savedReplays: many(savedReplays),
}));

export const savedReplaysRelations = relations(savedReplays, ({ one }) => ({
  user: one(users, {
    fields: [savedReplays.userId],
    references: [users.id],
  }),
  replay: one(replays, {
    fields: [savedReplays.replayId],
    references: [replays.id],
  }),
}));

export const savedCourtsRelations = relations(savedCourts, ({ one }) => ({
  user: one(users, {
    fields: [savedCourts.userId],
    references: [users.id],
  }),
  court: one(courts, {
    fields: [savedCourts.courtId],
    references: [courts.id],
  }),
}));

export const highlightsRelations = relations(highlights, ({ one }) => ({
  user: one(users, {
    fields: [highlights.userId],
    references: [users.id],
  }),
}));

export const editedVideosRelations = relations(editedVideos, ({ one }) => ({
  user: one(users, {
    fields: [editedVideos.userId],
    references: [users.id],
  }),
  replay: one(replays, {
    fields: [editedVideos.replayId],
    references: [replays.id],
  }),
}));

// Insert schemas
export const insertUserSchema = createInsertSchema(users).omit({
  createdAt: true,
  updatedAt: true,
});

export const insertCourtSchema = createInsertSchema(courts).omit({
  id: true,
  createdAt: true,
});

export const insertFieldSchema = createInsertSchema(fields).omit({
  id: true,
  createdAt: true,
}).extend({
  type: z.enum(fieldTypes, {
    errorMap: () => ({ message: "Tipo de campo inválido" }),
  }),
});

export const insertCameraSchema = createInsertSchema(cameras).omit({
  id: true,
  createdAt: true,
}).extend({
  cameraId: z.string().min(1, "ID da câmera é obrigatório"),
  ipAddress: z.string().regex(
    /^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$/,
    "IP inválido. Use formato: 192.168.1.1"
  ),
});

export const insertReplaySchema = createInsertSchema(replays).omit({
  id: true,
  createdAt: true,
});

export const insertSavedReplaySchema = createInsertSchema(savedReplays).omit({
  id: true,
  savedAt: true,
});

export const insertSavedCourtSchema = createInsertSchema(savedCourts).omit({
  id: true,
  savedAt: true,
});

export const insertPlanSchema = createInsertSchema(plans).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  name: z.string().min(2, "Nome deve ter pelo menos 2 caracteres"),
  usageDays: z.string().min(1, "Dias de uso é obrigatório"),
  cost: z.string().min(1, "Custo é obrigatório"),
  isRecurring: z.string().optional().default("false"),
  recurringInterval: z.string().nullable().optional(),
  stripePriceId: z.string().nullable().optional(),
  isPremium: z.string().optional().default("false"),
});

export const insertUserPlanSchema = createInsertSchema(userPlans).omit({
  id: true,
  purchasedAt: true,
});

export const insertSubscriptionSchema = createInsertSchema(subscriptions).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertSettingSchema = createInsertSchema(settings).omit({
  id: true,
  updatedAt: true,
});

export const insertHighlightSchema = createInsertSchema(highlights).omit({
  id: true,
  createdAt: true,
  completedAt: true,
}).extend({
  title: z.string().min(1, "Título é obrigatório"),
  replayIds: z.array(z.string()).default([]),
  editedVideoIds: z.array(z.string()).optional().default([]),
  musicTrack: z.enum(musicTracks).optional().default("none"),
  includeEmojis: z.string().optional().default("false"),
  transitionStyle: z.enum(["fade", "slide", "zoom", "none"]).optional().default("fade"),
});

export const createHighlightSchema = z.object({
  title: z.string().min(1, "Título é obrigatório"),
  replayIds: z.array(z.string()).default([]),
  editedVideoIds: z.array(z.string()).optional().default([]),
  musicTrack: z.enum(musicTracks).optional().default("none"),
  includeEmojis: z.boolean().optional().default(false),
  transitionStyle: z.enum(["fade", "slide", "zoom", "none"]).optional().default("fade"),
});

export const insertEditedVideoSchema = createInsertSchema(editedVideos).omit({
  id: true,
  createdAt: true,
  completedAt: true,
}).extend({
  title: z.string().min(1, "Título é obrigatório"),
  replayId: z.string().min(1, "Vídeo é obrigatório"),
  trimStart: z.string().optional().default("0"),
  trimEnd: z.string().optional(),
  filter: z.enum(videoFilters).optional().default("none"),
  effects: z.array(z.object({
    type: z.string(),
    timestamp: z.number(),
    duration: z.number(),
  })).optional(),
});

export const adPositions = ["top-left", "top-right", "bottom-left", "bottom-right", "center"] as const;
export type AdPosition = (typeof adPositions)[number];

export const insertAdvertisementSchema = createInsertSchema(advertisements).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  name: z.string().min(1, "Nome é obrigatório"),
  imageUrl: z.string().min(1, "Imagem é obrigatória"),
  text: z.string().optional(),
  position: z.enum(adPositions).optional().default("bottom-right"),
  duration: z.string().optional().default("5"),
  isActive: z.string().optional().default("true"),
});

// SMTP Settings schema
export const smtpSettingsSchema = z.object({
  smtpHost: z.string().min(1, "Host SMTP é obrigatório"),
  smtpPort: z.string().min(1, "Porta SMTP é obrigatória"),
  smtpUser: z.string().min(1, "Usuário SMTP é obrigatório"),
  smtpPassword: z.string().min(1, "Senha SMTP é obrigatória"),
  smtpFrom: z.string().email("Email de envio inválido"),
  smtpSecure: z.boolean().optional().default(true),
});

export const purchasePlanSchema = z.object({
  planId: z.string().min(1, "Plano é obrigatório"),
  selectedDate: z.string().min(1, "Data é obrigatória"),
});

// Registration schema for form validation
// Note: userType is NOT included - server always sets it to "jogador"
export const registerUserSchema = z.object({
  fullName: z.string().min(3, "Nome deve ter pelo menos 3 caracteres"),
  email: z.string().email("Email inválido"),
  password: z.string().min(6, "Senha deve ter pelo menos 6 caracteres"),
  confirmPassword: z.string(),
}).refine((data) => data.password === data.confirmPassword, {
  message: "As senhas não coincidem",
  path: ["confirmPassword"],
});

// Login schema for form validation
export const loginUserSchema = z.object({
  email: z.string().email("Email inválido"),
  password: z.string().min(1, "Senha é obrigatória"),
});

// Types
export type UpsertUser = typeof users.$inferInsert;
export type User = typeof users.$inferSelect;

export type InsertCourt = z.infer<typeof insertCourtSchema>;
export type Court = typeof courts.$inferSelect;

export type InsertField = z.infer<typeof insertFieldSchema>;
export type Field = typeof fields.$inferSelect;

export type InsertCamera = z.infer<typeof insertCameraSchema>;
export type Camera = typeof cameras.$inferSelect;

export type InsertReplay = z.infer<typeof insertReplaySchema>;
export type Replay = typeof replays.$inferSelect;

export type InsertSavedReplay = z.infer<typeof insertSavedReplaySchema>;
export type SavedReplay = typeof savedReplays.$inferSelect;

export type InsertSavedCourt = z.infer<typeof insertSavedCourtSchema>;
export type SavedCourt = typeof savedCourts.$inferSelect;

export type InsertPlan = z.infer<typeof insertPlanSchema>;
export type Plan = typeof plans.$inferSelect;

export type InsertUserPlan = z.infer<typeof insertUserPlanSchema>;
export type UserPlan = typeof userPlans.$inferSelect;
export type PurchasePlan = z.infer<typeof purchasePlanSchema>;

export type InsertSubscription = z.infer<typeof insertSubscriptionSchema>;
export type Subscription = typeof subscriptions.$inferSelect;

export type InsertSetting = z.infer<typeof insertSettingSchema>;
export type Setting = typeof settings.$inferSelect;
export type SmtpSettings = z.infer<typeof smtpSettingsSchema>;

export type InsertHighlight = z.infer<typeof insertHighlightSchema>;
export type Highlight = typeof highlights.$inferSelect;
export type CreateHighlight = z.infer<typeof createHighlightSchema>;

export type InsertAdvertisement = z.infer<typeof insertAdvertisementSchema>;
export type Advertisement = typeof advertisements.$inferSelect;

export type InsertUserActivityLog = {
  userId: string;
  activityType: string;
  entityType?: string | null;
  entityId?: string | null;
  description?: string | null;
  metadata?: Record<string, unknown> | null;
  ipAddress?: string | null;
  userAgent?: string | null;
};
export type UserActivityLog = typeof userActivityLogs.$inferSelect;

export type InsertEditedVideo = z.infer<typeof insertEditedVideoSchema>;
export type EditedVideo = typeof editedVideos.$inferSelect;

export const insertAccessCodeSchema = createInsertSchema(accessCodes).omit({
  id: true,
  createdAt: true,
});
export type InsertAccessCode = z.infer<typeof insertAccessCodeSchema>;
export type AccessCode = typeof accessCodes.$inferSelect;
export type AccessCodeGrant = typeof accessCodeGrants.$inferSelect;

export type RegisterUser = z.infer<typeof registerUserSchema>;
export type LoginUser = z.infer<typeof loginUserSchema>;

// Extended types for frontend
export type FieldWithCameras = Field & {
  cameras: Camera[];
};

export type CourtWithFields = Court & {
  fields: FieldWithCameras[];
};

export type ReplayWithDetails = Replay & {
  court: Court;
  field?: Field;
  camera?: Camera;
};

export type SavedReplayWithDetails = SavedReplay & {
  replay: ReplayWithDetails;
};

export type UserPlanWithDetails = UserPlan & {
  plan: Plan;
};

export type SaleReport = UserPlan & {
  plan: Plan;
  user: SafeUser;
  courtName?: string | null;
  fieldName?: string | null;
};

export type VideoReport = {
  id: string;
  startTime: Date;
  endTime: Date;
  videoUrl: string;
  thumbnailUrl: string | null;
  createdAt: Date | null;
  court: {
    id: string;
    name: string;
  };
  field: {
    id: string;
    name: string;
  } | null;
};

export type SubscriptionWithDetails = Subscription & {
  plan: Plan;
};

// User without sensitive data
export type SafeUser = Omit<User, "passwordHash">;

// Atomic operations schemas - for creating courts with fields and cameras
export const createFieldWithCamerasSchema = z.object({
  field: insertFieldSchema.omit({ courtId: true }),
  cameras: z.array(insertCameraSchema.omit({ fieldId: true }))
    .min(1, "Cada campo deve ter pelo menos 1 câmera")
    .max(10, "Cada campo pode ter no máximo 10 câmeras"),
});

export const createCourtWithFieldsSchema = z.object({
  court: insertCourtSchema,
  fields: z.array(createFieldWithCamerasSchema)
    .min(1, "A quadra deve ter pelo menos 1 campo")
    .max(10, "A quadra pode ter no máximo 10 campos"),
});

export type CreateFieldWithCameras = z.infer<typeof createFieldWithCamerasSchema>;
export type CreateCourtWithFields = z.infer<typeof createCourtWithFieldsSchema>;
