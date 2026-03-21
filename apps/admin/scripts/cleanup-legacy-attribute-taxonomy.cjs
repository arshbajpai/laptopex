const mongoose = require("mongoose");

async function run() {
  const dbName = (process.env.MONGODB_DB || "laptopex").trim();
  const uri = process.env.MONGODB_URI;

  if (!uri) {
    throw new Error("MONGODB_URI is required.");
  }

  if (dbName.toLowerCase() !== "laptopex") {
    throw new Error(`Safety check failed: MONGODB_DB must be "laptopex", received "${dbName}".`);
  }

  await mongoose.connect(uri, {
    dbName,
    maxPoolSize: 5,
    serverSelectionTimeoutMS: 8000,
    connectTimeoutMS: 8000,
    socketTimeoutMS: 20000,
    family: 4,
  });

  const collection = mongoose.connection.db.collection("attributes");

  const unsetResult = await collection.updateMany(
    { "source.wpTaxonomy": { $exists: true } },
    { $unset: { "source.wpTaxonomy": "" } },
  );

  const indexes = await collection.indexes();
  const taxonomyIndex = indexes.find(
    (index) => index && index.key && index.key["source.wpTaxonomy"] === 1,
  );

  let droppedIndex = null;
  if (taxonomyIndex?.name) {
    await collection.dropIndex(taxonomyIndex.name);
    droppedIndex = taxonomyIndex.name;
  }

  console.log(
    JSON.stringify(
      {
        success: true,
        matchedCount: unsetResult.matchedCount,
        modifiedCount: unsetResult.modifiedCount,
        droppedIndex,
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

