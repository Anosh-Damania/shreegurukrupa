-- Database-level guarantees that application code alone cannot be trusted to keep.
-- These hold even if a node is edited from psql or by a future integration.

-- 1. A node may only sit under a parent of the same tree.
-- 2. A product is a leaf: it can never be the parent of another node.
-- 3. A node can never be its own ancestor (cycle protection for arbitrary depth).
CREATE OR REPLACE FUNCTION showcase_nodes_integrity() RETURNS trigger AS $$
DECLARE
  v_parent_tree uuid;
  v_parent_kind node_kind;
  v_ancestor uuid;
  v_hops integer := 0;
BEGIN
  IF NEW.parent_id IS NOT NULL THEN
    IF NEW.parent_id = NEW.id THEN
      RAISE EXCEPTION 'A node cannot be its own parent' USING ERRCODE = 'check_violation';
    END IF;

    SELECT tree_id, kind INTO v_parent_tree, v_parent_kind FROM nodes WHERE id = NEW.parent_id;

    IF NOT FOUND THEN
      -- A concurrent delete would make the foreign key fail anyway; nothing to guard here.
      RETURN NEW;
    END IF;

    IF v_parent_tree <> NEW.tree_id THEN
      RAISE EXCEPTION 'Parent node must belong to the same tree' USING ERRCODE = 'check_violation';
    END IF;

    IF v_parent_kind = 'product' THEN
      RAISE EXCEPTION 'A product is a leaf and cannot have children' USING ERRCODE = 'check_violation';
    END IF;

    -- Walk up from the new parent; if we meet NEW.id we would create a cycle.
    v_ancestor := NEW.parent_id;
    WHILE v_ancestor IS NOT NULL LOOP
      IF v_ancestor = NEW.id THEN
        RAISE EXCEPTION 'A node cannot be moved under its own descendant' USING ERRCODE = 'check_violation';
      END IF;
      v_hops := v_hops + 1;
      IF v_hops > 1000 THEN
        RAISE EXCEPTION 'Node hierarchy is too deep' USING ERRCODE = 'check_violation';
      END IF;
      SELECT parent_id INTO v_ancestor FROM nodes WHERE id = v_ancestor;
    END LOOP;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS nodes_integrity_guard ON nodes;
CREATE TRIGGER nodes_integrity_guard
  BEFORE INSERT OR UPDATE OF parent_id, tree_id, kind ON nodes
  FOR EACH ROW EXECUTE FUNCTION showcase_nodes_integrity();

-- Switching a cluster into a product requires that it has no children: a product is a
-- leaf. The product profile row itself is created by the service layer inside the same
-- transaction; this trigger only enforces the leaf invariant independently of the app.
CREATE OR REPLACE FUNCTION showcase_node_kind_guard() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.kind = 'product' AND NEW.kind = 'cluster' THEN
    IF EXISTS (SELECT 1 FROM nodes WHERE parent_id = NEW.id) THEN
      RAISE EXCEPTION 'A product with children cannot become a cluster; move or delete its children first'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS nodes_kind_guard ON nodes;
CREATE TRIGGER nodes_kind_guard
  BEFORE UPDATE OF kind ON nodes
  FOR EACH ROW EXECUTE FUNCTION showcase_node_kind_guard();
