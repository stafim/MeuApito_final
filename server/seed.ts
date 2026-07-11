import { db } from "./db";
import { courts, replays } from "@shared/schema";
import { subDays, setHours, setMinutes, addHours } from "date-fns";

const sampleCourts = [
  {
    name: "Quadra Poliesportiva Central",
    location: "Centro Esportivo Municipal",
    cameraId: "cam-001",
    thumbnailUrl: "/public-objects/courts/court-1.jpg",
  },
  {
    name: "Arena Beach Tennis",
    location: "Praia da Costa",
    cameraId: "cam-002",
    thumbnailUrl: "/public-objects/courts/court-2.jpg",
  },
  {
    name: "Quadra Society Norte",
    location: "Clube Atlético Norte",
    cameraId: "cam-003",
    thumbnailUrl: "/public-objects/courts/court-3.jpg",
  },
  {
    name: "Arena Futsal Premium",
    location: "Shopping Sports Center",
    cameraId: "cam-004",
    thumbnailUrl: "/public-objects/courts/court-4.jpg",
  },
  {
    name: "Quadra de Tênis Sul",
    location: "Parque Municipal Sul",
    cameraId: "cam-005",
    thumbnailUrl: "/public-objects/courts/court-5.jpg",
  },
  {
    name: "Campo de Vôlei Sunset",
    location: "Praia do Sunset",
    cameraId: "cam-006",
    thumbnailUrl: "/public-objects/courts/court-6.jpg",
  },
];

async function seed() {
  console.log("Seeding database...");

  // Insert courts
  const insertedCourts = await db
    .insert(courts)
    .values(sampleCourts)
    .returning();

  console.log(`Inserted ${insertedCourts.length} courts`);

  // Generate replays for each court
  const replayData: Array<{
    courtId: string;
    startTime: Date;
    endTime: Date;
    videoUrl: string;
    thumbnailUrl: string;
  }> = [];

  const today = new Date();

  for (const court of insertedCourts) {
    // Generate replays for the last 7 days
    for (let daysAgo = 0; daysAgo < 7; daysAgo++) {
      const date = subDays(today, daysAgo);

      // Generate 2-4 replays per day
      const replaysCount = Math.floor(Math.random() * 3) + 2;

      for (let i = 0; i < replaysCount; i++) {
        const startHour = 8 + Math.floor(Math.random() * 12); // Between 8 AM and 8 PM
        const startMinute = Math.random() < 0.5 ? 0 : 30;
        const durationHours = Math.random() < 0.5 ? 1 : 2;

        const startTime = setMinutes(setHours(date, startHour), startMinute);
        const endTime = addHours(startTime, durationHours);

        replayData.push({
          courtId: court.id,
          startTime,
          endTime,
          videoUrl: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
          thumbnailUrl: `/public-objects/replays/replay-${Math.floor(Math.random() * 6) + 1}.jpg`,
        });
      }
    }
  }

  const insertedReplays = await db.insert(replays).values(replayData).returning();

  console.log(`Inserted ${insertedReplays.length} replays`);
  console.log("Seeding complete!");
}

seed()
  .catch((error) => {
    console.error("Seeding failed:", error);
    process.exit(1);
  })
  .then(() => {
    process.exit(0);
  });
