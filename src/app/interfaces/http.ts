import type { RequestHandler } from "express";

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  role: "patient" | "operator" | "admin";
  image?: string | null;
};

export type Handler = RequestHandler<Record<string, string>, unknown, Record<string, unknown>>;
