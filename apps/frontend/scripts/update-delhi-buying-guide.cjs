// Apply the Delhi editorial update to its existing CMS row using the frontend .env.local.
const { MongoClient } = require("mongodb");
const { writeFile } = require("node:fs/promises");
const patch = require("./content/delhi-buying-guide.json");

async function main() {
  const backupPath = process.argv[2];
  if (!backupPath) throw new Error("Provide a new private backup file path.");
  const client = new MongoClient(process.env.MONGODB_URI);
  try {
    await client.connect();
    const pages = client.db(process.env.MONGODB_DB || "laptopex").collection("citypages");
    const row = await pages.findOne({ slug: "second-hand-laptop-in-delhi", status: "public", isDeleted: false });
    if (!row || row.templateKey !== "city-sales-v2") throw new Error("Delhi city template changed.");
    const brands = row.content.brandRows.map(r => r.href);
    if (!["dell","hp","lenovo"].every((brand,i) => brands[i]?.includes(brand))) throw new Error("Brand order changed.");
    if (!["3 Year Warranty","Imported Business Laptop","20 Days Return / Replacement"].every((title,i)=>row.content.infoCards[i]?.title === title)) throw new Error("Benefit cards changed.");
    await writeFile(backupPath, JSON.stringify(row,null,2), {flag:"wx",mode:0o600});
    const result = await pages.updateOne({_id:row._id, updatedAt:row.updatedAt}, {$set:patch, $currentDate:{updatedAt:true}});
    if (result.matchedCount !== 1) throw new Error("Delhi city content changed concurrently.");
    console.log("Updated the Delhi city page.");
  } finally {
    await client.close();
  }
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
