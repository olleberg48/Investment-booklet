/**
 * Generate a bcrypt hash for the seeded admin password.
 * Usage:  npm run hash -- 'your-password-here'
 * Copy the printed hash into ADMIN_PASSWORD_HASH in .env.local / Vercel.
 */
import bcrypt from "bcryptjs";

const pw = process.argv[2];
if (!pw) {
  console.error("Usage: npm run hash -- 'your-password'");
  process.exit(1);
}
const hash = bcrypt.hashSync(pw, 12);
console.log(hash);
