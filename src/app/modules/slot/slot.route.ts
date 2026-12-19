import { Router } from "express";
import * as controller from "./slot.controller.js";

export const slots = Router();
slots.get("/", controller.list);
slots.all(["/", "/:id"], controller.save);
