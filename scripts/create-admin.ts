import bcrypt from "bcryptjs";
import "dotenv/config";
import { db } from "../app/Repositories/db";
import { closeDatabase } from "../database/drizzle";

const email = String(process.env.BOOTSTRAP_ADMIN_EMAIL || "")
    .trim()
    .toLowerCase();
const password = String(process.env.BOOTSTRAP_ADMIN_PASSWORD || "");

if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("Set BOOTSTRAP_ADMIN_EMAIL to a valid administrator email address.");
}
if (password.length < 16) {
    throw new Error("BOOTSTRAP_ADMIN_PASSWORD must contain at least 16 characters.");
}

if (password !== password.trim()) {
    // Sign-in trims the password, so this one could never match.
    throw new Error("BOOTSTRAP_ADMIN_PASSWORD must not start or end with a space.");
}

const password_hash = await bcrypt.hash(password, 12);
const existing = await db.findUserByEmail(email);

if (existing) {
    await db.updateUser(existing.id, {
        password_hash,
        role: "admin",
        admin_type: "super_admin",
        is_verified: true,
        account_active: true,
        is_banned: false,
        ban_reason: "",
        refresh_token_hash: null,
        session_version: Number(existing.session_version || 1) + 1,
    });
    process.stdout.write(`Administrator credentials rotated for ${email}.\n`);
} else {
    await db.createUser({
        name: "Platform Administrator",
        email,
        password_hash,
        role: "admin",
        admin_type: "super_admin",
        is_verified: true,
        verification_token: null,
        verification_token_expires: null,
        reset_token_hash: null,
        reset_token_expires: null,
        refresh_token_hash: null,
        two_factor_secret: null,
        two_factor_enabled: false,
        account_active: true,
        mobile_verified: true,
        is_banned: false,
        session_version: 1,
    });
    process.stdout.write(`Administrator account created for ${email}.\n`);
}

process.stdout.write(
    "Start the server again to sign in. If it was running during this command, stop it and run the command again.\n",
);

await closeDatabase();
