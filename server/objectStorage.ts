import { Response } from "express";
import { randomUUID } from "crypto";
import { spawn } from "child_process";
import * as fs from "fs/promises";
import * as path from "path";
import * as os from "os";

const REPLIT_SIDECAR_ENDPOINT = "http://127.0.0.1:1106";

export class ObjectNotFoundError extends Error {
  constructor() {
    super("Object not found");
    this.name = "ObjectNotFoundError";
    Object.setPrototypeOf(this, ObjectNotFoundError.prototype);
  }
}

export class ObjectStorageService {
  constructor() {}

  getPublicObjectSearchPaths(): Array<string> {
    const pathsStr = process.env.PUBLIC_OBJECT_SEARCH_PATHS || "";
    const paths = Array.from(
      new Set(
        pathsStr
          .split(",")
          .map((path) => path.trim())
          .filter((path) => path.length > 0)
      )
    );
    if (paths.length === 0) {
      throw new Error(
        "PUBLIC_OBJECT_SEARCH_PATHS not set. Create a bucket in 'Object Storage' " +
          "tool and set PUBLIC_OBJECT_SEARCH_PATHS env var (comma-separated paths)."
      );
    }
    return paths;
  }

  getPrivateObjectDir(): string {
    const dir = process.env.PRIVATE_OBJECT_DIR || "";
    if (!dir) {
      throw new Error(
        "PRIVATE_OBJECT_DIR not set. Create a bucket in 'Object Storage' " +
          "tool and set PRIVATE_OBJECT_DIR env var."
      );
    }
    return dir;
  }

  async searchPublicObject(filePath: string): Promise<{ bucketName: string; objectName: string } | null> {
    for (const searchPath of this.getPublicObjectSearchPaths()) {
      const fullPath = `${searchPath}/${filePath}`;
      const { bucketName, objectName } = parseObjectPath(fullPath);

      const exists = await this.objectExists(bucketName, objectName);
      if (exists) {
        return { bucketName, objectName };
      }
    }
    return null;
  }

  async objectExists(bucketName: string, objectName: string): Promise<boolean> {
    try {
      const signedUrl = await signObjectURL({ bucketName, objectName, method: "HEAD", ttlSec: 60 });
      const res = await fetch(signedUrl, { method: "HEAD" });
      return res.ok;
    } catch {
      return false;
    }
  }

  async downloadObject(bucketName: string, objectName: string, res: Response, cacheTtlSec: number = 3600) {
    try {
      const signedUrl = await signObjectURL({ bucketName, objectName, method: "GET", ttlSec: cacheTtlSec });
      const upstream = await fetch(signedUrl);
      if (!upstream.ok) {
        if (!res.headersSent) {
          res.status(404).json({ error: "Object not found" });
        }
        return;
      }

      const contentType = upstream.headers.get("content-type") || "application/octet-stream";
      const contentLength = upstream.headers.get("content-length");

      res.set({
        "Content-Type": contentType,
        "Cache-Control": `public, max-age=${cacheTtlSec}`,
      });
      if (contentLength) res.set("Content-Length", contentLength);

      const body = upstream.body;
      if (!body) {
        res.status(500).json({ error: "Empty response from storage" });
        return;
      }

      const { Readable } = await import("stream");
      const readable = Readable.fromWeb(body as any);
      readable.pipe(res);
    } catch (error) {
      console.error("Error downloading file:", error);
      if (!res.headersSent) {
        res.status(500).json({ error: "Error downloading file" });
      }
    }
  }

  async getObjectEntityUploadURL(): Promise<string> {
    const privateObjectDir = this.getPrivateObjectDir();
    if (!privateObjectDir) {
      throw new Error(
        "PRIVATE_OBJECT_DIR not set. Create a bucket in 'Object Storage' " +
          "tool and set PRIVATE_OBJECT_DIR env var."
      );
    }

    const objectId = randomUUID();
    const fullPath = `${privateObjectDir}/uploads/${objectId}`;
    const { bucketName, objectName } = parseObjectPath(fullPath);

    return signObjectURL({ bucketName, objectName, method: "PUT", ttlSec: 900 });
  }

