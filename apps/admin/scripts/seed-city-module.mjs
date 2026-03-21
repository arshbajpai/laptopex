import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { MongoClient } from "mongodb";

function slugifyCityName(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function loadStaticCities() {
  const __filename = fileURLToPath(import.meta.url);
  const __dirname = path.dirname(__filename);
  const configPath = path.join(__dirname, "..", "config", "city-pages-static.js");
  const source = fs.readFileSync(configPath, "utf8");

  const match = source.match(/const ALL_CITY_LINKS = \[([\s\S]*?)\];/);
  if (!match) {
    throw new Error("Unable to find ALL_CITY_LINKS in config/city-pages-static.js");
  }

  const names = [...match[1].matchAll(/"([^"]+)"/g)]
    .map((item) => item[1].trim())
    .filter(Boolean);

  return [...new Set(names)];
}

function resolveDbName(mongoUri, preferredDbName) {
  if (preferredDbName) {
    return preferredDbName;
  }

  try {
    const url = new URL(mongoUri);
    const pathname = url.pathname?.replace(/^\/+/, "").trim();
    if (pathname) {
      return pathname;
    }
  } catch {
    return "";
  }

  return "";
}

async function seedCityModule() {
  const mongoUri = process.env.MONGODB_URI;
  const mongoDb = resolveDbName(mongoUri, process.env.MONGODB_DB);

  if (!mongoUri) {
    throw new Error("MONGODB_URI is missing. Pass --env-file=.env.local when running this script.");
  }

  if (!mongoDb) {
    throw new Error("MONGODB_DB is missing and could not be derived from MONGODB_URI.");
  }

  const cityNames = loadStaticCities();
  if (cityNames.length === 0) {
    throw new Error("No city names found in ALL_CITY_LINKS.");
  }

  const now = new Date();
  const operations = cityNames.map((cityName) => ({
    updateOne: {
      filter: { cityName },
      update: {
        $set: {
          href: `/second-hand-laptop-in-${slugifyCityName(cityName)}`,
          isDeleted: false,
          updatedAt: now,
        },
        $setOnInsert: {
          cityName,
          isActive: true,
          createdAt: now,
        },
      },
      upsert: true,
    },
  }));

  const client = new MongoClient(mongoUri);
  try {
    await client.connect();
    const db = client.db(mongoDb);
    const collection = db.collection("citymodules");

    const result = await collection.bulkWrite(operations, { ordered: false });
    const total = await collection.countDocuments({ isDeleted: false });

    console.log(`Seed completed for ${cityNames.length} cities.`);
    console.log(`Inserted: ${result.upsertedCount}, Updated: ${result.modifiedCount}`);
    console.log(`Active/Not-deleted entries currently in city module: ${total}`);
  } finally {
    await client.close();
  }
}

seedCityModule().catch((error) => {
  console.error(error?.message || error);
  process.exitCode = 1;
});
