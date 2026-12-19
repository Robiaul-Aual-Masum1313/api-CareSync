import { Router } from "express";
import * as controller from "./assistant.controller.js";

export const assistant = Router();
assistant.post("/", controller.respond);
