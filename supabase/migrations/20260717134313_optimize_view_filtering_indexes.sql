-- =====================================================
-- Additional performance indexes for filtered queries
-- Targets: ExercicioLancto filtering, vlr_total aggregation,
-- and pagination ordering by Nome
-- =====================================================

-- 1. Partial index with ExercicioLancto FIRST for year-based filtering
--    The existing idx_debitos_available_group puts ExercicioLancto 3rd,
--    so year filters can't use it efficiently. This index puts it 1st.
CREATE INDEX IF NOT EXISTS idx_debitos_available_exercicio
  ON public."Debitos" ("ExercicioLancto", "IdGuia", "CodTributo", "IdOrigem", "IdDevedor")
  WHERE COALESCE(in_active_wallet, false) = false;

-- 2. Index on VlrParcela for faster SUM aggregation in the view
CREATE INDEX IF NOT EXISTS idx_debitos_vlrparcela
  ON public."Debitos" ("VlrParcela")
  WHERE COALESCE(in_active_wallet, false) = false;

-- 3. Index on VlrTotalGuia for faster MAX aggregation
CREATE INDEX IF NOT EXISTS idx_debitos_vlrtotalguia
  ON public."Debitos" ("VlrTotalGuia")
  WHERE COALESCE(in_active_wallet, false) = false;

-- 4. Index on Contribuintes(CRC, Nome) to support JOIN + ORDER BY Nome
--    CRC is the join key, Nome is the sort key
CREATE INDEX IF NOT EXISTS idx_contribuintes_crc_nome
  ON public."Contribuintes" ("CRC", "Nome");

-- 5. Index on Tributos(IdTributo, Descricao, Abreviacao) as covering index for the join
CREATE INDEX IF NOT EXISTS idx_tributos_id_desc_abrev
  ON public."Tributos" ("IdTributo", "Descricao", "Abreviacao");

-- 6. Index on Fisicos(IdFisico, Inscricao, ImovelEndereco, ImovelBairro) as covering for join + filter
CREATE INDEX IF NOT EXISTS idx_fisicos_id_insc_end_bairro
  ON public."Fisicos" ("IdFisico", "Inscricao", "ImovelEndereco", "ImovelBairro");

-- 7. Update planner statistics after adding indexes
ANALYZE public."Debitos";
ANALYZE public."Contribuintes";
ANALYZE public."Fisicos";
ANALYZE public."Tributos";
ANALYZE public."Fisico_outros";
