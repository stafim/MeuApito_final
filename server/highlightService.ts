import { spawn } from "child_process";
import * as fs from "fs/promises";
import * as path from "path";
import * as os from "os";
import { randomUUID } from "crypto";
import { storage } from "./storage";
import type { Highlight, ReplayWithDetails, Advertisement } from "@shared/schema";

interface HighlightOptions {
  replayIds: string[];
  title: string;
  musicTrack: string;
  includeEmojis: boolean;
  transitionStyle: string;
}

const MUSIC_TRACKS: Record<string, string | null> = {
  none: null,
  funk: "/public/audio/funk.mp3",
  hiphop: "/public/audio/hiphop.mp3",
  energetic: "/public/audio/energetic.mp3",
  epic: "/public/audio/epic.mp3", 
  chill: "/public/audio/chill.mp3",
  motivational: "/public/audio/motivational.mp3",
};

const TRANSITION_FILTERS: Record<string, string> = {
  fade: "xfade=transition=fade:duration=0.5",
  slide: "xfade=transition=slideleft:duration=0.5",
  zoom: "xfade=transition=zoomin:duration=0.5",
  none: "",
};

async function videoHasAudio(videoPath: string): Promise<boolean> {
  return new Promise((resolve) => {
    const ffprobe = spawn("ffprobe", [
      "-v", "error",
      "-select_streams", "a",
      "-show_entries", "stream=codec_type",
      "-of", "csv=p=0",
      videoPath,
    ]);

    let output = "";
    ffprobe.stdout.on("data", (data) => {
      output += data.toString();
    });

    ffprobe.on("close", () => {
      resolve(output.trim().length > 0);
    });

    ffprobe.on("error", () => resolve(false));
  });
}

export class HighlightService {
  private processingQueue: Map<string, boolean> = new Map();

  async processHighlight(highlightId: string): Promise<void> {
    if (this.processingQueue.get(highlightId)) {
      console.log(`Highlight ${highlightId} is already being processed`);
      return;
    }

    this.processingQueue.set(highlightId, true);

    try {
      const highlight = await storage.getHighlight(highlightId);
      if (!highlight) {
        throw new Error(`Highlight ${highlightId} not found`);
      }

      await storage.updateHighlight(highlightId, { status: "processing" });

      const replayIds = (highlight.replayIds as string[]) || [];
      const editedVideoIds = (highlight.editedVideoIds as string[]) || [];
      
      const videoPaths = await this.getVideoPathsForHighlight(replayIds, editedVideoIds);
      if (videoPaths.length < 2) {
        throw new Error("At least 2 videos are required to create a highlight");
      }

      const result = await this.createHighlightVideoFromPaths(
        videoPaths,
        highlight.musicTrack || "none",
        highlight.includeEmojis === "true",
        highlight.transitionStyle || "fade"
      );

      await storage.updateHighlight(highlightId, {
        status: "completed",
        videoUrl: result.videoUrl,
        thumbnailUrl: result.thumbnailUrl,
        duration: result.duration,
        completedAt: new Date(),
      });

      console.log(`Highlight ${highlightId} completed successfully`);
    } catch (error) {
      console.error(`Error processing highlight ${highlightId}:`, error);
      await storage.updateHighlight(highlightId, {
        status: "failed",
        errorMessage: error instanceof Error ? error.message : "Unknown error",
      });
    } finally {
      this.processingQueue.delete(highlightId);
    }
  }

  private async getReplaysForHighlight(replayIds: string[]): Promise<ReplayWithDetails[]> {
    const replays: ReplayWithDetails[] = [];
    for (const replayId of replayIds) {
      const replay = await storage.getReplay(replayId);
      if (replay) {
        replays.push(replay);
      }
    }
    return replays;
  }

