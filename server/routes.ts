import type { Express, Request, Response, NextFunction } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { setupAuth } from "./auth";
import { ObjectStorageService, ObjectNotFoundError } from "./objectStorage";
import { registerUserSchema, loginUserSchema, insertCourtSchema, insertFieldSchema, insertCameraSchema, insertPlanSchema, insertAdvertisementSchema, createCourtWithFieldsSchema, createFieldWithCamerasSchema, type SafeUser, type User, type InsertCamera } from "@shared/schema";
import bcrypt from "bcryptjs";
import { z } from "zod";
import multer from "multer";
import nodemailer from "nodemailer";

import path from "path";
import fs from "fs";
import os from "os";
import { nanoid } from "nanoid";
import { execSync, spawn as spawnProcess } from "child_process";

// Configure multer for video uploads (memory storage)
const videoMimeTypes = [
  'video/mp4',
  'video/mpeg',
  'video/quicktime',
  'video/x-msvideo',
  'video/x-ms-wmv',
  'video/webm',
  'video/ogg',
  'video/3gpp',
  'video/x-flv',
  'video/x-matroska',
  'application/octet-stream',
];
const videoExtensions = ['.mp4', '.mpeg', '.mpg', '.mov', '.avi', '.wmv', '.webm', '.ogg', '.3gp', '.flv', '.mkv'];

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 500 * 1024 * 1024, // 500MB max file size
  },
  fileFilter: (req, file, cb) => {
    const ext = file.originalname.toLowerCase().slice(file.originalname.lastIndexOf('.'));
    if (file.mimetype.startsWith('video/') || videoMimeTypes.includes(file.mimetype) || videoExtensions.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error(`Only video files are allowed. Received: ${file.mimetype}, filename: ${file.originalname}`));
    }
  },
});

// Configure multer for image uploads (disk storage)
const imageUpload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      const uploadDir = path.join(process.cwd(), 'uploads', 'courts');
      if (!fs.existsSync(uploadDir)) {
        fs.mkdirSync(uploadDir, { recursive: true });
      }
      cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname);
      const filename = `court-${nanoid(10)}${ext}`;
      cb(null, filename);
    },
  }),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB max file size for images
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'));
    }
  },
});

// Configure multer for advertisement image uploads
const adImageUpload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      const uploadDir = path.join(process.cwd(), 'uploads', 'ads');
      if (!fs.existsSync(uploadDir)) {
        fs.mkdirSync(uploadDir, { recursive: true });
      }
      cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname);
      const filename = `ad-${nanoid(10)}${ext}`;
      cb(null, filename);
    },
  }),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB max file size for images
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'));
    }
  },
});

// Upload token authentication middleware
const UPLOAD_TOKEN = process.env.VIDEO_UPLOAD_TOKEN || "replay-arena-upload-token-2024";
const requireUploadToken = (req: Request, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ message: "Token de autenticação não fornecido" });
  }
  
  const token = authHeader.substring(7);
  
  if (token !== UPLOAD_TOKEN) {
    return res.status(403).json({ message: "Token de autenticação inválido" });
  }
  
  next();
};

// Helper to remove password hash from user object
function toSafeUser(user: User): SafeUser {
  const { passwordHash, ...safeUser } = user;
  return safeUser;
}

// Simple in-memory token store (maps token -> userId)
const authTokens = new Map<string, { userId: string; expiresAt: Date }>();

// Generate a simple random token
function generateAuthToken(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let token = '';
  for (let i = 0; i < 64; i++) {
    token += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return token;
}

// Create auth token for user
function createAuthToken(userId: string): string {
  const token = generateAuthToken();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days
  authTokens.set(token, { userId, expiresAt });
  return token;
}

// Validate auth token
function validateAuthToken(token: string): string | null {
  const data = authTokens.get(token);
  if (!data) return null;
  if (new Date() > data.expiresAt) {
    authTokens.delete(token);
    return null;
  }
  return data.userId;
}

// Invalidate auth token
function invalidateAuthToken(token: string): void {
  authTokens.delete(token);
}

// User resolver - returns user ID from session or token
async function resolveUserId(req: any): Promise<string | null> {
  // First check Authorization header for Bearer token
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.substring(7);
    const userId = validateAuthToken(token);
    if (userId) {
      return userId;
    }
  }
  
  // Check token in query string (needed for video streaming since <video> tag can't send headers)
  const queryToken = req.query?.token;
  if (queryToken) {
    const userId = validateAuthToken(queryToken);
    if (userId) {
      return userId;
    }
  }
  
  // Fallback to session
  if (req.session?.userId) {
    return req.session.userId;
  }
  return null;
}

// Auth middleware - requires user to be logged in
const requireAuth = async (req: any, res: Response, next: NextFunction) => {
  const userId = await resolveUserId(req);
  
  if (!userId) {
    return res.status(401).json({ message: "Não autorizado" });
  }
  
  // Attach resolved user ID to request for downstream use
  req.resolvedUserId = userId;
  next();
};

// Admin authorization middleware - requires auth + admin role
const requireAdmin = async (req: any, res: Response, next: NextFunction) => {
  const userId = await resolveUserId(req);
  
  if (!userId) {
    return res.status(401).json({ message: "Não autorizado" });
  }
  
  const user = await storage.getUser(userId);
  if (!user || user.userType !== "admin") {
    return res.status(403).json({ message: "Acesso negado: apenas administradores" });
  }
  
  req.resolvedUserId = userId;
  req.adminUser = user;
  next();
};

