const {MongoClient} = require("mongodb");
const {writeFile} = require("node:fs/promises");
const patch = require("./content/bangalore-buying-guide.json");

async function main() {
  const backupPath = process.argv[2];
  if (!backupPath) throw new Error("Provide a new private backup path.");
  const client = new MongoClient(process.env.MONGODB_URI);
  try {
    await client.connect();
    const pages = client.db(process.env.MONGODB_DB || "laptopex").collection("citypages");
    const row = await pages.findOne({slug:"second-hand-laptop-in-bangalore",status:"public",isDeleted:false});
    if (row?.templateKey !== "city-bangalore-lp" || row.content.brands.rows.map(r=>r.key).join(",") !== "dell,hp,lenovo") throw new Error("Unexpected Bangalore page structure.");
    await writeFile(backupPath, JSON.stringify(row,null,2), {flag:"wx",mode:0o600});
    const result = await pages.updateOne({_id:row._id,updatedAt:row.updatedAt},{$set:patch,$currentDate:{updatedAt:true}});
    if (result.matchedCount !== 1) throw new Error("Bangalore record changed concurrently.");
    console.log("Updated Bangalore city record.");
  } finally {await client.close();}
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