  private async getVideoPathsForHighlight(replayIds: string[], editedVideoIds: string[]): Promise<string[]> {
    const videoPaths: string[] = [];
    
    for (const replayId of replayIds) {
      const replay = await storage.getReplay(replayId);
      if (replay && replay.videoUrl) {
        const videoPath = this.getLocalVideoPath(replay.videoUrl);
        if (await this.fileExists(videoPath)) {
          videoPaths.push(videoPath);
        }
      }
    }
    
    for (const editedVideoId of editedVideoIds) {
      const editedVideo = await storage.getEditedVideo(editedVideoId);
      if (editedVideo && editedVideo.videoUrl) {
        const videoPath = this.getLocalVideoPath(editedVideo.videoUrl);
        if (await this.fileExists(videoPath)) {
          videoPaths.push(videoPath);
        }
      }
    }
    
    return videoPaths;
  }

  private async createHighlightVideoFromPaths(
    videoFiles: string[],
    musicTrack: string,
    includeEmojis: boolean,
    transitionStyle: string
  ): Promise<{ videoUrl: string; thumbnailUrl: string; duration: string }> {
    const tempDir = path.join(os.tmpdir(), `highlight_${randomUUID()}`);
    await fs.mkdir(tempDir, { recursive: true });

    const outputId = randomUUID();
    const outputVideoPath = path.join(tempDir, `highlight_${outputId}.mp4`);
    const outputThumbnailPath = path.join(tempDir, `thumbnail_${outputId}.jpg`);

    try {
      if (videoFiles.length < 2) {
        throw new Error("Not enough valid video files found");
      }

      const activeAds = await storage.getActiveAdvertisements();
      console.log(`[Highlight] Found ${activeAds.length} active advertisements`);

      await this.concatenateVideos(
        videoFiles,
        outputVideoPath,
        transitionStyle,
        musicTrack,
        includeEmojis,
        activeAds
      );

      await this.generateThumbnail(outputVideoPath, outputThumbnailPath);

      const duration = await this.getVideoDuration(outputVideoPath);

      const uploadsDir = path.join(process.cwd(), "uploads", "highlights");
      const thumbnailsDir = path.join(process.cwd(), "uploads", "highlight_thumbnails");
      await fs.mkdir(uploadsDir, { recursive: true });
      await fs.mkdir(thumbnailsDir, { recursive: true });

      const finalVideoPath = path.join(uploadsDir, `${outputId}.mp4`);
      const finalThumbnailPath = path.join(thumbnailsDir, `${outputId}.jpg`);

      await fs.copyFile(outputVideoPath, finalVideoPath);
      await fs.copyFile(outputThumbnailPath, finalThumbnailPath);

      return {
        videoUrl: `/uploads/highlights/${outputId}.mp4`,
        thumbnailUrl: `/uploads/highlight_thumbnails/${outputId}.jpg`,
        duration,
      };
    } finally {
      try {
        await fs.rm(tempDir, { recursive: true, force: true });
      } catch {}
    }
  }

  private getLocalVideoPath(videoUrl: string): string {
    if (videoUrl.startsWith("/uploads/")) {
      return path.join(process.cwd(), videoUrl);
    }
    if (videoUrl.startsWith("/public-objects/")) {
      return path.join(process.cwd(), "uploads", videoUrl.replace("/public-objects/", ""));
    }
    return videoUrl;
  }

  private async fileExists(filePath: string): Promise<boolean> {
    try {
      await fs.access(filePath);
      return true;
    } catch {
      return false;
    }
  }

