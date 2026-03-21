/* eslint-disable no-console */
const fs = require("fs");
const path = require("path");
const { MongoClient } = require("mongodb");

const ATTRIBUTE_SEED = [
  {
    name: "Processor",
    code: "processor",
    description: "CPU family/model for laptop.",
    attributeType: "product",
    inputType: "dropdown",
    useInFilter: true,
    useInSchema: true,
    sortOrder: 10,
    productAttributeKey: "processor",
    terms: [
      "Intel Core i3",
      "Intel Core i5",
      "Intel Core i7",
      "Intel Core i9",
      "Intel Xeon",
      "AMD Ryzen 3",
      "AMD Ryzen 5",
      "AMD Ryzen 7",
    ],
  },
  {
    name: "Generation",
    code: "generation",
    description: "Processor generation/series.",
    attributeType: "product",
    inputType: "dropdown",
    useInFilter: true,
    useInSchema: true,
    sortOrder: 20,
    productAttributeKey: "generation",
    terms: [
      "4th Gen",
      "5th Gen",
      "6th Gen",
      "7th Gen",
      "8th Gen",
      "9th Gen",
      "10th Gen",
      "11th Gen",
      "12th Gen",
      "13th Gen",
    ],
  },
  {
    name: "Display Size",
    code: "display_size",
    description: "Laptop screen size.",
    attributeType: "product",
    inputType: "dropdown",
    useInFilter: true,
    useInSchema: true,
    sortOrder: 30,
    productAttributeKey: "screenSize",
    terms: ["12.5 inch", "13.3 inch", "14 inch", "15.6 inch", "16 inch", "17.3 inch"],
  },
  {
    name: "Condition",
    code: "condition",
    description: "Refurbished physical quality grade.",
    attributeType: "product",
    inputType: "dropdown",
    useInFilter: true,
    useInSchema: true,
    sortOrder: 40,
    productAttributeKey: "custom",
    terms: ["Refurbished", "A Grade", "B Grade", "Like New"],
  },
  {
    name: "Warranty",
    code: "warranty",
    description: "Warranty duration.",
    attributeType: "product",
    inputType: "dropdown",
    useInFilter: true,
    useInSchema: true,
    sortOrder: 50,
    productAttributeKey: "custom",
    terms: ["6 Months", "1 Year", "2 Year", "3 Year"],
  },
  {
    name: "Operating System",
    code: "operating_system",
    description: "Installed operating system.",
    attributeType: "product",
    inputType: "dropdown",
    useInFilter: true,
    useInSchema: true,
    sortOrder: 60,
    productAttributeKey: "custom",
    terms: ["Windows 10 Pro", "Windows 11 Pro", "Ubuntu", "DOS"],
  },
  {
    name: "RAM",
    code: "ram",
    description: "Memory configuration for pricing variation.",
    attributeType: "variant",
    inputType: "dropdown",
    useInFilter: true,
    useInSchema: true,
    sortOrder: 70,
    productAttributeKey: "ram",
    terms: ["4GB", "8GB", "16GB", "32GB", "64GB"],
  },
  {
    name: "SSD",
    code: "ssd",
    description: "SSD storage configuration for pricing variation.",
    attributeType: "variant",
    inputType: "dropdown",
    useInFilter: true,
    useInSchema: true,
    sortOrder: 80,
    productAttributeKey: "storage",
    terms: ["128GB SSD", "256GB SSD", "512GB SSD", "1TB SSD", "2TB SSD"],
  },
  {
    name: "WiFi",
    code: "wifi",
    description: "Wireless network standard.",
    attributeType: "specification",
    inputType: "dropdown",
    useInFilter: false,
    useInSchema: true,
    sortOrder: 90,
    productAttributeKey: "custom",
    terms: ["Wi-Fi 4", "Wi-Fi 5", "Wi-Fi 6", "Wi-Fi 6E"],
  },
  {
    name: "Bluetooth",
    code: "bluetooth",
    description: "Bluetooth version.",
    attributeType: "specification",
    inputType: "dropdown",
    useInFilter: false,
    useInSchema: true,
    sortOrder: 100,
    productAttributeKey: "custom",
    terms: ["Bluetooth 4.0", "Bluetooth 4.1", "Bluetooth 4.2", "Bluetooth 5.0", "Bluetooth 5.1", "Bluetooth 5.2"],
  },
  {
    name: "USB Ports",
    code: "usb_ports",
    description: "Available USB port combinations.",
    attributeType: "specification",
    inputType: "text",
    useInFilter: false,
    useInSchema: true,
    sortOrder: 110,
    productAttributeKey: "custom",
    terms: [],
  },
  {
    name: "Graphics",
    code: "graphics",
    description: "Integrated/dedicated graphics.",
    attributeType: "specification",
    inputType: "text",
    useInFilter: false,
    useInSchema: true,
    sortOrder: 120,
    productAttributeKey: "custom",
    terms: [],
  },
  {
    name: "Battery",
    code: "battery",
    description: "Battery health/backup detail.",
    attributeType: "specification",
    inputType: "text",
    useInFilter: false,
    useInSchema: true,
    sortOrder: 130,
    productAttributeKey: "custom",
    terms: [],
  },
  {
    name: "Webcam",
    code: "webcam",
    description: "Built-in camera specification.",
    attributeType: "specification",
    inputType: "dropdown",
    useInFilter: false,
    useInSchema: true,
    sortOrder: 140,
    productAttributeKey: "custom",
    terms: ["720p HD", "1080p FHD", "Not Available"],
  },
  {
    name: "Keyboard",
    code: "keyboard",
    description: "Keyboard type and layout details.",
    attributeType: "specification",
    inputType: "text",
    useInFilter: false,
    useInSchema: true,
    sortOrder: 150,
    productAttributeKey: "custom",
    terms: [],
  },
  {
    name: "Ethernet",
    code: "ethernet",
    description: "LAN port/network support.",
    attributeType: "specification",
    inputType: "text",
    useInFilter: false,
    useInSchema: true,
    sortOrder: 160,
    productAttributeKey: "custom",
    terms: [],
  },
  {
    name: "HDMI",
    code: "hdmi",
    description: "HDMI output support.",
    attributeType: "specification",
    inputType: "text",
    useInFilter: false,
    useInSchema: true,
    sortOrder: 170,
    productAttributeKey: "custom",
    terms: [],
  },
];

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

