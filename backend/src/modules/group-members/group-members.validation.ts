import { z } from "zod";
import { resourceIdSchema } from "../shared/resource";
export const addMemberSchema = z.object({ contactId: resourceIdSchema }).strict();
