import { Router } from "express";
import * as controller from "./support.controller.js";

export const support = Router();
support.post("/", controller.create);
