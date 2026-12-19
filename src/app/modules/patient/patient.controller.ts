import type { Handler } from "../../interfaces/http.js";
import * as service from "./patient.service.js";
import { ObjectId } from "mongodb";
import { profileFields } from "./patient.validation.js";

export const profile: Handler = async (_req, res) => {
  res.json(await service.profile(res.locals.user.id));
};

export const edit: Handler = async (req, res) => {
  const fields = profileFields(req.body);
  if (!fields) return res.status(400).json({ error: "Enter a name, a valid phone number (7–15 digits) or leave the phone blank, and a bio up to 500 characters." });
  res.json(await service.edit(res.locals.user.id, fields));
};

export const validSpecialist: Handler = (req, res, next) => {
  if (!ObjectId.isValid(req.params.id)) return res.status(400).json({ error: "Invalid specialist." });
  next();
};

export const save: Handler = async (req, res) => {
  res.json(await service.save(res.locals.user.id, req.params.id));
};

export const remove: Handler = async (req, res) => {
  res.json(await service.remove(res.locals.user.id, req.params.id));
};

export const payments: Handler = async (_req, res) => {
  res.json(await service.payments(res.locals.user.id));
};

export const receipt: Handler = async (req, res) => {
  if (!ObjectId.isValid(req.params.id)) return res.sendStatus(404);
  const { pdf, paymentId } = await service.receipt(res.locals.user.id, res.locals.user.name, req.params.id);
  res.attachment("CareSync-" + paymentId + ".pdf").type("application/pdf").send(pdf);
};
