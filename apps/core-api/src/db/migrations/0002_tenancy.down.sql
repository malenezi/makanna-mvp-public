-- Reverses 0002_tenancy.sql (owner only). Run only before any tenant data exists.
DROP TABLE IF EXISTS core.establishments;
DROP PROCEDURE IF EXISTS core.apply_tenant_policy(regclass, text);
DROP FUNCTION IF EXISTS core.ctx_is_platform(), core.ctx_establishment_id(), core.ctx_user_id(), core.ctx_role();
