import { Router } from "express";
import * as controller from "./appointment.controller.js";
import { privateCache } from "../../middlewares/private-cache.js";
import { checkout } from "../payment/payment.route.js";

export const appointments = Router();
appointments.use(privateCache);
appointments.use(checkout);
appointments.get("/", controller.list);
appointments.post("/", controller.book);
appointments.patch("/:id/cancel", controller.cancel);
appointments.patch("/:id/rating", controller.rate);
