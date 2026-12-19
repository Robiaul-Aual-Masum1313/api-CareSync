import { Router } from "express";
import * as controller from "./operator.controller.js";

export const operator = Router();
operator.get("/profile", controller.profile);
operator.put("/profile", controller.submit);
