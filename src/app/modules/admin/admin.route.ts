import { Router } from "express";
import * as controller from "./admin.controller.js";
import { overview } from "../analytics/analytics.controller.js";
import { categories } from "../department/department.route.js";
import { privateCache } from "../../middlewares/private-cache.js";

export const admin = Router();
admin.use(privateCache);
admin.patch("/users/:id", controller.updateUser);
admin.get("/doctors/:id/credential", controller.credential);
admin.patch("/doctors/:id", controller.review);
admin.use("/departments", categories);
admin.get("/overview", overview);
admin.get("/:view", controller.list);
