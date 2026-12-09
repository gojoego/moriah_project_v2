import { z } from "zod";

export const paginationSchema = z.object({
    limit: z.coerce.number().int().min(1).max(50).default(20),
    offset: z.coerce.number().int().min(0).max(1000).default(0),
    before: z.guid().optional(),
    beforeCreatedAt: z.iso.datetime({ offset: true }).optional(),
}).refine(
    ({ before, beforeCreatedAt, offset }) =>
        (!before && !beforeCreatedAt) ||
        (!!before && !!beforeCreatedAt && offset === 0),
    {
        message: "Cursor pagination requires both boundary values and zero offset",
    }
);

export type Pagination = z.infer<typeof paginationSchema>;