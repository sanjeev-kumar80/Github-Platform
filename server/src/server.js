
require("dotenv").config();

const app = require("./app");
const connectDB = require("./config/db");

const PORT = process.env.PORT || 5000;

const startServer = async () => {
  try {
    if (!process.env.AUTH_JWT_SECRET || process.env.AUTH_JWT_SECRET.length < 32) {
      throw new Error("Set AUTH_JWT_SECRET to a random secret with at least 32 characters.");
    }

    await connectDB();

    app.listen(PORT, () => {
      console.log("--------------------------------");
      console.log(" DevSpace Backend Started");
      console.log(` Server: http://localhost:${PORT}`);
      console.log(` Health: http://localhost:${PORT}/api/health`);
      console.log("--------------------------------");
    });
  } catch (error) {
    console.error("Server startup failed:", error.message);
    process.exit(1);
  }
};

startServer();
