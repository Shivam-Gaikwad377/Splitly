-- Apply once, in a transaction, after backing up the existing database.
BEGIN;

ALTER TABLE contacts ADD COLUMN is_self boolean NOT NULL DEFAULT false;
CREATE UNIQUE INDEX contacts_one_self_per_owner ON contacts(owner_user_id) WHERE is_self;
CREATE INDEX contacts_owner_idx ON contacts(owner_user_id);
CREATE INDEX groups_owner_idx ON groups(created_by);
CREATE INDEX group_members_contact_idx ON group_members(contact_id);
CREATE INDEX expenses_group_idx ON expenses(group_id);
CREATE INDEX expenses_payer_idx ON expenses(paid_by_group_member_id);
CREATE INDEX expense_participant_member_idx ON expense_participant(group_member_id);

-- Refuse a lossy conversion or legacy orphan rows; repair them before rerunning.
ALTER TABLE expenses ADD CONSTRAINT expenses_valid_amount
    CHECK (amount > 0 AND amount <= 9999999999.99 AND amount=round(amount,2));
ALTER TABLE expenses ALTER COLUMN amount TYPE numeric(12,2);
ALTER TABLE group_members ADD CONSTRAINT group_members_group_id_id_key UNIQUE(group_id,id);
ALTER TABLE expenses ADD CONSTRAINT expenses_payer_in_group
    FOREIGN KEY(group_id,paid_by_group_member_id) REFERENCES group_members(group_id,id)
    DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE expense_participant ADD CONSTRAINT expense_participant_member_fk
    FOREIGN KEY(group_member_id) REFERENCES group_members(id)
    DEFERRABLE INITIALLY DEFERRED;

-- Validate participant group membership even for writes outside the API.
CREATE FUNCTION validate_expense_participant_group() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM expenses e JOIN group_members m ON m.group_id=e.group_id
        WHERE e.id=NEW.expense_id AND m.id=NEW.group_member_id
    ) THEN
        RAISE EXCEPTION 'Participant must belong to the expense group' USING ERRCODE='23514';
    END IF;
    RETURN NEW;
END;
$$;
DO $$ BEGIN
    IF EXISTS(
        SELECT 1 FROM expense_participant p JOIN expenses e ON e.id=p.expense_id
        JOIN group_members m ON m.id=p.group_member_id WHERE e.group_id<>m.group_id
    ) THEN RAISE EXCEPTION 'Legacy cross-group participants must be repaired before migrating'; END IF;
END $$;

CREATE TRIGGER expense_participant_group_guard
BEFORE INSERT OR UPDATE OF expense_id,group_member_id ON expense_participant
FOR EACH ROW EXECUTE FUNCTION validate_expense_participant_group();

COMMIT;
