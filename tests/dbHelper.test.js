const { MongoMemoryReplSet } = require("mongodb-memory-server");
const { default: mongoose } = require("mongoose");

let replSet;

const connectTestDb = async () => {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const url = replSet.getUri();
  await mongoose.connect(url);
};

const clearTestDb = async () => {
  const collections = await mongoose.connection.collections;
  for (const key in collections) {
    await collections[key].deleteMany();
  }
};

const closeTestDb = async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.connection.close();
  await replSet.stop();
};

module.exports = { connectTestDb, clearTestDb, closeTestDb };
