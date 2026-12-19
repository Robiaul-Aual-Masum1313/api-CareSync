import { Router } from "express";
import * as controller from "./doctor.controller.js";

export const doctors = Router();
doctors.get("/", controller.search);
doctors.get("/:id", controller.details);

export const home = Router();
home.get("/", controller.featured);
