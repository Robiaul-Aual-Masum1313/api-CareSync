import { Router } from "express";
import * as controller from "./payment.controller.js";

export const checkout = Router();
checkout.post("/:id/checkout", controller.startCheckout);
