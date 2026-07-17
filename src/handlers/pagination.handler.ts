import { Model, PopulateOptions, QueryFilter } from "mongoose";
import { parseDate } from "../helpers";
import z from "zod";

export const paginationSchema = z.object({
  page: z
    .string()
    .optional()
    .transform((val) => (val ? Number(val) : 1))
    .refine((val) => val > 0, { message: "Page must be greater than 0" }),

  per_page: z
    .string()
    .optional()
    .transform((val) => (val ? Number(val) : 10))
    .refine((val) => val > 0, { message: "Limit must be greater than 0" }),

  search: z.string().optional(),
  user_id: z.string().optional(),

  start_date: z
    .string()
    .optional()
    .transform((val) => (val ? parseDate(val) : undefined)),

  end_date: z
    .string()
    .optional()
    .transform((val) => (val ? parseDate(val) : undefined)),

  is_export: z
    .string()
    .optional()
    .transform((val) => val === "true"),
});

export interface PaginationOptions {
  page: number;
  per_page: number;
  populate?: PopulateOptions | PopulateOptions[];
  sort?: Record<string, 1 | -1>;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  per_page: number;
  total_pages: number;
  timestamp: Date;
}

export const usePaginate = async <T>({
  model,
  filters,
  options,
}: {
  model: Model<T>;
  filters: QueryFilter<T>;
  options: PaginationOptions;
}): Promise<PaginatedResult<T>> => {
  const page = Math.max(1, options.page ?? 1);
  const perPage = Math.max(1, options.per_page ?? 10);
  const skip = (page - 1) * perPage;

  const sort = options.sort ?? { created_at: -1 };

  const [total, items] = await Promise.all([
    model.countDocuments(filters),
    model
      .find(filters)
      .sort(sort)
      .skip(skip)
      .limit(perPage)
      .populate(options.populate ?? [])
      .exec(),
  ]);

  return {
    items,
    total,
    page,
    per_page: perPage,
    total_pages: Math.ceil(total / perPage),
    timestamp: new Date(),
  };
};