  async uploadVideo(buffer: Buffer, filename: string): Promise<{ videoUrl: string; thumbnailUrl: string }> {
    const videoId = randomUUID();
    const extension = filename.split('.').pop() || 'mp4';

    const pathsStr = process.env.PUBLIC_OBJECT_SEARCH_PATHS || "";
    const paths = pathsStr.split(",").map((p) => p.trim()).filter((p) => p.length > 0);

    let videoUrl: string;
    let thumbnailUrl: string;

    if (paths.length > 0) {
      const publicPath = paths[0];
      const videoObjectPath = `${publicPath}/videos/${videoId}.${extension}`;
      const thumbnailObjectPath = `${publicPath}/thumbnails/${videoId}.jpg`;

      const { bucketName: videoBucket, objectName: videoObjectName } = parseObjectPath(videoObjectPath);

      const videoSignedUrl = await signObjectURL({ bucketName: videoBucket, objectName: videoObjectName, method: "PUT", ttlSec: 900 });
      const uploadRes = await fetch(videoSignedUrl, {
        method: "PUT",
        body: buffer,
        headers: { "Content-Type": `video/${extension}` },
      });
      if (!uploadRes.ok) {
        throw new Error(`Failed to upload video: ${uploadRes.status}`);
      }

      videoUrl = `/public-objects/videos/${videoId}.${extension}`;

      try {
        const thumbnailBuffer = await this.generateThumbnail(buffer);
        const { bucketName: thumbBucket, objectName: thumbObjectName } = parseObjectPath(thumbnailObjectPath);
        const thumbSignedUrl = await signObjectURL({ bucketName: thumbBucket, objectName: thumbObjectName, method: "PUT", ttlSec: 900 });
        await fetch(thumbSignedUrl, {
          method: "PUT",
          body: thumbnailBuffer,
          headers: { "Content-Type": "image/jpeg" },
        });
        thumbnailUrl = `/public-objects/thumbnails/${videoId}.jpg`;
      } catch (thumbError) {
        console.error("Error generating thumbnail:", thumbError);
        thumbnailUrl = "";
      }
    } else {
      const uploadsDir = path.join(process.cwd(), 'uploads', 'videos');
      const thumbnailsDir = path.join(process.cwd(), 'uploads', 'thumbnails');
      await fs.mkdir(uploadsDir, { recursive: true });
      await fs.mkdir(thumbnailsDir, { recursive: true });

      const localVideoFilename = `${videoId}.${extension}`;
      const localVideoPath = path.join(uploadsDir, localVideoFilename);
      await fs.writeFile(localVideoPath, buffer);
      videoUrl = `/uploads/videos/${localVideoFilename}`;

      try {
        const thumbnailBuffer = await this.generateThumbnail(buffer);
        const localThumbnailFilename = `${videoId}.jpg`;
        const localThumbnailPath = path.join(thumbnailsDir, localThumbnailFilename);
        await fs.writeFile(localThumbnailPath, thumbnailBuffer);
        thumbnailUrl = `/uploads/thumbnails/${localThumbnailFilename}`;
      } catch (thumbError) {
        console.error("Error generating thumbnail:", thumbError);
        thumbnailUrl = "";
      }
    }

    return { videoUrl, thumbnailUrl };
  }

  async generateThumbnail(videoBuffer: Buffer): Promise<Buffer> {
    const tempVideoPath = path.join(os.tmpdir(), `video_${randomUUID()}.mp4`);
    const tempThumbnailPath = path.join(os.tmpdir(), `thumb_${randomUUID()}.jpg`);

    try {
      await fs.writeFile(tempVideoPath, videoBuffer);

      await new Promise<void>((resolve, reject) => {
        const ffmpeg = spawn('ffmpeg', [
          '-i', tempVideoPath,
          '-ss', '00:00:02',
          '-vframes', '1',
          '-vf', 'scale=320:-1',
          '-q:v', '2',
          '-y',
          tempThumbnailPath
        ]);

        ffmpeg.on('error', (err) => reject(new Error(`FFmpeg error: ${err.message}`)));
        ffmpeg.on('close', (code) => {
          if (code === 0) resolve();
          else reject(new Error(`FFmpeg exited with code ${code}`));
        });
      });

      return await fs.readFile(tempThumbnailPath);
    } finally {
      try { await fs.unlink(tempVideoPath); } catch {}
      try { await fs.unlink(tempThumbnailPath); } catch {}
    }
  }

  async getObjectEntityFile(objectPath: string): Promise<{ bucketName: string; objectName: string }> {
    if (!objectPath.startsWith("/objects/")) {
      throw new ObjectNotFoundError();
    }

    const parts = objectPath.slice(1).split("/");
    if (parts.length < 2) {
      throw new ObjectNotFoundError();
    }

    const entityId = parts.slice(1).join("/");
    let entityDir = this.getPrivateObjectDir();
    if (!entityDir.endsWith("/")) {
      entityDir = `${entityDir}/`;
    }
    const objectEntityPath = `${entityDir}${entityId}`;
    const { bucketName, objectName } = parseObjectPath(objectEntityPath);
    const exists = await this.objectExists(bucketName, objectName);
    if (!exists) {
      throw new ObjectNotFoundError();
    }
    return { bucketName, objectName };
  }

  normalizeObjectEntityPath(rawPath: string): string {
    if (!rawPath.startsWith("https://storage.googleapis.com/")) {
      return rawPath;
    }

    const url = new URL(rawPath);
    const rawObjectPath = url.pathname;

    let objectEntityDir = this.getPrivateObjectDir();
    if (!objectEntityDir.endsWith("/")) {
      objectEntityDir = `${objectEntityDir}/`;
    }

    if (!rawObjectPath.startsWith(objectEntityDir)) {
      return rawObjectPath;
    }

    const entityId = rawObjectPath.slice(objectEntityDir.length);
    return `/objects/${entityId}`;
  }
}

function parseObjectPath(path: string): { bucketName: string; objectName: string } {
  if (!path.startsWith("/")) {
    path = `/${path}`;
  }
  const pathParts = path.split("/");
  if (pathParts.length < 3) {
    throw new Error("Invalid path: must contain at least a bucket name");
  }

  const bucketName = pathParts[1];
  const objectName = pathParts.slice(2).join("/");

  return { bucketName, objectName };
}

async function signObjectURL({
  bucketName,
  objectName,
  method,
  ttlSec,
}: {
  bucketName: string;
  objectName: string;
  method: "GET" | "PUT" | "DELETE" | "HEAD";
  ttlSec: number;
}): Promise<string> {
  const request = {
    bucket_name: bucketName,
    object_name: objectName,
    method,
    expires_at: new Date(Date.now() + ttlSec * 1000).toISOString(),
  };
  const response = await fetch(
    `${REPLIT_SIDECAR_ENDPOINT}/object-storage/signed-object-url`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
    }
  );
  if (!response.ok) {
    throw new Error(
      `Failed to sign object URL, errorcode: ${response.status}, ` +
        `make sure you're running on Replit`
    );
  }

  const { signed_url: signedURL } = await response.json();
  return signedURL;
}
