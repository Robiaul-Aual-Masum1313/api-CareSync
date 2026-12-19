import { Router } from "express";
import * as controller from "./analytics.controller.js";

export const analytics = Router();
analytics.get("/", controller.earnings);