// Secure session rotation - regenerates session ID while preserving specified data
async function rotateSession(req: any, preserveKeys: string[] = []): Promise<void> {
  return new Promise((resolve, reject) => {
    // Save data to preserve
    const preserved: Record<string, any> = {};
    for (const key of preserveKeys) {
      if (req.session[key] !== undefined) {
        preserved[key] = req.session[key];
      }
    }
    
    req.session.regenerate((err: any) => {
      if (err) {
        reject(err);
        return;
      }
      // Restore preserved data to new session
      for (const [key, value] of Object.entries(preserved)) {
        req.session[key] = value;
      }
      resolve();
    });
  });
}

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  // Auth middleware
  await setupAuth(app);

  // Serve uploaded images as static files
  const express = await import("express");
  app.use("/uploads", express.default.static(path.join(process.cwd(), "uploads")));

  // Image upload endpoint for court thumbnails
  app.post("/api/admin/upload-court-image", requireAdmin, imageUpload.single("image"), async (req: any, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ message: "Nenhuma imagem enviada" });
      }
      
      const imageUrl = `/uploads/courts/${req.file.filename}`;
      res.json({ url: imageUrl });
    } catch (error) {
      console.error("Error uploading image:", error);
      res.status(500).json({ message: "Erro ao fazer upload da imagem" });
    }
  });

  // Auth routes - get current user
  app.get("/api/auth/user", async (req: any, res) => {
    try {
      const userId = await resolveUserId(req);
      
      if (!userId) {
        return res.status(401).json({ message: "Unauthorized" });
      }
      
      const user = await storage.getUser(userId);
      if (!user) {
        return res.status(401).json({ message: "Unauthorized" });
      }
      
      return res.json(toSafeUser(user));
    } catch (error) {
      console.error("Error fetching user:", error);
      res.status(500).json({ message: "Failed to fetch user" });
    }
  });

  // Registration route with security measures
  // Note: userType is NOT accepted from client - always set to "jogador" server-side
  app.post("/api/auth/register", async (req: any, res) => {
    try {
      const validation = registerUserSchema.safeParse(req.body);
      
      if (!validation.success) {
        const errors = validation.error.flatten();
        return res.status(400).json({ 
          message: "Dados inválidos", 
          errors: errors.fieldErrors 
        });
      }

      const { fullName, email, password } = validation.data;

      // Check if email already exists
      const existingUser = await storage.getUserByEmail(email);
      if (existingUser) {
        return res.status(400).json({ 
          message: "Este email já está cadastrado" 
        });
      }

      // Hash password with strong cost factor
      const passwordHash = await bcrypt.hash(password, 12);

      // Split full name into first and last name
      const nameParts = fullName.trim().split(" ");
      const firstName = nameParts[0];
      const lastName = nameParts.length > 1 ? nameParts.slice(1).join(" ") : null;

      // Create user using secure method
      // userType is ALWAYS "jogador" - enforced server-side, not from client input
      const newUser = await storage.createUserWithPassword({
        email,
        firstName,
        lastName,
        passwordHash,
      });

      // Rotate session for security (prevents session fixation)
      try {
        await rotateSession(req, []);
      } catch (err) {
        console.error("Session rotation failed:", err);
      }
      
      // Set session to log user in automatically
      req.session.userId = newUser.id;

      res.status(201).json({ 
        message: "Conta criada com sucesso!",
        user: toSafeUser(newUser)
      });
    } catch (error) {
      console.error("Error registering user:", error);
      res.status(500).json({ message: "Erro ao criar conta" });
    }
  });

  // Login with email/password route
  app.post("/api/auth/login", async (req: any, res) => {
    try {
      const validation = loginUserSchema.safeParse(req.body);
      
      if (!validation.success) {
        return res.status(400).json({ message: "Email e senha são obrigatórios" });
      }

      const { email, password } = validation.data;

      const user = await storage.getUserByEmail(email);
      
      if (!user || !user.passwordHash) {
        return res.status(401).json({ message: "Email ou senha incorretos" });
      }

      const isValidPassword = await bcrypt.compare(password, user.passwordHash);
      
      if (!isValidPassword) {
        return res.status(401).json({ message: "Email ou senha incorretos" });
      }

      // Set user session (fallback)
      req.session.userId = user.id;
      
      // Generate auth token for the user
      const authToken = createAuthToken(user.id);

      // Log activity
      await storage.createActivityLog({
        userId: user.id,
        activityType: "login",
        description: "Login realizado",
      });

      res.json({ 
        message: "Login realizado com sucesso!",
        user: toSafeUser(user),
        token: authToken
      });
    } catch (error) {
      console.error("Error logging in:", error);
      res.status(500).json({ message: "Erro ao fazer login" });
    }
  });

  // Forgot password route - send reset code to email
  app.post("/api/auth/forgot-password", async (req: any, res) => {
    try {
      const { email } = req.body;
      
      if (!email) {
        return res.status(400).json({ message: "Email é obrigatório" });
      }
      
      const user = await storage.getUserByEmail(email);
      if (!user) {
        return res.status(400).json({ message: "Email não encontrado" });
      }
      
      // Generate 4-digit code
      const code = Math.floor(1000 + Math.random() * 9000).toString();
      
      // Set expiration to 10 minutes from now
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
      
      // Create password reset record
      await storage.createPasswordReset(user.id, code, expiresAt);
      
      // Get SMTP settings
      const smtpSettings = await storage.getSettings([
        "smtpHost",
        "smtpPort",
        "smtpUser",
        "smtpPassword",
        "smtpFrom",
      ]);
      
      // Send email with code (try, but don't fail if SMTP not configured)
      if (smtpSettings.smtpHost && smtpSettings.smtpPort) {
        try {
          const transporter = nodemailer.createTransport({
            host: smtpSettings.smtpHost,
            port: parseInt(smtpSettings.smtpPort || "587"),
            secure: false,
            auth: {
              user: smtpSettings.smtpUser,
              pass: smtpSettings.smtpPassword,
            },
          });
          
          await transporter.sendMail({
            from: smtpSettings.smtpFrom || "noreply@up.com",
            to: email,
            subject: "Código de Redefinição de Senha - UP Sports",
            html: `<h2>Redefinição de Senha</h2><p>Seu código de redefinição é: <strong>${code}</strong></p><p>Este código expira em 10 minutos.</p>`,
          });
        } catch (emailError) {
          console.error("Erro ao enviar email de password reset:", emailError);
          // Continue anyway - code is created but email failed
        }
      }
      
      res.json({ message: "Código enviado para seu email" });
    } catch (error) {
      console.error("Error in forgot password:", error);
      res.status(500).json({ message: "Erro ao processar solicitação" });
    }
  });

  // Verify reset code route
  app.post("/api/auth/verify-reset-code", async (req: any, res) => {
    try {
      const { email, code } = req.body;
      
      if (!email || !code) {
        return res.status(400).json({ message: "Email e código são obrigatórios" });
      }
      
      const user = await storage.getUserByEmail(email);
      if (!user) {
        return res.status(400).json({ message: "Email não encontrado" });
      }
      
      const reset = await storage.getPasswordReset(user.id, code);
      if (!reset) {
        return res.status(400).json({ message: "Código inválido ou expirado" });
      }
      
      res.json({ message: "Código verificado" });
    } catch (error) {
      console.error("Error verifying reset code:", error);
      res.status(500).json({ message: "Erro ao verificar código" });
    }
  });

  // Reset password route
  app.post("/api/auth/reset-password", async (req: any, res) => {
    try {
      const { email, code, password } = req.body;
      
      if (!email || !code || !password) {
        return res.status(400).json({ message: "Email, código e senha são obrigatórios" });
      }
      
      if (password.length < 6) {
        return res.status(400).json({ message: "Senha deve ter pelo menos 6 caracteres" });
      }
      
      const user = await storage.getUserByEmail(email);
      if (!user) {
        return res.status(400).json({ message: "Email não encontrado" });
      }
      
      const reset = await storage.getPasswordReset(user.id, code);
      if (!reset) {
        return res.status(400).json({ message: "Código inválido ou expirado" });
      }
      
      // Hash new password
      const passwordHash = await bcrypt.hash(password, 12);
      
      // Update user password directly in DB
      const { db } = await import("./db");
      const { users: usersTable } = await import("@shared/schema");
      const { eq } = await import("drizzle-orm");
      await db!
        .update(usersTable)
        .set({ passwordHash, updatedAt: new Date() })
        .where(eq(usersTable.id, user.id));
      
      // Mark reset as used
      await storage.markPasswordResetAsUsed(reset.id);
      
      // Delete all other password resets for this user
      await storage.deletePasswordResets(user.id);
      
      // Log user in automatically by setting session
      req.session.userId = user.id;
      
      res.json({ message: "Senha redefinida com sucesso" });
    } catch (error) {
      console.error("Error resetting password:", error);
      res.status(500).json({ message: "Erro ao redefinir senha" });
    }
  });

  // Logout route - completely destroys session and invalidates token
  app.post("/api/auth/logout", (req: any, res) => {
    // Invalidate auth token if present
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.substring(7);
      invalidateAuthToken(token);
    }
    
    // Clear the cookie
    res.clearCookie("connect.sid", {
      httpOnly: true,
      secure: true,
      path: "/"
    });
    
    // Destroy the session
    req.session.destroy((err: any) => {
      if (err) {
        console.error("Session destroy error:", err);
        return res.status(500).json({ message: "Erro ao fazer logout" });
      }
      res.json({ message: "Logout realizado com sucesso" });
    });
  });

  // Public object storage route
  app.get("/public-objects/:filePath(*)", async (req, res) => {
    const filePath = req.params.filePath;
    const objectStorageService = new ObjectStorageService();
    try {
      const obj = await objectStorageService.searchPublicObject(filePath);
      if (!obj) {
        return res.status(404).json({ error: "File not found" });
      }
      objectStorageService.downloadObject(obj.bucketName, obj.objectName, res);
    } catch (error) {
      console.error("Error searching for public object:", error);
      return res.status(500).json({ error: "Internal server error" });
    }
  });

  // Local uploads route - thumbnails and court images are public, videos are protected
  app.get("/uploads/:filePath(*)", async (req, res) => {
    const filePath = req.params.filePath;
    
    // Allow access to thumbnails and court images
    if (filePath.startsWith('thumbnails/') || filePath.startsWith('courts/')) {
      const path = await import('path');
      const fs = await import('fs');
      
      const localPath = path.join(process.cwd(), 'uploads', filePath);
      
      if (!fs.existsSync(localPath)) {
        return res.status(404).json({ error: "Arquivo não encontrado" });
      }
      
      return res.sendFile(localPath);
    }
    
    // Block direct access to videos
    return res.status(403).json({ 
      error: "Acesso direto não permitido",
      message: "Use /api/video/:replayId para acessar vídeos" 
    });
  });

  // Protected video streaming endpoint - requires active plan
  app.get("/api/video/:replayId", requireAuth, async (req: any, res) => {
    try {
      const { replayId } = req.params;
      const { gameDate } = req.query;
      const userId = req.resolvedUserId;

      // Get replay details
      const replay = await storage.getReplay(replayId);
      if (!replay) {
        return res.status(404).json({ message: "Replay não encontrado" });
      }

      // Check if user is admin - admins have full access
      const user = await storage.getUser(userId);
      const isAdmin = user?.userType === "admin";

      // Check if user has access to this date
      if (!isAdmin) {
        // Check if the court for this replay has free mode enabled
        const court = await storage.getCourt(replay.courtId);
        const isCourtFreeMode = court?.isFreeMode === "true";

        if (!isCourtFreeMode) {
          // Use gameDate from query if provided (the date user searched for)
          // Otherwise fall back to replay's actual date
          const dateToCheck = gameDate ? new Date(gameDate as string) : new Date(replay.startTime);
          const hasSubscriptionAccess = await storage.hasAccessToDate(userId, dateToCheck);

          if (!hasSubscriptionAccess) {
            // Check if user has a slot-level access code for this replay's hour
            const replayDate = dateToCheck.toISOString().split('T')[0];
            const replayHour = new Date(replay.startTime).getHours();
            const slotAccess = await storage.checkUserSlotAccess(userId, replay.courtId, replay.fieldId ?? null, replayDate, replayHour);

            if (!slotAccess) {
              return res.status(403).json({
                message: "Você não tem acesso a esta data",
                needsPlan: true,
                replayDate: replayDate,
              });
            }
          }
        }
      }

      // Serve the video file
      if (!replay.videoUrl) {
        return res.status(404).json({ message: "Vídeo não disponível" });
      }

      // If it's a local file
      if (replay.videoUrl.startsWith('/uploads/')) {
        const path = await import('path');
        const fs = await import('fs');
        
        const localPath = path.join(process.cwd(), replay.videoUrl.substring(1));
        
        if (!fs.existsSync(localPath)) {
          return res.status(404).json({ error: "Arquivo de vídeo não encontrado" });
        }
        
        return res.sendFile(localPath);
      }

      // If it's an object storage URL
      const objectStorageService = new ObjectStorageService();
      try {
        // Extract the file path from the URL
        const urlParts = replay.videoUrl.split('/');
        const filePath = urlParts.slice(-2).join('/'); // videos/filename.mp4
        const obj = await objectStorageService.searchPublicObject(filePath);
        if (!obj) {
          return res.status(404).json({ error: "Arquivo de vídeo não encontrado" });
        }
        return objectStorageService.downloadObject(obj.bucketName, obj.objectName, res);
      } catch (error) {
        console.error("Error serving video from object storage:", error);
        return res.status(500).json({ error: "Erro ao servir vídeo" });
      }
    } catch (error) {
      console.error("Error serving video:", error);
      res.status(500).json({ message: "Erro ao carregar vídeo" });
    }
  });

  // Download replay with golden border overlay — Mérito de Ouro MeuApito
  app.get("/api/replays/:id/download-gold", requireAuth, async (req: any, res) => {
    const outputPath = path.join(os.tmpdir(), `gold-out-${nanoid()}.mp4`);
    let tempInput: string | null = null;

    try {
      const { id } = req.params;
      const { gameDate } = req.query;
      const userId = req.resolvedUserId;

      const replay = await storage.getReplay(id);
      if (!replay) return res.status(404).json({ message: "Replay não encontrado" });

      const user = await storage.getUser(userId);
      const isAdmin = user?.userType === "admin";

      if (!isAdmin) {
        const court = await storage.getCourt(replay.courtId);
        const isCourtFreeMode = court?.isFreeMode === "true";
        if (!isCourtFreeMode) {
          const dateToCheck = gameDate ? new Date(gameDate as string) : new Date(replay.startTime);
          const hasAccess = await storage.hasAccessToDate(userId, dateToCheck);
          if (!hasAccess) {
            const replayDate = dateToCheck.toISOString().split('T')[0];
            const replayHour = new Date(replay.startTime).getHours();
            const slotAccess = await storage.checkUserSlotAccess(userId, replay.courtId, replay.fieldId ?? null, replayDate, replayHour);
            if (!slotAccess) return res.status(403).json({ message: "Sem acesso", needsPlan: true });
          }
        }
      }

      if (!replay.videoUrl) return res.status(404).json({ message: "Vídeo não disponível" });

      let videoPath: string;

      if (replay.videoUrl.startsWith('/uploads/')) {
        videoPath = path.join(process.cwd(), replay.videoUrl.substring(1));
        if (!fs.existsSync(videoPath)) return res.status(404).json({ error: "Arquivo não encontrado" });
      } else {
        const objectStorageService = new ObjectStorageService();
        const urlParts = replay.videoUrl.split('/');
        const filePath = urlParts.slice(-2).join('/');
        const obj = await objectStorageService.searchPublicObject(filePath);
        if (!obj) return res.status(404).json({ error: "Arquivo não encontrado" });
        tempInput = path.join(os.tmpdir(), `gold-in-${nanoid()}.mp4`);
        const { signedUrl: goldSignedUrl } = await (async () => {
          const REPLIT_SIDECAR_ENDPOINT = "http://127.0.0.1:1106";
          const request = {
            bucket_name: obj.bucketName,
            object_name: obj.objectName,
            method: "GET",
            expires_at: new Date(Date.now() + 900 * 1000).toISOString(),
          };
          const resp = await fetch(`${REPLIT_SIDECAR_ENDPOINT}/object-storage/signed-object-url`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(request),
          });
          if (!resp.ok) throw new Error(`Failed to sign URL: ${resp.status}`);
          const { signed_url } = await resp.json();
          return { signedUrl: signed_url };
        })();
        const videoFetchRes = await fetch(goldSignedUrl);
        if (!videoFetchRes.ok) return res.status(404).json({ error: "Arquivo não encontrado" });
        const videoArrayBuffer = await videoFetchRes.arrayBuffer();
        await fs.promises.writeFile(tempInput, Buffer.from(videoArrayBuffer));
        videoPath = tempInput;
      }

      const fontFile = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf';
      const vf = [
        `drawbox=x=2:y=2:w=iw-4:h=ih-4:color=0xFFD700@1.0:t=8`,
        `drawbox=x=13:y=13:w=iw-26:h=ih-26:color=0xFFD700@0.4:t=3`,
        `drawtext=fontfile=${fontFile}:text='MeuApito':x=w-text_w-14:y=h-text_h-14:fontsize=16:fontcolor=0xFFD700@0.9:shadowcolor=0x000000@0.8:shadowx=1:shadowy=1`,
      ].join(',');

      await new Promise<void>((resolve, reject) => {
        const ff = spawnProcess('ffmpeg', ['-i', videoPath, '-vf', vf, '-c:a', 'copy', '-y', outputPath]);
        let stderr = '';
        ff.stderr.on('data', (d: Buffer) => { stderr += d.toString(); });
        ff.on('close', (code) => {
          if (code === 0) resolve();
          else reject(new Error(`FFmpeg code ${code}: ${stderr.slice(-600)}`));
        });
        ff.on('error', reject);
      });

      const st = new Date(replay.startTime);
      const ds = `${st.getUTCFullYear()}-${String(st.getUTCMonth()+1).padStart(2,'0')}-${String(st.getUTCDate()).padStart(2,'0')}_${String(st.getUTCHours()).padStart(2,'0')}-${String(st.getUTCMinutes()).padStart(2,'0')}`;

      res.download(outputPath, `merito-de-ouro-${ds}.mp4`, (err) => {
        fs.unlink(outputPath, () => {});
        if (tempInput) fs.unlink(tempInput, () => {});
        if (err) console.error('Gold download err:', err);
      });
    } catch (error) {
      console.error('Error generating gold video:', error);
      fs.unlink(outputPath, () => {});
      if (tempInput) fs.unlink(tempInput, () => {});
      if (!res.headersSent) res.status(500).json({ message: 'Erro ao processar vídeo Mérito de Ouro' });
    }
  });

  // Public video upload endpoint with token authentication
  // Filename format: id_camera--id_campo--data_hora.mp4
  // Example: CAM001--field-uuid--2024-12-03T14-30-00.mp4
  app.post("/api/public/upload-video", requireUploadToken, upload.single('video'), async (req: any, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ message: "Nenhum arquivo de vídeo enviado" });
      }

      const filename = req.file.originalname;
      
      // Parse filename: id_camera--id_campo--data_hora.mp4
      const parts = filename.replace(/\.[^/.]+$/, '').split('--');
      
      if (parts.length !== 3) {
        return res.status(400).json({ 
          message: "Formato de nome de arquivo inválido. Use: id_camera--id_campo--data_hora.mp4",
          example: "CAM001--field-uuid--2024-12-03T14-30-00.mp4"
        });
      }

      const [cameraId, fieldId, dateTimeStr] = parts;

      // Validate camera exists
      const camera = await storage.getCameraByCameraId(cameraId);
      if (!camera) {
        return res.status(404).json({ 
          message: `Câmera com ID '${cameraId}' não encontrada`,
          cameraId 
        });
      }

      // Validate field exists
      const field = await storage.getField(fieldId);
      if (!field) {
        return res.status(404).json({ 
          message: `Campo com ID '${fieldId}' não encontrado`,
          fieldId 
        });
      }

      // Get the court from the field
      const court = await storage.getCourt(field.courtId);
      if (!court) {
        return res.status(404).json({ 
          message: `Quadra associada ao campo não encontrada`,
          courtId: field.courtId 
        });
      }

      // Parse datetime - format: 2024-12-03T14-30-00 or 2024-12-03T14:30:00
      // Store exactly as received from camera (Brazil local time)
      const normalizedDateTime = dateTimeStr.replace(/-(\d{2})-(\d{2})$/, ':$1:$2');
      const [datePart, timePart] = normalizedDateTime.split('T');
      const [year, month, day] = datePart.split('-').map(Number);
      const [hours, minutes, seconds] = (timePart || '00:00:00').split(':').map(Number);
      
      // Store as-is without timezone conversion - the time in the filename is the local Brazil time
      const startTime = new Date(Date.UTC(year, month - 1, day, hours, minutes, seconds || 0));
      
      if (isNaN(startTime.getTime())) {
        return res.status(400).json({ 
          message: "Formato de data/hora inválido",
          received: dateTimeStr,
          expected: "YYYY-MM-DDTHH-MM-SS ou YYYY-MM-DDTHH:MM:SS"
        });
      }

      // Default video duration: 1 hour from start
      const endTime = new Date(startTime.getTime() + 60 * 60 * 1000);

      // Upload video to object storage
      const objectStorageService = new ObjectStorageService();
      let videoUrl: string;
      let thumbnailUrl: string | null = null;
      
      try {
        const uploadResult = await objectStorageService.uploadVideo(req.file.buffer, filename);
        videoUrl = uploadResult.videoUrl;
        thumbnailUrl = uploadResult.thumbnailUrl || null;
      } catch (uploadError: any) {
        console.error("Error uploading video:", uploadError);
        return res.status(500).json({ 
          message: "Erro ao fazer upload do vídeo para o storage",
          error: uploadError.message
        });
      }

      // Create replay record
      const replay = await storage.createReplay({
        courtId: court.id,
        fieldId: field.id,
        cameraId: camera.id,
        startTime,
        endTime,
        videoUrl,
        thumbnailUrl,
      });

      // Trigger async AI analysis (non-blocking — does not delay the response)
      setImmediate(async () => {
        try {
          const { analyzeReplayVideo } = await import("./geminiService");
          await analyzeReplayVideo(replay.id, videoUrl, storage);
        } catch (e) {
          console.error("[Gemini] Erro ao iniciar análise:", e);
        }
      });

      res.status(201).json({
        message: "Vídeo enviado com sucesso",
        replay: {
          id: replay.id,
          videoUrl: replay.videoUrl,
          thumbnailUrl: replay.thumbnailUrl,
          startTime: replay.startTime,
          endTime: replay.endTime,
          court: {
            id: court.id,
            name: court.name,
          },
          field: field ? {
            id: field.id,
            name: field.name,
          } : null,
          camera: {
            id: camera.id,
            cameraId: camera.cameraId,
            name: camera.name,
          },
        },
      });
    } catch (error) {
      console.error("Error processing video upload:", error);
      res.status(500).json({ message: "Erro ao processar upload do vídeo" });
    }
  });

  // Get upload token info (for admin panel test)
  app.get("/api/admin/upload-token", requireAdmin, async (req: any, res) => {
    res.json({ token: UPLOAD_TOKEN });
  });

  // Courts routes
  app.get("/api/courts", async (req, res) => {
    try {
      const courts = await storage.getCourts();
      res.json(courts);
    } catch (error) {
      console.error("Error fetching courts:", error);
      res.status(500).json({ message: "Failed to fetch courts" });
    }
  });

  app.get("/api/courts/:id", async (req, res) => {
    try {
      const courtWithFields = await storage.getCourtWithFields(req.params.id);
      if (!courtWithFields) {
        return res.status(404).json({ message: "Court not found" });
      }
      res.json(courtWithFields);
    } catch (error) {
      console.error("Error fetching court:", error);
      res.status(500).json({ message: "Failed to fetch court" });
    }
  });

  app.get("/api/courts/:id/fields", async (req, res) => {
    try {
      const fields = await storage.getFieldsWithCamerasByCourtId(req.params.id);
      res.json(fields);
    } catch (error) {
      console.error("Error fetching fields:", error);
      res.status(500).json({ message: "Failed to fetch fields" });
    }
  });

  // Replays routes
  app.get("/api/courts/:id/replays", async (req, res) => {
    try {
      const { start, end } = req.query;
      const startDate = start ? new Date(start as string) : undefined;
      const endDate = end ? new Date(end as string) : undefined;

      const replays = await storage.getReplays(
        req.params.id,
        startDate,
        endDate
      );
      res.json(replays);
    } catch (error) {
      console.error("Error fetching replays:", error);
      res.status(500).json({ message: "Failed to fetch replays" });
    }
  });

  app.get("/api/replays/:id", async (req, res) => {
    try {
      const replay = await storage.getReplay(req.params.id);
      if (!replay) {
        return res.status(404).json({ message: "Replay not found" });
      }
      res.json(replay);
    } catch (error) {
      console.error("Error fetching replay:", error);
      res.status(500).json({ message: "Failed to fetch replay" });
    }
  });

  app.get("/api/courts/:id/replays/premium-month", requireAuth, async (req: any, res) => {
    try {
      const userId = req.resolvedUserId;
      const hasPremium = await storage.hasActivePremiumSubscription(userId);
      
      if (!hasPremium) {
        return res.status(403).json({ message: "Acesso negado: Plano premium necessário" });
      }

      const now = new Date();
      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
      const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);

      const replays = await storage.getReplays(
        req.params.id,
        startOfMonth,
        endOfMonth
      );
      res.json(replays);
    } catch (error) {
      console.error("Error fetching premium month replays:", error);
      res.status(500).json({ message: "Failed to fetch premium replays" });
    }
  });

  app.get("/api/courts/:id/available-hours", async (req, res) => {
    try {
      const { date, fieldId } = req.query;
      if (!date || !fieldId) {
        return res.status(400).json({ message: "date and fieldId are required" });
      }
      
      const dateStr = date as string;
      const startOfDay = new Date(`${dateStr}T00:00:00`);
      const endOfDay = new Date(`${dateStr}T23:59:59`);
      
      const replays = await storage.getReplays(req.params.id, startOfDay, endOfDay);
      const fieldReplays = replays.filter((r: any) => r.fieldId === fieldId);
      
      const hoursSet = new Set<number>();
      fieldReplays.forEach((replay: any) => {
        const hour = new Date(replay.startTime).getHours();
        hoursSet.add(hour);
      });
      
      const hours = Array.from(hoursSet).sort((a, b) => a - b);
      res.json({ hours });
    } catch (error) {
      console.error("Error fetching available hours:", error);
      res.status(500).json({ message: "Failed to fetch available hours" });
    }
  });

  // Saved replays routes - use unified auth middleware
  app.get("/api/saved-replays", requireAuth, async (req: any, res) => {
    try {
      const userId = req.resolvedUserId;
      const savedReplays = await storage.getSavedReplays(userId);
      res.json(savedReplays);
    } catch (error) {
      console.error("Error fetching saved replays:", error);
      res.status(500).json({ message: "Failed to fetch saved replays" });
    }
  });

  app.get(
    "/api/saved-replays/details",
    requireAuth,
    async (req: any, res) => {
      try {
        const userId = req.resolvedUserId;
        const savedReplays = await storage.getSavedReplaysWithDetails(userId);
        res.json(savedReplays);
      } catch (error) {
        console.error("Error fetching saved replays details:", error);
        res.status(500).json({ message: "Failed to fetch saved replays" });
      }
    }
  );

  app.post("/api/saved-replays", requireAuth, async (req: any, res) => {
    try {
      const userId = req.resolvedUserId;
      const { replayId } = req.body;

      if (!replayId) {
        return res.status(400).json({ message: "replayId is required" });
      }

      // Check if already saved
      const isSaved = await storage.isReplaySaved(userId, replayId);
      if (isSaved) {
        return res.status(400).json({ message: "Replay already saved" });
      }

      // Check limit
      const limitSettings = await storage.getSettings(["maxSavedReplays"]);
      const maxSaved = parseInt(limitSettings.maxSavedReplays || "10");
      const currentCount = await storage.countSavedReplays(userId);
      if (currentCount >= maxSaved) {
        return res.status(400).json({ 
          message: `Limite de vídeos salvos atingido (${maxSaved}). Remova alguns vídeos para salvar novos.`,
          code: "LIMIT_REACHED"
        });
      }

      const savedReplay = await storage.saveReplay({ userId, replayId });

      // Log activity
      await storage.createActivityLog({
        userId,
        activityType: "replay_save",
        entityType: "replay",
        entityId: replayId,
        description: "Salvou um replay",
      });

      res.status(201).json(savedReplay);
    } catch (error) {
      console.error("Error saving replay:", error);
      res.status(500).json({ message: "Failed to save replay" });
    }
  });

  app.delete(
    "/api/saved-replays/:replayId",
    requireAuth,
    async (req: any, res) => {
      try {
        const userId = req.resolvedUserId;
        const { replayId } = req.params;

        await storage.unsaveReplay(userId, replayId);
        res.status(204).send();
      } catch (error) {
        console.error("Error removing saved replay:", error);
        res.status(500).json({ message: "Failed to remove saved replay" });
      }
    }
  );

  // Saved courts routes
  app.get("/api/saved-courts", requireAuth, async (req: any, res) => {
    try {
      const userId = req.resolvedUserId;
      const savedCourts = await storage.getSavedCourts(userId);
      res.json(savedCourts);
    } catch (error) {
      console.error("Error fetching saved courts:", error);
      res.status(500).json({ message: "Failed to fetch saved courts" });
    }
  });

  app.get("/api/saved-courts/details", requireAuth, async (req: any, res) => {
    try {
      const userId = req.resolvedUserId;
      const courts = await storage.getSavedCourtsWithDetails(userId);
      res.json(courts);
    } catch (error) {
      console.error("Error fetching saved courts with details:", error);
      res.status(500).json({ message: "Failed to fetch saved courts" });
    }
  });

  app.get("/api/saved-courts/:courtId/check", requireAuth, async (req: any, res) => {
    try {
      const userId = req.resolvedUserId;
      const { courtId } = req.params;
      const isSaved = await storage.isCourtSaved(userId, courtId);
      res.json({ isSaved });
    } catch (error) {
      console.error("Error checking saved court:", error);
      res.status(500).json({ message: "Failed to check saved court" });
    }
  });

  app.post("/api/saved-courts", requireAuth, async (req: any, res) => {
    try {
      const userId = req.resolvedUserId;
      const { courtId } = req.body;

      if (!courtId) {
        return res.status(400).json({ message: "courtId is required" });
      }

      const isSaved = await storage.isCourtSaved(userId, courtId);
      if (isSaved) {
        return res.status(400).json({ message: "Court already saved" });
      }

      const savedCourt = await storage.saveCourt({ userId, courtId });
      res.status(201).json(savedCourt);
    } catch (error) {
      console.error("Error saving court:", error);
      res.status(500).json({ message: "Failed to save court" });
    }
  });

  app.delete(
    "/api/saved-courts/:courtId",
    requireAuth,
    async (req: any, res) => {
      try {
        const userId = req.resolvedUserId;
        const { courtId } = req.params;

        await storage.unsaveCourt(userId, courtId);
        res.status(204).send();
      } catch (error) {
        console.error("Error removing saved court:", error);
        res.status(500).json({ message: "Failed to remove saved court" });
      }
    }
  );

  // Admin routes - protected by requireAdmin middleware
  
  // Get all users (admin only)
  app.get("/api/admin/users", requireAdmin, async (req: any, res) => {
    try {
      const users = await storage.getAllUsers();
      res.json(users.map(toSafeUser));
    } catch (error) {
      console.error("Error fetching users:", error);
      res.status(500).json({ message: "Erro ao buscar usuários" });
    }
  });

  app.get("/api/admin/sales", requireAdmin, async (req: any, res) => {
    try {
      const sales = await storage.getAllSales();
      res.json(sales);
    } catch (error) {
      console.error("Error fetching sales:", error);
      res.status(500).json({ message: "Erro ao buscar vendas" });
    }
  });

  // User purchase history
  app.get("/api/admin/users/:id/purchases", requireAdmin, async (req: any, res) => {
    try {
      const { id } = req.params;
      const purchases = await storage.getUserPurchaseHistory(id);
      res.json(purchases);
    } catch (error) {
      console.error("Error fetching user purchases:", error);
      res.status(500).json({ message: "Erro ao buscar compras do usuário" });
    }
  });

  // User activity logs
  app.get("/api/admin/users/:id/activity", requireAdmin, async (req: any, res) => {
    try {
      const { id } = req.params;
      const limit = parseInt(req.query.limit as string) || 50;
      const offset = parseInt(req.query.offset as string) || 0;
      const activities = await storage.getUserActivityLogs(id, limit, offset);
      res.json(activities);
    } catch (error) {
      console.error("Error fetching user activity:", error);
      res.status(500).json({ message: "Erro ao buscar atividades do usuário" });
    }
  });

  // All activity logs report
  app.get("/api/admin/activity-report", requireAdmin, async (req: any, res) => {
    try {
      const limit = parseInt(req.query.limit as string) || 100;
      const offset = parseInt(req.query.offset as string) || 0;
      const activityType = req.query.type as string | undefined;
      const activities = await storage.getAllActivityLogs(limit, offset, activityType);
      res.json(activities);
    } catch (error) {
      console.error("Error fetching activity report:", error);
      res.status(500).json({ message: "Erro ao buscar relatório de atividades" });
    }
  });

  app.get("/api/admin/videos", requireAdmin, async (req: any, res) => {
    try {
      const videos = await storage.getAllVideos();
      
      const videosWithSize = await Promise.all(videos.map(async (video: any) => {
        let fileSize = 0;
        if (video.videoUrl) {
          try {
            const videoPath = path.join(process.cwd(), video.videoUrl.substring(1));
            if (fs.existsSync(videoPath)) {
              const stats = fs.statSync(videoPath);
              fileSize = stats.size;
            }
          } catch (e) {
            console.error("Error getting file size:", e);
          }
        }
        return { ...video, fileSize };
      }));
      
      res.json(videosWithSize);
    } catch (error) {
      console.error("Error fetching videos:", error);
      res.status(500).json({ message: "Erro ao buscar vídeos" });
    }
  });

  app.post("/api/admin/replays/:id/ai-correction", requireAdmin, async (req: any, res) => {
    try {
      const { id } = req.params;
      const { isGoal, playType, summary } = req.body;
      if (typeof isGoal !== "boolean" || !playType || !summary) {
        return res.status(400).json({ message: "Campos obrigatórios: isGoal, playType, summary" });
      }
      await storage.updateReplayAI(id, {
        aiProcessed: "true",
        aiIsGoal: isGoal ? "true" : "false",
        aiPlayType: playType,
        aiSummary: summary,
      });
      res.json({ message: "Análise de IA corrigida com sucesso" });
    } catch (error) {
      console.error("Error updating AI correction:", error);
      res.status(500).json({ message: "Erro ao salvar correção" });
    }
  });

  app.delete("/api/admin/videos/:id", requireAdmin, async (req: any, res) => {
    try {
      const { id } = req.params;
      const replay = await storage.getReplay(id);
      
      if (!replay) {
        return res.status(404).json({ message: "Vídeo não encontrado" });
      }
      
      // Delete physical files
      if (replay.videoUrl) {
        const videoPath = path.join(process.cwd(), replay.videoUrl.substring(1));
        if (fs.existsSync(videoPath)) {
          fs.unlinkSync(videoPath);
          console.log(`Deleted video: ${videoPath}`);
        }
      }
      
      if (replay.thumbnailUrl) {
        const thumbnailPath = path.join(process.cwd(), replay.thumbnailUrl.substring(1));
        if (fs.existsSync(thumbnailPath)) {
          fs.unlinkSync(thumbnailPath);
          console.log(`Deleted thumbnail: ${thumbnailPath}`);
        }
      }
      
      // Delete saved replays references
      await storage.deleteReplay(id);
      
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting video:", error);
      res.status(500).json({ message: "Erro ao excluir vídeo" });
    }
  });

  app.delete("/api/admin/highlights/:id", requireAdmin, async (req: any, res) => {
    try {
      const { id } = req.params;
      const highlight = await storage.getHighlight(id);
      
      if (!highlight) {
        return res.status(404).json({ message: "Highlight não encontrado" });
      }
      
      // Delete physical files
      if (highlight.videoUrl) {
        const videoPath = path.join(process.cwd(), highlight.videoUrl.substring(1));
        if (fs.existsSync(videoPath)) {
          fs.unlinkSync(videoPath);
          console.log(`Deleted highlight video: ${videoPath}`);
        }
      }
      
      if (highlight.thumbnailUrl) {
        const thumbnailPath = path.join(process.cwd(), highlight.thumbnailUrl.substring(1));
        if (fs.existsSync(thumbnailPath)) {
          fs.unlinkSync(thumbnailPath);
          console.log(`Deleted highlight thumbnail: ${thumbnailPath}`);
        }
      }
      
      await storage.deleteHighlight(id);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting highlight:", error);
      res.status(500).json({ message: "Erro ao excluir highlight" });
    }
  });

  app.get("/api/admin/highlights", requireAdmin, async (req: any, res) => {
    try {
      const highlights = await storage.getAllHighlightsAdmin();
      
      const highlightsWithSize = await Promise.all(highlights.map(async (highlight: any) => {
        let fileSize = 0;
        if (highlight.videoUrl) {
          try {
            const videoPath = path.join(process.cwd(), highlight.videoUrl.substring(1));
            if (fs.existsSync(videoPath)) {
              const stats = fs.statSync(videoPath);
              fileSize = stats.size;
            }
          } catch (e) {
            console.error("Error getting file size:", e);
          }
        }
        return {
          ...highlight,
          fileSize,
        };
      }));
      
      res.json(highlightsWithSize);
    } catch (error) {
      console.error("Error fetching highlights:", error);
      res.status(500).json({ message: "Erro ao buscar highlights" });
    }
  });

  // Update user (admin only)
  app.put("/api/admin/users/:id", requireAdmin, async (req: any, res) => {
    try {
      const { id } = req.params;
      const { firstName, lastName, userType } = req.body;

      const updatedUser = await storage.updateUser(id, {
        firstName,
        lastName,
        userType,
      });

      if (!updatedUser) {
        return res.status(404).json({ message: "Usuário não encontrado" });
      }

      res.json(toSafeUser(updatedUser));
    } catch (error) {
      console.error("Error updating user:", error);
      res.status(500).json({ message: "Erro ao atualizar usuário" });
    }
  });

  // Delete user (admin only)
  app.delete("/api/admin/users/:id", requireAdmin, async (req: any, res) => {
    try {
      const { id } = req.params;
      
      // Prevent admin from deleting themselves
      if (req.resolvedUserId === id) {
        return res.status(400).json({ message: "Você não pode deletar sua própria conta" });
      }

      await storage.deleteUser(id);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting user:", error);
      res.status(500).json({ message: "Erro ao deletar usuário" });
    }
  });

  // Admin courts management
  app.get("/api/admin/courts", requireAdmin, async (req: any, res) => {
    try {
      const courts = await storage.getCourts();
      res.json(courts);
    } catch (error) {
      console.error("Error fetching courts:", error);
      res.status(500).json({ message: "Erro ao buscar quadras" });
    }
  });

  // DEPRECATED: Use POST /api/admin/courts-with-fields instead
  // This endpoint does not enforce the field/camera hierarchy
  app.post("/api/admin/courts", requireAdmin, async (req: any, res) => {
    res.status(410).json({ 
      message: "Este endpoint foi descontinuado. Use POST /api/admin/courts-with-fields",
      deprecatedEndpoint: "/api/admin/courts",
      useInstead: "/api/admin/courts-with-fields"
    });
  });

  // DEPRECATED: Use PUT /api/admin/courts-with-fields/:id instead
  // This endpoint does not enforce the field/camera hierarchy
  app.put("/api/admin/courts/:id", requireAdmin, async (req: any, res) => {
    res.status(410).json({ 
      message: "Este endpoint foi descontinuado. Use PUT /api/admin/courts-with-fields/:id",
      deprecatedEndpoint: "/api/admin/courts/:id",
      useInstead: "/api/admin/courts-with-fields/:id"
    });
  });

  app.delete("/api/admin/courts/:id", requireAdmin, async (req: any, res) => {
    try {
      const { id } = req.params;
      await storage.deleteCourt(id);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting court:", error);
      res.status(500).json({ message: "Erro ao deletar quadra" });
    }
  });

  app.patch("/api/admin/courts/:id/free-mode", requireAdmin, async (req: any, res) => {
    try {
      const { id } = req.params;
      const { isFreeMode } = req.body;
      const court = await storage.updateCourt(id, { isFreeMode: isFreeMode ? "true" : "false" });
      if (!court) return res.status(404).json({ message: "Quadra não encontrada" });
      res.json(court);
    } catch (error) {
      console.error("Error toggling free mode:", error);
      res.status(500).json({ message: "Erro ao alterar modo gratuito" });
    }
  });

  app.patch("/api/admin/courts/:id/slot-price", requireAdmin, async (req: any, res) => {
    try {
      const { id } = req.params;
      const { slotPriceCents } = req.body;
      const parsed = parseInt(slotPriceCents ?? "0", 10);
      if (isNaN(parsed) || parsed < 0) {
        return res.status(400).json({ message: "Preço inválido" });
      }
      const court = await storage.updateCourt(id, { slotPriceCents: parsed } as any);
      if (!court) return res.status(404).json({ message: "Quadra não encontrada" });
      res.json(court);
    } catch (error) {
      console.error("Error updating slot price:", error);
      res.status(500).json({ message: "Erro ao atualizar preço do horário" });
    }
  });

  // Atomic endpoints for courts with fields and cameras - ensures data integrity
  app.post("/api/admin/courts-with-fields", requireAdmin, async (req: any, res) => {
    try {
      const validation = createCourtWithFieldsSchema.safeParse(req.body);
      
      if (!validation.success) {
        const errors = validation.error.flatten();
        return res.status(400).json({ 
          message: "Dados inválidos", 
          errors: errors.fieldErrors 
        });
      }
      
      const { court, fields } = validation.data;
      
      // Create court
      const createdCourt = await storage.createCourt(court);
      
      // Create fields and cameras - if any fail, rollback the court
      try {
        const createdFields = await Promise.all(
          fields.map(async (fieldData) => {
            // Create field
            const createdField = await storage.createField({
              ...fieldData.field,
              courtId: createdCourt.id,
            });
            
            // Create cameras for this field
            const createdCameras = await Promise.all(
              fieldData.cameras.map((camera) =>
                storage.createCamera({
                  ...camera,
                  fieldId: createdField.id,
                })
              )
            );
            
            return {
              ...createdField,
              cameras: createdCameras,
            };
          })
        );
        
        res.status(201).json({
          ...createdCourt,
          fields: createdFields,
        });
      } catch (fieldError) {
        // Rollback: delete the court if fields/cameras couldn't be created
        await storage.deleteCourt(createdCourt.id);
        throw fieldError;
      }
    } catch (error) {
      console.error("Error creating court with fields:", error);
      res.status(500).json({ message: "Erro ao criar quadra com campos" });
    }
  });

  app.put("/api/admin/courts-with-fields/:id", requireAdmin, async (req: any, res) => {
    try {
      const { id } = req.params;
      const validation = createCourtWithFieldsSchema.safeParse(req.body);
      
      if (!validation.success) {
        const errors = validation.error.flatten();
        return res.status(400).json({ 
          message: "Dados inválidos", 
          errors: errors.fieldErrors 
        });
      }
      
      const { court, fields } = validation.data;

      // Preserve fields that are managed by separate endpoints (slot price, free mode)
      const existingCourt = await storage.getCourt(id);
      if (!existingCourt) {
        return res.status(404).json({ message: "Quadra não encontrada" });
      }
      const courtToUpdate = {
        ...court,
        slotPriceCents: existingCourt.slotPriceCents ?? (court as any).slotPriceCents ?? 0,
        isFreeMode: existingCourt.isFreeMode ?? court.isFreeMode,
      };

      // Update court
      const updatedCourt = await storage.updateCourt(id, courtToUpdate);
      if (!updatedCourt) {
        return res.status(404).json({ message: "Quadra não encontrada" });
      }
      
      // Get existing fields
      const existingFields = await storage.getFieldsByCourtId(id);
      
      // Delete fields that are no longer present
      const fieldsToDelete = existingFields.filter(
        (ef) => !fields.find((f: any) => f.field.id === ef.id)
      );
      await Promise.all(
        fieldsToDelete.map((field) => storage.deleteField(field.id))
      );
      
      // Update or create fields and cameras
      const updatedFields = await Promise.all(
        fields.map(async (fieldData: any) => {
          let field;
          
          if (fieldData.field.id) {
            // Update existing field
            field = await storage.updateField(fieldData.field.id, {
              name: fieldData.field.name,
              type: fieldData.field.type,
            });
          } else {
            // Create new field
            field = await storage.createField({
              courtId: id,
              name: fieldData.field.name,
              type: fieldData.field.type,
            });
          }
          
          if (!field) {
            throw new Error("Failed to update or create field");
          }
          
          // Get existing cameras for this field
          const existingCameras = await storage.getCamerasByFieldId(field.id);
          
          // Delete cameras that are no longer present
          const camerasToDelete = existingCameras.filter(
            (ec) => !fieldData.cameras.find((c: any) => c.id === ec.id)
          );
          await Promise.all(
            camerasToDelete.map((camera) => storage.deleteCamera(camera.id))
          );
          
          // Update or create cameras
          const updatedCameras = await Promise.all(
            fieldData.cameras.map((camera: any) => {
              if (camera.id) {
                // Update existing camera
                return storage.updateCamera(camera.id, {
                  cameraId: camera.cameraId,
                  name: camera.name,
                  ipAddress: camera.ipAddress,
                  isActive: camera.isActive,
                });
              } else {
                // Create new camera
                return storage.createCamera({
                  fieldId: field.id,
                  cameraId: camera.cameraId,
                  name: camera.name,
                  ipAddress: camera.ipAddress,
                  isActive: camera.isActive,
                });
              }
            })
          );
          
          return {
            ...field,
            cameras: updatedCameras.filter(Boolean),
          };
        })
      );
      
      res.json({
        ...updatedCourt,
        fields: updatedFields,
      });
    } catch (error) {
      console.error("Error updating court with fields:", error);
      res.status(500).json({ message: "Erro ao atualizar quadra com campos" });
    }
  });

  // Field CRUD routes (admin only)
  app.get("/api/admin/courts/:courtId/fields", requireAdmin, async (req: any, res) => {
    try {
      const { courtId } = req.params;
      const fields = await storage.getFieldsWithCamerasByCourtId(courtId);
      res.json(fields);
    } catch (error) {
      console.error("Error fetching fields:", error);
      res.status(500).json({ message: "Erro ao buscar campos" });
    }
  });

  app.post("/api/admin/courts/:courtId/fields", requireAdmin, async (req: any, res) => {
    try {
      const { courtId } = req.params;
      const validation = insertFieldSchema.safeParse({
        ...req.body,
        courtId,
      });
      
      if (!validation.success) {
        const errors = validation.error.flatten();
        return res.status(400).json({ 
          message: "Dados inválidos", 
          errors: errors.fieldErrors 
        });
      }
      
      const field = await storage.createField(validation.data);
      res.status(201).json(field);
    } catch (error) {
      console.error("Error creating field:", error);
      res.status(500).json({ message: "Erro ao criar campo" });
    }
  });

  app.put("/api/admin/fields/:id", requireAdmin, async (req: any, res) => {
    try {
      const { id } = req.params;
      const validation = insertFieldSchema.partial().safeParse(req.body);
      
      if (!validation.success) {
        const errors = validation.error.flatten();
        return res.status(400).json({ 
          message: "Dados inválidos", 
          errors: errors.fieldErrors 
        });
      }
      
      const field = await storage.updateField(id, validation.data);
      
      if (!field) {
        return res.status(404).json({ message: "Campo não encontrado" });
      }
      
      res.json(field);
    } catch (error) {
      console.error("Error updating field:", error);
      res.status(500).json({ message: "Erro ao atualizar campo" });
    }
  });

  app.delete("/api/admin/fields/:id", requireAdmin, async (req: any, res) => {
    try {
      const { id } = req.params;
      
      // Get field to find its court
      const field = await storage.getField(id);
      if (!field) {
        return res.status(404).json({ message: "Campo não encontrado" });
      }
      
      // Check how many fields the court has
      const courtFields = await storage.getFieldsByCourtId(field.courtId);
      
      // Prevent deletion if this is the last field
      if (courtFields.length <= 1) {
        return res.status(400).json({ 
          message: "Não é possível deletar o último campo da quadra. Uma quadra deve ter pelo menos 1 campo.",
          constraint: "minimum_fields",
          minFields: 1
        });
      }
      
      await storage.deleteField(id);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting field:", error);
      res.status(500).json({ message: "Erro ao deletar campo" });
    }
  });

  // Camera routes (admin only)
  app.get("/api/admin/fields/:fieldId/cameras", requireAdmin, async (req: any, res) => {
    try {
      const { fieldId } = req.params;
      const cameras = await storage.getCamerasByFieldId(fieldId);
      res.json(cameras);
    } catch (error) {
      console.error("Error fetching cameras:", error);
      res.status(500).json({ message: "Erro ao buscar câmeras" });
    }
  });

  app.post("/api/admin/fields/:fieldId/cameras", requireAdmin, async (req: any, res) => {
    try {
      const { fieldId } = req.params;
      const validation = insertCameraSchema.safeParse({
        ...req.body,
        fieldId,
      });
      
      if (!validation.success) {
        const errors = validation.error.flatten();
        return res.status(400).json({ 
          message: "Dados inválidos", 
          errors: errors.fieldErrors 
        });
      }
      
      const camera = await storage.createCamera(validation.data);
      res.status(201).json(camera);
    } catch (error) {
      console.error("Error creating camera:", error);
      res.status(500).json({ message: "Erro ao criar câmera" });
    }
  });

  app.put("/api/admin/cameras/:id", requireAdmin, async (req: any, res) => {
    try {
      const { id } = req.params;
      const validation = insertCameraSchema.partial().safeParse(req.body);
      
      if (!validation.success) {
        const errors = validation.error.flatten();
        return res.status(400).json({ 
          message: "Dados inválidos", 
          errors: errors.fieldErrors 
        });
      }
      
      const camera = await storage.updateCamera(id, validation.data);
      
      if (!camera) {
        return res.status(404).json({ message: "Câmera não encontrada" });
      }
      
      res.json(camera);
    } catch (error) {
      console.error("Error updating camera:", error);
      res.status(500).json({ message: "Erro ao atualizar câmera" });
    }
  });

  app.delete("/api/admin/cameras/:id", requireAdmin, async (req: any, res) => {
    try {
      const { id } = req.params;
      
      // Get camera to find its field
      const camera = await storage.getCamera(id);
      if (!camera) {
        return res.status(404).json({ message: "Câmera não encontrada" });
      }
      
      // Check how many cameras the field has
      const fieldCameras = await storage.getCamerasByFieldId(camera.fieldId);
      
      // Prevent deletion if this is the last camera
      if (fieldCameras.length <= 1) {
        return res.status(400).json({ 
          message: "Não é possível deletar a última câmera do campo. Um campo deve ter pelo menos 1 câmera.",
          constraint: "minimum_cameras",
          minCameras: 1
        });
      }
      
      await storage.deleteCamera(id);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting camera:", error);
      res.status(500).json({ message: "Erro ao deletar câmera" });
    }
  });

  // Plans routes (admin only)
  app.get("/api/admin/plans", requireAdmin, async (req: any, res) => {
    try {
      const plans = await storage.getPlans();
      res.json(plans);
    } catch (error) {
      console.error("Error fetching plans:", error);
      res.status(500).json({ message: "Erro ao buscar planos" });
    }
  });

  app.get("/api/admin/plans/:id", requireAdmin, async (req: any, res) => {
    try {
      const { id } = req.params;
      const plan = await storage.getPlan(id);
      if (!plan) {
        return res.status(404).json({ message: "Plano não encontrado" });
      }
      res.json(plan);
    } catch (error) {
      console.error("Error fetching plan:", error);
      res.status(500).json({ message: "Erro ao buscar plano" });
    }
  });

  app.post("/api/admin/plans", requireAdmin, async (req: any, res) => {
    try {
      const validation = insertPlanSchema.safeParse(req.body);
      
      if (!validation.success) {
        const errors = validation.error.flatten();
        return res.status(400).json({ 
          message: "Dados inválidos", 
          errors: errors.fieldErrors 
        });
      }
      
      const plan = await storage.createPlan(validation.data);
      res.status(201).json(plan);
    } catch (error) {
      console.error("Error creating plan:", error);
      res.status(500).json({ message: "Erro ao criar plano" });
    }
  });

  app.put("/api/admin/plans/:id", requireAdmin, async (req: any, res) => {
    try {
      const { id } = req.params;
      const validation = insertPlanSchema.partial().safeParse(req.body);
      
      if (!validation.success) {
        const errors = validation.error.flatten();
        return res.status(400).json({ 
          message: "Dados inválidos", 
          errors: errors.fieldErrors 
        });
      }
      
      const plan = await storage.updatePlan(id, validation.data);
      
      if (!plan) {
        return res.status(404).json({ message: "Plano não encontrado" });
      }
      
      res.json(plan);
    } catch (error) {
      console.error("Error updating plan:", error);
      res.status(500).json({ message: "Erro ao atualizar plano" });
    }
  });

  app.delete("/api/admin/plans/:id", requireAdmin, async (req: any, res) => {
    try {
      const { id } = req.params;
      
      const plan = await storage.getPlan(id);
      if (!plan) {
        return res.status(404).json({ message: "Plano não encontrado" });
      }
      
      await storage.deletePlan(id);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting plan:", error);
      res.status(500).json({ message: "Erro ao deletar plano" });
    }
  });

  // ============ GRANT DAILY PLANS (Admin Only) ============

  app.post("/api/admin/grant-plan", requireAdmin, async (req: any, res) => {
    try {
      const { userId, planId, selectedDate } = req.body;
      
      if (!userId || !planId || !selectedDate) {
        return res.status(400).json({ message: "userId, planId e selectedDate são obrigatórios" });
      }
      
      const user = await storage.getUser(userId);
      if (!user) {
        return res.status(404).json({ message: "Usuário não encontrado" });
      }
      
      const plan = await storage.getPlan(planId);
      if (!plan) {
        return res.status(404).json({ message: "Plano não encontrado" });
      }
      
      const date = new Date(selectedDate);
      const expiresAt = new Date(date);
      expiresAt.setDate(expiresAt.getDate() + parseInt(plan.usageDays));
      
      const userPlan = await storage.createUserPlan({
        userId,
        planId,
        selectedDate: date,
        expiresAt,
        paymentMethod: "manual_grant",
        amountPaid: "0",
      });
      
      res.status(201).json({
        message: `Plano concedido com sucesso para ${user.firstName} ${user.lastName}`,
        userPlan
      });
    } catch (error) {
      console.error("Error granting plan:", error);
      res.status(500).json({ message: "Erro ao conceder plano" });
    }
  });

  // ============ SETTINGS (Admin Only) ============

  const SMTP_SETTINGS_KEYS = ["smtpHost", "smtpPort", "smtpUser", "smtpPassword", "smtpFrom", "smtpSecure"];

  app.get("/api/admin/settings/smtp", requireAdmin, async (req: any, res) => {
    try {
      const settings = await storage.getSettings(SMTP_SETTINGS_KEYS);
      res.json(settings);
    } catch (error) {
      console.error("Error getting SMTP settings:", error);
      res.status(500).json({ message: "Erro ao buscar configurações SMTP" });
    }
  });

  app.post("/api/admin/settings/smtp", requireAdmin, async (req: any, res) => {
    try {
      const { smtpHost, smtpPort, smtpUser, smtpPassword, smtpFrom, smtpSecure } = req.body;
      
      const settingsToSave: Record<string, string> = {};
      if (smtpHost !== undefined) settingsToSave.smtpHost = smtpHost;
      if (smtpPort !== undefined) settingsToSave.smtpPort = smtpPort;
      if (smtpUser !== undefined) settingsToSave.smtpUser = smtpUser;
      if (smtpPassword !== undefined) settingsToSave.smtpPassword = smtpPassword;
      if (smtpFrom !== undefined) settingsToSave.smtpFrom = smtpFrom;
      if (smtpSecure !== undefined) settingsToSave.smtpSecure = String(smtpSecure);
      
      await storage.setSettings(settingsToSave);
      
      const updatedSettings = await storage.getSettings(SMTP_SETTINGS_KEYS);
      res.json({ message: "Configurações SMTP salvas com sucesso", settings: updatedSettings });
    } catch (error) {
      console.error("Error saving SMTP settings:", error);
      res.status(500).json({ message: "Erro ao salvar configurações SMTP" });
    }
  });

  app.post("/api/admin/settings/smtp/test", requireAdmin, async (req: any, res) => {
    try {
      const { testEmail } = req.body;
      const settings = await storage.getSettings(SMTP_SETTINGS_KEYS);
      
      if (!settings.smtpHost || !settings.smtpPort || !settings.smtpUser || !settings.smtpPassword || !settings.smtpFrom) {
        return res.status(400).json({ message: "Configure todas as opções SMTP antes de testar" });
      }
      
      if (!testEmail) {
        return res.status(400).json({ message: "Informe um email de destino para o teste" });
      }
      
      // Create transporter with configured SMTP settings
      const nodemailer = await import("nodemailer");
      const transporter = nodemailer.createTransport({
        host: settings.smtpHost,
        port: parseInt(settings.smtpPort),
        secure: parseInt(settings.smtpPort) === 465,
        auth: {
          user: settings.smtpUser,
          pass: settings.smtpPassword,
        },
      });
      
      // Send test email
      await transporter.sendMail({
        from: settings.smtpFrom,
        to: testEmail,
        subject: "Teste de Configuração SMTP - UP Sports",
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
            <h1 style="color: #333; text-align: center;">UP Sports</h1>
            <h2 style="color: #666;">Teste de Email SMTP</h2>
            <p>Este é um email de teste para verificar se as configurações SMTP estão funcionando corretamente.</p>
            <p><strong>Configurações utilizadas:</strong></p>
            <ul>
              <li>Host: ${settings.smtpHost}</li>
              <li>Porta: ${settings.smtpPort}</li>
              <li>Remetente: ${settings.smtpFrom}</li>
            </ul>
            <p style="color: #4CAF50; font-weight: bold;">As configurações SMTP estão funcionando corretamente!</p>
            <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;" />
            <p style="color: #999; font-size: 12px; text-align: center;">
              Este email foi enviado automaticamente pelo sistema UP Sports.
            </p>
          </div>
        `,
      });
      
      res.json({ message: `Email de teste enviado com sucesso para ${testEmail}!` });
    } catch (error: any) {
      console.error("Error testing SMTP:", error);
      res.status(500).json({ message: `Erro ao enviar email de teste: ${error.message}` });
    }
  });

  // ============ STRIPE SETTINGS (Admin Only) ============
  
  const STRIPE_SETTINGS_KEYS = ["stripePublicKey", "stripeSecretKey"];

  app.get("/api/admin/settings/stripe", requireAdmin, async (req: any, res) => {
    try {
      const settings = await storage.getSettings(STRIPE_SETTINGS_KEYS);
      res.json(settings);
    } catch (error) {
      console.error("Error getting Stripe settings:", error);
      res.status(500).json({ message: "Erro ao buscar configurações Stripe" });
    }
  });

  app.post("/api/admin/settings/stripe", requireAdmin, async (req: any, res) => {
    try {
      const { stripePublicKey, stripeSecretKey } = req.body;
      
      const settingsToSave: Record<string, string> = {};
      if (stripePublicKey !== undefined) settingsToSave.stripePublicKey = stripePublicKey;
      if (stripeSecretKey !== undefined) settingsToSave.stripeSecretKey = stripeSecretKey;
      
      await storage.setSettings(settingsToSave);
      
      const updatedSettings = await storage.getSettings(STRIPE_SETTINGS_KEYS);
      res.json({ message: "Configurações Stripe salvas com sucesso", settings: updatedSettings });
    } catch (error) {
      console.error("Error saving Stripe settings:", error);
      res.status(500).json({ message: "Erro ao salvar configurações Stripe" });
    }
  });

  app.post("/api/admin/settings/stripe/test", requireAdmin, async (req: any, res) => {
    try {
      const settings = await storage.getSettings(STRIPE_SETTINGS_KEYS);
      
      if (!settings.stripeSecretKey) {
        return res.status(400).json({ message: "Configure a chave secreta do Stripe antes de testar" });
      }
      
      // Try to validate by making a simple API call to Stripe
      try {
        const { default: Stripe } = await import('stripe');
        const stripe = new Stripe(settings.stripeSecretKey);
        await stripe.customers.list({ limit: 1 });
        res.json({ message: "Conexão com Stripe validada com sucesso!" });
      } catch (stripeError: any) {
        if (stripeError.message.includes('Invalid API Key')) {
          return res.status(400).json({ message: "Chave secreta do Stripe é inválida" });
        }
        throw stripeError;
      }
    } catch (error) {
      console.error("Error testing Stripe connection:", error);
      res.status(500).json({ message: "Erro ao testar conexão Stripe" });
    }
  });

  // ============ USER LIMITS (Admin Only) ============
  
  const USER_LIMITS_KEYS = ["maxSavedReplays", "maxHighlights", "maxEditedVideos"];

  app.get("/api/admin/settings/limits", requireAdmin, async (req: any, res) => {
    try {
      const settings = await storage.getSettings(USER_LIMITS_KEYS);
      res.json({
        maxSavedReplays: settings.maxSavedReplays || "10",
        maxHighlights: settings.maxHighlights || "5",
        maxEditedVideos: settings.maxEditedVideos || "10",
      });
    } catch (error) {
      console.error("Error getting user limits:", error);
      res.status(500).json({ message: "Erro ao buscar limites" });
    }
  });

  app.post("/api/admin/settings/limits", requireAdmin, async (req: any, res) => {
    try {
      const { maxSavedReplays, maxHighlights, maxEditedVideos } = req.body;
      
      const settingsToSave: Record<string, string> = {};
      
      // Validate and save each limit
      if (maxSavedReplays !== undefined) {
        const num = parseInt(String(maxSavedReplays));
        if (isNaN(num) || num < 1) {
          return res.status(400).json({ message: "Limite de vídeos salvos deve ser um número maior que 0" });
        }
        settingsToSave.maxSavedReplays = String(num);
      }
      if (maxHighlights !== undefined) {
        const num = parseInt(String(maxHighlights));
        if (isNaN(num) || num < 1) {
          return res.status(400).json({ message: "Limite de highlights deve ser um número maior que 0" });
        }
        settingsToSave.maxHighlights = String(num);
      }
      if (maxEditedVideos !== undefined) {
        const num = parseInt(String(maxEditedVideos));
        if (isNaN(num) || num < 1) {
          return res.status(400).json({ message: "Limite de vídeos editados deve ser um número maior que 0" });
        }
        settingsToSave.maxEditedVideos = String(num);
      }
      
      await storage.setSettings(settingsToSave);
      
      const updatedSettings = await storage.getSettings(USER_LIMITS_KEYS);
      res.json({ 
        message: "Limites salvos com sucesso", 
        settings: {
          maxSavedReplays: updatedSettings.maxSavedReplays || "10",
          maxHighlights: updatedSettings.maxHighlights || "5",
          maxEditedVideos: updatedSettings.maxEditedVideos || "10",
        }
      });
    } catch (error) {
      console.error("Error saving user limits:", error);
      res.status(500).json({ message: "Erro ao salvar limites" });
    }
  });

  // Public endpoint to get limits (for display in profile)
  app.get("/api/settings/limits", requireAuth, async (req: any, res) => {
    try {
      const settings = await storage.getSettings(USER_LIMITS_KEYS);
      res.json({
        maxSavedReplays: parseInt(settings.maxSavedReplays || "10"),
        maxHighlights: parseInt(settings.maxHighlights || "5"),
        maxEditedVideos: parseInt(settings.maxEditedVideos || "10"),
      });
    } catch (error) {
      console.error("Error getting user limits:", error);
      res.status(500).json({ message: "Erro ao buscar limites" });
    }
  });

  // Get user's current counts and limits
  app.get("/api/user/usage", requireAuth, async (req: any, res) => {
    try {
      const userId = req.resolvedUserId;
      const settings = await storage.getSettings(USER_LIMITS_KEYS);
      
      const [savedCount, highlightsCount, editedCount] = await Promise.all([
        storage.countSavedReplays(userId),
        storage.countUserHighlights(userId),
        storage.countUserEditedVideos(userId),
      ]);
      
      res.json({
        saved: {
          current: savedCount,
          max: parseInt(settings.maxSavedReplays || "10"),
        },
        highlights: {
          current: highlightsCount,
          max: parseInt(settings.maxHighlights || "5"),
        },
        edited: {
          current: editedCount,
          max: parseInt(settings.maxEditedVideos || "10"),
        },
      });
    } catch (error) {
      console.error("Error getting user usage:", error);
      res.status(500).json({ message: "Erro ao buscar uso" });
    }
  });

  // ============ ADVERTISEMENTS (Admin Only) ============

  app.get("/api/admin/advertisements", requireAdmin, async (req: any, res) => {
    try {
      const ads = await storage.getAdvertisements();
      res.json(ads);
    } catch (error) {
      console.error("Error fetching advertisements:", error);
      res.status(500).json({ message: "Erro ao buscar propagandas" });
    }
  });

  app.get("/api/admin/advertisements/:id", requireAdmin, async (req: any, res) => {
    try {
      const { id } = req.params;
      const ad = await storage.getAdvertisement(id);
      if (!ad) {
        return res.status(404).json({ message: "Propaganda não encontrada" });
      }
      res.json(ad);
    } catch (error) {
      console.error("Error fetching advertisement:", error);
      res.status(500).json({ message: "Erro ao buscar propaganda" });
    }
  });

  app.post("/api/admin/advertisements", requireAdmin, adImageUpload.single("image"), async (req: any, res) => {
    try {
      const file = req.file;
      if (!file) {
        return res.status(400).json({ message: "Imagem da propaganda é obrigatória" });
      }

      const imageUrl = `/uploads/ads/${file.filename}`;
      const { name, text, position, duration, displayOrder, isActive } = req.body;

      const validation = insertAdvertisementSchema.safeParse({
        name,
        imageUrl,
        text: text || null,
        position: position || "bottom-right",
        duration: duration || "5",
        displayOrder: displayOrder || "1",
        isActive: isActive || "true",
      });

      if (!validation.success) {
        const errors = validation.error.flatten();
        return res.status(400).json({ message: "Dados inválidos", errors: errors.fieldErrors });
      }

      const ad = await storage.createAdvertisement(validation.data);
      res.status(201).json(ad);
    } catch (error) {
      console.error("Error creating advertisement:", error);
      res.status(500).json({ message: "Erro ao criar propaganda" });
    }
  });

  app.put("/api/admin/advertisements/:id", requireAdmin, adImageUpload.single("image"), async (req: any, res) => {
    try {
      const { id } = req.params;
      const file = req.file;
      const { name, text, position, duration, displayOrder, isActive } = req.body;

      const existingAd = await storage.getAdvertisement(id);
      if (!existingAd) {
        return res.status(404).json({ message: "Propaganda não encontrada" });
      }

      const updateData: any = {};
      if (name !== undefined) updateData.name = name;
      if (text !== undefined) updateData.text = text;
      if (position !== undefined) updateData.position = position;
      if (duration !== undefined) updateData.duration = duration;
      if (displayOrder !== undefined) updateData.displayOrder = displayOrder;
      if (isActive !== undefined) updateData.isActive = isActive;
      if (file) {
        updateData.imageUrl = `/uploads/ads/${file.filename}`;
        if (existingAd.imageUrl && existingAd.imageUrl.startsWith('/uploads/ads/')) {
          const oldPath = path.join(process.cwd(), existingAd.imageUrl);
          if (fs.existsSync(oldPath)) {
            fs.unlinkSync(oldPath);
          }
        }
      }

      const ad = await storage.updateAdvertisement(id, updateData);
      res.json(ad);
    } catch (error) {
      console.error("Error updating advertisement:", error);
      res.status(500).json({ message: "Erro ao atualizar propaganda" });
    }
  });

  app.delete("/api/admin/advertisements/:id", requireAdmin, async (req: any, res) => {
    try {
      const { id } = req.params;
      
      const ad = await storage.getAdvertisement(id);
      if (!ad) {
        return res.status(404).json({ message: "Propaganda não encontrada" });
      }

      if (ad.imageUrl && ad.imageUrl.startsWith('/uploads/ads/')) {
        const imagePath = path.join(process.cwd(), ad.imageUrl);
        if (fs.existsSync(imagePath)) {
          fs.unlinkSync(imagePath);
        }
      }

      await storage.deleteAdvertisement(id);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting advertisement:", error);
      res.status(500).json({ message: "Erro ao deletar propaganda" });
    }
  });

  // Public endpoint for getting active ads (used in video processing)
  app.get("/api/advertisements/active", async (req: any, res) => {
    try {
      const ads = await storage.getActiveAdvertisements();
      res.json(ads);
    } catch (error) {
      console.error("Error fetching active advertisements:", error);
      res.status(500).json({ message: "Erro ao buscar propagandas ativas" });
    }
  });

  // ============ USER PLANS (Public Access for Available Plans) ============
  
  app.get("/api/plans", async (req: any, res) => {
    try {
      const plans = await storage.getPlans();
      res.json(plans);
    } catch (error) {
      console.error("Error getting plans:", error);
      res.status(500).json({ message: "Erro ao buscar planos" });
    }
  });

  // ============ USER PLANS (Authenticated) ============
  
  app.get("/api/my-plans", requireAuth, async (req: any, res) => {
    try {
      const userPlans = await storage.getUserPlans(req.resolvedUserId);
      res.json(userPlans);
    } catch (error) {
      console.error("Error getting user plans:", error);
      res.status(500).json({ message: "Erro ao buscar planos do usuário" });
    }
  });

  app.post("/api/purchase-plan", requireAuth, async (req: any, res) => {
    try {
      const { planId, selectedDate } = req.body;
      
      if (!planId || !selectedDate) {
        return res.status(400).json({ message: "Plano e data são obrigatórios" });
      }
      
      const plan = await storage.getPlan(planId);
      if (!plan) {
        return res.status(404).json({ message: "Plano não encontrado" });
      }
      
      const selected = new Date(selectedDate);
      selected.setHours(0, 0, 0, 0);
      
      const expires = new Date(selected);
      expires.setDate(expires.getDate() + Number(plan.usageDays) - 1);
      expires.setHours(23, 59, 59, 999);
      
      const existingPlan = await storage.getUserPlanForDate(req.resolvedUserId, selected);
      if (existingPlan) {
        return res.status(400).json({ 
          message: "Você já possui acesso a esta data",
          existingPlan 
        });
      }
      
      const userPlan = await storage.createUserPlan({
        userId: req.resolvedUserId,
        planId,
        selectedDate: selected,
        expiresAt: expires,
      });
      
      const planWithDetails = await storage.getUserPlans(req.resolvedUserId);
      const createdPlan = planWithDetails.find(p => p.id === userPlan.id);
      
      res.status(201).json(createdPlan || userPlan);
    } catch (error) {
      console.error("Error purchasing plan:", error);
      res.status(500).json({ message: "Erro ao comprar plano" });
    }
  });

  app.get("/api/check-access/:date", requireAuth, async (req: any, res) => {
    try {
      const { date } = req.params;
      const { courtId } = req.query;
      const checkDate = new Date(date);
      
      if (isNaN(checkDate.getTime())) {
        return res.status(400).json({ message: "Data inválida" });
      }

      // If a courtId is provided, check if that court has free mode enabled
      if (courtId) {
        const court = await storage.getCourt(courtId as string);
        if (court && court.isFreeMode === "true") {
          return res.json({ hasAccess: true, date, freeMode: true });
        }
      }
      
      const hasAccess = await storage.hasAccessToDate(req.resolvedUserId, checkDate);
      res.json({ hasAccess, date, freeMode: false });
    } catch (error) {
      console.error("Error checking access:", error);
      res.status(500).json({ message: "Erro ao verificar acesso" });
    }
  });

  // ============ SLOT ACCESS CODES ============

  // In-memory store for pending slot purchases (Stripe sessionId → metadata)
  const slotPurchaseStore = new Map<string, { courtId: string; fieldId: string | null; date: string; hour: number; userId: string; amountCents: number }>();

  app.get("/api/slot-access/check", requireAuth, async (req: any, res) => {
    try {
      const { courtId, fieldId, date, hour } = req.query;
      if (!courtId || !date || hour === undefined) {
        return res.status(400).json({ message: "Parâmetros obrigatórios: courtId, date, hour" });
      }
      const parsedHour = parseInt(hour as string, 10);
      const ac = await storage.checkUserSlotAccess(
        req.resolvedUserId,
        courtId as string,
        (fieldId as string) || null,
        date as string,
        parsedHour
      );
      res.json({ hasAccess: !!ac, code: ac?.code || null });
    } catch (error) {
      console.error("Error checking slot access:", error);
      res.status(500).json({ message: "Erro ao verificar acesso" });
    }
  });

  app.post("/api/slot-access/validate-code", requireAuth, async (req: any, res) => {
    try {
      const { code, courtId, fieldId, date, hour } = req.body;
      if (!code || !courtId || !date || hour === undefined) {
        return res.status(400).json({ message: "Código, quadra, data e horário são obrigatórios" });
      }
      const normalizedCode = (code as string).toUpperCase().replace(/\s/g, "");
      const ac = await storage.getAccessCodeByCode(normalizedCode);

      if (!ac) {
        // Not a slot code — check if it's a discount coupon
        const coupon = await storage.getCouponByCode(normalizedCode);
        if (!coupon) return res.status(404).json({ message: "Código não encontrado" });
        if (coupon.isActive !== "true") return res.status(400).json({ valid: false, message: "Cupom inativo" });
        if (coupon.expiresAt && new Date() > new Date(coupon.expiresAt)) return res.status(400).json({ valid: false, message: "Cupom expirado" });
        if (coupon.maxUses != null && coupon.usedCount >= coupon.maxUses) return res.status(400).json({ valid: false, message: "Cupom esgotado" });
        if (coupon.courtId && coupon.courtId !== courtId) return res.status(400).json({ valid: false, message: "Cupom não é válido para esta quadra" });

        const court = await storage.getCourt(courtId);
        const slotPriceCents: number = (court as any)?.slotPriceCents || 0;
        let discountCents = coupon.discountType === "percentage"
          ? Math.round(slotPriceCents * coupon.discountValue / 100)
          : coupon.discountValue;
        discountCents = Math.min(discountCents, slotPriceCents);
        const finalCents = Math.max(0, slotPriceCents - discountCents);

        return res.json({
          type: "coupon",
          coupon: { id: coupon.id, code: coupon.code, discountType: coupon.discountType, discountValue: coupon.discountValue },
          discountCents,
          finalCents,
          slotPriceCents,
        });
      }

      if (ac.status !== "active") return res.status(400).json({ message: "Código inativo" });
      if (ac.courtId !== courtId) return res.status(400).json({ message: "Código não é válido para esta quadra" });
      if (ac.accessDate !== date) return res.status(400).json({ message: "Código não é válido para esta data" });
      if (ac.startHour !== parseInt(hour as string, 10)) return res.status(400).json({ message: "Código não é válido para este horário" });
      // Grant access to this user
      await storage.grantUserSlotAccess(ac.id, req.resolvedUserId);
      res.json({ message: "Código validado com sucesso", accessCode: ac });
    } catch (error) {
      console.error("Error validating slot code:", error);
      res.status(500).json({ message: "Erro ao validar código" });
    }
  });

  app.post("/api/slot-access/purchase", requireAuth, async (req: any, res) => {
    try {
      const { courtId, fieldId, date, hour, couponCode, gameTime } = req.body;
      if (!courtId || !date || hour === undefined) {
        return res.status(400).json({ message: "Quadra, data e horário são obrigatórios" });
      }
      const court = await storage.getCourt(courtId);
      if (!court) return res.status(404).json({ message: "Quadra não encontrada" });

      let amountCents: number = (court as any).slotPriceCents || 0;
      let appliedCouponId: string | null = null;

      // Apply coupon discount if provided
      if (couponCode) {
        const normalizedCouponCode = String(couponCode).toUpperCase().replace(/\s/g, "");
        const coupon = await storage.getCouponByCode(normalizedCouponCode);
        if (coupon && coupon.isActive === "true" &&
            (!coupon.expiresAt || new Date() <= new Date(coupon.expiresAt)) &&
            (coupon.maxUses == null || coupon.usedCount < coupon.maxUses) &&
            (!coupon.courtId || coupon.courtId === courtId)) {
          let discountCents = coupon.discountType === "percentage"
            ? Math.round(amountCents * coupon.discountValue / 100)
            : coupon.discountValue;
          discountCents = Math.min(discountCents, amountCents);
          amountCents = Math.max(0, amountCents - discountCents);
          appliedCouponId = coupon.id;
        }
      }

      const parsedHour = parseInt(hour as string, 10);

      // If fully covered by coupon, grant access directly without payment
      if (amountCents === 0) {
        if ((court as any).slotPriceCents === 0 && !appliedCouponId) {
          return res.status(400).json({ message: "Preço do horário não configurado para esta quadra" });
        }
        const ac = await storage.createAccessCode({
          courtId, fieldId: fieldId || null, accessDate: date, startHour: parsedHour,
          purchasedByUserId: req.resolvedUserId, paymentId: null, paymentGateway: null,
          amountCents: 0, status: "active",
        });
        await storage.grantUserSlotAccess(ac.id, req.resolvedUserId);
        if (appliedCouponId) await storage.incrementCouponUsage(appliedCouponId);
        return res.json({ granted: true, code: ac.code, accessCode: ac });
      }

      if ((court as any).slotPriceCents === 0) return res.status(400).json({ message: "Preço do horário não configurado para esta quadra" });

      const user = await storage.getUser(req.resolvedUserId);
      if (!user) return res.status(404).json({ message: "Usuário não encontrado" });

      const baseUrl = `https://${process.env.REPLIT_DOMAINS?.split(',')[0]}`;
      // Preserve the exact HH:MM the user had selected (e.g. "19:30"), fallback to HH:00
      const returnTime = (gameTime && /^\d{2}:\d{2}$/.test(gameTime)) ? gameTime : `${String(parsedHour).padStart(2,'0')}:00`;
      const returnPath = `/courts/${courtId}?date=${date}&time=${returnTime}&fieldId=${fieldId || ""}`;

      const gwSettings = await storage.getSettings(["paymentGateway"]);
      const gateway = gwSettings.paymentGateway === "stripe" ? "stripe" : "mercadopago";

      if (gateway === "mercadopago") {
        const mpSettings = await storage.getSettings(["mpAccessToken"]);
        if (!mpSettings.mpAccessToken) return res.status(400).json({ message: "Access Token do Mercado Pago não configurado" });
        const { MercadoPagoConfig, Preference } = await import("mercadopago");
        const { mpPreferenceStore } = await import("./mercadopagoClient");
        const client = new MercadoPagoConfig({ accessToken: mpSettings.mpAccessToken });
        const preferenceClient = new Preference(client);
        const preference = await preferenceClient.create({
          body: {
            items: [{ id: courtId, title: `Acesso ao horário ${parsedHour}h - ${court.name}`, description: `${date} ${parsedHour}:00`, quantity: 1, unit_price: amountCents / 100, currency_id: "BRL" }],
            payer: { email: user.email },
            back_urls: { success: `${baseUrl}${returnPath}&slot_payment_id=PAYMENT_ID`, failure: `${baseUrl}/checkout/cancel`, pending: `${baseUrl}${returnPath}&slot_payment_id=PAYMENT_ID` },
            auto_return: "approved",
            external_reference: `slot:${req.resolvedUserId}:${courtId}:${date}:${parsedHour}`,
            notification_url: `${baseUrl}/api/mp/webhook`,
          },
        });
        const prefId = preference.id!;
        mpPreferenceStore.set(prefId, { userId: req.resolvedUserId, planId: "", selectedDate: date, replayId: "", courtId, fieldId: fieldId || "", gameTime: `${parsedHour}:00`, slotHour: parsedHour, amountCents });
        return res.json({ url: preference.init_point, sessionId: prefId, gateway: "mercadopago" });
      }

      // Stripe flow
      const stripe = await getStripeInstance();
      const session = await stripe.checkout.sessions.create({
        payment_method_types: ["card"],
        line_items: [{ price_data: { currency: "brl", product_data: { name: `Horário ${parsedHour}h - ${court.name}`, description: `Acesso aos replays de ${date} às ${parsedHour}:00` }, unit_amount: amountCents }, quantity: 1 }],
        mode: "payment",
        success_url: `${baseUrl}${returnPath}&slot_session={CHECKOUT_SESSION_ID}`,
        cancel_url: `${baseUrl}/checkout/cancel`,
        customer_email: user.email,
        metadata: { type: "slot_access", userId: req.resolvedUserId, courtId, fieldId: fieldId || "", date, hour: String(parsedHour), amountCents: String(amountCents) },
      });

      slotPurchaseStore.set(session.id, { courtId, fieldId: fieldId || null, date, hour: parsedHour, userId: req.resolvedUserId, amountCents });
      res.json({ url: session.url, sessionId: session.id, gateway: "stripe" });
    } catch (error) {
      console.error("Error creating slot purchase:", error);
      res.status(500).json({ message: "Erro ao criar pagamento" });
    }
  });

  app.get("/api/slot-access/verify-purchase", requireAuth, async (req: any, res) => {
    try {
      const { session_id, payment_id, gateway } = req.query;

      if (payment_id) {
        // Mercado Pago verification
        const mpSettings = await storage.getSettings(["mpAccessToken"]);
        if (!mpSettings.mpAccessToken) return res.status(400).json({ message: "MP não configurado" });
        const { MercadoPagoConfig, Payment } = await import("mercadopago");
        const { mpPreferenceStore } = await import("./mercadopagoClient");
        const client = new MercadoPagoConfig({ accessToken: mpSettings.mpAccessToken });
        const paymentClient = new Payment(client);
        const payment = await paymentClient.get({ id: payment_id as string });
        if (payment.status !== "approved") return res.status(402).json({ message: "Pagamento não aprovado" });

        // Find metadata from external_reference
        const ref = payment.external_reference || "";
        const parts = ref.split(":");
        if (parts[0] !== "slot" || parts.length < 5) return res.status(400).json({ message: "Referência inválida" });
        const [, userId, courtId, date, hourStr] = parts;
        const hour = parseInt(hourStr, 10);
        const fieldId = (payment.metadata as any)?.fieldId || null;
        const amountCents = Math.round((payment.transaction_amount || 0) * 100);

        let ac = await storage.getAccessCodeByPaymentId(payment_id as string);
        if (!ac) {
          ac = await storage.createAccessCode({ courtId, fieldId, accessDate: date, startHour: hour, purchasedByUserId: userId, paymentId: payment_id as string, paymentGateway: "mercadopago", amountCents, status: "active" });
        }
        await storage.grantUserSlotAccess(ac.id, req.resolvedUserId);
        return res.json({ code: ac.code, accessCode: ac });
      }

      if (session_id) {
        // Stripe verification
        const stripe = await getStripeInstance();
        const session = await stripe.checkout.sessions.retrieve(session_id as string);
        if (session.payment_status !== "paid") return res.status(402).json({ message: "Pagamento não concluído" });

        const meta = session.metadata || {};
        const courtId = meta.courtId;
        const fieldId = meta.fieldId || null;
        const date = meta.date;
        const hour = parseInt(meta.hour || "0", 10);
        const userId = meta.userId || req.resolvedUserId;
        const amountCents = parseInt(meta.amountCents || "0", 10);

        if (!courtId || !date) return res.status(400).json({ message: "Metadados de sessão inválidos" });

        let ac = await storage.getAccessCodeByPaymentId(session_id as string);
        if (!ac) {
          ac = await storage.createAccessCode({ courtId, fieldId, accessDate: date, startHour: hour, purchasedByUserId: userId, paymentId: session_id as string, paymentGateway: "stripe", amountCents, status: "active" });
        }
        await storage.grantUserSlotAccess(ac.id, req.resolvedUserId);
        return res.json({ code: ac.code, accessCode: ac });
      }

      return res.status(400).json({ message: "session_id ou payment_id é obrigatório" });
    } catch (error) {
      console.error("Error verifying slot purchase:", error);
      res.status(500).json({ message: "Erro ao verificar compra" });
    }
  });

  app.get("/api/slot-access/my-codes", requireAuth, async (req: any, res) => {
    try {
      const codes = await storage.getUserAccessCodes(req.resolvedUserId);
      res.json(codes);
    } catch (error) {
      res.status(500).json({ message: "Erro ao buscar códigos" });
    }
  });

  // ============ GATEWAY SELECTOR (Admin Only) ============

  const GATEWAY_KEYS = ["paymentGateway"];
  const MP_SETTINGS_KEYS_ROUTES = ["mpAccessToken", "mpPublicKey"];

  app.get("/api/admin/settings/gateway", requireAdmin, async (_req, res) => {
    try {
      const settings = await storage.getSettings(GATEWAY_KEYS);
      res.json({ paymentGateway: settings.paymentGateway || "mercadopago" });
    } catch (error) {
      res.status(500).json({ message: "Erro ao buscar gateway ativo" });
    }
  });

  app.post("/api/admin/settings/gateway", requireAdmin, async (req, res) => {
    try {
      const { paymentGateway } = req.body;
      if (!["stripe", "mercadopago"].includes(paymentGateway)) {
        return res.status(400).json({ message: "Gateway inválido" });
      }
      await storage.setSettings({ paymentGateway });
      res.json({ message: "Gateway atualizado com sucesso", paymentGateway });
    } catch (error) {
      res.status(500).json({ message: "Erro ao salvar gateway" });
    }
  });

  // Public: frontend needs to know which gateway is active to show correct UI
  app.get("/api/payment/gateway-info", async (_req, res) => {
    try {
      const settings = await storage.getSettings([...GATEWAY_KEYS, ...MP_SETTINGS_KEYS_ROUTES]);
      const gateway = settings.paymentGateway || "mercadopago";
      res.json({ gateway, mpPublicKey: settings.mpPublicKey || null });
    } catch (error) {
      res.status(500).json({ message: "Erro ao buscar informações de gateway" });
    }
  });

  // ============ MERCADO PAGO SETTINGS (Admin Only) ============

  app.get("/api/admin/settings/mercadopago", requireAdmin, async (_req, res) => {
    try {
      const settings = await storage.getSettings(MP_SETTINGS_KEYS_ROUTES);
      res.json({
        mpAccessToken: settings.mpAccessToken || null,
        mpPublicKey: settings.mpPublicKey || null,
      });
    } catch (error) {
      res.status(500).json({ message: "Erro ao buscar configurações Mercado Pago" });
    }
  });

  app.post("/api/admin/settings/mercadopago", requireAdmin, async (req, res) => {
    try {
      const { mpAccessToken, mpPublicKey } = req.body;
      const toSave: Record<string, string> = {};
      if (mpAccessToken !== undefined) toSave.mpAccessToken = mpAccessToken;
      if (mpPublicKey !== undefined) toSave.mpPublicKey = mpPublicKey;
      await storage.setSettings(toSave);
      const updated = await storage.getSettings(MP_SETTINGS_KEYS_ROUTES);
      res.json({ message: "Configurações Mercado Pago salvas com sucesso", settings: updated });
    } catch (error) {
      res.status(500).json({ message: "Erro ao salvar configurações Mercado Pago" });
    }
  });

  app.post("/api/admin/settings/mercadopago/test", requireAdmin, async (_req, res) => {
    try {
      const settings = await storage.getSettings(MP_SETTINGS_KEYS_ROUTES);
      if (!settings.mpAccessToken) {
        return res.status(400).json({ message: "Configure o Access Token antes de testar" });
      }
      const { MercadoPagoConfig, Payment } = await import("mercadopago");
      const client = new MercadoPagoConfig({ accessToken: settings.mpAccessToken });
      const payment = new Payment(client);
      // Simple search to validate credentials
      await payment.search({ options: { limit: 1 } });
      res.json({ message: "Conexão com Mercado Pago validada com sucesso!" });
    } catch (err: any) {
      if (err?.cause?.[0]?.code === 401 || err?.message?.includes("401") || err?.message?.includes("Unauthorized") || err?.message?.includes("invalid_token")) {
        return res.status(400).json({ message: "Access Token inválido ou sem permissão" });
      }
      // MP may throw on empty results which is still a valid credential
      res.json({ message: "Conexão com Mercado Pago validada com sucesso!" });
    }
  });

  // Helper function to get Stripe instance from database settings
  async function getStripeInstance() {
    const stripeSettings = await storage.getSettings(STRIPE_SETTINGS_KEYS);
    if (!stripeSettings.stripeSecretKey) {
      throw new Error("Configuração Stripe não disponível");
    }
    const { default: Stripe } = await import('stripe');
    return new Stripe(stripeSettings.stripeSecretKey);
  }

  // ============ CHECKOUT (Stripe or Mercado Pago) ============

  app.post("/api/create-checkout-session", requireAuth, async (req: any, res) => {
    try {
      const { planId, selectedDate, replayId, courtId, fieldId, gameTime, couponCode } = req.body;

      if (!planId || !selectedDate) {
        return res.status(400).json({ message: "Plano e data são obrigatórios" });
      }

      const plan = await storage.getPlan(planId);
      if (!plan) {
        return res.status(404).json({ message: "Plano não encontrado" });
      }

      const selected = new Date(selectedDate);
      selected.setHours(0, 0, 0, 0);

      const existingPlan = await storage.getUserPlanForDate(req.resolvedUserId, selected);
      if (existingPlan) {
        return res.status(400).json({ message: "Você já possui acesso a esta data", existingPlan });
      }

      const user = await storage.getUser(req.resolvedUserId);
      if (!user) {
        return res.status(404).json({ message: "Usuário não encontrado" });
      }

      const baseUrl = `https://${process.env.REPLIT_DOMAINS?.split(',')[0]}`;

      // Determine active gateway
      const gwSettings = await storage.getSettings(["paymentGateway"]);
      const gateway = gwSettings.paymentGateway === "stripe" ? "stripe" : "mercadopago";

      if (gateway === "mercadopago") {
        // ---- Mercado Pago flow ----
        const mpSettings = await storage.getSettings(["mpAccessToken"]);
        if (!mpSettings.mpAccessToken) {
          return res.status(400).json({ message: "Access Token do Mercado Pago não configurado" });
        }
        const { MercadoPagoConfig, Preference } = await import("mercadopago");
        const { mpPreferenceStore } = await import("./mercadopagoClient");
        const client = new MercadoPagoConfig({ accessToken: mpSettings.mpAccessToken });
        const preferenceClient = new Preference(client);

        const preference = await preferenceClient.create({
          body: {
            items: [
              {
                id: planId,
                title: plan.name,
                description: `Acesso aos replays de ${selected.toLocaleDateString("pt-BR")} por ${plan.usageDays} dia(s)`,
                quantity: 1,
                unit_price: Number(plan.cost),
                currency_id: "BRL",
              },
            ],
            payer: { email: user.email },
            back_urls: {
              success: `${baseUrl}/checkout/success`,
              failure: `${baseUrl}/checkout/cancel`,
              pending: `${baseUrl}/checkout/success`,
            },
            auto_return: "approved",
            external_reference: req.resolvedUserId,
            notification_url: `${baseUrl}/api/mp/webhook`,
          },
        });

        const prefId = preference.id!;
        // Store metadata for verification
        mpPreferenceStore.set(prefId, {
          userId: req.resolvedUserId,
          planId,
          selectedDate: selected.toISOString(),
          replayId: replayId || "",
          courtId: courtId || "",
          fieldId: fieldId || "",
          gameTime: gameTime || "",
        });

        return res.json({ url: preference.init_point, sessionId: prefId, gateway: "mercadopago" });
      }

      // ---- Stripe flow ----
      const stripe = await getStripeInstance();

      // Validate coupon if provided
      let appliedCouponId = "";
      let unitAmountCents = Math.round(Number(plan.cost) * 100);
      if (couponCode) {
        const coupon = await storage.getCouponByCode(couponCode);
        if (coupon && coupon.isActive === "true" && (!coupon.expiresAt || new Date() <= new Date(coupon.expiresAt)) && (coupon.maxUses == null || coupon.usedCount < coupon.maxUses) && (!coupon.courtId || !courtId || coupon.courtId === courtId)) {
          let discountCents = coupon.discountType === "percentage" ? Math.round(unitAmountCents * coupon.discountValue / 100) : coupon.discountValue;
          discountCents = Math.min(discountCents, unitAmountCents);
          unitAmountCents = Math.max(0, unitAmountCents - discountCents);
          appliedCouponId = coupon.id;
        }
      }

      const session = await stripe.checkout.sessions.create({
        payment_method_types: ["card"],
        line_items: [
          {
            price_data: {
              currency: "brl",
              product_data: {
                name: plan.name,
                description: `Acesso aos replays de ${selected.toLocaleDateString("pt-BR")} por ${plan.usageDays} dia(s)`,
              },
              unit_amount: unitAmountCents,
            },
            quantity: 1,
          },
        ],
        mode: "payment",
        success_url: `${baseUrl}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${baseUrl}/checkout/cancel`,
        customer_email: user.email,
        metadata: {
          userId: req.resolvedUserId,
          planId,
          selectedDate: selected.toISOString(),
          replayId: replayId || "",
          courtId: courtId || "",
          fieldId: fieldId || "",
          gameTime: gameTime || "",
          couponId: appliedCouponId,
        },
      });

      res.json({ url: session.url, sessionId: session.id, gateway: "stripe" });
    } catch (error) {
      console.error("Error creating checkout session:", error);
      res.status(500).json({ message: "Erro ao criar sessão de pagamento" });
    }
  });

  // ============ GEMINI SETTINGS (Admin Only) ============

  app.get("/api/admin/settings/gemini", requireAdmin, async (_req, res) => {
    try {
      const settings = await storage.getSettings(["geminiApiKey"]);
      res.json({ geminiApiKey: settings.geminiApiKey || null });
    } catch (error) {
      res.status(500).json({ message: "Erro ao buscar chave Gemini" });
    }
  });

  app.post("/api/admin/settings/gemini", requireAdmin, async (req, res) => {
    try {
      const { geminiApiKey } = req.body;
      if (!geminiApiKey) return res.status(400).json({ message: "Chave API obrigatória" });
      await storage.setSettings({ geminiApiKey });
      res.json({ message: "Chave Gemini salva com sucesso" });
    } catch (error) {
      res.status(500).json({ message: "Erro ao salvar chave Gemini" });
    }
  });

  app.post("/api/admin/settings/gemini/test", requireAdmin, async (_req, res) => {
    try {
      const settings = await storage.getSettings(["geminiApiKey"]);
      if (!settings.geminiApiKey) return res.status(400).json({ message: "Configure a chave API antes de testar" });
      const r = await fetch(
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent",
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-goog-api-key": settings.geminiApiKey },
          body: JSON.stringify({ contents: [{ parts: [{ text: "ping" }] }] }),
        }
      );
      if (!r.ok) {
        const err = await r.json();
        return res.status(400).json({ message: err?.error?.message || "Chave inválida ou sem permissão" });
      }
      res.json({ message: "Conexão com Gemini validada com sucesso!" });
    } catch (error) {
      res.status(500).json({ message: "Erro ao testar chave Gemini" });
    }
  });

  // ============ ADMIN: RE-ANALYZE REPLAYS WITH AI ============

  app.post("/api/admin/replays/analyze", requireAdmin, async (req, res) => {
    try {
      const { replayId } = req.body;
      const { analyzeReplayVideo } = await import("./geminiService");

      if (replayId) {
        // Analyze a specific replay
        const replay = await storage.getReplay(replayId);
        if (!replay) return res.status(404).json({ message: "Replay não encontrado" });

        res.json({ message: "Análise iniciada em segundo plano", replayId });
        setImmediate(async () => {
          try { await analyzeReplayVideo(replay.id, replay.videoUrl, storage); }
          catch (e) { console.error("[Gemini admin] Erro:", e); }
        });
      } else {
        // Analyze all unprocessed replays (max 10 per call)
        const { db } = await import("./db");
        const { replays: replaysTable } = await import("../shared/schema");
        const { eq } = await import("drizzle-orm");
        const unprocessed = await db!
          .select({ id: replaysTable.id, videoUrl: replaysTable.videoUrl })
          .from(replaysTable)
          .where(eq(replaysTable.aiProcessed, "false"))
          .limit(10);

        res.json({ message: `Análise iniciada para ${unprocessed.length} replay(s)`, count: unprocessed.length });

        setImmediate(async () => {
          for (const r of unprocessed) {
            try { await analyzeReplayVideo(r.id, r.videoUrl, storage); }
            catch (e) { console.error("[Gemini admin] Erro em", r.id, ":", e); }
          }
        });
      }
    } catch (error) {
      console.error("Error triggering AI analysis:", error);
      res.status(500).json({ message: "Erro ao iniciar análise de IA" });
    }
  });

  // ============ MERCADO PAGO VERIFY PAYMENT ============

  app.get("/api/verify-payment-mp", requireAuth, async (req: any, res) => {
    try {
      const { payment_id, preference_id } = req.query as Record<string, string>;

      if (!payment_id) {
        return res.status(400).json({ message: "payment_id não informado" });
      }

      const mpSettings = await storage.getSettings(["mpAccessToken"]);
      if (!mpSettings.mpAccessToken) {
        return res.status(400).json({ message: "Mercado Pago não configurado" });
      }

      const { MercadoPagoConfig, Payment } = await import("mercadopago");
      const { mpPreferenceStore } = await import("./mercadopagoClient");
      const client = new MercadoPagoConfig({ accessToken: mpSettings.mpAccessToken });
      const paymentClient = new Payment(client);

      const payment = await paymentClient.get({ id: Number(payment_id) });

      if (payment.status !== "approved") {
        return res.json({ success: false, message: `Pagamento com status: ${payment.status}` });
      }

      // Retrieve stored metadata
      const prefId = preference_id || (payment.order as any)?.id?.toString() || "";
      const meta = mpPreferenceStore.get(prefId) || null;

      const userId = meta?.userId || payment.external_reference || req.resolvedUserId;
      const planId = meta?.planId;
      const selectedDateStr = meta?.selectedDate;
      const replayId = meta?.replayId || null;
      const courtId = meta?.courtId || null;
      const fieldId = meta?.fieldId || null;
      const gameTime = meta?.gameTime || null;

      if (!planId || !selectedDateStr) {
        return res.json({
          success: true,
          message: "Pagamento aprovado pelo Mercado Pago!",
          redirectInfo: { replayId: null, courtId: null, fieldId: null, gameTime: null, selectedDate: null },
        });
      }

      const plan = await storage.getPlan(planId);
      if (!plan) {
        return res.status(404).json({ message: "Plano não encontrado" });
      }

      const selected = new Date(selectedDateStr);
      selected.setHours(0, 0, 0, 0);

      const existingPlan = await storage.getUserPlanForDate(userId, selected);
      const redirectInfo = {
        replayId: replayId || null,
        courtId: courtId || null,
        fieldId: fieldId || null,
        gameTime: gameTime || null,
        selectedDate: selected.toISOString().split("T")[0],
      };

      if (existingPlan) {
        if (prefId) mpPreferenceStore.delete(prefId);
        return res.json({ success: true, message: "Acesso já liberado!", userPlan: existingPlan, redirectInfo });
      }

      const expires = new Date(selected);
      expires.setDate(expires.getDate() + Number(plan.usageDays) - 1);
      expires.setHours(23, 59, 59, 999);

      const userPlan = await storage.createUserPlan({
        userId,
        planId,
        selectedDate: selected,
        expiresAt: expires,
        stripeSessionId: `mp_${payment_id}`,
        paymentMethod: "mercadopago",
        amountPaid: String(payment.transaction_amount || plan.cost),
        courtId: courtId || undefined,
        fieldId: fieldId || undefined,
      });

      if (prefId) mpPreferenceStore.delete(prefId);

      res.json({ success: true, message: "Pagamento confirmado! Acesso liberado.", userPlan, redirectInfo });
    } catch (error) {
      console.error("Error verifying MP payment:", error);
      res.status(500).json({ message: "Erro ao verificar pagamento Mercado Pago" });
    }
  });

  // MP Webhook (IPN) — optional, for background confirmation
  app.post("/api/mp/webhook", async (req, res) => {
    // Acknowledge immediately; actual verification happens on frontend redirect
    console.log("MP webhook received:", req.query, req.body);
    res.sendStatus(200);
  });

  app.get("/api/verify-payment/:sessionId", requireAuth, async (req: any, res) => {
    try {
      const { sessionId } = req.params;
      
      const stripe = await getStripeInstance();
      
      const session = await stripe.checkout.sessions.retrieve(sessionId, {
        expand: ['payment_intent.payment_method'],
      });
      
      if (session.payment_status !== 'paid') {
        return res.json({ success: false, message: "Pagamento não confirmado" });
      }
      
      const { userId, planId, selectedDate, replayId, courtId, fieldId, gameTime } = session.metadata || {};
      
      if (userId !== req.resolvedUserId) {
        return res.status(403).json({ message: "Sessão de pagamento inválida" });
      }
      
      const redirectInfo = {
        replayId: replayId || null,
        courtId: courtId || null,
        fieldId: fieldId || null,
        gameTime: gameTime || null,
        selectedDate: selectedDate ? new Date(selectedDate).toISOString().split('T')[0] : null,
      };
      
      const existingPlan = await storage.getUserPlanForDate(userId, new Date(selectedDate));
      if (existingPlan) {
        return res.json({ 
          success: true, 
          message: "Você já possui acesso a esta data",
          userPlan: existingPlan,
          redirectInfo,
        });
      }
      
      const plan = await storage.getPlan(planId);
      if (!plan) {
        return res.status(404).json({ message: "Plano não encontrado" });
      }
      
      const selected = new Date(selectedDate);
      selected.setHours(0, 0, 0, 0);
      
      const expires = new Date(selected);
      expires.setDate(expires.getDate() + Number(plan.usageDays) - 1);
      expires.setHours(23, 59, 59, 999);
      
      let paymentMethod = "card";
      const amountPaid = session.amount_total ? (session.amount_total / 100).toFixed(2) : plan.cost;
      
      try {
        const paymentIntent = session.payment_intent as any;
        if (paymentIntent?.payment_method?.type) {
          paymentMethod = paymentIntent.payment_method.type;
        }
      } catch (e) {
        console.log("Could not get payment method type, defaulting to card");
      }
      
      const userPlan = await storage.createUserPlan({
        userId,
        planId,
        selectedDate: selected,
        expiresAt: expires,
        stripeSessionId: sessionId,
        paymentMethod,
        amountPaid,
        courtId: courtId || undefined,
        fieldId: fieldId || undefined,
      });

      // Increment coupon usage if one was applied
      const couponId = (session.metadata || {}).couponId;
      if (couponId) { storage.incrementCouponUsage(couponId).catch(() => {}); }
      
      const planWithDetails = await storage.getUserPlans(userId);
      const createdPlan = planWithDetails.find(p => p.id === userPlan.id);
      
      res.json({ 
        success: true, 
        message: "Pagamento confirmado! Acesso liberado.",
        userPlan: createdPlan || userPlan,
        redirectInfo,
      });
    } catch (error) {
      console.error("Error verifying payment:", error);
      res.status(500).json({ message: "Erro ao verificar pagamento" });
    }
  });

  app.get("/api/stripe/publishable-key", async (req, res) => {
    try {
      const { getStripePublishableKey } = await import("./stripeClient");
      const publishableKey = await getStripePublishableKey();
      res.json({ publishableKey });
    } catch (error) {
      console.error("Error getting publishable key:", error);
      res.status(500).json({ message: "Erro ao obter chave do Stripe" });
    }
  });

  // ============ SUBSCRIPTION CHECKOUT ============
  
  app.post("/api/create-subscription-checkout", requireAuth, async (req: any, res) => {
    try {
      const { planId, courtId, fieldId, couponCode } = req.body;
      
      if (!planId) {
        return res.status(400).json({ message: "Plano é obrigatório" });
      }
      
      const plan = await storage.getPlan(planId);
      if (!plan) {
        return res.status(404).json({ message: "Plano não encontrado" });
      }
      
      if (plan.isRecurring !== "true") {
        return res.status(400).json({ message: "Este plano não é uma assinatura" });
      }
      
      const existingSubscription = await storage.getUserActiveSubscription(req.resolvedUserId);
      if (existingSubscription) {
        return res.status(400).json({ 
          message: "Você já possui uma assinatura ativa",
          existingSubscription 
        });
      }
      
      const stripe = await getStripeInstance();
      
      const user = await storage.getUser(req.resolvedUserId);
      if (!user) {
        return res.status(404).json({ message: "Usuário não encontrado" });
      }
      
      const baseUrl = `https://${process.env.REPLIT_DOMAINS?.split(',')[0]}`;
      
      const intervalMap: Record<string, 'day' | 'week' | 'month' | 'year'> = {
        day: 'day',
        week: 'week',
        month: 'month',
        year: 'year',
      };
      const interval = intervalMap[plan.recurringInterval || 'month'] || 'month';
      
      // Validate coupon if provided
      let appliedSubCouponId = "";
      let subUnitAmountCents = Math.round(Number(plan.cost) * 100);
      if (couponCode) {
        const coupon = await storage.getCouponByCode(couponCode);
        if (coupon && coupon.isActive === "true" && (!coupon.expiresAt || new Date() <= new Date(coupon.expiresAt)) && (coupon.maxUses == null || coupon.usedCount < coupon.maxUses) && (!coupon.courtId || !courtId || coupon.courtId === courtId)) {
          let discountCents = coupon.discountType === "percentage" ? Math.round(subUnitAmountCents * coupon.discountValue / 100) : coupon.discountValue;
          discountCents = Math.min(discountCents, subUnitAmountCents);
          subUnitAmountCents = Math.max(0, subUnitAmountCents - discountCents);
          appliedSubCouponId = coupon.id;
        }
      }

      const session = await stripe.checkout.sessions.create({
        payment_method_types: ['card'],
        line_items: [
          {
            price_data: {
              currency: 'brl',
              product_data: {
                name: plan.name,
                description: `Assinatura ${plan.recurringInterval === 'month' ? 'mensal' : plan.recurringInterval === 'year' ? 'anual' : plan.recurringInterval === 'week' ? 'semanal' : 'diária'} - acesso ilimitado aos replays`,
              },
              unit_amount: subUnitAmountCents,
              recurring: {
                interval: interval,
              },
            },
            quantity: 1,
          },
        ],
        mode: 'subscription',
        success_url: `${baseUrl}/subscription/success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${baseUrl}/subscription/cancel`,
        customer_email: user.email,
        metadata: {
          userId: req.resolvedUserId,
          planId: planId,
          courtId: courtId || "",
          fieldId: fieldId || "",
          couponId: appliedSubCouponId,
        },
      });
      
      res.json({ url: session.url, sessionId: session.id });
    } catch (error) {
      console.error("Error creating subscription checkout:", error);
      res.status(500).json({ message: "Erro ao criar sessão de assinatura" });
    }
  });

  app.get("/api/verify-subscription/:sessionId", requireAuth, async (req: any, res) => {
    try {
      const { sessionId } = req.params;
      
      const stripe = await getStripeInstance();
      
      const session = await stripe.checkout.sessions.retrieve(sessionId, {
        expand: ['subscription'],
      });
      
      if (session.status !== 'complete') {
        return res.json({ success: false, message: "Sessão não concluída" });
      }
      
      const { userId, planId, courtId, fieldId } = session.metadata || {};
      
      if (userId !== req.resolvedUserId) {
        return res.status(403).json({ message: "Sessão de assinatura inválida" });
      }
      
      const stripeSubscription = session.subscription as any;
      if (!stripeSubscription) {
        return res.status(400).json({ message: "Assinatura não encontrada" });
      }
      
      const existingSubscription = await storage.getSubscriptionByStripeId(stripeSubscription.id);
      if (existingSubscription) {
        const subscriptionWithDetails = await storage.getUserActiveSubscription(userId);
        return res.json({ 
          success: true, 
          message: "Assinatura já está ativa",
          subscription: subscriptionWithDetails,
        });
      }
      
      const plan = await storage.getPlan(planId);
      if (!plan) {
        return res.status(404).json({ message: "Plano não encontrado" });
      }
      
      const subscription = await storage.createSubscription({
        userId,
        planId,
        stripeSubscriptionId: stripeSubscription.id,
        stripeCustomerId: session.customer as string,
        status: "active",
        currentPeriodStart: new Date(stripeSubscription.current_period_start * 1000),
        currentPeriodEnd: new Date(stripeSubscription.current_period_end * 1000),
        cancelAtPeriodEnd: stripeSubscription.cancel_at_period_end ? "true" : "false",
      });

      // Increment coupon usage if one was applied
      const subCouponId = (session.metadata || {}).couponId;
      if (subCouponId) { storage.incrementCouponUsage(subCouponId).catch(() => {}); }
      
      const subscriptionWithDetails = await storage.getUserActiveSubscription(userId);
      
      res.json({ 
        success: true, 
        message: "Assinatura ativada com sucesso!",
        subscription: subscriptionWithDetails,
      });
    } catch (error) {
      console.error("Error verifying subscription:", error);
      res.status(500).json({ message: "Erro ao verificar assinatura" });
    }
  });

  app.get("/api/my-subscription", requireAuth, async (req: any, res) => {
    try {
      const subscription = await storage.getUserActiveSubscription(req.resolvedUserId);
      res.json({ subscription: subscription || null });
    } catch (error) {
      console.error("Error getting subscription:", error);
      res.status(500).json({ message: "Erro ao buscar assinatura" });
    }
  });

  app.post("/api/cancel-subscription", requireAuth, async (req: any, res) => {
    try {
      const subscription = await storage.getUserActiveSubscription(req.resolvedUserId);
      if (!subscription) {
        return res.status(404).json({ message: "Nenhuma assinatura ativa encontrada" });
      }
      
      const stripe = await getStripeInstance();
      
      await stripe.subscriptions.update(subscription.stripeSubscriptionId, {
        cancel_at_period_end: true,
      });
      
      await storage.updateSubscription(subscription.stripeSubscriptionId, {
        cancelAtPeriodEnd: "true",
      });
      
      const updatedSubscription = await storage.getUserActiveSubscription(req.resolvedUserId);
      
      res.json({ 
        success: true, 
        message: "Assinatura será cancelada ao final do período atual",
        subscription: updatedSubscription,
      });
    } catch (error) {
      console.error("Error canceling subscription:", error);
      res.status(500).json({ message: "Erro ao cancelar assinatura" });
    }
  });

  // ============ STRIPE WEBHOOKS ============
  
  app.post("/api/webhooks/stripe", express.raw({ type: 'application/json' }), async (req, res) => {
    try {
      const { getUncachableStripeClient, getStripeWebhookSecret } = await import("./stripeClient");
      const stripe = await getUncachableStripeClient();
      const webhookSecret = await getStripeWebhookSecret();
      
      let event;
      const signature = req.headers['stripe-signature'] as string;
      
      if (webhookSecret && signature) {
        try {
          event = stripe.webhooks.constructEvent(req.body, signature, webhookSecret);
        } catch (err: any) {
          console.error("Webhook signature verification failed:", err.message);
          return res.status(400).send(`Webhook Error: ${err.message}`);
        }
      } else {
        event = req.body;
      }
      
      console.log("Received Stripe webhook:", event.type);
      
      switch (event.type) {
        case 'customer.subscription.updated': {
          const subscription = event.data.object;
          await storage.updateSubscription(subscription.id, {
            status: subscription.status,
            currentPeriodStart: new Date(subscription.current_period_start * 1000),
            currentPeriodEnd: new Date(subscription.current_period_end * 1000),
            cancelAtPeriodEnd: subscription.cancel_at_period_end ? "true" : "false",
          });
          console.log("Subscription updated:", subscription.id);
          break;
        }
        
        case 'customer.subscription.deleted': {
          const subscription = event.data.object;
          await storage.cancelSubscription(subscription.id);
          console.log("Subscription canceled:", subscription.id);
          break;
        }
        
        case 'invoice.payment_succeeded': {
          const invoice = event.data.object;
          if (invoice.subscription && invoice.billing_reason === 'subscription_cycle') {
            const stripeSubscriptionId = typeof invoice.subscription === 'string' 
              ? invoice.subscription 
              : invoice.subscription.id;
            const subscription = await storage.getSubscriptionByStripeId(stripeSubscriptionId);
            if (subscription) {
              console.log("Subscription renewed:", stripeSubscriptionId);
            }
          }
          break;
        }
        
        case 'invoice.payment_failed': {
          const invoice = event.data.object;
          if (invoice.subscription) {
            const stripeSubscriptionId = typeof invoice.subscription === 'string' 
              ? invoice.subscription 
              : invoice.subscription.id;
            await storage.updateSubscription(stripeSubscriptionId, {
              status: "past_due",
            });
            console.log("Subscription payment failed:", stripeSubscriptionId);
          }
          break;
        }
        
        default:
          console.log(`Unhandled event type: ${event.type}`);
      }
      
      res.json({ received: true });
    } catch (error) {
      console.error("Error processing webhook:", error);
      res.status(500).json({ message: "Erro ao processar webhook" });
    }
  });

  // ============ HIGHLIGHTS API ============
  
  app.get("/api/highlights", requireAuth, async (req: any, res) => {
    try {
      const userId = req.resolvedUserId;
      const highlights = await storage.getUserHighlights(userId);
      res.json(highlights);
    } catch (error) {
      console.error("Error fetching highlights:", error);
      res.status(500).json({ message: "Erro ao buscar highlights" });
    }
  });

  app.get("/api/highlights/:id", requireAuth, async (req: any, res) => {
    try {
      const { id } = req.params;
      const highlight = await storage.getHighlight(id);
      
      if (!highlight) {
        return res.status(404).json({ message: "Highlight não encontrado" });
      }
      
      if (highlight.userId !== req.resolvedUserId) {
        return res.status(403).json({ message: "Acesso negado" });
      }
      
      res.json(highlight);
    } catch (error) {
      console.error("Error fetching highlight:", error);
      res.status(500).json({ message: "Erro ao buscar highlight" });
    }
  });

  app.post("/api/highlights", requireAuth, async (req: any, res) => {
    try {
      const userId = req.resolvedUserId;
      const { title, replayIds = [], editedVideoIds = [], musicTrack, includeEmojis, transitionStyle } = req.body;
      
      const totalVideos = (replayIds?.length || 0) + (editedVideoIds?.length || 0);
      if (!title || totalVideos < 2) {
        return res.status(400).json({ 
          message: "Título e pelo menos 2 vídeos são obrigatórios" 
        });
      }

      // Check if user has active premium plan - premium users have no limits
      const userPlans = await storage.getUserPlans(userId);
      const now = new Date();
      const hasActivePremiumPlan = userPlans.some(up => {
        const expiresAt = new Date(up.expiresAt);
        return expiresAt > now && up.plan?.isPremium === "true";
      });

      // Check limit only for non-premium users
      if (!hasActivePremiumPlan) {
        const limitSettings = await storage.getSettings(["maxHighlights"]);
        const maxHighlights = parseInt(limitSettings.maxHighlights || "5");
        const currentCount = await storage.countUserHighlights(userId);
        if (currentCount >= maxHighlights) {
          return res.status(400).json({ 
            message: `Limite de highlights atingido (${maxHighlights}). Remova alguns para criar novos.`,
            code: "LIMIT_REACHED"
          });
        }
      }
      
      const highlight = await storage.createHighlight({
        userId,
        title,
        replayIds: replayIds || [],
        editedVideoIds: editedVideoIds || [],
        musicTrack: musicTrack || "none",
        includeEmojis: includeEmojis ? "true" : "false",
        transitionStyle: transitionStyle || "fade",
      });

      // Log activity
      await storage.createActivityLog({
        userId,
        activityType: "highlight_create",
        entityType: "highlight",
        entityId: highlight.id,
        description: `Criou highlight "${title}"`,
      });
      
      const { highlightService } = await import("./highlightService");
      highlightService.processHighlight(highlight.id).catch(err => {
        console.error("Error processing highlight:", err);
      });
      
      res.status(201).json(highlight);
    } catch (error) {
      console.error("Error creating highlight:", error);
      res.status(500).json({ message: "Erro ao criar highlight" });
    }
  });

  app.delete("/api/highlights/:id", requireAuth, async (req: any, res) => {
    try {
      const { id } = req.params;
      const highlight = await storage.getHighlight(id);
      
      if (!highlight) {
        return res.status(404).json({ message: "Highlight não encontrado" });
      }
      
      if (highlight.userId !== req.resolvedUserId) {
        return res.status(403).json({ message: "Acesso negado" });
      }
      
      // Delete physical files from disk
      if (highlight.videoUrl) {
        const videoPath = path.join(process.cwd(), highlight.videoUrl.substring(1));
        if (fs.existsSync(videoPath)) {
          fs.unlinkSync(videoPath);
          console.log(`Deleted highlight video: ${videoPath}`);
        }
      }
      
      if (highlight.thumbnailUrl) {
        const thumbnailPath = path.join(process.cwd(), highlight.thumbnailUrl.substring(1));
        if (fs.existsSync(thumbnailPath)) {
          fs.unlinkSync(thumbnailPath);
          console.log(`Deleted highlight thumbnail: ${thumbnailPath}`);
        }
      }
      
      await storage.deleteHighlight(id);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting highlight:", error);
      res.status(500).json({ message: "Erro ao excluir highlight" });
    }
  });

  app.get("/api/highlight-video/:highlightId", requireAuth, async (req: any, res) => {
    try {
      const { highlightId } = req.params;
      const highlight = await storage.getHighlight(highlightId);
      
      if (!highlight) {
        return res.status(404).json({ message: "Highlight não encontrado" });
      }
      
      if (highlight.userId !== req.resolvedUserId) {
        return res.status(403).json({ message: "Acesso negado" });
      }
      
      if (highlight.status !== "completed" || !highlight.videoUrl) {
        return res.status(404).json({ message: "Vídeo ainda não disponível" });
      }
      
      const videoPath = path.join(process.cwd(), highlight.videoUrl.substring(1));
      
      if (!fs.existsSync(videoPath)) {
        return res.status(404).json({ message: "Arquivo de vídeo não encontrado" });
      }
      
      res.sendFile(videoPath);
    } catch (error) {
      console.error("Error serving highlight video:", error);
      res.status(500).json({ message: "Erro ao carregar vídeo" });
    }
  });

  app.get("/api/compile-replays", requireAuth, async (req: any, res) => {
    try {
      const { replayIds } = req.query;
      
      if (!replayIds) {
        return res.status(400).json({ message: "Nenhum vídeo selecionado" });
      }
      
      const ids = (replayIds as string).split(',');
      const replays = await Promise.all(ids.map(id => storage.getReplay(id)));
      const validReplays = replays.filter(Boolean);
      
      if (validReplays.length === 0) {
        return res.status(404).json({ message: "Nenhum vídeo encontrado" });
      }
      
      // If only one video, return it directly
      if (validReplays.length === 1) {
        const videoPath = path.join(process.cwd(), validReplays[0].videoUrl?.substring(1) || '');
        if (videoPath && fs.existsSync(videoPath)) {
          return res.download(videoPath, `replay-${validReplays[0].id}.mp4`);
        }
      }
      
      // For multiple videos, concatenate using FFmpeg
      const ffmpegPath = 'ffmpeg';
      const outputDir = path.join(process.cwd(), 'uploads', 'compilations');
      
      if (!fs.existsSync(outputDir)) {
        fs.mkdirSync(outputDir, { recursive: true });
      }
      
      const outputFileName = `compilation-${nanoid(10)}.mp4`;
      const outputPath = path.join(outputDir, outputFileName);
      const concatListPath = path.join(outputDir, `concat-${nanoid(10)}.txt`);
      
      // Create concat demuxer file
      const concatList = validReplays
        .filter(r => r?.videoUrl)
        .map(r => `file '${path.join(process.cwd(), r.videoUrl?.substring(1) || '')}'`)
        .join('\n');
      
      fs.writeFileSync(concatListPath, concatList);
      
      try {
        execSync(`${ffmpegPath} -f concat -safe 0 -i "${concatListPath}" -c copy -y "${outputPath}"`, { stdio: 'pipe' });
        
        res.download(outputPath, `replays-compilation.mp4`, () => {
          // Clean up temp files
          try {
            fs.unlinkSync(concatListPath);
            fs.unlinkSync(outputPath);
          } catch (e) {
            console.error("Erro ao limpar arquivos temporários:", e);
          }
        });
      } catch (error) {
        fs.unlinkSync(concatListPath);
        console.error("FFmpeg error:", error);
        res.status(500).json({ message: "Erro ao compilar vídeos" });
      }
    } catch (error) {
      console.error("Error compiling replays:", error);
      res.status(500).json({ message: "Erro ao compilar vídeos" });
    }
  });

  // ============ EDITED VIDEOS API ============

  app.get("/api/edited-videos", requireAuth, async (req: any, res) => {
    try {
      const userId = req.resolvedUserId;
      const editedVideos = await storage.getUserEditedVideos(userId);
      res.json(editedVideos);
    } catch (error) {
      console.error("Error fetching edited videos:", error);
      res.status(500).json({ message: "Erro ao buscar vídeos editados" });
    }
  });

  app.post("/api/edited-videos", requireAuth, async (req: any, res) => {
    try {
      const userId = req.resolvedUserId;
      const { replayId, title, trimStart, trimEnd, filter, effects } = req.body;
      
      if (!replayId || !title) {
        return res.status(400).json({ 
          message: "Replay e título são obrigatórios" 
        });
      }

      // Check limit
      const limitSettings = await storage.getSettings(["maxEditedVideos"]);
      const maxEdited = parseInt(limitSettings.maxEditedVideos || "10");
      const currentCount = await storage.countUserEditedVideos(userId);
      if (currentCount >= maxEdited) {
        return res.status(400).json({ 
          message: `Limite de vídeos editados atingido (${maxEdited}). Remova alguns para criar novos.`,
          code: "LIMIT_REACHED"
        });
      }
      
      const editedVideo = await storage.createEditedVideo({
        userId,
        replayId,
        title,
        trimStart: trimStart || "0",
        trimEnd,
        filter: filter || "none",
        effects: effects || [],
      });

      // Log activity
      await storage.createActivityLog({
        userId,
        activityType: "video_edit",
        entityType: "edited_video",
        entityId: editedVideo.id,
        description: `Editou vídeo "${title}"`,
      });
      
      // Process the video asynchronously
      processEditedVideo(editedVideo.id).catch(err => {
        console.error("Error processing edited video:", err);
      });
      
      res.status(201).json(editedVideo);
    } catch (error) {
      console.error("Error creating edited video:", error);
      res.status(500).json({ message: "Erro ao criar vídeo editado" });
    }
  });

  // Stream edited video file
  app.get("/api/edited-video/:id", requireAuth, async (req: any, res) => {
    try {
      const { id } = req.params;
      const video = await storage.getEditedVideo(id);
      
      if (!video) {
        return res.status(404).json({ message: "Vídeo editado não encontrado" });
      }
      
      if (video.userId !== req.resolvedUserId) {
        return res.status(403).json({ message: "Acesso negado" });
      }
      
      if (video.status !== "completed" || !video.videoUrl) {
        return res.status(404).json({ message: "Vídeo ainda não disponível" });
      }
      
      const videoPath = path.join(process.cwd(), video.videoUrl.substring(1));
      
      if (!fs.existsSync(videoPath)) {
        return res.status(404).json({ message: "Arquivo de vídeo não encontrado" });
      }
      
      res.sendFile(videoPath);
    } catch (error) {
      console.error("Error serving edited video:", error);
      res.status(500).json({ message: "Erro ao carregar vídeo" });
    }
  });

  app.delete("/api/edited-videos/:id", requireAuth, async (req: any, res) => {
    try {
      const { id } = req.params;
      const video = await storage.getEditedVideo(id);
      
      if (!video) {
        return res.status(404).json({ message: "Vídeo editado não encontrado" });
      }
      
      if (video.userId !== req.resolvedUserId) {
        return res.status(403).json({ message: "Acesso negado" });
      }
      
      // Delete physical files
      if (video.videoUrl) {
        const videoPath = path.join(process.cwd(), video.videoUrl.substring(1));
        if (fs.existsSync(videoPath)) {
          fs.unlinkSync(videoPath);
        }
      }
      
      await storage.deleteEditedVideo(id);
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting edited video:", error);
      res.status(500).json({ message: "Erro ao excluir vídeo editado" });
    }
  });

  // Video editing processor
  async function processEditedVideo(editedVideoId: string) {
    const ffmpegPath = 'ffmpeg';
    const ffprobePath = 'ffprobe';
    
    try {
      const video = await storage.getEditedVideo(editedVideoId);
      if (!video) return;
      
      await storage.updateEditedVideo(editedVideoId, { status: "processing" });
      
      const replay = await storage.getReplay(video.replayId);
      if (!replay?.videoUrl) {
        await storage.updateEditedVideo(editedVideoId, { 
          status: "failed", 
          errorMessage: "Vídeo original não encontrado" 
        });
        return;
      }
      
      const inputPath = path.join(process.cwd(), replay.videoUrl.substring(1));
      const outputDir = path.join(process.cwd(), "uploads", "edited");
      if (!fs.existsSync(outputDir)) {
        fs.mkdirSync(outputDir, { recursive: true });
      }
      
      const outputFilename = `edited-${editedVideoId}-${Date.now()}.mp4`;
      const outputPath = path.join(outputDir, outputFilename);
      const thumbnailPath = path.join(outputDir, `thumb-${editedVideoId}.jpg`);
      
      // Build FFmpeg filter chain
      let filterChain = "";
      const trimStart = parseFloat(video.trimStart || "0");
      const trimEnd = video.trimEnd ? parseFloat(video.trimEnd) : undefined;
      
      // Add filter based on selection
      switch (video.filter) {
        case "grayscale":
          filterChain = "colorchannelmixer=.3:.4:.3:0:.3:.4:.3:0:.3:.4:.3";
          break;
        case "sepia":
          filterChain = "colorchannelmixer=.393:.769:.189:0:.349:.686:.168:0:.272:.534:.131";
          break;
        case "high_contrast":
          filterChain = "eq=contrast=1.5:brightness=0.05";
          break;
        case "vivid":
          filterChain = "eq=saturation=1.5";
          break;
        case "vintage":
          filterChain = "curves=vintage";
          break;
        case "cool":
          filterChain = "colorbalance=rs=-0.1:gs=0:bs=0.1:rm=-0.1:gm=0:bm=0.1";
          break;
        case "warm":
          filterChain = "colorbalance=rs=0.1:gs=0:bs=-0.1:rm=0.1:gm=0:bm=-0.1";
          break;
        default:
          filterChain = "";
      }
      
      // Build FFmpeg command
      let ffmpegCmd = `${ffmpegPath} -i "${inputPath}"`;
      
      // Add trim options
      ffmpegCmd += ` -ss ${trimStart}`;
      if (trimEnd) {
        ffmpegCmd += ` -to ${trimEnd}`;
      }
      
      // Add filter if present
      if (filterChain) {
        ffmpegCmd += ` -vf "${filterChain}"`;
      }
      
      // Output options
      ffmpegCmd += ` -c:v libx264 -preset fast -crf 23 -c:a aac -b:a 128k -y "${outputPath}"`;
      
      console.log("Processing edited video:", ffmpegCmd);
      
      try {
        execSync(ffmpegCmd, { stdio: 'pipe' });
        
        // Generate thumbnail
        const thumbCmd = `${ffmpegPath} -i "${outputPath}" -ss 1 -vframes 1 -vf "scale=320:-1" -y "${thumbnailPath}"`;
        execSync(thumbCmd, { stdio: 'pipe' });
        
        // Calculate duration
        const probeCmd = `${ffprobePath} -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${outputPath}"`;
        const durationOutput = execSync(probeCmd, { encoding: 'utf-8' }).trim();
        const duration = parseFloat(durationOutput);
        const durationStr = `${Math.floor(duration / 60)}:${Math.floor(duration % 60).toString().padStart(2, '0')}`;
        
        await storage.updateEditedVideo(editedVideoId, {
          status: "completed",
          videoUrl: `/uploads/edited/${outputFilename}`,
          thumbnailUrl: `/uploads/edited/thumb-${editedVideoId}.jpg`,
          duration: durationStr,
          completedAt: new Date(),
        });
        
        console.log(`Edited video completed: ${editedVideoId}`);
      } catch (error: any) {
        console.error("FFmpeg error:", error.message);
        await storage.updateEditedVideo(editedVideoId, {
          status: "failed",
          errorMessage: error.message || "Erro ao processar vídeo",
        });
      }
    } catch (error: any) {
      console.error("Error processing edited video:", error);
      await storage.updateEditedVideo(editedVideoId, {
        status: "failed",
        errorMessage: error.message || "Erro desconhecido",
      });
    }
  }

  // ── STARTUP: processar replays com ai_processed=false ─────────────────────
  // Roda 5s depois do startup para não atrasar o servidor
  setTimeout(async () => {
    try {
      const { db } = await import("./db");
      const { replays: replaysTable } = await import("../shared/schema");
      const { eq } = await import("drizzle-orm");
      const { analyzeReplayVideo } = await import("./geminiService");

      const pending = await db!
        .select({ id: replaysTable.id, videoUrl: replaysTable.videoUrl })
        .from(replaysTable)
        .where(eq(replaysTable.aiProcessed, "false"))
        .limit(20);

      if (pending.length === 0) {
        console.log("[Gemini] Nenhum replay pendente de análise.");
        return;
      }

      console.log(`[Gemini] ${pending.length} replay(s) pendentes. Iniciando análise em background...`);
      for (const r of pending) {
        try {
          await analyzeReplayVideo(r.id, r.videoUrl, storage);
        } catch (e) {
          console.error("[Gemini] Erro ao analisar replay no startup:", r.id, e);
        }
      }
      console.log("[Gemini] Análise de startup concluída.");
    } catch (e) {
      console.error("[Gemini] Erro no job de startup:", e);
    }
  }, 5000);

  // ── Replay Classifications ──────────────────────────────────────────────────
  // GET /api/replays/:id/classifications — counts + caller's pick
  app.get("/api/replays/:id/classifications", async (req: any, res) => {
    try {
      const { id } = req.params;
      const counts = await storage.getReplayClassificationCounts(id);
      const userId = await resolveUserId(req);
      const userPick = userId ? await storage.getUserClassification(userId, id) : undefined;
      res.json({ counts, userClassification: userPick?.classification ?? null });
    } catch (err) {
      console.error("Error fetching classifications:", err);
      res.status(500).json({ message: "Erro ao buscar classificações" });
    }
  });

  // POST /api/replays/:id/classify — set or toggle off
  app.post("/api/replays/:id/classify", async (req: any, res) => {
    try {
      const userId = await resolveUserId(req);
      if (!userId) return res.status(401).json({ message: "Não autorizado" });
      const { id } = req.params;
      const { classification } = req.body;
      const valid = ["gol", "golaco", "boa_jogada", "bizarro", "jogada_forte", "defesaca"];
      if (!valid.includes(classification)) return res.status(400).json({ message: "Classificação inválida" });

      const existing = await storage.getUserClassification(userId, id);
      if (existing?.classification === classification) {
        await storage.removeClassification(userId, id);
        const counts = await storage.getReplayClassificationCounts(id);
        return res.json({ counts, userClassification: null });
      }

      await storage.classifyReplay(userId, id, classification);
      const counts = await storage.getReplayClassificationCounts(id);
      res.json({ counts, userClassification: classification });
    } catch (err) {
      console.error("Error classifying replay:", err);
      res.status(500).json({ message: "Erro ao classificar replay" });
    }
  });

  // POST /api/replays/classifications/batch — counts + user picks for multiple replays
  app.post("/api/replays/classifications/batch", async (req: any, res) => {
    try {
      const { replayIds } = req.body;
      if (!Array.isArray(replayIds)) return res.status(400).json({ message: "replayIds deve ser um array" });
      const counts = await storage.getReplayClassificationCountsBatch(replayIds);
      const userId = await resolveUserId(req);
      const userPicks = userId ? await storage.getUserClassificationsBatch(userId, replayIds) : {};
      res.json({ counts, userClassifications: userPicks });
    } catch (err) {
      console.error("Error fetching batch classifications:", err);
      res.status(500).json({ message: "Erro ao buscar classificações" });
    }
  });

  // ============ COUPONS (Admin CRUD + Public validate) ============

  app.get("/api/admin/coupons", requireAdmin, async (_req, res) => {
    try {
      const all = await storage.getCoupons();
      res.json(all);
    } catch (err) {
      res.status(500).json({ message: "Erro ao buscar cupons" });
    }
  });

  app.post("/api/admin/coupons", requireAdmin, async (req, res) => {
    try {
      const { code, discountType, discountValue, courtId, expiresAt, maxUses, isActive } = req.body;
      if (!code || !discountType || discountValue == null) {
        return res.status(400).json({ message: "Código, tipo e valor são obrigatórios" });
      }
      const coupon = await storage.createCoupon({
        code: String(code).toUpperCase(),
        discountType,
        discountValue: Number(discountValue),
        courtId: courtId || null,
        expiresAt: expiresAt ? new Date(expiresAt) : null,
        maxUses: maxUses ? Number(maxUses) : null,
        isActive: isActive === false || isActive === "false" ? "false" : "true",
      });
      res.json(coupon);
    } catch (err: any) {
      if (err?.code === "23505") return res.status(400).json({ message: "Código de cupom já existe" });
      res.status(500).json({ message: "Erro ao criar cupom" });
    }
  });

  app.patch("/api/admin/coupons/:id", requireAdmin, async (req, res) => {
    try {
      const { id } = req.params;
      const { code, discountType, discountValue, courtId, expiresAt, maxUses, isActive } = req.body;
      const update: Record<string, any> = {};
      if (code != null) update.code = String(code).toUpperCase();
      if (discountType != null) update.discountType = discountType;
      if (discountValue != null) update.discountValue = Number(discountValue);
      if ("courtId" in req.body) update.courtId = courtId || null;
      if ("expiresAt" in req.body) update.expiresAt = expiresAt ? new Date(expiresAt) : null;
      if ("maxUses" in req.body) update.maxUses = maxUses ? Number(maxUses) : null;
      if (isActive != null) update.isActive = isActive === false || isActive === "false" ? "false" : "true";
      const coupon = await storage.updateCoupon(id, update);
      if (!coupon) return res.status(404).json({ message: "Cupom não encontrado" });
      res.json(coupon);
    } catch (err: any) {
      if (err?.code === "23505") return res.status(400).json({ message: "Código de cupom já existe" });
      res.status(500).json({ message: "Erro ao atualizar cupom" });
    }
  });

  app.delete("/api/admin/coupons/:id", requireAdmin, async (req, res) => {
    try {
      await storage.deleteCoupon(req.params.id);
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ message: "Erro ao excluir cupom" });
    }
  });

  // Public: validate coupon (authenticated users only)
  app.post("/api/coupons/validate", requireAuth, async (req, res) => {
    try {
      const { code, courtId, planCostCents } = req.body;
      if (!code) return res.status(400).json({ message: "Código é obrigatório" });
      const coupon = await storage.getCouponByCode(code);
      if (!coupon) return res.status(404).json({ valid: false, message: "Cupom não encontrado" });
      if (coupon.isActive !== "true") return res.status(400).json({ valid: false, message: "Cupom inativo" });
      if (coupon.expiresAt && new Date() > new Date(coupon.expiresAt)) {
        return res.status(400).json({ valid: false, message: "Cupom expirado" });
      }
      if (coupon.maxUses != null && coupon.usedCount >= coupon.maxUses) {
        return res.status(400).json({ valid: false, message: "Cupom esgotado" });
      }
      if (coupon.courtId && courtId && coupon.courtId !== courtId) {
        return res.status(400).json({ valid: false, message: "Cupom não válido para esta quadra" });
      }
      const originalCents = Number(planCostCents) || 0;
      let discountCents = 0;
      if (coupon.discountType === "percentage") {
        discountCents = Math.round(originalCents * coupon.discountValue / 100);
      } else {
        discountCents = coupon.discountValue;
      }
      discountCents = Math.min(discountCents, originalCents);
      const finalCents = Math.max(0, originalCents - discountCents);
      res.json({
        valid: true,
        coupon: { id: coupon.id, code: coupon.code, discountType: coupon.discountType, discountValue: coupon.discountValue },
        discountCents,
        finalCents,
      });
    } catch (err) {
      res.status(500).json({ message: "Erro ao validar cupom" });
    }
  });

  return httpServer;
}
