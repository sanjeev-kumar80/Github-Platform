require("dotenv").config();
const bcrypt = require("bcryptjs");
const connectDB = require("../config/db");
const User = require("../models/User");

async function seedDemoUser() {
  if (process.env.NODE_ENV === "production") throw new Error("The demo account seed is disabled in production.");
  if (!process.env.AUTH_JWT_SECRET || process.env.AUTH_JWT_SECRET.length < 32) {
    throw new Error("Set a random AUTH_JWT_SECRET with at least 32 characters first.");
  }
  await connectDB();
  const email = process.env.DEMO_USER_EMAIL || "demo@devspace.local";
  const password = process.env.DEMO_USER_PASSWORD || "DevSpaceDemo#2026";
  const passwordHash = await bcrypt.hash(password, 12);
  const user = await User.findOneAndUpdate(
    { email },
    { $set: { name: "DevSpace Demo", email, passwordHash, isEmailVerified: true }, $unset: { emailVerificationHash: 1, emailVerificationExpires: 1 } },
    { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true },
  );
  console.log(`Demo account ready: ${user.email}`);
  console.log("Use DEMO_USER_PASSWORD from your server environment, or the local default shown in the setup notes.");
}

seedDemoUser().then(() => process.exit(0)).catch((error) => {
  console.error(`Could not seed demo user: ${error.message}`);
  process.exit(1);
});
