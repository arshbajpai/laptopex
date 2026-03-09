/* eslint-disable no-console */
const fs = require("fs");
const path = require("path");
const { MongoClient } = require("mongodb");

function readIfExists(filePath) {
  if (!fs.existsSync(filePath)) {
    return "";
  }
  return fs.readFileSync(filePath, "utf8");
}

function parseEnvText(text) {
  const result = {};
  const lines = text.split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }
    const eqIndex = trimmed.indexOf("=");
    if (eqIndex === -1) {
      continue;
    }
    const key = trimmed.slice(0, eqIndex).trim();
    let value = trimmed.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    result[key] = value;
  }
  return result;
}

function loadMongoConfig(projectRoot) {
  const env = {
    ...parseEnvText(readIfExists(path.join(projectRoot, ".env"))),
    ...parseEnvText(readIfExists(path.join(projectRoot, ".env.local"))),
  };
  return {
    uri: env.MONGODB_URI || "",
    dbName: env.MONGODB_DB || "laptopex",
  };
}

function normalizeHref(slug) {
  const raw = String(slug || "").trim().replace(/^\/+/, "");
  if (!raw) {
    return "";
  }
  return `/${raw}`;
}

function buildLocationLabel(cityName) {
  const city = String(cityName || "").trim();
  return city ? `Second Hand Laptop In ${city}` : "Second Hand Laptop";
}

const ALLOWED_LOCATION_MENU = [
  { slug: "second-hand-laptop-in-noida", cityName: "Noida" },
  { slug: "second-hand-laptop-in-delhi", cityName: "Delhi" },
  { slug: "second-hand-laptop-in-bangalore", cityName: "Bangalore" },
  { slug: "second-hand-laptop-in-gurgaon", cityName: "Gurgaon" },
  { slug: "second-hand-laptop-in-hyderabad", cityName: "Hyderabad" },
];

async function run() {
  const projectRoot = process.cwd();
  const mongoConfig = loadMongoConfig(projectRoot);
  if (!mongoConfig.uri) {
    throw new Error("MONGODB_URI not found in .env/.env.local");
  }

  const client = new MongoClient(mongoConfig.uri, { serverSelectionTimeoutMS: 30000 });
  await client.connect();
  const db = client.db(mongoConfig.dbName);

  const allowedSlugs = ALLOWED_LOCATION_MENU.map((entry) => entry.slug);
  const cityPages = await db
    .collection("citypages")
    .find(
      { isDeleted: false, status: "public", slug: { $in: allowedSlugs } },
      {
        projection: {
          cityName: 1,
          slug: 1,
          updatedAt: 1,
          createdAt: 1,
        },
      },
    )
    .toArray();

  const cityBySlug = new Map(
    cityPages.map((cityPage) => [String(cityPage?.slug || "").trim(), cityPage]),
  );

  const menuCityPages = ALLOWED_LOCATION_MENU.map((entry) => {
    const matched = cityBySlug.get(entry.slug);
    return {
      slug: entry.slug,
      cityName: String(matched?.cityName || entry.cityName).trim(),
      createdAt: matched?.createdAt || new Date(),
    };
  }).filter((entry) => entry.slug && entry.cityName);

  const cityItems = menuCityPages.map((cityPage) => ({
    label: buildLocationLabel(cityPage.cityName),
    href: normalizeHref(cityPage.slug),
  }));

  const now = new Date();
  const cityModuleBulkOps = menuCityPages.map((cityPage) => {
    const href = normalizeHref(cityPage.slug);
    return {
      updateOne: {
        filter: { href },
        update: {
          $set: {
            cityName: cityPage.cityName,
            href,
            isActive: true,
            isDeleted: false,
            updatedAt: now,
          },
          $setOnInsert: { createdAt: cityPage.createdAt || now },
        },
        upsert: true,
      },
    };
  });

  const cityModuleResult =
    cityModuleBulkOps.length > 0
      ? await db.collection("citymodules").bulkWrite(cityModuleBulkOps, {
          ordered: false,
        })
      : { upsertedCount: 0, modifiedCount: 0 };

  const settings = await db.collection("settings").findOne({}, { sort: { updatedAt: -1 } });
  const menu = Array.isArray(settings?.headerMenu) ? [...settings.headerMenu] : [];

  const locationIndex = menu.findIndex((item) =>
    String(item?.label || "")
      .toLowerCase()
      .includes("location"),
  );

  const locationItem = {
    label: "Shop By Location",
    href: "#",
    items: cityItems,
  };

  if (locationIndex >= 0) {
    menu[locationIndex] = {
      ...menu[locationIndex],
      label: "Shop By Location",
      href: menu[locationIndex]?.href || "#",
      items: cityItems,
    };
  } else {
    menu.push(locationItem);
  }

  if (settings?._id) {
    await db.collection("settings").updateOne(
      { _id: settings._id },
      {
        $set: {
          headerMenu: menu,
          updatedAt: now,
        },
      },
    );
  } else {
    await db.collection("settings").insertOne({
      headerMenu: menu,
      createdAt: now,
      updatedAt: now,
    });
  }

  const activeCityModules = await db
    .collection("citymodules")
    .countDocuments({ isDeleted: false, isActive: true });

  await client.close();

  console.log(
    JSON.stringify(
      {
        publicCityPages: cityItems.length,
        cityModuleUpserted: cityModuleResult.upsertedCount,
        cityModuleUpdated: cityModuleResult.modifiedCount,
        activeCityModules,
        headerLocationLinksUpdatedTo: cityItems.length,
      },
      null,
      2,
    ),
  );
}

run().catch((error) => {
  console.error("City links menu sync failed:", error.message);
  process.exit(1);
});
