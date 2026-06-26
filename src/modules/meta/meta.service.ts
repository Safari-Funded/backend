import { CountryList } from "../shared/constants";
import { CountryQuery } from "./types";

export class MetaService {
  getCountries = async (query: CountryQuery) => {
    const normalizedQuery = {
      region: query.region?.trim().toLowerCase(),
      subregion: query.subregion?.trim().toLowerCase(),
      iso2: query.iso2?.trim().toUpperCase(),
      iso3: query.iso3?.trim().toUpperCase(),
    };

    return CountryList.filter((country) => {
      if (
        normalizedQuery.region &&
        country.region?.toLowerCase() !== normalizedQuery.region
      ) {
        return false;
      }

      if (
        normalizedQuery.subregion &&
        country.subregion?.toLowerCase() !== normalizedQuery.subregion
      ) {
        return false;
      }

      if (
        normalizedQuery.iso2 &&
        country.iso2?.toUpperCase() !== normalizedQuery.iso2
      ) {
        return false;
      }

      if (
        normalizedQuery.iso3 &&
        country.iso3?.toUpperCase() !== normalizedQuery.iso3
      ) {
        return false;
      }

      return true;
    });
  };
  getSingleCountry = async (code: string) => {
    return CountryList.find(
      (country) =>
        country.iso2?.toUpperCase() === code.toUpperCase() ||
        country.iso3?.toUpperCase() === code.toUpperCase(),
    );
  };
}

export default new MetaService();
