const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");

function loadEnvFromDotLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) {
    return;
  }

  const rows = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const row of rows) {
    const line = row.trim();
    if (!line || line.startsWith("#")) {
      continue;
    }
    const separatorIndex = line.indexOf("=");
    if (separatorIndex <= 0) {
      continue;
    }

    const key = line.slice(0, separatorIndex).trim();
    if (!key || process.env[key]) {
      continue;
    }

    let value = line.slice(separatorIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    process.env[key] = value;
  }
}

function stripLegacyHighlights(rawContent) {
  if (typeof rawContent !== "string" || !rawContent) {
    return "";
  }

  let cleaned = rawContent;

  const removableHtmlPatterns = [
    /<img[^>]*gfxtoolz958934-scaled-1[^>]*>/gi,
    /<img[^>]*gfxtoolz694666-scaled-1[^>]*>/gi,
    /<img[^>]*20-daysd(?:-[^"'\s>]*)?\.webp[^>]*>/gi,
    /<h3[^>]*>\s*3\s*Year\s*Warranty\s*<\/h3>/gi,
    /<h3[^>]*>\s*Imported\s*Business\s*Laptop\s*<\/h3>/gi,
    /<h3[^>]*>\s*20\s*Days\s*(?:Replacement|Return\s*\/\s*Replacement)\s*<\/h3>/gi,
  ];

  for (const pattern of removableHtmlPatterns) {
    cleaned = cleaned.replace(pattern, "");
  }

  const removableUrlPattern =
    /(?:https?:\/\/)?[^\s<"]*(?:gfxtoolz958934-scaled-1|gfxtoolz694666-scaled-1|20-daysd(?:-[^"'\s>]*)?\.webp)[^\s<"]*/gi;
  cleaned = cleaned.replace(removableUrlPattern, "");

  cleaned = cleaned
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/(<br\s*\/?>\s*){3,}/gi, "<br /><br />")
    .trim();

  return cleaned;
}

async function run() {
  loadEnvFromDotLocal();

  const dbName = (process.env.MONGODB_DB || "laptopex").trim();
  const uri = process.env.MONGODB_URI;

  if (!uri) {
    throw new Error("MONGODB_URI is required. Set it in .env.local.");
  }
  if (dbName.toLowerCase() !== "laptopex") {
    throw new Error(`Safety check failed: MONGODB_DB must be \"laptopex\", got \"${dbName}\".`);
  }

  await mongoose.connect(uri, {
    dbName,
    maxPoolSize: 5,
    serverSelectionTimeoutMS: 8000,
    connectTimeoutMS: 8000,
    socketTimeoutMS: 20000,
    family: 4,
  });

  const blogs = mongoose.connection.db.collection("blogs");
  const matchQuery = {
    $or: [
      { content: { $regex: "gfxtoolz958934-scaled-1", $options: "i" } },
      { content: { $regex: "gfxtoolz694666-scaled-1", $options: "i" } },
      { content: { $regex: "20-daysd", $options: "i" } },
      { content: { $regex: "Imported Business Laptop", $options: "i" } },
      { content: { $regex: "3 Year Warranty", $options: "i" } },
      { content: { $regex: "20 Days Replacement", $options: "i" } },
    ],
  };

  const matchedDocs = await blogs.find(matchQuery, { projection: { _id: 1, slug: 1, content: 1 } }).toArray();

  let modifiedCount = 0;
  const updatedSlugs = [];

  for (const blog of matchedDocs) {
    const original = typeof blog?.content === "string" ? blog.content : "";
    const cleaned = stripLegacyHighlights(original);

    if (cleaned !== original) {
      const updateResult = await blogs.updateOne(
        { _id: blog._id },
        { $set: { content: cleaned, updatedAt: new Date() } },
      );
      if (updateResult.modifiedCount > 0) {
        modifiedCount += 1;
        updatedSlugs.push(blog.slug || String(blog._id));
      }
    }
  }

  console.log(
    JSON.stringify(
      {
        success: true,
        matchedBlogs: matchedDocs.length,
        updatedBlogs: modifiedCount,
        updatedSlugs,
      },
      null,
      2,
    ),
  );
}

run()
  .catch((error) => {
    console.error(
      JSON.stringify(
        {
          success: false,
          message: error?.message || "Unknown error",
        },
        null,
        2,
      ),
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect().catch(() => {});
  });

