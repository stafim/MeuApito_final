import {
  users,
  courts,
  fields,
  cameras,
  replays,
  savedReplays,
  savedCourts,
  plans,
  userPlans,
  settings,
  highlights,
  advertisements,
  passwordResets,
  editedVideos,
  accessCodes,
  accessCodeGrants,
  replayClassifications,
  type ReplayClassification,
  type User,
  type Court,
  type InsertCourt,
  type Field,
  type InsertField,
  type FieldWithCameras,
  type CourtWithFields,
  type Camera,
  type InsertCamera,
  type Replay,
  type InsertReplay,
  type SavedReplay,
  type InsertSavedReplay,
  type SavedCourt,
  type InsertSavedCourt,
  type ReplayWithDetails,
  type SavedReplayWithDetails,
  type Plan,
  type InsertPlan,
  type UserPlan,
  type InsertUserPlan,
  type UserPlanWithDetails,
  type SaleReport,
  type VideoReport,
  type SafeUser,
  type Setting,
  type Subscription,
  type InsertSubscription,
  type SubscriptionWithDetails,
  type Highlight,
  type InsertHighlight,
  type Advertisement,
  type InsertAdvertisement,
  type EditedVideo,
  type InsertEditedVideo,
  type InsertUserActivityLog,
  type UserActivityLog,
  type AccessCode,
  type AccessCodeGrant,
  type InsertAccessCode,
  subscriptions,
  userActivityLogs,
  coupons,
  type Coupon,
  type InsertCoupon,
} from "@shared/schema";
import { db, hasDatabaseUrl } from "./db";
import { eq, and, gte, lte, desc, asc, sql } from "drizzle-orm";
import { nanoid } from "nanoid";
import bcrypt from "bcryptjs";

function generateSlotCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 8; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}

// Type for creating a user via registration (only allowed fields)
export interface CreateUserData {
  email: string;
  firstName: string;
  lastName: string | null;
  passwordHash: string;
}

export interface IStorage {
  getUser(id: string): Promise<User | undefined>;
  getUserByEmail(email: string): Promise<User | undefined>;
  createUserWithPassword(data: CreateUserData): Promise<User>;
  getAllUsers(): Promise<User[]>;
  updateUser(id: string, data: Partial<Pick<User, 'firstName' | 'lastName' | 'userType'>>): Promise<User | undefined>;
  deleteUser(id: string): Promise<void>;

  getCourts(): Promise<Court[]>;
  getCourt(id: string): Promise<Court | undefined>;
  getCourtWithFields(id: string): Promise<CourtWithFields | undefined>;
  createCourt(court: InsertCourt): Promise<Court>;
  updateCourt(id: string, data: Partial<InsertCourt>): Promise<Court | undefined>;
  deleteCourt(id: string): Promise<void>;

  getFieldsByCourtId(courtId: string): Promise<Field[]>;
  getFieldsWithCamerasByCourtId(courtId: string): Promise<FieldWithCameras[]>;
  getFieldWithCameras(id: string): Promise<FieldWithCameras | undefined>;
  getField(id: string): Promise<Field | undefined>;
  createField(field: InsertField): Promise<Field>;
  updateField(id: string, data: Partial<InsertField>): Promise<Field | undefined>;
  deleteField(id: string): Promise<void>;

  getCamerasByFieldId(fieldId: string): Promise<Camera[]>;
  getCamera(id: string): Promise<Camera | undefined>;
  getCameraByCameraId(cameraId: string): Promise<Camera | undefined>;
  createCamera(camera: InsertCamera): Promise<Camera>;
  updateCamera(id: string, data: Partial<InsertCamera>): Promise<Camera | undefined>;
  deleteCamera(id: string): Promise<void>;

  getReplays(courtId: string, startDate?: Date, endDate?: Date): Promise<ReplayWithDetails[]>;
  getReplay(id: string): Promise<ReplayWithDetails | undefined>;
  createReplay(replay: InsertReplay): Promise<Replay>;
  updateReplayAI(id: string, data: { aiProcessed: string; aiIsGoal: string; aiPlayType: string; aiSummary: string }): Promise<void>;

  getSavedReplays(userId: string): Promise<SavedReplay[]>;
  getSavedReplaysWithDetails(userId: string): Promise<SavedReplayWithDetails[]>;
  saveReplay(data: InsertSavedReplay): Promise<SavedReplay>;
  unsaveReplay(userId: string, replayId: string): Promise<void>;
  isReplaySaved(userId: string, replayId: string): Promise<boolean>;
  countSavedReplays(userId: string): Promise<number>;

  getSavedCourts(userId: string): Promise<SavedCourt[]>;
  getSavedCourtsWithDetails(userId: string): Promise<Court[]>;
  saveCourt(data: InsertSavedCourt): Promise<SavedCourt>;
  unsaveCourt(userId: string, courtId: string): Promise<void>;
  isCourtSaved(userId: string, courtId: string): Promise<boolean>;

  getPlans(): Promise<Plan[]>;
  getPlan(id: string): Promise<Plan | undefined>;
  createPlan(plan: InsertPlan): Promise<Plan>;
  updatePlan(id: string, data: Partial<InsertPlan>): Promise<Plan | undefined>;
  deletePlan(id: string): Promise<void>;

  getUserPlans(userId: string): Promise<UserPlanWithDetails[]>;
  getUserPlanForDate(userId: string, date: Date): Promise<UserPlanWithDetails | undefined>;
  createUserPlan(userPlan: InsertUserPlan): Promise<UserPlan>;
  hasAccessToDate(userId: string, date: Date): Promise<boolean>;
  getAllSales(): Promise<SaleReport[]>;
  getAllVideos(): Promise<VideoReport[]>;
  deleteReplay(id: string): Promise<void>;

  getSetting(key: string): Promise<string | null>;
  setSetting(key: string, value: string): Promise<void>;
  getSettings(keys: string[]): Promise<Record<string, string | null>>;
  setSettings(settings: Record<string, string>): Promise<void>;

  // Subscriptions
  createSubscription(subscription: InsertSubscription): Promise<Subscription>;
  getSubscriptionByStripeId(stripeSubscriptionId: string): Promise<Subscription | undefined>;
  getUserActiveSubscription(userId: string): Promise<SubscriptionWithDetails | undefined>;
  updateSubscription(stripeSubscriptionId: string, data: Partial<InsertSubscription>): Promise<Subscription | undefined>;
  cancelSubscription(stripeSubscriptionId: string): Promise<void>;
  hasActiveSubscription(userId: string): Promise<boolean>;
  hasActivePremiumSubscription(userId: string): Promise<boolean>;

  // Highlights
  createHighlight(data: Omit<InsertHighlight, 'status'>): Promise<Highlight>;
  getHighlight(id: string): Promise<Highlight | undefined>;
  getUserHighlights(userId: string): Promise<Highlight[]>;
  updateHighlight(id: string, data: Partial<Highlight>): Promise<Highlight | undefined>;
  deleteHighlight(id: string): Promise<void>;
  getHighlightsByStatus(status: string): Promise<Highlight[]>;
  getAllHighlightsAdmin(): Promise<(Highlight & { user: { firstName: string | null; lastName: string | null; email: string } | null })[]>;
  countUserHighlights(userId: string): Promise<number>;

  // Advertisements
  getAdvertisements(): Promise<Advertisement[]>;
  getActiveAdvertisements(): Promise<Advertisement[]>;
  getAdvertisement(id: string): Promise<Advertisement | undefined>;
  createAdvertisement(ad: InsertAdvertisement): Promise<Advertisement>;
  updateAdvertisement(id: string, data: Partial<InsertAdvertisement>): Promise<Advertisement | undefined>;
  deleteAdvertisement(id: string): Promise<void>;

  // Edited Videos
  createEditedVideo(data: Omit<InsertEditedVideo, 'status'>): Promise<EditedVideo>;
  getEditedVideo(id: string): Promise<EditedVideo | undefined>;
  getUserEditedVideos(userId: string): Promise<EditedVideo[]>;
  updateEditedVideo(id: string, data: Partial<EditedVideo>): Promise<EditedVideo | undefined>;
  deleteEditedVideo(id: string): Promise<void>;
  getEditedVideosByStatus(status: string): Promise<EditedVideo[]>;
  countUserEditedVideos(userId: string): Promise<number>;

  // User Activity Logs
  createActivityLog(data: InsertUserActivityLog): Promise<UserActivityLog>;
  getUserActivityLogs(userId: string, limit?: number, offset?: number): Promise<UserActivityLog[]>;
  getUserPurchaseHistory(userId: string): Promise<UserPlanWithDetails[]>;
  getAllActivityLogs(limit?: number, offset?: number, activityType?: string): Promise<(UserActivityLog & { user?: { firstName: string | null; lastName: string | null; email: string } })[]>;

  // Slot Access Codes
  createAccessCode(data: Omit<InsertAccessCode, 'code'> & { code?: string }): Promise<AccessCode>;
  getAccessCodeByCode(code: string): Promise<AccessCode | undefined>;
  getAccessCodeByPaymentId(paymentId: string): Promise<AccessCode | undefined>;
  checkUserSlotAccess(userId: string, courtId: string, fieldId: string | null, date: string, hour: number): Promise<AccessCode | undefined>;
  grantUserSlotAccess(codeId: string, userId: string): Promise<void>;
  getUserAccessCodes(userId: string): Promise<(AccessCode & { court: { name: string } })[]>;

