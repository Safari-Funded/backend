import { Request, Response } from "express";
import metaService from "./meta.service";
import { UserRequest } from "../../middlewares";
import { sendError, sendSuccess, useAsyncHandler } from "../../handlers";

export class MetaController {
  getAllCountries = useAsyncHandler(async (req: Request, res: Response) => {
    try {
      const { region, subregion, iso2, iso3 } = req.query;
      const countries = await metaService.getCountries({
        region: region as string,
        subregion: subregion as string,
        iso2: iso2 as string,
        iso3: iso3 as string,
      });
      return sendSuccess({
        res,
        message: "Countries Retrieved",
        data: countries,
      });
    } catch (error) {
      return sendError({ res, error });
    }
  });
  getSingleCountry = useAsyncHandler(async (req: Request, res: Response) => {
    try {
      const { code } = req.params;
      const country = await metaService.getSingleCountry(
        code as unknown as string,
      );
      if (!country) {
        return sendError({
          res,
          error: "Country not found",
        });
      }
      return sendSuccess({
        res,
        message: "Country Retrieved",
        data: country,
      });
    } catch (error) {
      return sendError({ res, error });
    }
  });
}

export default new MetaController();
