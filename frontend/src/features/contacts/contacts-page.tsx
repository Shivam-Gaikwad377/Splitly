import { useCallback, useState, type FormEvent } from "react";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { splitlyApi, type Contact } from "../splitly/splitly-api";
import { useAction, useResource } from "../splitly/use-resource";
import { EmptyState, QueryStatus, Section } from "../splitly/splitly-ui";

function ContactForm({
    contact,
    busy,
    onSave,
    onCancel,
}: {
    contact?: Contact;
    busy: boolean;
    onSave: (input: { name: string; email: string | null; phone: string | null }) => void;
    onCancel: () => void;
}) {
    const [name, setName] = useState(contact?.name ?? "");
    const [email, setEmail] = useState(contact?.email ?? "");
    const [phone, setPhone] = useState(contact?.phone ?? "");
    function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (name.trim())
            onSave({ name: name.trim(), email: email.trim() || null, phone: phone.trim() || null });
    }
    return (
        <form onSubmit={submit} className="space-y-3 rounded-lg border p-4">
            <h3 className="font-medium">{contact ? "Edit contact" : "New contact"}</h3>
            <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-3">
                <Label className="block">
                    Name
                    <Input
                        required
                        maxLength={100}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                    />
                </Label>
                <Label className="block">
                    Email (optional)
                    <Input
                        type="email"
                        maxLength={255}
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                    />
                </Label>
                <Label className="block">
                    Phone (optional)
                    <Input
                        type="tel"
                        placeholder="+91…"
                        maxLength={40}
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                    />
                </Label>
            </fieldset>
            <div className="flex gap-2">
                <Button type="submit" disabled={busy || !name.trim()}>
                    {busy ? "Saving…" : "Save contact"}
                </Button>
                <Button type="button" variant="outline" disabled={busy} onClick={onCancel}>
                    Cancel
                </Button>
            </div>
        </form>
    );
}

export function ContactsPage() {
    const { accessToken } = useAuth();
    const token = accessToken ?? "";
    const load = useCallback(() => splitlyApi.contacts(token), [token]);
    const query = useResource(load);
    const [editing, setEditing] = useState<Contact | "new" | null>(null);
    const action = useAction(query.reload);
    const contacts = query.data ?? [];
    return (
        <div className="space-y-6">
            <header>
                <h1 className="text-2xl font-semibold">Contacts</h1>
                <p className="mt-1 text-muted-foreground">People you share expenses with.</p>
            </header>
            <Section
                title="Your contacts"
                action={
                    <Button disabled={action.busy} onClick={() => setEditing("new")}>
                        Add contact
                    </Button>
                }
            >
                {editing && (
                    <ContactForm
                        key={editing === "new" ? "new" : editing.id}
                        contact={editing === "new" ? undefined : editing}
                        busy={action.busy}
                        onCancel={() => setEditing(null)}
                        onSave={async (input) => {
                            const saved = await action.run(
                                () =>
                                    editing === "new"
                                        ? splitlyApi.createContact(token, input)
                                        : splitlyApi.updateContact(token, editing.id, input),
                                "Contact saved",
                            );
                            if (saved) setEditing(null);
                        }}
                    />
                )}
                <QueryStatus {...query} />
                {query.data && contacts.length === 0 && (
                    <EmptyState>No contacts yet. Add someone to start sharing expenses.</EmptyState>
                )}
                <ul className="divide-y">
                    {contacts.map((contact) => (
                        <li
                            key={contact.id}
                            className="flex flex-wrap items-center justify-between gap-3 py-4"
                        >
                            <div className="min-w-0">
                                <p className="font-medium">{contact.name}</p>
                                <p className="break-all text-sm text-muted-foreground">
                                    {[contact.email, contact.phone].filter(Boolean).join(" · ") ||
                                        "No contact details"}
                                </p>
                            </div>
                            <div className="flex gap-2">
                                <Button
                                    size="sm"
                                    variant="outline"
                                    disabled={action.busy}
                                    onClick={() => setEditing(contact)}
                                >
                                    Edit
                                </Button>
                                <Button
                                    size="sm"
                                    variant="destructive"
                                    disabled={action.busy}
                                    onClick={() => {
                                        if (window.confirm(`Delete ${contact.name}?`))
                                            void action.run(
                                                () => splitlyApi.deleteContact(token, contact.id),
                                                "Contact deleted",
                                            );
                                    }}
                                >
                                    Delete
                                </Button>
                            </div>
                        </li>
                    ))}
                </ul>
            </Section>
        </div>
    );
}
