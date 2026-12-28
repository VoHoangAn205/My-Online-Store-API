require("dotenv").config({ path: ".env.test" });
const { default: mongoose } = require("mongoose");

const TEST_MONGO_URI = process.env.TEST_MONGO_URI;

const connectTestDb = async () => {
  await mongoose.connect(TEST_MONGO_URI);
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
};

module.exports = { connectTestDb, clearTestDb, closeTestDb };
