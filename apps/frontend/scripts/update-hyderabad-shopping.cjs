// Run once from apps/frontend with the existing environment and a private backup path.
// Updating the CMS keeps the page, admin edits, metadata and structured data in sync.
const { MongoClient, BSON } = require("mongodb");
const { writeFile } = require("node:fs/promises");
const patch = require("./content/hyderabad-shopping.json");

async function main() {
  const backupPath = process.argv[2];
  if (!backupPath) throw new Error("Provide a new private backup path.");
  const client = new MongoClient(process.env.MONGODB_URI);
  try {
    await client.connect();
    const pages = client.db(process.env.MONGODB_DB || "laptopex").collection("citypages");
    const filter = {
      slug: "second-hand-laptop-in-hyderabad",
      status: "public",
      isDeleted: false,
      templateKey: "city-sales-v2",
      updatedAt: new Date("2025-04-19T19:36:29.000Z"),
    };
    const row = await pages.findOne(filter);
    if (row?.content?.hero?.features?.length !== 3 || row.content.infoCards?.length !== 3 || row.faq?.length) {
      throw new Error("Hyderabad content changed. Review the CMS entry before updating.");
    }
    await writeFile(backupPath, BSON.EJSON.stringify(row, { relaxed: false }), { flag: "wx", mode: 0o600 });
    const result = await pages.updateOne({ ...filter, _id: row._id }, {
      $set: patch, $currentDate: { updatedAt: true },
    });
    if (result.modifiedCount !== 1) throw new Error("Hyderabad content changed concurrently.");
    console.log("Updated the Hyderabad city page.");
  } finally {
    await client.close();
  }
}

main().catch((error) => { console.error(error.message); process.exitCode = 1; });
