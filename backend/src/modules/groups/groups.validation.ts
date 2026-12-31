import { z } from "zod";
import { nameSchema } from "../shared/resource";
export const groupSchema = z.object({ name: nameSchema }).strict();
export type GroupInput = z.infer<typeof groupSchema>;
