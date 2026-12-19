import { Router } from "express";
import * as controller from "./department.controller.js";

export const categories = Router();
categories.get("/", controller.list);
categories.post("/", controller.change);