  // Replay Classifications
  classifyReplay(userId: string, replayId: string, classification: string): Promise<ReplayClassification>;
  removeClassification(userId: string, replayId: string): Promise<void>;
  getUserClassification(userId: string, replayId: string): Promise<ReplayClassification | undefined>;
  getReplayClassificationCounts(replayId: string): Promise<Record<string, number>>;
  getReplayClassificationCountsBatch(replayIds: string[]): Promise<Record<string, Record<string, number>>>;
  getUserClassificationsBatch(userId: string, replayIds: string[]): Promise<Record<string, string>>;

  // Coupons
  getCoupons(): Promise<Coupon[]>;
  getCoupon(id: string): Promise<Coupon | undefined>;
  getCouponByCode(code: string): Promise<Coupon | undefined>;
  createCoupon(data: InsertCoupon): Promise<Coupon>;
  updateCoupon(id: string, data: Partial<InsertCoupon>): Promise<Coupon | undefined>;
  deleteCoupon(id: string): Promise<void>;
  incrementCouponUsage(id: string): Promise<void>;
}

class InMemoryStorage implements IStorage {
  private users: Map<string, User> = new Map();
  private courts: Map<string, Court> = new Map();
  private fields: Map<string, Field> = new Map();
  private cameras: Map<string, Camera> = new Map();
  private replays: Map<string, Replay> = new Map();
  private savedReplays: Map<string, SavedReplay> = new Map();
  private savedCourtsMap: Map<string, SavedCourt> = new Map();
  private plans: Map<string, Plan> = new Map();
  private userPlansMap: Map<string, UserPlan> = new Map();
  private highlightsMap: Map<string, Highlight> = new Map();
  private advertisementsMap: Map<string, Advertisement> = new Map();
  private accessCodesMap: Map<string, AccessCode> = new Map();
  private accessCodeGrantsMap: Map<string, AccessCodeGrant> = new Map();

  constructor() {
    this.seedDemoData();
  }

