#!/usr/bin/env node

const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");

const envPath = path.join(__dirname, "..", ".env.local");
if (fs.existsSync(envPath)) {
  const raw = fs.readFileSync(envPath, "utf8");
  raw.split(/\r?\n/).forEach((line) => {
    const trimmed = String(line || "").trim();
    if (!trimmed || trimmed.startsWith("#")) {
      return;
    }
    const index = trimmed.indexOf("=");
    if (index <= 0) {
      return;
    }
    const key = trimmed.slice(0, index).trim();
    let value = trimmed.slice(index + 1).trim();
    if (
      (value.startsWith("\"") && value.endsWith("\"")) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!Object.prototype.hasOwnProperty.call(process.env, key)) {
      process.env[key] = value;
    }
  });
}

async function main() {
  const uri =
    process.env.MONGODB_URI ||
    process.env.MONGO_URI ||
    process.env.DATABASE_URL ||
    process.env.MONGODB_URL;
  if (!uri) {
    throw new Error("Mongo URI missing.");
  }

  await mongoose.connect(uri, { serverSelectionTimeoutMS: 30000 });
  try {
    const db = mongoose.connection.db;
    const [leadCount, contactCount, crmCount, leadRfids, contactRfids, crmRfids] =
      await Promise.all([
        db.collection("leadassignments").countDocuments({}),
        db.collection("contactleads").countDocuments({}),
        db.collection("crmleads").countDocuments({}),
        db.collection("leadassignments").distinct("rfid", { rfid: { $exists: true, $ne: "" } }),
        db.collection("contactleads").distinct("rfid", { rfid: { $exists: true, $ne: "" } }),
        db.collection("crmleads").distinct("rfid", { rfid: { $exists: true, $ne: "" } }),
      ]);

    console.log(
      JSON.stringify(
        {
          leadAssignments: leadCount,
          contactLeads: contactCount,
          crmLeads: crmCount,
          leadAssignmentRfids: leadRfids.length,
          contactLeadRfids: contactRfids.length,
          crmLeadRfids: crmRfids.length,
        },
        null,
        2,
      ),
    );
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((error) => {
  console.error("rfid-stats failed:", error?.message || error);
  process.exit(1);
});
