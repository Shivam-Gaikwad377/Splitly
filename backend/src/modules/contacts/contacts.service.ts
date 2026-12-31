import * as repository from "./contacts.repository";
import type { CreateContact, UpdateContact } from "./contacts.validation";
import { conflict, notFound, postgresCode } from "../shared/resource";

export const createContact = (ownerId: string, input: CreateContact) =>
    repository.insertContact(ownerId, input);
export const listContacts = repository.listContacts;

export async function getContact(ownerId: string, id: string) {
    return (await repository.findContact(ownerId, id)) ?? notFound("Contact");
}

export async function updateContact(ownerId: string, id: string, input: UpdateContact) {
    return (await repository.updateContact(ownerId, id, input)) ?? notFound("Contact");
}

export async function deleteContact(ownerId: string, id: string) {
    try {
        if (!(await repository.deleteContact(ownerId, id))) notFound("Contact");
    } catch (error) {
        if (["23001", "23503"].includes(postgresCode(error) ?? ""))
            conflict("Remove this contact from its groups first.", "CONTACT_IN_USE");
        throw error;
    }
}
