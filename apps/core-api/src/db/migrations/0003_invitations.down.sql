-- Reverses 0003_invitations.sql (owner only). Run only before real invitations exist.
DROP FUNCTION IF EXISTS core.accept_invitation(text, uuid);
DROP FUNCTION IF EXISTS core.invitation_preview(text);
DROP TABLE IF EXISTS core.role_bindings;
DROP TABLE IF EXISTS core.invitations;
