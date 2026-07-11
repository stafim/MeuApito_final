import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { users } from "../shared/schema";

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error("[seed-admin] DATABASE_URL not set");
    process.exit(1);
  }

  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;
  const firstName = process.env.ADMIN_FIRST_NAME || "Admin";
  const lastName = process.env.ADMIN_LAST_NAME || "Sistema";

  if (!email || !password) {
    console.error("[seed-admin] ADMIN_EMAIL and ADMIN_PASSWORD are required");
    process.exit(1);
  }

  const pool = new Pool({ connectionString: databaseUrl });
  const db = drizzle(pool);

  try {
    const existing = await db.select().from(users).where(eq(users.email, email));

    if (existing.length > 0) {
      const current = existing[0];
      if (current.userType !== "admin") {
        await db
          .update(users)
          .set({ userType: "admin", updatedAt: new Date() })
          .where(eq(users.email, email));
        console.log(`[seed-admin] promoted ${email} to admin`);
      } else {
        console.log(`[seed-admin] admin ${email} already exists, nothing to do`);
      }
      return;
    }

    const passwordHash = await bcrypt.hash(password, 12);
    await db.insert(users).values({
      email,
      firstName,
      lastName,
      passwordHash,
      userType: "admin",
    });

    console.log(`[seed-admin] created admin user ${email}`);
  } catch (err) {
    console.error("[seed-admin] failed:", err);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

main();
