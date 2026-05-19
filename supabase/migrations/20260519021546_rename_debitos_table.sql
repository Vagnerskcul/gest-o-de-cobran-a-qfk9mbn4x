-- 1. Drop policies depending on the table (we will recreate them with new names)
DROP POLICY IF EXISTS "authenticated_all_debitos_imoveis" ON public."Debitos_imoveis";
DROP POLICY IF EXISTS "authenticated_select_debitos" ON public."Debitos_imoveis";
DROP POLICY IF EXISTS "authenticated_all_debitos_imoveis" ON public."Debitos";
DROP POLICY IF EXISTS "authenticated_select_debitos" ON public."Debitos";

-- 2. Rename the table
ALTER TABLE IF EXISTS public."Debitos_imoveis" RENAME TO "Debitos";

-- 3. Add new columns
ALTER TABLE public."Debitos" 
  ADD COLUMN IF NOT EXISTS "VlrOriginal" REAL,
  ADD COLUMN IF NOT EXISTS "VlrCorrecao" REAL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "VlrHonorarios" REAL DEFAULT 0;

-- 4. Recreate RLS policies with new names
CREATE POLICY "authenticated_all_debitos" ON public."Debitos"
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- 5. Calculate VlrOriginal for existing rows
UPDATE public."Debitos"
SET "VlrOriginal" = COALESCE("VlrTotalGuia", 0) - COALESCE("VlrJuros", 0) - COALESCE("VlrMulta", 0)
WHERE "VlrOriginal" IS NULL;

-- 6. Update references in functions
CREATE OR REPLACE FUNCTION public.update_debito_in_active_wallet()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF EXISTS (SELECT 1 FROM public.carteiras WHERE id = NEW.carteira_id AND status != 'Excluída') THEN
      UPDATE public."Debitos" SET in_active_wallet = true WHERE "IdGuia" = NEW.debito_id;
    END IF;
  ELSIF TG_OP = 'DELETE' THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.carteira_debitos cd
      JOIN public.carteiras c ON cd.carteira_id = c.id
      WHERE cd.debito_id = OLD.debito_id AND c.status != 'Excluída'
    ) THEN
      UPDATE public."Debitos" SET in_active_wallet = false WHERE "IdGuia" = OLD.debito_id;
    END IF;
  END IF;
  RETURN NULL;
END;
$function$;

CREATE OR REPLACE FUNCTION public.update_debitos_on_carteira_status_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
BEGIN
  IF OLD.status != NEW.status THEN
    IF NEW.status = 'Excluída' THEN
      UPDATE public."Debitos" d
      SET in_active_wallet = false
      FROM public.carteira_debitos cd
      WHERE cd.debito_id = d."IdGuia" AND cd.carteira_id = NEW.id
        AND NOT EXISTS (
          SELECT 1 FROM public.carteira_debitos cd2
          JOIN public.carteiras c2 ON cd2.carteira_id = c2.id
          WHERE cd2.debito_id = d."IdGuia" AND c2.status != 'Excluída' AND c2.id != NEW.id
        );
    ELSIF OLD.status = 'Excluída' AND NEW.status != 'Excluída' THEN
      UPDATE public."Debitos" d
      SET in_active_wallet = true
      FROM public.carteira_debitos cd
      WHERE cd.debito_id = d."IdGuia" AND cd.carteira_id = NEW.id;
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;