  private async concatenateVideos(
    videoFiles: string[],
    outputPath: string,
    transitionStyle: string,
    musicTrack: string,
    includeEmojis: boolean,
    advertisements: Advertisement[] = []
  ): Promise<void> {
    const tempDir = path.dirname(outputPath);
    const transitionDuration = 0.5;
    
    const musicPath = MUSIC_TRACKS[musicTrack];
    const fullMusicPath = musicPath ? path.join(process.cwd(), musicPath) : null;
    const hasMusicFile = fullMusicPath && await this.fileExists(fullMusicPath);

    console.log(`[Highlight] Transition: ${transitionStyle}, Music: ${musicTrack}, HasMusic: ${hasMusicFile}`);

    const durations: number[] = [];
    const hasAudio: boolean[] = [];
    for (const file of videoFiles) {
      const duration = await this.getVideoDurationSeconds(file);
      durations.push(duration);
      const audio = await videoHasAudio(file);
      hasAudio.push(audio);
    }

    const anyHasAudio = hasAudio.some(h => h);
    const useTransitions = transitionStyle !== "none" && videoFiles.length > 1;
    let tempVideoPath = path.join(tempDir, "temp_video.mp4");

    if (useTransitions) {
      const transitionType = transitionStyle === "slide" ? "slideleft" : 
                            transitionStyle === "zoom" ? "zoomin" : "fade";
      
      const ffmpegArgs: string[] = [];
      
      for (const file of videoFiles) {
        ffmpegArgs.push("-i", file);
      }

      let filterComplex = "";
      
      for (let i = 0; i < videoFiles.length; i++) {
        filterComplex += `[${i}:v]fps=30,scale=720:-2,setsar=1[v${i}n];`;
        if (anyHasAudio) {
          if (hasAudio[i]) {
            filterComplex += `[${i}:a]aresample=48000[a${i}n];`;
          } else {
            filterComplex += `anullsrc=r=48000:cl=stereo,atrim=0:${durations[i]}[a${i}n];`;
          }
        }
      }

      let lastVideoLabel = "[v0n]";
      let lastAudioLabel = "[a0n]";
      let offset = durations[0] - transitionDuration;

      for (let i = 1; i < videoFiles.length; i++) {
        const nextVideoLabel = `[v${i}n]`;
        const nextAudioLabel = `[a${i}n]`;
        const outVideoLabel = i === videoFiles.length - 1 ? "[vout]" : `[v${i}x]`;
        const outAudioLabel = i === videoFiles.length - 1 ? "[aout]" : `[a${i}x]`;

        filterComplex += `${lastVideoLabel}${nextVideoLabel}xfade=transition=${transitionType}:duration=${transitionDuration}:offset=${offset}${outVideoLabel};`;
        if (anyHasAudio) {
          filterComplex += `${lastAudioLabel}${nextAudioLabel}acrossfade=d=${transitionDuration}${outAudioLabel};`;
        }

        lastVideoLabel = outVideoLabel;
        lastAudioLabel = outAudioLabel;
        offset += durations[i] - transitionDuration;
      }

      filterComplex = filterComplex.slice(0, -1);

      ffmpegArgs.push("-filter_complex", filterComplex, "-map", "[vout]");
      
      if (anyHasAudio) {
        ffmpegArgs.push("-map", "[aout]", "-c:a", "aac");
      }
      
      ffmpegArgs.push(
        "-c:v", "libx264",
        "-preset", "fast",
        "-crf", "23",
        "-y",
        tempVideoPath
      );

      await this.runFFmpeg(ffmpegArgs);
    } else {
      const listFilePath = path.join(tempDir, "filelist.txt");
      const listContent = videoFiles.map((f) => `file '${f}'`).join("\n");
      await fs.writeFile(listFilePath, listContent);

      await this.runFFmpeg([
        "-f", "concat",
        "-safe", "0",
        "-i", listFilePath,
        "-c", "copy",
        "-y",
        tempVideoPath,
      ]);

      try { await fs.unlink(listFilePath); } catch {}
    }

    const validAds: { imagePath: string; position: string; duration: number; text: string }[] = [];
    
    for (const ad of advertisements) {
      if (!ad.imageUrl) continue;
      const adImagePath = path.join(process.cwd(), ad.imageUrl);
      if (await this.fileExists(adImagePath)) {
        validAds.push({
          imagePath: adImagePath,
          position: ad.position || "bottom-right",
          duration: parseInt(ad.duration || "5") || 5,
          text: ad.text || "",
        });
      }
    }

    console.log(`[Highlight] Valid ads to include: ${validAds.length}`);

    const tempVideoHasAudio = await videoHasAudio(tempVideoPath);
    console.log(`[Highlight] Temp video has audio: ${tempVideoHasAudio}`);

    if (hasMusicFile || includeEmojis || validAds.length > 0) {
      const ffmpegArgs: string[] = ["-i", tempVideoPath];
      
      let inputIndex = 1;
      const adInputs: { index: number; position: string; duration: number; text: string }[] = [];
      
      for (const ad of validAds) {
        ffmpegArgs.push("-loop", "1", "-t", ad.duration.toString(), "-i", ad.imagePath);
        adInputs.push({ index: inputIndex, position: ad.position, duration: ad.duration, text: ad.text });
        inputIndex++;
      }
      
      let musicInputIndex = -1;
      if (hasMusicFile) {
        ffmpegArgs.push("-stream_loop", "-1", "-i", fullMusicPath!);
        musicInputIndex = inputIndex;
        inputIndex++;
      }

      let filterComplex = "";
      let currentVideoLabel = "[0:v]";
      
      const watermarkFilter = "drawtext=text='UP Sports':fontfile=/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf:fontcolor=white@0.7:fontsize=24:x=w-tw-20:y=h-th-20:borderw=2:bordercolor=black@0.5";
      
      if (includeEmojis) {
        filterComplex += `${currentVideoLabel}${watermarkFilter}[vwm];`;
        currentVideoLabel = "[vwm]";
      }
      
      let adStartTime = 0;
      for (let i = 0; i < adInputs.length; i++) {
        const ad = adInputs[i];
        const adEndTime = adStartTime + ad.duration;
        
        const position = this.getAdOverlayPosition(ad.position);
        const textPosition = this.getAdTextPosition(ad.position);
        
        filterComplex += `[${ad.index}:v]scale=200:-1[ad${i}];`;
        filterComplex += `${currentVideoLabel}[ad${i}]overlay=${position}:enable='between(t,${adStartTime},${adEndTime})'[vad${i}];`;
        currentVideoLabel = `[vad${i}]`;
        
        if (ad.text) {
          const escapedText = ad.text.replace(/'/g, "\\'").replace(/:/g, "\\:");
          const textFilter = `drawtext=text='${escapedText}':fontfile=/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf:fontcolor=white:fontsize=18:${textPosition}:borderw=2:bordercolor=black@0.8:enable='between(t,${adStartTime},${adEndTime})'`;
          filterComplex += `${currentVideoLabel}${textFilter}[vtxt${i}];`;
          currentVideoLabel = `[vtxt${i}]`;
        }
        
        adStartTime = adEndTime + 2;
      }
      
      const finalVideoLabel = currentVideoLabel.replace("[", "").replace("]", "");
      
      if (hasMusicFile && musicInputIndex >= 0) {
        if (tempVideoHasAudio) {
          filterComplex += `[0:a][${musicInputIndex}:a]amix=inputs=2:duration=first:dropout_transition=2:weights=1 0.3[aout]`;
          ffmpegArgs.push("-filter_complex", filterComplex, "-map", `[${finalVideoLabel}]`, "-map", "[aout]");
        } else {
          if (filterComplex) {
            filterComplex = filterComplex.slice(0, -1);
          }
          ffmpegArgs.push("-filter_complex", filterComplex, "-map", `[${finalVideoLabel}]`, "-map", `${musicInputIndex}:a`);
        }
        ffmpegArgs.push("-c:a", "aac", "-b:a", "192k");
      } else if (filterComplex) {
        filterComplex = filterComplex.slice(0, -1);
        ffmpegArgs.push("-filter_complex", filterComplex, "-map", `[${finalVideoLabel}]`);
        if (tempVideoHasAudio) {
          ffmpegArgs.push("-map", "0:a", "-c:a", "aac", "-b:a", "192k");
        }
      }

      ffmpegArgs.push(
        "-c:v", "libx264",
        "-preset", "fast",
        "-crf", "23",
        "-shortest",
        "-movflags", "+faststart",
        "-y",
        outputPath
      );

      await this.runFFmpeg(ffmpegArgs);
      try { await fs.unlink(tempVideoPath); } catch {}
    } else {
      await fs.rename(tempVideoPath, outputPath);
    }
  }

  private getAdOverlayPosition(position: string): string {
    switch (position) {
      case "top-left":
        return "10:10";
      case "top-right":
        return "W-w-10:10";
      case "bottom-left":
        return "10:H-h-10";
      case "bottom-right":
        return "W-w-10:H-h-10";
      case "center":
        return "(W-w)/2:(H-h)/2";
      default:
        return "W-w-10:H-h-10";
    }
  }

  private getAdTextPosition(position: string): string {
    switch (position) {
      case "top-left":
        return "x=10:y=120";
      case "top-right":
        return "x=w-tw-10:y=120";
      case "bottom-left":
        return "x=10:y=h-30";
      case "bottom-right":
        return "x=w-tw-10:y=h-30";
      case "center":
        return "x=(w-tw)/2:y=(h/2)+60";
      default:
        return "x=w-tw-10:y=h-30";
    }
  }

  private async getVideoDurationSeconds(videoPath: string): Promise<number> {
    return new Promise((resolve) => {
      const ffprobe = spawn("ffprobe", [
        "-v", "error",
        "-show_entries", "format=duration",
        "-of", "default=noprint_wrappers=1:nokey=1",
        videoPath,
      ]);

      let output = "";
      ffprobe.stdout.on("data", (data) => {
        output += data.toString();
      });

      ffprobe.on("close", (code) => {
        if (code === 0) {
          resolve(parseFloat(output.trim()) || 10);
        } else {
          resolve(10);
        }
      });

      ffprobe.on("error", () => resolve(10));
    });
  }

  private async generateThumbnail(videoPath: string, thumbnailPath: string): Promise<void> {
    await this.runFFmpeg([
      "-i", videoPath,
      "-ss", "00:00:02",
      "-vframes", "1",
      "-vf", "scale=640:-1",
      "-q:v", "2",
      "-y",
      thumbnailPath,
    ]);
  }

  private async getVideoDuration(videoPath: string): Promise<string> {
    return new Promise((resolve, reject) => {
      const ffprobe = spawn("ffprobe", [
        "-v", "error",
        "-show_entries", "format=duration",
        "-of", "default=noprint_wrappers=1:nokey=1",
        videoPath,
      ]);

      let output = "";
      ffprobe.stdout.on("data", (data) => {
        output += data.toString();
      });

      ffprobe.on("close", (code) => {
        if (code === 0) {
          const seconds = parseFloat(output.trim());
          const minutes = Math.floor(seconds / 60);
          const remainingSeconds = Math.floor(seconds % 60);
          resolve(`${minutes}:${remainingSeconds.toString().padStart(2, "0")}`);
        } else {
          resolve("0:00");
        }
      });

      ffprobe.on("error", () => {
        resolve("0:00");
      });
    });
  }

  private runFFmpeg(args: string[]): Promise<void> {
    return new Promise((resolve, reject) => {
      const ffmpeg = spawn("ffmpeg", args);

      let stderr = "";
      ffmpeg.stderr.on("data", (data) => {
        stderr += data.toString();
      });

      ffmpeg.on("close", (code) => {
        if (code === 0) {
          resolve();
        } else {
          reject(new Error(`FFmpeg exited with code ${code}: ${stderr}`));
        }
      });

      ffmpeg.on("error", (err) => {
        reject(new Error(`FFmpeg error: ${err.message}`));
      });
    });
  }
}

export const highlightService = new HighlightService();
