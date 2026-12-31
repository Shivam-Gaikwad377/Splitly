import * as repository from "./groups.repository";
import { lockOwnedGroup, notFound, transaction } from "../shared/resource";

export const listGroups = repository.listGroups;
export async function createGroup(ownerId: string, name: string) {
    return transaction(async (client) => {
        const group = await repository.insertGroup(client, ownerId, name);
        await repository.addCreatorMember(client, ownerId, group.id);
        return group;
    });
}
export async function getGroup(ownerId: string, id: string) {
    return (await repository.findGroup(ownerId, id)) ?? notFound("Group");
}
export async function updateGroup(ownerId: string, id: string, name: string) {
    return transaction(async (client) => {
        await lockOwnedGroup(client, ownerId, id);
        return repository.updateGroup(client, id, name);
    });
}
export async function deleteGroup(ownerId: string, id: string) {
    return transaction(async (client) => {
        await lockOwnedGroup(client, ownerId, id);
        await repository.deleteGroup(client, id);
    });
}
