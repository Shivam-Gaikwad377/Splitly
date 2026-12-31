import { requireOwnedGroup } from "../shared/resource";
import { readBalances } from "./balances.repository";
export async function getBalances(ownerId: string, groupId: string) {
    await requireOwnedGroup(ownerId, groupId);
    return readBalances(ownerId, groupId);
}
