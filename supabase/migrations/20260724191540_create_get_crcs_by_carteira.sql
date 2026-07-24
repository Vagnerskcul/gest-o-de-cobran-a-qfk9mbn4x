-- Function: get_crcs_by_carteira
-- Returns distinct CRCs linked to a wallet through the chain:
-- carteiras → carteira_debitos → Debitos → Fisico_outros → Contribuintes
-- Also includes the direct IdDevedor → Contribuintes.CRC path as fallback

CREATE OR REPLACE FUNCTION public.get_crcs_by_carteira(p_carteira_id uuid)
RETURNS TABLE(crc bigint) AS $$
SELECT DISTINCT fo."Crc" AS crc
FROM public.carteira_debitos cd
JOIN public."Debitos" d ON cd.guia_id = d."IdGuia"
JOIN public."Fisico_outros" fo ON d."IdOrigem" = fo."IdFisico"
WHERE cd.carteira_id = p_carteira_id
  AND fo."Crc" IS NOT NULL
UNION
SELECT DISTINCT d."IdDevedor" AS crc
FROM public.carteira_debitos cd
JOIN public."Debitos" d ON cd.guia_id = d."IdGuia"
JOIN public."Contribuintes" c ON d."IdDevedor" = c."CRC"
WHERE cd.carteira_id = p_carteira_id
  AND d."IdDevedor" IS NOT NULL;
$$ LANGUAGE sql SECURITY INVOKER;

GRANT EXECUTE ON FUNCTION public.get_crcs_by_carteira(uuid) TO authenticated;
