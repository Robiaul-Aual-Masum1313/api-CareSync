import { Router } from "express";
import * as controller from "./patient.controller.js";
import { privateCache } from "../../middlewares/private-cache.js";

export const patient = Router();
patient.use(privateCache);
patient.get("/", controller.profile);
patient.patch("/profile", controller.edit);
patient.route("/saved/:id").all(controller.validSpecialist).put(controller.save).delete(controller.remove);
patient.get("/payments", controller.payments);
patient.get("/payments/:id/receipt", controller.receipt);
