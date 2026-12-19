export const origin = process.env.CLIENT_ORIGIN || "http://localhost:3000";
export const adminEmail = "admin@caresync.com";
export const authSecret = () => process.env.BETTER_AUTH_SECRET || process.env.JWT_SECRET;
