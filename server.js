require("dotenv").config();
const app = require("./app");
const connectDB = require("./config/dbConn");
const { default: mongoose } = require("mongoose");

const port = process.env.PORT || 3500;

// connect to MongoDB
connectDB();

mongoose.connection.once("open", () => {
  console.log("Connected to MongoDB");
  const server = app.listen(port, () => {
    console.log(`Server running on port ${port}`);
  });

  process.on("SIGTERM", () => {
    console.log("SIGTERM received. Closing HTTP server...");
    server.close(async () => {
      await mongoose.connection.close();
      process.exit(0);
    });
  });
});
