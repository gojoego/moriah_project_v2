import { z } from "zod";

export const paginationSchema = z.object({
    limit: z.coerce.number().int().min(1).max(50).default(20),
    offset: z.coerce.number().int().min(0).max(1000).default(0),
    before: z.guid().optional(),
}).refine(({ before, offset }) => !before || offset === 0);

export type Pagination = z.infer<typeof paginationSchema>;
