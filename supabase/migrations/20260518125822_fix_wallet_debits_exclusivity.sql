-- 1. Remove duplicate debits in active wallets, keeping only the oldest association
DO $DO$
DECLARE
  rec RECORD;
BEGIN
  FOR rec IN
    SELECT debito_id
    FROM public.carteira_debitos cd
    JOIN public.carteiras c ON cd.carteira_id = c.id
    WHERE c.status != 'Excluída'
    GROUP BY debito_id
    HAVING COUNT(*) > 1
  LOOP
    DELETE FROM public.carteira_debitos
    WHERE debito_id = rec.debito_id
      AND carteira_id NOT IN (
        SELECT cd2.carteira_id
        FROM public.carteira_debitos cd2
        JOIN public.carteiras c2 ON cd2.carteira_id = c2.id
        WHERE cd2.debito_id = rec.debito_id AND c2.status != 'Excluída'
        ORDER BY c2.created_at ASC
        LIMIT 1
      )
      AND carteira_id IN (SELECT id FROM public.carteiras WHERE status != 'Excluída');
  END LOOP;
END $DO$;

-- 2. Add column to track active wallet status on Debitos_imoveis
ALTER TABLE public."Debitos_imoveis" ADD COLUMN IF NOT EXISTS in_active_wallet boolean DEFAULT false;

-- 3. Sync the new column with existing data
UPDATE public."Debitos_imoveis" d
SET in_active_wallet = true
WHERE EXISTS (
    SELECT 1
    FROM public.carteira_debitos cd
    JOIN public.carteiras c ON cd.carteira_id = c.id
    WHERE cd.debito_id = d."IdGuia"
      AND c.status != 'Excluída'
);

-- 4. Create trigger functions to keep it synced automatically
CREATE OR REPLACE FUNCTION public.update_debito_in_active_wallet()
RETURNS trigger AS $DO$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF EXISTS (SELECT 1 FROM public.carteiras WHERE id = NEW.carteira_id AND status != 'Excluída') THEN
      UPDATE public."Debitos_imoveis" SET in_active_wallet = true WHERE "IdGuia" = NEW.debito_id;
    END IF;
  ELSIF TG_OP = 'DELETE' THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.carteira_debitos cd
      JOIN public.carteiras c ON cd.carteira_id = c.id
      WHERE cd.debito_id = OLD.debito_id AND c.status != 'Excluída'
    ) THEN
      UPDATE public."Debitos_imoveis" SET in_active_wallet = false WHERE "IdGuia" = OLD.debito_id;
    END IF;
  END IF;
  RETURN NULL;
END;
$DO$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_update_debito_in_active_wallet ON public.carteira_debitos;
CREATE TRIGGER trg_update_debito_in_active_wallet
AFTER INSERT OR DELETE ON public.carteira_debitos
FOR EACH ROW EXECUTE FUNCTION public.update_debito_in_active_wallet();

CREATE OR REPLACE FUNCTION public.update_debitos_on_carteira_status_change()
RETURNS trigger AS $DO$
BEGIN
  IF OLD.status != NEW.status THEN
    IF NEW.status = 'Excluída' THEN
      UPDATE public."Debitos_imoveis" d
      SET in_active_wallet = false
      FROM public.carteira_debitos cd
      WHERE cd.debito_id = d."IdGuia" AND cd.carteira_id = NEW.id
        AND NOT EXISTS (
          SELECT 1 FROM public.carteira_debitos cd2
          JOIN public.carteiras c2 ON cd2.carteira_id = c2.id
          WHERE cd2.debito_id = d."IdGuia" AND c2.status != 'Excluída' AND c2.id != NEW.id
        );
    ELSIF OLD.status = 'Excluída' AND NEW.status != 'Excluída' THEN
      UPDATE public."Debitos_imoveis" d
      SET in_active_wallet = true
      FROM public.carteira_debitos cd
      WHERE cd.debito_id = d."IdGuia" AND cd.carteira_id = NEW.id;
    END IF;
  END IF;
  RETURN NEW;
END;
$DO$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_update_debitos_on_carteira_status_change ON public.carteiras;
CREATE TRIGGER trg_update_debitos_on_carteira_status_change
AFTER UPDATE ON public.carteiras
FOR EACH ROW EXECUTE FUNCTION public.update_debitos_on_carteira_status_change();
