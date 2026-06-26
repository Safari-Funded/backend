import { Router } from "express";
import metaController from "./meta.controller";
export const metaRoutes = Router();
metaRoutes.get("/countries", metaController.getAllCountries);
metaRoutes.get("/countries/:code", metaController.getSingleCountry);
