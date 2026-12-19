import { Router } from "express";
import * as controller from "./visit.controller.js";

export const visits = Router();
visits.get("/", controller.list);
visits.patch("/:id", controller.update);
