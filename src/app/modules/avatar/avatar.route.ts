import { Router } from "express";
import * as controller from "./avatar.controller.js";
import { raw } from "express";
import { types } from "./avatar.service.js";
import { requireUser } from "../../middlewares/session.js";

export const avatars = Router();
avatars.post("/", requireUser(), raw({ type: [...types.keys()], limit: "3mb", inflate: false }), controller.upload);