function normalizeText(value) {
  return String(value || "").trim();
}

function slugify(value) {
  return normalizeText(value)
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

function toTerm(termName) {
  return {
    name: normalizeText(termName),
    slug: slugify(termName),
  };
}

async function run() {
  const projectRoot = process.cwd();
  const env = {
    ...parseEnvText(readIfExists(path.join(projectRoot, ".env"))),
    ...parseEnvText(readIfExists(path.join(projectRoot, ".env.local"))),
  };

  const mongoUri = env.MONGODB_URI || "";
  const dbName = env.MONGODB_DB || "laptopex";
  if (!mongoUri) {
    throw new Error("MONGODB_URI not found in .env/.env.local");
  }

  const client = new MongoClient(mongoUri, {
    serverSelectionTimeoutMS: 30000,
  });
  await client.connect();

  const now = new Date();
  const collection = client.db(dbName).collection("attributes");
  let created = 0;
  let updated = 0;

  for (const item of ATTRIBUTE_SEED) {
    const code = normalizeText(item.code).toLowerCase();
    const slug = slugify(code.replace(/_/g, "-"));
    const terms = Array.isArray(item.terms)
      ? item.terms.map(toTerm).filter((term) => term.name && term.slug)
      : [];
    const inputType = item.inputType || (terms.length > 0 ? "dropdown" : "text");

    const payload = {
      name: normalizeText(item.name),
      slug,
      code,
      description: normalizeText(item.description),
      attributeType: item.attributeType,
      inputType,
      productAttributeKey: item.productAttributeKey || "custom",
      source: { platform: "manual" },
      terms: inputType === "dropdown" ? terms : [],
      sortOrder: Number(item.sortOrder) || 0,
      useInFilter: item.attributeType === "specification" ? false : Boolean(item.useInFilter),
      useInSchema: Boolean(item.useInSchema),
      status: "active",
      isActive: true,
      isDeleted: false,
      updatedAt: now,
    };

    const existing = await collection.findOne({
      $or: [{ code }, { slug }],
    });

    if (existing?._id) {
      await collection.updateOne(
        { _id: existing._id },
        {
          $set: payload,
        },
      );
      updated += 1;
    } else {
      await collection.insertOne({
        ...payload,
        createdAt: now,
      });
      created += 1;
    }
  }

  await client.close();

  console.log(
    JSON.stringify(
      {
        seeded: ATTRIBUTE_SEED.length,
        created,
        updated,
      },
      null,
      2,
    ),
  );
}

run().catch((error) => {
  console.error("Business attribute seed failed:", error.message);
  process.exit(1);
});