  private async createAdminUser() {
    const adminEmail = process.env.ADMIN_EMAIL || "admin@replayarena.com";
    const adminPassword = process.env.ADMIN_PASSWORD || "admin123";
    const passwordHash = await bcrypt.hash(adminPassword, 12);
    
    const adminUser: User = {
      id: "admin-1",
      email: adminEmail,
      firstName: "Admin",
      lastName: "User",
      profileImageUrl: null,
      userType: "admin",
      passwordHash,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.users.set(adminUser.id, adminUser);
    console.log(`Admin user created: ${adminEmail}`);
  }

  private seedDemoData() {
    this.createAdminUser();

    const court1: Court = {
      id: "court-1",
      name: "Arena Sports Center",
      location: "São Paulo, SP",
      cameraId: null,
      thumbnailUrl: "https://images.unsplash.com/photo-1574629810360-7efbbe195018?w=400",
      createdAt: new Date(),
    };
    this.courts.set(court1.id, court1);

    const court2: Court = {
      id: "court-2",
      name: "Beach Tennis Paradise",
      location: "Rio de Janeiro, RJ",
      cameraId: null,
      thumbnailUrl: "https://images.unsplash.com/photo-1554068865-24cecd4e34b8?w=400",
      createdAt: new Date(),
    };
    this.courts.set(court2.id, court2);

    const field1: Field = {
      id: "field-1",
      courtId: "court-1",
      name: "Quadra de Futebol 1",
      type: "futebol",
      createdAt: new Date(),
    };
    this.fields.set(field1.id, field1);

    const field2: Field = {
      id: "field-2",
      courtId: "court-1",
      name: "Quadra de Vôlei",
      type: "volei",
      createdAt: new Date(),
    };
    this.fields.set(field2.id, field2);

    const field3: Field = {
      id: "field-3",
      courtId: "court-2",
      name: "Beach Tennis 1",
      type: "beach_tennis",
      createdAt: new Date(),
    };
    this.fields.set(field3.id, field3);

    const camera1: Camera = {
      id: "camera-1",
      fieldId: "field-1",
      cameraId: "CAM001",
      name: "Câmera Principal",
      ipAddress: "192.168.1.100",
      isActive: "true",
      positionX: null,
      positionY: null,
      createdAt: new Date(),
    };
    this.cameras.set(camera1.id, camera1);

    const replay1: Replay = {
      id: "replay-1",
      courtId: "court-1",
      fieldId: "field-1",
      cameraId: "camera-1",
      startTime: new Date(Date.now() - 86400000),
      endTime: new Date(Date.now() - 82800000),
      videoUrl: "https://sample-videos.com/video321/mp4/720/big_buck_bunny_720p_1mb.mp4",
      thumbnailUrl: "https://images.unsplash.com/photo-1574629810360-7efbbe195018?w=400",
      createdAt: new Date(),
    };
    this.replays.set(replay1.id, replay1);
  }

  async getUser(id: string): Promise<User | undefined> {
    return this.users.get(id);
  }

  async getUserByEmail(email: string): Promise<User | undefined> {
    return Array.from(this.users.values()).find(u => u.email === email);
  }

  async createUserWithPassword(data: CreateUserData): Promise<User> {
    const user: User = {
      id: nanoid(),
      email: data.email,
      firstName: data.firstName,
      lastName: data.lastName,
      profileImageUrl: null,
      userType: "jogador",
      passwordHash: data.passwordHash,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.users.set(user.id, user);
    return user;
  }

  async getAllUsers(): Promise<User[]> {
    return Array.from(this.users.values());
  }

  async updateUser(id: string, data: Partial<Pick<User, 'firstName' | 'lastName' | 'userType'>>): Promise<User | undefined> {
    const user = this.users.get(id);
    if (!user) return undefined;
    const updated = { ...user, ...data, updatedAt: new Date() };
    this.users.set(id, updated);
    return updated;
  }

  async deleteUser(id: string): Promise<void> {
    this.users.delete(id);
  }

  async getCourts(): Promise<Court[]> {
    return Array.from(this.courts.values());
  }

  async getCourt(id: string): Promise<Court | undefined> {
    return this.courts.get(id);
  }

  async getCourtWithFields(id: string): Promise<CourtWithFields | undefined> {
    const court = this.courts.get(id);
    if (!court) return undefined;
    const courtFields = await this.getFieldsWithCamerasByCourtId(id);
    return { ...court, fields: courtFields };
  }

  async createCourt(court: InsertCourt): Promise<Court> {
    const newCourt: Court = {
      id: nanoid(),
      name: court.name,
      location: court.location ?? null,
      cameraId: court.cameraId ?? null,
      thumbnailUrl: court.thumbnailUrl ?? null,
      createdAt: new Date(),
    };
    this.courts.set(newCourt.id, newCourt);
    return newCourt;
  }

  async updateCourt(id: string, data: Partial<InsertCourt>): Promise<Court | undefined> {
    const court = this.courts.get(id);
    if (!court) return undefined;
    const updated = { ...court, ...data };
    this.courts.set(id, updated);
    return updated;
  }

  async deleteCourt(id: string): Promise<void> {
    this.courts.delete(id);
    const fieldsArray = Array.from(this.fields.entries());
    for (const [fid, field] of fieldsArray) {
      if (field.courtId === id) this.fields.delete(fid);
    }
  }

  async getFieldsByCourtId(courtId: string): Promise<Field[]> {
    return Array.from(this.fields.values()).filter(f => f.courtId === courtId);
  }

  async getFieldsWithCamerasByCourtId(courtId: string): Promise<FieldWithCameras[]> {
    const courtFields = await this.getFieldsByCourtId(courtId);
    return Promise.all(courtFields.map(async field => ({
      ...field,
      cameras: await this.getCamerasByFieldId(field.id),
    })));
  }

  async getFieldWithCameras(id: string): Promise<FieldWithCameras | undefined> {
    const field = this.fields.get(id);
    if (!field) return undefined;
    return { ...field, cameras: await this.getCamerasByFieldId(id) };
  }

  async getField(id: string): Promise<Field | undefined> {
    return this.fields.get(id);
  }

  async createField(field: InsertField): Promise<Field> {
    const newField: Field = {
      id: nanoid(),
      ...field,
      createdAt: new Date(),
    };
    this.fields.set(newField.id, newField);
    return newField;
  }

  async updateField(id: string, data: Partial<InsertField>): Promise<Field | undefined> {
    const field = this.fields.get(id);
    if (!field) return undefined;
    const updated = { ...field, ...data };
    this.fields.set(id, updated);
    return updated;
  }

  async deleteField(id: string): Promise<void> {
    this.fields.delete(id);
    const camerasArray = Array.from(this.cameras.entries());
    for (const [cid, camera] of camerasArray) {
      if (camera.fieldId === id) this.cameras.delete(cid);
    }
  }

  async getCamerasByFieldId(fieldId: string): Promise<Camera[]> {
    return Array.from(this.cameras.values()).filter(c => c.fieldId === fieldId);
  }

  async getCamera(id: string): Promise<Camera | undefined> {
    return this.cameras.get(id);
  }

  async createCamera(camera: InsertCamera): Promise<Camera> {
    const newCamera: Camera = {
      id: nanoid(),
      fieldId: camera.fieldId,
      cameraId: camera.cameraId,
      name: camera.name,
      ipAddress: camera.ipAddress,
      isActive: camera.isActive ?? "true",
      positionX: camera.positionX ?? null,
      positionY: camera.positionY ?? null,
      createdAt: new Date(),
    };
    this.cameras.set(newCamera.id, newCamera);
    return newCamera;
  }

  async getCameraByCameraId(cameraId: string): Promise<Camera | undefined> {
    return Array.from(this.cameras.values()).find(c => c.cameraId === cameraId);
  }

  async updateCamera(id: string, data: Partial<InsertCamera>): Promise<Camera | undefined> {
    const camera = this.cameras.get(id);
    if (!camera) return undefined;
    const updated = { ...camera, ...data };
    this.cameras.set(id, updated);
    return updated;
  }

  async deleteCamera(id: string): Promise<void> {
    this.cameras.delete(id);
  }

  async getReplays(courtId: string, startDate?: Date, endDate?: Date): Promise<ReplayWithDetails[]> {
    let result = Array.from(this.replays.values()).filter(r => r.courtId === courtId);
    if (startDate) result = result.filter(r => r.startTime >= startDate);
    if (endDate) result = result.filter(r => r.startTime <= endDate);
    const sorted = result.sort((a, b) => b.startTime.getTime() - a.startTime.getTime());
    return sorted.map(replay => {
      const court = this.courts.get(replay.courtId)!;
      const field = replay.fieldId ? this.fields.get(replay.fieldId) : undefined;
      const camera = replay.cameraId ? this.cameras.get(replay.cameraId) : undefined;
      return { ...replay, court, field, camera };
    });
  }

  async getReplay(id: string): Promise<ReplayWithDetails | undefined> {
    const replay = this.replays.get(id);
    if (!replay) return undefined;
    const court = this.courts.get(replay.courtId);
    if (!court) return undefined;
    const field = replay.fieldId ? this.fields.get(replay.fieldId) : undefined;
    const camera = replay.cameraId ? this.cameras.get(replay.cameraId) : undefined;
    return { ...replay, court, field, camera };
  }

  async createReplay(replay: InsertReplay): Promise<Replay> {
    const newReplay: Replay = {
      id: nanoid(),
      courtId: replay.courtId,
      fieldId: replay.fieldId ?? null,
      cameraId: replay.cameraId ?? null,
      startTime: replay.startTime,
      endTime: replay.endTime,
      videoUrl: replay.videoUrl,
      thumbnailUrl: replay.thumbnailUrl ?? null,
      createdAt: new Date(),
      aiProcessed: "false",
      aiIsGoal: null,
      aiPlayType: null,
      aiSummary: null,
    };
    this.replays.set(newReplay.id, newReplay);
    return newReplay;
  }

  async updateReplayAI(id: string, data: { aiProcessed: string; aiIsGoal: string; aiPlayType: string; aiSummary: string }): Promise<void> {
    const replay = this.replays.get(id);
    if (replay) {
      Object.assign(replay, data);
      this.replays.set(id, replay);
    }
  }

  async getSavedReplays(userId: string): Promise<SavedReplay[]> {
    return Array.from(this.savedReplays.values()).filter(sr => sr.userId === userId);
  }

  async getSavedReplaysWithDetails(userId: string): Promise<SavedReplayWithDetails[]> {
    const saved = await this.getSavedReplays(userId);
    const results: SavedReplayWithDetails[] = [];
    for (const sr of saved) {
      const replayDetails = await this.getReplay(sr.replayId);
      if (replayDetails) {
        results.push({ ...sr, replay: replayDetails });
      }
    }
    return results;
  }

  async saveReplay(data: InsertSavedReplay): Promise<SavedReplay> {
    const saved: SavedReplay = {
      id: nanoid(),
      ...data,
      savedAt: new Date(),
    };
    this.savedReplays.set(saved.id, saved);
    return saved;
  }

  async unsaveReplay(userId: string, replayId: string): Promise<void> {
    const savedReplaysArray = Array.from(this.savedReplays.entries());
    for (const [id, sr] of savedReplaysArray) {
      if (sr.userId === userId && sr.replayId === replayId) {
        this.savedReplays.delete(id);
        break;
      }
    }
  }

  async isReplaySaved(userId: string, replayId: string): Promise<boolean> {
    return Array.from(this.savedReplays.values()).some(
      sr => sr.userId === userId && sr.replayId === replayId
    );
  }

  async countSavedReplays(userId: string): Promise<number> {
    return Array.from(this.savedReplays.values()).filter(sr => sr.userId === userId).length;
  }

  async getSavedCourts(userId: string): Promise<SavedCourt[]> {
    return Array.from(this.savedCourtsMap.values()).filter(sc => sc.userId === userId);
  }

  async getSavedCourtsWithDetails(userId: string): Promise<Court[]> {
    const savedCourts = await this.getSavedCourts(userId);
    const courtsList: Court[] = [];
    for (const sc of savedCourts) {
      const court = this.courts.get(sc.courtId);
      if (court) {
        courtsList.push(court);
      }
    }
    return courtsList;
  }

  async saveCourt(data: InsertSavedCourt): Promise<SavedCourt> {
    const saved: SavedCourt = {
      id: nanoid(),
      ...data,
      savedAt: new Date(),
    };
    this.savedCourtsMap.set(saved.id, saved);
    return saved;
  }

  async unsaveCourt(userId: string, courtId: string): Promise<void> {
    const savedCourtsArray = Array.from(this.savedCourtsMap.entries());
    for (const [id, sc] of savedCourtsArray) {
      if (sc.userId === userId && sc.courtId === courtId) {
        this.savedCourtsMap.delete(id);
        break;
      }
    }
  }

  async isCourtSaved(userId: string, courtId: string): Promise<boolean> {
    return Array.from(this.savedCourtsMap.values()).some(
      sc => sc.userId === userId && sc.courtId === courtId
    );
  }

  async getPlans(): Promise<Plan[]> {
    return Array.from(this.plans.values()).sort((a, b) => 
      (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0)
    );
  }

  async getPlan(id: string): Promise<Plan | undefined> {
    return this.plans.get(id);
  }

  async createPlan(plan: InsertPlan): Promise<Plan> {
    const newPlan: Plan = {
      id: nanoid(),
      name: plan.name,
      usageDays: plan.usageDays,
      cost: plan.cost,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.plans.set(newPlan.id, newPlan);
    return newPlan;
  }

  async updatePlan(id: string, data: Partial<InsertPlan>): Promise<Plan | undefined> {
    const plan = this.plans.get(id);
    if (!plan) return undefined;
    const updated = { ...plan, ...data, updatedAt: new Date() };
    this.plans.set(id, updated);
    return updated;
  }

  async deletePlan(id: string): Promise<void> {
    this.plans.delete(id);
  }

  async getUserPlans(userId: string): Promise<UserPlanWithDetails[]> {
    const userPlansList = Array.from(this.userPlansMap.values()).filter(up => up.userId === userId);
    return userPlansList.map(up => {
      const plan = this.plans.get(up.planId);
      return { ...up, plan: plan! };
    }).filter(up => up.plan);
  }

  async getUserPlanForDate(userId: string, date: Date): Promise<UserPlanWithDetails | undefined> {
    const startOfDay = new Date(date);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(date);
    endOfDay.setHours(23, 59, 59, 999);

    const userPlan = Array.from(this.userPlansMap.values()).find(up => {
      if (up.userId !== userId) return false;
      const selectedDate = new Date(up.selectedDate);
      selectedDate.setHours(0, 0, 0, 0);
      return selectedDate.getTime() === startOfDay.getTime();
    });

    if (!userPlan) return undefined;
    const plan = this.plans.get(userPlan.planId);
    if (!plan) return undefined;
    return { ...userPlan, plan };
  }

  async createUserPlan(userPlan: InsertUserPlan): Promise<UserPlan> {
    const newUserPlan: UserPlan = {
      id: nanoid(),
      userId: userPlan.userId,
      planId: userPlan.planId,
      selectedDate: userPlan.selectedDate,
      expiresAt: userPlan.expiresAt,
      purchasedAt: new Date(),
      stripeSessionId: userPlan.stripeSessionId || null,
      paymentMethod: userPlan.paymentMethod || "card",
      amountPaid: userPlan.amountPaid || null,
      courtId: userPlan.courtId || null,
      fieldId: userPlan.fieldId || null,
    };
    this.userPlansMap.set(newUserPlan.id, newUserPlan);
    return newUserPlan;
  }

  async hasAccessToDate(userId: string, date: Date): Promise<boolean> {
    const hasActiveSubscription = await this.hasActiveSubscription(userId);
    if (hasActiveSubscription) {
      return true;
    }
    
    const startOfDay = new Date(date);
    startOfDay.setHours(0, 0, 0, 0);
    
    return Array.from(this.userPlansMap.values()).some(up => {
      if (up.userId !== userId) return false;
      const selectedDate = new Date(up.selectedDate);
      selectedDate.setHours(0, 0, 0, 0);
      const expiresAt = new Date(up.expiresAt);
      expiresAt.setHours(23, 59, 59, 999);
      return startOfDay >= selectedDate && startOfDay <= expiresAt;
    });
  }

  async getAllSales(): Promise<SaleReport[]> {
    const allUserPlans = Array.from(this.userPlansMap.values());
    return allUserPlans
      .map(up => {
        const plan = this.plans.get(up.planId);
        const user = this.users.get(up.userId);
        if (!plan || !user) return null;
        const { passwordHash, ...safeUser } = user;
        const court = up.courtId ? this.courts.get(up.courtId) : null;
        const field = up.fieldId ? this.fields.get(up.fieldId) : null;
        return { 
          ...up, 
          plan, 
          user: safeUser,
          courtName: court?.name || null,
          fieldName: field?.name || null,
        };
      })
      .filter((sale): sale is SaleReport => sale !== null)
      .sort((a, b) => new Date(b.purchasedAt!).getTime() - new Date(a.purchasedAt!).getTime());
  }

  async getAllVideos(): Promise<VideoReport[]> {
    const allReplays = Array.from(this.replays.values());
    return allReplays
      .map(replay => {
        const court = this.courts.get(replay.courtId);
        if (!court) return null;
        const field = replay.fieldId ? this.fields.get(replay.fieldId) : null;
        return {
          id: replay.id,
          startTime: replay.startTime,
          endTime: replay.endTime,
          videoUrl: replay.videoUrl,
          thumbnailUrl: replay.thumbnailUrl,
          createdAt: replay.createdAt,
          court: { id: court.id, name: court.name },
          field: field ? { id: field.id, name: field.name } : null,
        };
      })
      .filter((video): video is VideoReport => video !== null)
      .sort((a, b) => new Date(b.createdAt!).getTime() - new Date(a.createdAt!).getTime());
  }

  async deleteReplay(id: string): Promise<void> {
    for (const [key, sr] of this.savedReplays) {
      if (sr.replayId === id) {
        this.savedReplays.delete(key);
      }
    }
    this.replays.delete(id);
  }

  private settingsMap: Map<string, string> = new Map();

  async getSetting(key: string): Promise<string | null> {
    return this.settingsMap.get(key) || null;
  }

  async setSetting(key: string, value: string): Promise<void> {
    this.settingsMap.set(key, value);
  }

  async getSettings(keys: string[]): Promise<Record<string, string | null>> {
    const result: Record<string, string | null> = {};
    for (const key of keys) {
      result[key] = this.settingsMap.get(key) || null;
    }
    return result;
  }

  async setSettings(settingsToSet: Record<string, string>): Promise<void> {
    for (const [key, value] of Object.entries(settingsToSet)) {
      this.settingsMap.set(key, value);
    }
  }

  private subscriptionsMap: Map<string, Subscription> = new Map();

  async createSubscription(subscription: InsertSubscription): Promise<Subscription> {
    const id = nanoid();
    const newSubscription: Subscription = {
      ...subscription,
      id,
      status: subscription.status || "active",
      cancelAtPeriodEnd: subscription.cancelAtPeriodEnd || "false",
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.subscriptionsMap.set(subscription.stripeSubscriptionId, newSubscription);
    return newSubscription;
  }

  async getSubscriptionByStripeId(stripeSubscriptionId: string): Promise<Subscription | undefined> {
    return this.subscriptionsMap.get(stripeSubscriptionId);
  }

  async getUserActiveSubscription(userId: string): Promise<SubscriptionWithDetails | undefined> {
    const allSubscriptions = Array.from(this.subscriptionsMap.values());
    const activeSubscription = allSubscriptions.find(
      sub => sub.userId === userId && sub.status === "active"
    );
    if (!activeSubscription) return undefined;
    const plan = this.plans.get(activeSubscription.planId);
    if (!plan) return undefined;
    return { ...activeSubscription, plan };
  }

  async updateSubscription(stripeSubscriptionId: string, data: Partial<InsertSubscription>): Promise<Subscription | undefined> {
    const existing = this.subscriptionsMap.get(stripeSubscriptionId);
    if (!existing) return undefined;
    const updated: Subscription = { ...existing, ...data, updatedAt: new Date() };
    this.subscriptionsMap.set(stripeSubscriptionId, updated);
    return updated;
  }

  async cancelSubscription(stripeSubscriptionId: string): Promise<void> {
    const existing = this.subscriptionsMap.get(stripeSubscriptionId);
    if (existing) {
      existing.status = "canceled";
      existing.updatedAt = new Date();
      this.subscriptionsMap.set(stripeSubscriptionId, existing);
    }
  }

  async hasActiveSubscription(userId: string): Promise<boolean> {
    const subscription = await this.getUserActiveSubscription(userId);
    return !!subscription && new Date(subscription.currentPeriodEnd) > new Date();
  }

  async hasActivePremiumSubscription(userId: string): Promise<boolean> {
    const subscription = await this.getUserActiveSubscription(userId);
    if (!subscription) return false;
    if (new Date(subscription.currentPeriodEnd) <= new Date()) return false;
    return subscription.plan.isPremium === "true";
  }

  // Highlights methods
  async createHighlight(data: Omit<InsertHighlight, 'status'>): Promise<Highlight> {
    const id = nanoid();
    const highlight: Highlight = {
      ...data,
      id,
      status: "pending",
      videoUrl: null,
      thumbnailUrl: null,
      duration: null,
      errorMessage: null,
      createdAt: new Date(),
      completedAt: null,
    };
    this.highlightsMap.set(id, highlight);
    return highlight;
  }

  async getHighlight(id: string): Promise<Highlight | undefined> {
    return this.highlightsMap.get(id);
  }

  async getUserHighlights(userId: string): Promise<Highlight[]> {
    return Array.from(this.highlightsMap.values())
      .filter(h => h.userId === userId)
      .sort((a, b) => new Date(b.createdAt!).getTime() - new Date(a.createdAt!).getTime());
  }

  async countUserHighlights(userId: string): Promise<number> {
    return Array.from(this.highlightsMap.values()).filter(h => h.userId === userId).length;
  }

  async updateHighlight(id: string, data: Partial<Highlight>): Promise<Highlight | undefined> {
    const existing = this.highlightsMap.get(id);
    if (!existing) return undefined;
    const updated: Highlight = { ...existing, ...data };
    this.highlightsMap.set(id, updated);
    return updated;
  }

  async deleteHighlight(id: string): Promise<void> {
    this.highlightsMap.delete(id);
  }

  async getHighlightsByStatus(status: string): Promise<Highlight[]> {
    return Array.from(this.highlightsMap.values())
      .filter(h => h.status === status);
  }

  async getAllHighlightsAdmin(): Promise<(Highlight & { user: { firstName: string | null; lastName: string | null; email: string } | null })[]> {
    const allHighlights = Array.from(this.highlightsMap.values())
      .sort((a, b) => new Date(b.createdAt!).getTime() - new Date(a.createdAt!).getTime());
    
    return allHighlights.map(highlight => {
      const user = this.users.get(highlight.userId);
      return {
        ...highlight,
        user: user ? { firstName: user.firstName, lastName: user.lastName, email: user.email } : null
      };
    });
  }

  // Advertisements methods
  async getAdvertisements(): Promise<Advertisement[]> {
    return Array.from(this.advertisementsMap.values())
      .sort((a, b) => parseInt(a.displayOrder || "1") - parseInt(b.displayOrder || "1"));
  }

  async getActiveAdvertisements(): Promise<Advertisement[]> {
    return Array.from(this.advertisementsMap.values())
      .filter(ad => ad.isActive === "true")
      .sort((a, b) => parseInt(a.displayOrder || "1") - parseInt(b.displayOrder || "1"));
  }

  async getAdvertisement(id: string): Promise<Advertisement | undefined> {
    return this.advertisementsMap.get(id);
  }

  async createAdvertisement(ad: InsertAdvertisement): Promise<Advertisement> {
    const id = nanoid();
    const advertisement: Advertisement = {
      ...ad,
      id,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.advertisementsMap.set(id, advertisement);
    return advertisement;
  }

  async updateAdvertisement(id: string, data: Partial<InsertAdvertisement>): Promise<Advertisement | undefined> {
    const existing = this.advertisementsMap.get(id);
    if (!existing) return undefined;
    const updated: Advertisement = { ...existing, ...data, updatedAt: new Date() };
    this.advertisementsMap.set(id, updated);
    return updated;
  }

  async deleteAdvertisement(id: string): Promise<void> {
    this.advertisementsMap.delete(id);
  }

  // Edited Videos methods (InMemory)
  private editedVideosMap: Map<string, EditedVideo> = new Map();

  async createEditedVideo(data: Omit<InsertEditedVideo, 'status'>): Promise<EditedVideo> {
    const id = nanoid();
    const editedVideo: EditedVideo = {
      ...data,
      id,
      status: "pending",
      videoUrl: null,
      thumbnailUrl: null,
      duration: null,
      errorMessage: null,
      createdAt: new Date(),
      completedAt: null,
    };
    this.editedVideosMap.set(id, editedVideo);
    return editedVideo;
  }

  async getEditedVideo(id: string): Promise<EditedVideo | undefined> {
    return this.editedVideosMap.get(id);
  }

  async getUserEditedVideos(userId: string): Promise<EditedVideo[]> {
    return Array.from(this.editedVideosMap.values())
      .filter(v => v.userId === userId)
      .sort((a, b) => new Date(b.createdAt!).getTime() - new Date(a.createdAt!).getTime());
  }

  async countUserEditedVideos(userId: string): Promise<number> {
    return Array.from(this.editedVideosMap.values()).filter(v => v.userId === userId).length;
  }

  async updateEditedVideo(id: string, data: Partial<EditedVideo>): Promise<EditedVideo | undefined> {
    const existing = this.editedVideosMap.get(id);
    if (!existing) return undefined;
    const updated: EditedVideo = { ...existing, ...data };
    this.editedVideosMap.set(id, updated);
    return updated;
  }

  async deleteEditedVideo(id: string): Promise<void> {
    this.editedVideosMap.delete(id);
  }

  async getEditedVideosByStatus(status: string): Promise<EditedVideo[]> {
    return Array.from(this.editedVideosMap.values())
      .filter(v => v.status === status);
  }

  // User Activity Logs (InMemory)
  private activityLogsMap: Map<string, UserActivityLog> = new Map();

  async createActivityLog(data: InsertUserActivityLog): Promise<UserActivityLog> {
    const id = nanoid();
    const log: UserActivityLog = {
      ...data,
      id,
      occurredAt: new Date(),
    };
    this.activityLogsMap.set(id, log);
    return log;
  }

  async getUserActivityLogs(userId: string, limit = 50, offset = 0): Promise<UserActivityLog[]> {
    return Array.from(this.activityLogsMap.values())
      .filter(l => l.userId === userId)
      .sort((a, b) => new Date(b.occurredAt!).getTime() - new Date(a.occurredAt!).getTime())
      .slice(offset, offset + limit);
  }

  async getUserPurchaseHistory(userId: string): Promise<UserPlanWithDetails[]> {
    return Array.from(this.userPlansMap.values())
      .filter(up => up.userId === userId)
      .sort((a, b) => new Date(b.purchasedAt!).getTime() - new Date(a.purchasedAt!).getTime())
      .map(up => {
        const plan = this.plans.get(up.planId);
        return { ...up, plan: plan! };
      });
  }

  async getAllActivityLogs(limit = 100, offset = 0, activityType?: string): Promise<(UserActivityLog & { user?: { firstName: string | null; lastName: string | null; email: string } })[]> {
    let logs = Array.from(this.activityLogsMap.values());
    if (activityType) {
      logs = logs.filter(l => l.activityType === activityType);
    }
    logs = logs.sort((a, b) => new Date(b.occurredAt!).getTime() - new Date(a.occurredAt!).getTime())
      .slice(offset, offset + limit);
    
    return logs.map(log => {
      const user = this.users.get(log.userId);
      return {
        ...log,
        user: user ? { firstName: user.firstName, lastName: user.lastName, email: user.email } : undefined,
      };
    });
  }

  async createAccessCode(data: Omit<InsertAccessCode, 'code'> & { code?: string }): Promise<AccessCode> {
    const code = data.code || generateSlotCode();
    const ac: AccessCode = { id: nanoid(), code, courtId: data.courtId, fieldId: data.fieldId ?? null, accessDate: data.accessDate, startHour: data.startHour, purchasedByUserId: data.purchasedByUserId ?? null, paymentId: data.paymentId ?? null, paymentGateway: data.paymentGateway ?? null, amountCents: data.amountCents ?? null, status: data.status ?? "active", createdAt: new Date() };
    this.accessCodesMap.set(ac.id, ac);
    return ac;
  }
  async getAccessCodeByCode(code: string): Promise<AccessCode | undefined> { return Array.from(this.accessCodesMap.values()).find(ac => ac.code === code); }
  async getAccessCodeByPaymentId(paymentId: string): Promise<AccessCode | undefined> { return Array.from(this.accessCodesMap.values()).find(ac => ac.paymentId === paymentId); }
  async checkUserSlotAccess(userId: string, courtId: string, fieldId: string | null, date: string, hour: number): Promise<AccessCode | undefined> {
    for (const [, grant] of this.accessCodeGrantsMap) {
      const ac = this.accessCodesMap.get(grant.codeId);
      if (ac && grant.userId === userId && ac.courtId === courtId && ac.accessDate === date && ac.startHour === hour) return ac;
    }
    return undefined;
  }
  async grantUserSlotAccess(codeId: string, userId: string): Promise<void> {
    const key = `${codeId}:${userId}`;
    if (!Array.from(this.accessCodeGrantsMap.values()).find(g => g.codeId === codeId && g.userId === userId)) {
      const grant: AccessCodeGrant = { id: nanoid(), codeId, userId, grantedAt: new Date() };
      this.accessCodeGrantsMap.set(grant.id, grant);
    }
  }
  async getUserAccessCodes(userId: string): Promise<(AccessCode & { court: { name: string } })[]> {
    const grants = Array.from(this.accessCodeGrantsMap.values()).filter(g => g.userId === userId);
    return grants.map(g => {
      const ac = this.accessCodesMap.get(g.codeId);
      if (!ac) return null;
      const court = this.courts.get(ac.courtId);
      return { ...ac, court: { name: court?.name || "" } };
    }).filter(Boolean) as (AccessCode & { court: { name: string } })[];
  }

  async classifyReplay(_userId: string, _replayId: string, _classification: string): Promise<ReplayClassification> {
    throw new Error("Not implemented in InMemoryStorage");
  }
  async removeClassification(_userId: string, _replayId: string): Promise<void> {}
  async getUserClassification(_userId: string, _replayId: string): Promise<ReplayClassification | undefined> { return undefined; }
  async getReplayClassificationCounts(_replayId: string): Promise<Record<string, number>> { return {}; }
  async getReplayClassificationCountsBatch(_replayIds: string[]): Promise<Record<string, Record<string, number>>> { return {}; }
  async getUserClassificationsBatch(_userId: string, _replayIds: string[]): Promise<Record<string, string>> { return {}; }
  async getCoupons(): Promise<Coupon[]> { return []; }
  async getCoupon(_id: string): Promise<Coupon | undefined> { return undefined; }
  async getCouponByCode(_code: string): Promise<Coupon | undefined> { return undefined; }
  async createCoupon(data: InsertCoupon): Promise<Coupon> { return { id: 'mem', usedCount: 0, createdAt: new Date(), ...data } as Coupon; }
  async updateCoupon(_id: string, _data: Partial<InsertCoupon>): Promise<Coupon | undefined> { return undefined; }
  async deleteCoupon(_id: string): Promise<void> {}
  async incrementCouponUsage(_id: string): Promise<void> {}
}

class DatabaseStorage implements IStorage {
  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db!.select().from(users).where(eq(users.id, id));
    return user;
  }

  async getUserByEmail(email: string): Promise<User | undefined> {
    const [user] = await db!.select().from(users).where(eq(users.email, email));
    return user;
  }

  async createUserWithPassword(data: CreateUserData): Promise<User> {
    const [user] = await db!
      .insert(users)
      .values({
        email: data.email,
        firstName: data.firstName,
        lastName: data.lastName,
        passwordHash: data.passwordHash,
        userType: "jogador",
      })
      .returning();
    return user;
  }

  async getAllUsers(): Promise<User[]> {
    return db!.select().from(users).orderBy(users.createdAt);
  }

  async updateUser(id: string, data: Partial<Pick<User, 'firstName' | 'lastName' | 'userType'>>): Promise<User | undefined> {
    const [user] = await db!
      .update(users)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(users.id, id))
      .returning();
    return user;
  }

  async deleteUser(id: string): Promise<void> {
    await db!.delete(users).where(eq(users.id, id));
  }

  async getCourts(): Promise<Court[]> {
    return db!.select().from(courts).orderBy(courts.name);
  }

  async getCourt(id: string): Promise<Court | undefined> {
    const [court] = await db!.select().from(courts).where(eq(courts.id, id));
    return court;
  }

  async createCourt(court: InsertCourt): Promise<Court> {
    const [newCourt] = await db!.insert(courts).values(court).returning();
    return newCourt;
  }

  async updateCourt(id: string, data: Partial<InsertCourt>): Promise<Court | undefined> {
    const [court] = await db!.update(courts).set(data).where(eq(courts.id, id)).returning();
    return court;
  }

  async deleteCourt(id: string): Promise<void> {
    await db!.delete(courts).where(eq(courts.id, id));
  }

  async getCourtWithFields(id: string): Promise<CourtWithFields | undefined> {
    const court = await this.getCourt(id);
    if (!court) return undefined;
    const courtFields = await this.getFieldsByCourtId(id);
    const fieldsWithCameras: FieldWithCameras[] = await Promise.all(
      courtFields.map(async (field) => ({
        ...field,
        cameras: await this.getCamerasByFieldId(field.id),
      }))
    );
    return { ...court, fields: fieldsWithCameras };
  }

  async getFieldsByCourtId(courtId: string): Promise<Field[]> {
    return db!.select().from(fields).where(eq(fields.courtId, courtId)).orderBy(fields.name);
  }

  async getFieldsWithCamerasByCourtId(courtId: string): Promise<FieldWithCameras[]> {
    const courtFields = await this.getFieldsByCourtId(courtId);
    return Promise.all(
      courtFields.map(async (field) => ({
        ...field,
        cameras: await this.getCamerasByFieldId(field.id),
      }))
    );
  }

  async getFieldWithCameras(id: string): Promise<FieldWithCameras | undefined> {
    const field = await this.getField(id);
    if (!field) return undefined;
    return { ...field, cameras: await this.getCamerasByFieldId(id) };
  }

  async getField(id: string): Promise<Field | undefined> {
    const [field] = await db!.select().from(fields).where(eq(fields.id, id));
    return field;
  }

  async createField(field: InsertField): Promise<Field> {
    const [newField] = await db!.insert(fields).values(field).returning();
    return newField;
  }

  async updateField(id: string, data: Partial<InsertField>): Promise<Field | undefined> {
    const [field] = await db!.update(fields).set(data).where(eq(fields.id, id)).returning();
    return field;
  }

  async deleteField(id: string): Promise<void> {
    await db!.delete(fields).where(eq(fields.id, id));
  }

  async getCamerasByFieldId(fieldId: string): Promise<Camera[]> {
    return db!.select().from(cameras).where(eq(cameras.fieldId, fieldId)).orderBy(cameras.name);
  }

  async getCamera(id: string): Promise<Camera | undefined> {
    const [camera] = await db!.select().from(cameras).where(eq(cameras.id, id));
    return camera;
  }

  async getCameraByCameraId(cameraId: string): Promise<Camera | undefined> {
    const [camera] = await db!.select().from(cameras).where(eq(cameras.cameraId, cameraId));
    return camera;
  }

  async createCamera(camera: InsertCamera): Promise<Camera> {
    const [newCamera] = await db!.insert(cameras).values(camera).returning();
    return newCamera;
  }

  async updateCamera(id: string, data: Partial<InsertCamera>): Promise<Camera | undefined> {
    const [camera] = await db!.update(cameras).set(data).where(eq(cameras.id, id)).returning();
    return camera;
  }

  async deleteCamera(id: string): Promise<void> {
    await db!.delete(cameras).where(eq(cameras.id, id));
  }

  async getReplays(courtId: string, startDate?: Date, endDate?: Date): Promise<ReplayWithDetails[]> {
    let whereClause = eq(replays.courtId, courtId);
    if (startDate && endDate) {
      whereClause = and(eq(replays.courtId, courtId), gte(replays.startTime, startDate), lte(replays.startTime, endDate))!;
    }
    const results = await db!
      .select()
      .from(replays)
      .innerJoin(courts, eq(replays.courtId, courts.id))
      .leftJoin(fields, eq(replays.fieldId, fields.id))
      .leftJoin(cameras, eq(replays.cameraId, cameras.id))
      .where(whereClause)
      .orderBy(desc(replays.startTime));
    return results.map((r) => ({
      ...r.replays,
      court: r.courts,
      field: r.fields || undefined,
      camera: r.cameras || undefined,
    }));
  }

  async getReplay(id: string): Promise<ReplayWithDetails | undefined> {
    const [result] = await db!
      .select()
      .from(replays)
      .innerJoin(courts, eq(replays.courtId, courts.id))
      .leftJoin(fields, eq(replays.fieldId, fields.id))
      .leftJoin(cameras, eq(replays.cameraId, cameras.id))
      .where(eq(replays.id, id));
    if (!result) return undefined;
    return {
      ...result.replays,
      court: result.courts,
      field: result.fields || undefined,
      camera: result.cameras || undefined,
    };
  }

  async createReplay(replay: InsertReplay): Promise<Replay> {
    const [newReplay] = await db!.insert(replays).values(replay).returning();
    return newReplay;
  }

  async updateReplayAI(id: string, data: { aiProcessed: string; aiIsGoal: string; aiPlayType: string; aiSummary: string }): Promise<void> {
    await db!.update(replays).set(data).where(eq(replays.id, id));
  }

  async getSavedReplays(userId: string): Promise<SavedReplay[]> {
    return db!.select().from(savedReplays).where(eq(savedReplays.userId, userId)).orderBy(desc(savedReplays.savedAt));
  }

  async getSavedReplaysWithDetails(userId: string): Promise<SavedReplayWithDetails[]> {
    const results = await db!
      .select()
      .from(savedReplays)
      .innerJoin(replays, eq(savedReplays.replayId, replays.id))
      .innerJoin(courts, eq(replays.courtId, courts.id))
      .leftJoin(fields, eq(replays.fieldId, fields.id))
      .where(eq(savedReplays.userId, userId))
      .orderBy(desc(savedReplays.savedAt));
    return results.map((r) => ({
      ...r.saved_replays,
      replay: {
        ...r.replays,
        court: r.courts,
        field: r.fields || undefined,
      },
    }));
  }

  async saveReplay(data: InsertSavedReplay): Promise<SavedReplay> {
    const [saved] = await db!.insert(savedReplays).values(data).returning();
    return saved;
  }

  async unsaveReplay(userId: string, replayId: string): Promise<void> {
    await db!.delete(savedReplays).where(and(eq(savedReplays.userId, userId), eq(savedReplays.replayId, replayId)));
  }

  async isReplaySaved(userId: string, replayId: string): Promise<boolean> {
    const [result] = await db!
      .select()
      .from(savedReplays)
      .where(and(eq(savedReplays.userId, userId), eq(savedReplays.replayId, replayId)));
    return !!result;
  }

  async countSavedReplays(userId: string): Promise<number> {
    const result = await db!
      .select({ count: sql<number>`count(*)` })
      .from(savedReplays)
      .where(eq(savedReplays.userId, userId));
    return Number(result[0]?.count || 0);
  }

  async getSavedCourts(userId: string): Promise<SavedCourt[]> {
    return db!.select().from(savedCourts).where(eq(savedCourts.userId, userId)).orderBy(desc(savedCourts.savedAt));
  }

  async getSavedCourtsWithDetails(userId: string): Promise<Court[]> {
    const results = await db!
      .select({ court: courts })
      .from(savedCourts)
      .innerJoin(courts, eq(savedCourts.courtId, courts.id))
      .where(eq(savedCourts.userId, userId))
      .orderBy(desc(savedCourts.savedAt));
    return results.map(r => r.court);
  }

  async saveCourt(data: InsertSavedCourt): Promise<SavedCourt> {
    const [saved] = await db!.insert(savedCourts).values(data).returning();
    return saved;
  }

  async unsaveCourt(userId: string, courtId: string): Promise<void> {
    await db!.delete(savedCourts).where(and(eq(savedCourts.userId, userId), eq(savedCourts.courtId, courtId)));
  }

  async isCourtSaved(userId: string, courtId: string): Promise<boolean> {
    const [result] = await db!
      .select()
      .from(savedCourts)
      .where(and(eq(savedCourts.userId, userId), eq(savedCourts.courtId, courtId)));
    return !!result;
  }

  async getPlans(): Promise<Plan[]> {
    return db!.select().from(plans).orderBy(desc(plans.createdAt));
  }

  async getPlan(id: string): Promise<Plan | undefined> {
    const [plan] = await db!.select().from(plans).where(eq(plans.id, id));
    return plan;
  }

  async createPlan(plan: InsertPlan): Promise<Plan> {
    const [newPlan] = await db!.insert(plans).values(plan).returning();
    return newPlan;
  }

  async updatePlan(id: string, data: Partial<InsertPlan>): Promise<Plan | undefined> {
    const [plan] = await db!
      .update(plans)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(plans.id, id))
      .returning();
    return plan;
  }

  async deletePlan(id: string): Promise<void> {
    await db!.delete(plans).where(eq(plans.id, id));
  }

  async getUserPlans(userId: string): Promise<UserPlanWithDetails[]> {
    const results = await db!
      .select()
      .from(userPlans)
      .innerJoin(plans, eq(userPlans.planId, plans.id))
      .where(eq(userPlans.userId, userId))
      .orderBy(desc(userPlans.purchasedAt));
    return results.map((r) => ({
      ...r.user_plans,
      plan: r.plans,
    }));
  }

  async getUserPlanForDate(userId: string, date: Date): Promise<UserPlanWithDetails | undefined> {
    const startOfDay = new Date(date);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(date);
    endOfDay.setHours(23, 59, 59, 999);

    const [result] = await db!
      .select()
      .from(userPlans)
      .innerJoin(plans, eq(userPlans.planId, plans.id))
      .where(
        and(
          eq(userPlans.userId, userId),
          lte(userPlans.selectedDate, endOfDay),
          gte(userPlans.expiresAt, startOfDay)
        )
      );

    if (!result) return undefined;
    return { ...result.user_plans, plan: result.plans };
  }

  async createUserPlan(userPlan: InsertUserPlan): Promise<UserPlan> {
    const [newUserPlan] = await db!.insert(userPlans).values(userPlan).returning();
    return newUserPlan;
  }

  async hasAccessToDate(userId: string, date: Date): Promise<boolean> {
    const hasActiveSubscription = await this.hasActiveSubscription(userId);
    if (hasActiveSubscription) {
      return true;
    }
    
    const startOfDay = new Date(date);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(date);
    endOfDay.setHours(23, 59, 59, 999);

    const [result] = await db!
      .select()
      .from(userPlans)
      .where(
        and(
          eq(userPlans.userId, userId),
          lte(userPlans.selectedDate, endOfDay),
          gte(userPlans.expiresAt, startOfDay)
        )
      );

    return !!result;
  }

  async getAllSales(): Promise<SaleReport[]> {
    const results = await db!
      .select()
      .from(userPlans)
      .innerJoin(plans, eq(userPlans.planId, plans.id))
      .innerJoin(users, eq(userPlans.userId, users.id))
      .leftJoin(courts, eq(userPlans.courtId, courts.id))
      .leftJoin(fields, eq(userPlans.fieldId, fields.id))
      .orderBy(desc(userPlans.purchasedAt));

    return results.map((r) => {
      const { passwordHash, ...safeUser } = r.users;
      return {
        ...r.user_plans,
        plan: r.plans,
        user: safeUser,
        courtName: r.courts?.name || null,
        fieldName: r.fields?.name || null,
      };
    });
  }

  async getAllVideos(): Promise<VideoReport[]> {
    const results = await db!
      .select()
      .from(replays)
      .innerJoin(courts, eq(replays.courtId, courts.id))
      .leftJoin(fields, eq(replays.fieldId, fields.id))
      .orderBy(desc(replays.createdAt));

    return results.map((r) => ({
      id: r.replays.id,
      startTime: r.replays.startTime,
      endTime: r.replays.endTime,
      videoUrl: r.replays.videoUrl,
      thumbnailUrl: r.replays.thumbnailUrl,
      createdAt: r.replays.createdAt,
      aiProcessed: r.replays.aiProcessed,
      aiIsGoal: r.replays.aiIsGoal,
      aiPlayType: r.replays.aiPlayType,
      aiSummary: r.replays.aiSummary,
      court: { id: r.courts.id, name: r.courts.name },
      field: r.fields ? { id: r.fields.id, name: r.fields.name } : null,
    }));
  }

  async deleteReplay(id: string): Promise<void> {
    await db!.delete(savedReplays).where(eq(savedReplays.replayId, id));
    await db!.delete(replays).where(eq(replays.id, id));
  }

  async getSetting(key: string): Promise<string | null> {
    const [result] = await db!
      .select()
      .from(settings)
      .where(eq(settings.key, key));
    return result?.value || null;
  }

  async setSetting(key: string, value: string): Promise<void> {
    await db!
      .insert(settings)
      .values({ key, value })
      .onConflictDoUpdate({
        target: settings.key,
        set: { value, updatedAt: new Date() },
      });
  }

  async getSettings(keys: string[]): Promise<Record<string, string | null>> {
    const result: Record<string, string | null> = {};
    for (const key of keys) {
      result[key] = await this.getSetting(key);
    }
    return result;
  }

  async setSettings(settingsToSet: Record<string, string>): Promise<void> {
    for (const [key, value] of Object.entries(settingsToSet)) {
      await this.setSetting(key, value);
    }
  }

  async createSubscription(subscription: InsertSubscription): Promise<Subscription> {
    const [newSubscription] = await db!.insert(subscriptions).values(subscription).returning();
    return newSubscription;
  }

  async getSubscriptionByStripeId(stripeSubscriptionId: string): Promise<Subscription | undefined> {
    const [result] = await db!
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.stripeSubscriptionId, stripeSubscriptionId));
    return result;
  }

