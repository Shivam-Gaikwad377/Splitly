import * as repository from "./group-members.repository";
import {
    conflict,
    lockOwnedGroup,
    notFound,
    requireOwnedGroup,
    transaction,
} from "../shared/resource";

export async function listMembers(ownerId: string, groupId: string) {
    await requireOwnedGroup(ownerId, groupId);
    return repository.listMembers(groupId);
}
export async function addMember(ownerId: string, groupId: string, contactId: string) {
    return transaction(async (client) => {
        await lockOwnedGroup(client, ownerId, groupId);
        if (!(await repository.findOwnedContact(client, ownerId, contactId))) notFound("Contact");
        return (
            (await repository.insertMember(client, groupId, contactId)) ??
            conflict("This contact is already a member.", "GROUP_MEMBER_ALREADY_EXISTS")
        );
    });
}
export async function removeMember(ownerId: string, groupId: string, memberId: string) {
    return transaction(async (client) => {
        await lockOwnedGroup(client, ownerId, groupId);
        const member = await repository.findMember(client, groupId, memberId);
        if (!member) notFound("Group member");
        if (member.isSelf) conflict("The creator cannot be removed.", "CREATOR_MEMBER_REQUIRED");
        if (await repository.memberHasExpenses(client, memberId))
            conflict("This member has expense history.", "MEMBER_IN_USE");
        await repository.deleteMember(client, memberId);
    });
}