  async getUserActiveSubscription(userId: string): Promise<SubscriptionWithDetails | undefined> {
    const [result] = await db!
      .select()
      .from(subscriptions)
      .innerJoin(plans, eq(subscriptions.planId, plans.id))
      .where(
        and(
          eq(subscriptions.userId, userId),
          eq(subscriptions.status, "active")
        )
      );
    if (!result) return undefined;
    return { ...result.subscriptions, plan: result.plans };
  }

  async updateSubscription(stripeSubscriptionId: string, data: Partial<InsertSubscription>): Promise<Subscription | undefined> {
    const [updated] = await db!
      .update(subscriptions)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(subscriptions.stripeSubscriptionId, stripeSubscriptionId))
      .returning();
    return updated;
  }

  async cancelSubscription(stripeSubscriptionId: string): Promise<void> {
    await db!
      .update(subscriptions)
      .set({ status: "canceled", updatedAt: new Date() })
      .where(eq(subscriptions.stripeSubscriptionId, stripeSubscriptionId));
  }

  async hasActiveSubscription(userId: string): Promise<boolean> {
    const subscription = await this.getUserActiveSubscription(userId);
    return !!subscription && new Date(subscription.currentPeriodEnd) > new Date();
  }

  async hasActivePremiumSubscription(userId: string): Promise<boolean> {
    const subscription = await this.getUserActiveSubscription(userId);
    if (!subscription) return false;
    if (new Date(subscription.currentPeriodEnd) <= new Date()) return false;
    return subscription.plan.isPremium === "true";
  }

  // Highlights methods
  async createHighlight(data: Omit<InsertHighlight, 'status'>): Promise<Highlight> {
    const [highlight] = await db!
      .insert(highlights)
      .values({ ...data, status: "pending" })
      .returning();
    return highlight;
  }

  async getHighlight(id: string): Promise<Highlight | undefined> {
    const [highlight] = await db!.select().from(highlights).where(eq(highlights.id, id));
    return highlight;
  }

  async getUserHighlights(userId: string): Promise<Highlight[]> {
    return db!
      .select()
      .from(highlights)
      .where(eq(highlights.userId, userId))
      .orderBy(desc(highlights.createdAt));
  }

  async updateHighlight(id: string, data: Partial<Highlight>): Promise<Highlight | undefined> {
    const [updated] = await db!
      .update(highlights)
      .set(data)
      .where(eq(highlights.id, id))
      .returning();
    return updated;
  }

  async deleteHighlight(id: string): Promise<void> {
    await db!.delete(highlights).where(eq(highlights.id, id));
  }

  async getHighlightsByStatus(status: string): Promise<Highlight[]> {
    return db!
      .select()
      .from(highlights)
      .where(eq(highlights.status, status))
      .orderBy(highlights.createdAt);
  }

  async getAllHighlightsAdmin(): Promise<(Highlight & { user: { firstName: string | null; lastName: string | null; email: string } | null })[]> {
    const allHighlights = await db!
      .select({
        highlight: highlights,
        user: {
          firstName: users.firstName,
          lastName: users.lastName,
          email: users.email,
        }
      })
      .from(highlights)
      .leftJoin(users, eq(highlights.userId, users.id))
      .orderBy(desc(highlights.createdAt));
    
    return allHighlights.map(row => ({
      ...row.highlight,
      user: row.user
    }));
  }

  async countUserHighlights(userId: string): Promise<number> {
    const result = await db!
      .select({ count: sql<number>`count(*)` })
      .from(highlights)
      .where(eq(highlights.userId, userId));
    return Number(result[0]?.count || 0);
  }

  // Advertisements methods
  async getAdvertisements(): Promise<Advertisement[]> {
    return db!.select().from(advertisements).orderBy(asc(advertisements.displayOrder));
  }

  async getActiveAdvertisements(): Promise<Advertisement[]> {
    return db!
      .select()
      .from(advertisements)
      .where(eq(advertisements.isActive, "true"))
      .orderBy(asc(advertisements.displayOrder));
  }

  async getAdvertisement(id: string): Promise<Advertisement | undefined> {
    const [ad] = await db!.select().from(advertisements).where(eq(advertisements.id, id));
    return ad;
  }

  async createAdvertisement(ad: InsertAdvertisement): Promise<Advertisement> {
    const [advertisement] = await db!
      .insert(advertisements)
      .values(ad)
      .returning();
    return advertisement;
  }

  async updateAdvertisement(id: string, data: Partial<InsertAdvertisement>): Promise<Advertisement | undefined> {
    const [updated] = await db!
      .update(advertisements)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(advertisements.id, id))
      .returning();
    return updated;
  }

  async deleteAdvertisement(id: string): Promise<void> {
    await db!.delete(advertisements).where(eq(advertisements.id, id));
  }

  // Edited Videos methods (Database)
  async createEditedVideo(data: Omit<InsertEditedVideo, 'status'>): Promise<EditedVideo> {
    const [editedVideo] = await db!
      .insert(editedVideos)
      .values({ ...data, status: "pending" })
      .returning();
    return editedVideo;
  }

  async getEditedVideo(id: string): Promise<EditedVideo | undefined> {
    const [video] = await db!.select().from(editedVideos).where(eq(editedVideos.id, id));
    return video;
  }

  async getUserEditedVideos(userId: string): Promise<EditedVideo[]> {
    return db!
      .select()
      .from(editedVideos)
      .where(eq(editedVideos.userId, userId))
      .orderBy(desc(editedVideos.createdAt));
  }

  async updateEditedVideo(id: string, data: Partial<EditedVideo>): Promise<EditedVideo | undefined> {
    const [updated] = await db!
      .update(editedVideos)
      .set(data)
      .where(eq(editedVideos.id, id))
      .returning();
    return updated;
  }

  async deleteEditedVideo(id: string): Promise<void> {
    await db!.delete(editedVideos).where(eq(editedVideos.id, id));
  }

  async getEditedVideosByStatus(status: string): Promise<EditedVideo[]> {
    return db!
      .select()
      .from(editedVideos)
      .where(eq(editedVideos.status, status));
  }

  async countUserEditedVideos(userId: string): Promise<number> {
    const result = await db!
      .select({ count: sql<number>`count(*)` })
      .from(editedVideos)
      .where(eq(editedVideos.userId, userId));
    return Number(result[0]?.count || 0);
  }

  // Password reset methods
  async createPasswordReset(userId: string, code: string, expiresAt: Date) {
    const [reset] = await db!
      .insert(passwordResets)
      .values({ userId, code, expiresAt })
      .returning();
    return reset;
  }

  async getPasswordReset(userId: string, code: string) {
    const [reset] = await db!
      .select()
      .from(passwordResets)
      .where(
        and(
          eq(passwordResets.userId, userId),
          eq(passwordResets.code, code),
          eq(passwordResets.used, "false"),
          gte(passwordResets.expiresAt, new Date())
        )
      );
    return reset;
  }

  async markPasswordResetAsUsed(resetId: string) {
    await db!
      .update(passwordResets)
      .set({ used: "true" })
      .where(eq(passwordResets.id, resetId));
  }

  async deletePasswordResets(userId: string) {
    await db!.delete(passwordResets).where(eq(passwordResets.userId, userId));
  }

  // User Activity Logs (Database)
  async createActivityLog(data: InsertUserActivityLog): Promise<UserActivityLog> {
    const [log] = await db!
      .insert(userActivityLogs)
      .values(data)
      .returning();
    return log;
  }

  async getUserActivityLogs(userId: string, limit = 50, offset = 0): Promise<UserActivityLog[]> {
    return db!
      .select()
      .from(userActivityLogs)
      .where(eq(userActivityLogs.userId, userId))
      .orderBy(desc(userActivityLogs.occurredAt))
      .limit(limit)
      .offset(offset);
  }

  async getUserPurchaseHistory(userId: string): Promise<UserPlanWithDetails[]> {
    const userPlansData = await db!
      .select()
      .from(userPlans)
      .where(eq(userPlans.userId, userId))
      .orderBy(desc(userPlans.purchasedAt));

    const result: UserPlanWithDetails[] = [];
    for (const up of userPlansData) {
      const [plan] = await db!.select().from(plans).where(eq(plans.id, up.planId));
      if (plan) {
        result.push({ ...up, plan });
      }
    }
    return result;
  }

  async getAllActivityLogs(limit = 100, offset = 0, activityType?: string): Promise<(UserActivityLog & { user?: { firstName: string | null; lastName: string | null; email: string } })[]> {
    let query = db!
      .select({
        id: userActivityLogs.id,
        userId: userActivityLogs.userId,
        activityType: userActivityLogs.activityType,
        entityType: userActivityLogs.entityType,
        entityId: userActivityLogs.entityId,
        description: userActivityLogs.description,
        metadata: userActivityLogs.metadata,
        ipAddress: userActivityLogs.ipAddress,
        userAgent: userActivityLogs.userAgent,
        occurredAt: userActivityLogs.occurredAt,
        userFirstName: users.firstName,
        userLastName: users.lastName,
        userEmail: users.email,
      })
      .from(userActivityLogs)
      .leftJoin(users, eq(userActivityLogs.userId, users.id))
      .orderBy(desc(userActivityLogs.occurredAt))
      .limit(limit)
      .offset(offset);

    if (activityType) {
      query = query.where(eq(userActivityLogs.activityType, activityType)) as typeof query;
    }

    const logs = await query;

    return logs.map(log => ({
      id: log.id,
      userId: log.userId,
      activityType: log.activityType,
      entityType: log.entityType,
      entityId: log.entityId,
      description: log.description,
      metadata: log.metadata,
      ipAddress: log.ipAddress,
      userAgent: log.userAgent,
      occurredAt: log.occurredAt,
      user: log.userEmail ? {
        firstName: log.userFirstName,
        lastName: log.userLastName,
        email: log.userEmail,
      } : undefined,
    }));
  }

  async createAccessCode(data: Omit<InsertAccessCode, 'code'> & { code?: string }): Promise<AccessCode> {
    const code = data.code || generateSlotCode();
    const [ac] = await db!.insert(accessCodes).values({ ...data, code } as any).returning();
    return ac;
  }

  async getAccessCodeByCode(code: string): Promise<AccessCode | undefined> {
    const [ac] = await db!.select().from(accessCodes).where(eq(accessCodes.code, code));
    return ac;
  }

  async getAccessCodeByPaymentId(paymentId: string): Promise<AccessCode | undefined> {
    const [ac] = await db!.select().from(accessCodes).where(eq(accessCodes.paymentId, paymentId));
    return ac;
  }

  async checkUserSlotAccess(userId: string, courtId: string, fieldId: string | null, date: string, hour: number): Promise<AccessCode | undefined> {
    const grants = await db!
      .select({ ac: accessCodes })
      .from(accessCodeGrants)
      .innerJoin(accessCodes, eq(accessCodeGrants.codeId, accessCodes.id))
      .where(
        and(
          eq(accessCodeGrants.userId, userId),
          eq(accessCodes.courtId, courtId),
          eq(accessCodes.accessDate, date),
          eq(accessCodes.startHour, hour),
          eq(accessCodes.status, "active")
        )
      )
      .limit(1);
    return grants[0]?.ac;
  }

  async grantUserSlotAccess(codeId: string, userId: string): Promise<void> {
    await db!
      .insert(accessCodeGrants)
      .values({ codeId, userId })
      .onConflictDoNothing();
  }

  async getUserAccessCodes(userId: string): Promise<(AccessCode & { court: { name: string } })[]> {
    const grants = await db!
      .select({ ac: accessCodes, courtName: courts.name })
      .from(accessCodeGrants)
      .innerJoin(accessCodes, eq(accessCodeGrants.codeId, accessCodes.id))
      .innerJoin(courts, eq(accessCodes.courtId, courts.id))
      .where(eq(accessCodeGrants.userId, userId))
      .orderBy(desc(accessCodes.createdAt));
    return grants.map(g => ({ ...g.ac, court: { name: g.courtName } }));
  }

  async classifyReplay(userId: string, replayId: string, classification: string): Promise<ReplayClassification> {
    const [row] = await db!
      .insert(replayClassifications)
      .values({ userId, replayId, classification })
      .onConflictDoUpdate({
        target: [replayClassifications.userId, replayClassifications.replayId],
        set: { classification },
      })
      .returning();
    return row;
  }

  async removeClassification(userId: string, replayId: string): Promise<void> {
    await db!
      .delete(replayClassifications)
      .where(and(eq(replayClassifications.userId, userId), eq(replayClassifications.replayId, replayId)));
  }

  async getUserClassification(userId: string, replayId: string): Promise<ReplayClassification | undefined> {
    const [row] = await db!
      .select()
      .from(replayClassifications)
      .where(and(eq(replayClassifications.userId, userId), eq(replayClassifications.replayId, replayId)));
    return row;
  }

  async getReplayClassificationCounts(replayId: string): Promise<Record<string, number>> {
    const rows = await db!
      .select({ classification: replayClassifications.classification, count: sql<number>`count(*)::int` })
      .from(replayClassifications)
      .where(eq(replayClassifications.replayId, replayId))
      .groupBy(replayClassifications.classification);
    const result: Record<string, number> = {};
    for (const row of rows) result[row.classification] = row.count;
    return result;
  }

  async getReplayClassificationCountsBatch(replayIds: string[]): Promise<Record<string, Record<string, number>>> {
    if (replayIds.length === 0) return {};
    const rows = await db!
      .select({ replayId: replayClassifications.replayId, classification: replayClassifications.classification, count: sql<number>`count(*)::int` })
      .from(replayClassifications)
      .where(sql`${replayClassifications.replayId} = ANY(${sql.raw(`ARRAY[${replayIds.map(id => `'${id}'`).join(',')}]`)})`)
      .groupBy(replayClassifications.replayId, replayClassifications.classification);
    const result: Record<string, Record<string, number>> = {};
    for (const row of rows) {
      if (!result[row.replayId]) result[row.replayId] = {};
      result[row.replayId][row.classification] = row.count;
    }
    return result;
  }

  async getUserClassificationsBatch(userId: string, replayIds: string[]): Promise<Record<string, string>> {
    if (replayIds.length === 0) return {};
    const rows = await db!
      .select({ replayId: replayClassifications.replayId, classification: replayClassifications.classification })
      .from(replayClassifications)
      .where(and(
        eq(replayClassifications.userId, userId),
        sql`${replayClassifications.replayId} = ANY(${sql.raw(`ARRAY[${replayIds.map(id => `'${id}'`).join(',')}]`)})`
      ));
    const result: Record<string, string> = {};
    for (const row of rows) result[row.replayId] = row.classification;
    return result;
  }

  async getCoupons(): Promise<Coupon[]> {
    return db!.select().from(coupons).orderBy(desc(coupons.createdAt));
  }

  async getCoupon(id: string): Promise<Coupon | undefined> {
    const [coupon] = await db!.select().from(coupons).where(eq(coupons.id, id));
    return coupon;
  }

  async getCouponByCode(code: string): Promise<Coupon | undefined> {
    const [coupon] = await db!.select().from(coupons).where(eq(coupons.code, code.toUpperCase()));
    return coupon;
  }

  async createCoupon(data: InsertCoupon): Promise<Coupon> {
    const [coupon] = await db!.insert(coupons).values({ ...data, code: data.code.toUpperCase() }).returning();
    return coupon;
  }

  async updateCoupon(id: string, data: Partial<InsertCoupon>): Promise<Coupon | undefined> {
    const update: Partial<InsertCoupon> = { ...data };
    if (update.code) update.code = update.code.toUpperCase();
    const [coupon] = await db!.update(coupons).set(update).where(eq(coupons.id, id)).returning();
    return coupon;
  }

  async deleteCoupon(id: string): Promise<void> {
    await db!.delete(coupons).where(eq(coupons.id, id));
  }

  async incrementCouponUsage(id: string): Promise<void> {
    await db!.update(coupons).set({ usedCount: sql`${coupons.usedCount} + 1` }).where(eq(coupons.id, id));
  }
}

export { generateSlotCode };
export const storage: IStorage = hasDatabaseUrl ? new DatabaseStorage() : new InMemoryStorage();
