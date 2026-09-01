-- Migration: Create tables for campanhas and disparos_campanha + seed WhatsApp and Email templates for refis_2026_geral
-- Date: 2026-09-01

CREATE TABLE IF NOT EXISTS public.campanhas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome TEXT NOT NULL,
  canal TEXT NOT NULL CHECK (canal IN ('WhatsApp', 'Email')),
  template_id UUID,
  template_nome TEXT,
  mensagem_preview TEXT,
  total_selecionados INTEGER NOT NULL DEFAULT 0,
  total_processados INTEGER NOT NULL DEFAULT 0,
  total_enviados INTEGER NOT NULL DEFAULT 0,
  total_falhas INTEGER NOT NULL DEFAULT 0,
  total_sem_contato INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'Processando' CHECK (status IN ('Processando', 'Concluída', 'Erro', 'Agendada', 'Cancelada')),
  filtros_aplicados JSONB DEFAULT '{}'::jsonb,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.disparos_campanha (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campanha_id UUID NOT NULL REFERENCES public.campanhas(id) ON DELETE CASCADE,
  contribuinte_crc BIGINT NOT NULL REFERENCES public."Contribuintes"("CRC") ON DELETE CASCADE,
  contribuinte_nome TEXT,
  contribuinte_cpf TEXT,
  canal TEXT NOT NULL CHECK (canal IN ('WhatsApp', 'Email')),
  destino TEXT,
  status TEXT NOT NULL DEFAULT 'Processando' CHECK (status IN ('Processando', 'Enviado', 'Falha', 'Sem_Contato', 'Invalido')),
  mensagem_erro TEXT,
  payload_enviado JSONB,
  meta_message_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_campanhas_created_at ON public.campanhas(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_disparos_campanha_campanha_id ON public.disparos_campanha(campanha_id);
CREATE INDEX IF NOT EXISTS idx_disparos_campanha_crc ON public.disparos_campanha(contribuinte_crc);
CREATE INDEX IF NOT EXISTS idx_disparos_campanha_status ON public.disparos_campanha(status);

-- RLS Policies
ALTER TABLE public.campanhas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.disparos_campanha ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "authenticated_all_campanhas" ON public.campanhas;
CREATE POLICY "authenticated_all_campanhas" ON public.campanhas
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "authenticated_all_disparos_campanha" ON public.disparos_campanha;
CREATE POLICY "authenticated_all_disparos_campanha" ON public.disparos_campanha
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Seed WhatsApp template: refis_2026_geral
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.whatsapp_templates WHERE nome_meta = 'refis_2026_geral') THEN
    INSERT INTO public.whatsapp_templates (
      id,
      nome_meta,
      variaveis,
      texto_completo,
      mapeamento_variaveis
    ) VALUES (
      gen_random_uuid(),
      'refis_2026_geral',
      '["contribuinte"]'::jsonb,
      'REFIS 2026 OURINHOS!
Prezado {{contribuinte}}, 

Última chance para aproveitar o REFIS 2026 !

Parcele ou quite seu IPTU, ISS, Taxas eventualmente em aberto. 

✅ DESCONTOS: Até 100 % dos juros e multas de mora e da SELIC até o limite da inflação.

✅ PARCELAMENTO : Escolha pagar em 8, 24, 36, 48 ou até 60 vezes!

Evite cobranças de encargos futuros, negativações ou bloqueios de crédito e contribua para o desenvolvimento de nossa Ourinhos.

*Caso já tenha regularizado sua situação fiscal, favor ignorar essa mensagem.
Secretaria de Finanças - Prefeitura de Ourinhos',
      '{"contribuinte": "Contribuintes.Nome"}'::jsonb
    );
  END IF;
END $$;

-- Seed Email template: REFIS 2026 Geral
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.email_templates WHERE nome = 'REFIS 2026 Geral' OR nome = 'refis_2026_geral') THEN
    INSERT INTO public.email_templates (
      id,
      nome,
      assunto,
      corpo,
      mapeamento_variaveis
    ) VALUES (
      gen_random_uuid(),
      'REFIS 2026 Geral',
      'REFIS 2026 OURINHOS - Última chance para regularizar seus tributos',
      'REFIS 2026 OURINHOS!
Prezado {{contribuinte}}, 

Última chance para aproveitar o REFIS 2026 !

Parcele ou quite seu IPTU, ISS, Taxas eventualmente em aberto. 

✅ DESCONTOS: Até 100 % dos juros e multas de mora e da SELIC até o limite da inflação.

✅ PARCELAMENTO : Escolha pagar em 8, 24, 36, 48 ou até 60 vezes!

Evite cobranças de encargos futuros, negativações ou bloqueios de crédito e contribua para o desenvolvimento de nossa Ourinhos.

*Caso já tenha regularizado sua situação fiscal, favor ignorar essa mensagem.
Secretaria de Finanças - Prefeitura de Ourinhos',
      '{"contribuinte": "Contribuintes.Nome"}'::jsonb
    );
  END IF;
END $$;

-- Optimized RPC for fetching contribuintes for campanhas with contact validation
CREATE OR REPLACE FUNCTION public.get_contribuintes_campanha(
  p_search TEXT DEFAULT '',
  p_cpf TEXT DEFAULT '',
  p_contact_filter TEXT DEFAULT 'todos',
  p_limit INTEGER DEFAULT 50,
  p_offset INTEGER DEFAULT 0
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_total BIGINT;
  v_data JSONB;
BEGIN
  SELECT COUNT(*) INTO v_total
  FROM public."Contribuintes" c
  WHERE
    (p_search = '' OR c."Nome" ILIKE '%' || p_search || '%' OR c."CgcCpf" ILIKE '%' || p_search || '%')
    AND (p_cpf = '' OR c."CgcCpf" ILIKE '%' || p_cpf || '%')
    AND CASE p_contact_filter
      WHEN 'com_telefone' THEN (
        (c."Telefones" IS NOT NULL AND TRIM(c."Telefones") <> '')
        OR EXISTS (
          SELECT 1 FROM public.contatos ct
          WHERE ct.contribuinte_crc = c."CRC"
          AND (ct.tipo ILIKE '%telefone%' OR ct.tipo ILIKE '%celular%')
          AND ct.valor IS NOT NULL AND TRIM(ct.valor) <> ''
        )
      )
      WHEN 'com_email' THEN (
        (c."Email" IS NOT NULL AND TRIM(c."Email") <> '')
        OR EXISTS (
          SELECT 1 FROM public.contatos ct
          WHERE ct.contribuinte_crc = c."CRC"
          AND ct.tipo = 'email'
          AND ct.valor IS NOT NULL AND TRIM(ct.valor) <> ''
        )
      )
      WHEN 'com_ambos' THEN (
        ((c."Telefones" IS NOT NULL AND TRIM(c."Telefones") <> '') OR EXISTS (
          SELECT 1 FROM public.contatos ct WHERE ct.contribuinte_crc = c."CRC" AND (ct.tipo ILIKE '%telefone%' OR ct.tipo ILIKE '%celular%') AND ct.valor IS NOT NULL AND TRIM(ct.valor) <> ''
        ))
        AND
        ((c."Email" IS NOT NULL AND TRIM(c."Email") <> '') OR EXISTS (
          SELECT 1 FROM public.contatos ct WHERE ct.contribuinte_crc = c."CRC" AND ct.tipo = 'email' AND ct.valor IS NOT NULL AND TRIM(ct.valor) <> ''
        ))
      )
      WHEN 'sem_telefone' THEN NOT EXISTS (
        SELECT 1 FROM public.contatos ct
        WHERE ct.contribuinte_crc = c."CRC"
        AND (ct.tipo ILIKE '%telefone%' OR ct.tipo ILIKE '%celular%')
      ) AND (c."Telefones" IS NULL OR TRIM(c."Telefones") = '')
      WHEN 'sem_email' THEN NOT EXISTS (
        SELECT 1 FROM public.contatos ct
        WHERE ct.contribuinte_crc = c."CRC"
        AND ct.tipo = 'email'
      ) AND (c."Email" IS NULL OR TRIM(c."Email") = '')
      ELSE true
    END;

  WITH page_contribuintes AS (
    SELECT c."CRC", c."Nome", c."CgcCpf", c."Email", c."Telefones", c."TpPessoa"
    FROM public."Contribuintes" c
    WHERE
      (p_search = '' OR c."Nome" ILIKE '%' || p_search || '%' OR c."CgcCpf" ILIKE '%' || p_search || '%')
      AND (p_cpf = '' OR c."CgcCpf" ILIKE '%' || p_cpf || '%')
      AND CASE p_contact_filter
        WHEN 'com_telefone' THEN (
          (c."Telefones" IS NOT NULL AND TRIM(c."Telefones") <> '')
          OR EXISTS (
            SELECT 1 FROM public.contatos ct
            WHERE ct.contribuinte_crc = c."CRC"
            AND (ct.tipo ILIKE '%telefone%' OR ct.tipo ILIKE '%celular%')
            AND ct.valor IS NOT NULL AND TRIM(ct.valor) <> ''
          )
        )
        WHEN 'com_email' THEN (
          (c."Email" IS NOT NULL AND TRIM(c."Email") <> '')
          OR EXISTS (
            SELECT 1 FROM public.contatos ct
            WHERE ct.contribuinte_crc = c."CRC"
            AND ct.tipo = 'email'
            AND ct.valor IS NOT NULL AND TRIM(ct.valor) <> ''
          )
        )
        WHEN 'com_ambos' THEN (
          ((c."Telefones" IS NOT NULL AND TRIM(c."Telefones") <> '') OR EXISTS (
            SELECT 1 FROM public.contatos ct WHERE ct.contribuinte_crc = c."CRC" AND (ct.tipo ILIKE '%telefone%' OR ct.tipo ILIKE '%celular%') AND ct.valor IS NOT NULL AND TRIM(ct.valor) <> ''
          ))
          AND
          ((c."Email" IS NOT NULL AND TRIM(c."Email") <> '') OR EXISTS (
            SELECT 1 FROM public.contatos ct WHERE ct.contribuinte_crc = c."CRC" AND ct.tipo = 'email' AND ct.valor IS NOT NULL AND TRIM(ct.valor) <> ''
          ))
        )
        WHEN 'sem_telefone' THEN NOT EXISTS (
          SELECT 1 FROM public.contatos ct
          WHERE ct.contribuinte_crc = c."CRC"
          AND (ct.tipo ILIKE '%telefone%' OR ct.tipo ILIKE '%celular%')
        ) AND (c."Telefones" IS NULL OR TRIM(c."Telefones") = '')
        WHEN 'sem_email' THEN NOT EXISTS (
          SELECT 1 FROM public.contatos ct
          WHERE ct.contribuinte_crc = c."CRC"
          AND ct.tipo = 'email'
        ) AND (c."Email" IS NULL OR TRIM(c."Email") = '')
        ELSE true
      END
    ORDER BY c."Nome" NULLS LAST
    LIMIT p_limit OFFSET p_offset
  ),
  contatos_agg AS (
    SELECT ct.contribuinte_crc,
      jsonb_agg(jsonb_build_object('id', ct.id, 'tipo', ct.tipo, 'valor', ct.valor, 'principal', ct.principal)) AS contatos_json
    FROM public.contatos ct
    WHERE ct.contribuinte_crc IN (SELECT "CRC" FROM page_contribuintes)
    GROUP BY ct.contribuinte_crc
  )
  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb) INTO v_data
  FROM (
    SELECT
      pc."CRC" as "CRC", pc."Nome" as "Nome", pc."CgcCpf" as "CgcCpf",
      pc."Email" as "Email", pc."Telefones" as "Telefones", pc."TpPessoa" as "TpPessoa",
      COALESCE(ca.contatos_json, '[]'::jsonb) as contatos
    FROM page_contribuintes pc
    LEFT JOIN contatos_agg ca ON ca.contribuinte_crc = pc."CRC"
    ORDER BY pc."Nome" NULLS LAST
  ) t;

  RETURN jsonb_build_object('data', v_data, 'total', v_total);
END;
$$;

-- Function to get all matching CRCs for mass campaign dispatch
CREATE OR REPLACE FUNCTION public.get_campanha_all_crcs(
  p_search TEXT DEFAULT '',
  p_cpf TEXT DEFAULT '',
  p_contact_filter TEXT DEFAULT 'todos'
)
RETURNS TABLE(crc BIGINT)
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT c."CRC"
  FROM public."Contribuintes" c
  WHERE
    (p_search = '' OR c."Nome" ILIKE '%' || p_search || '%' OR c."CgcCpf" ILIKE '%' || p_search || '%')
    AND (p_cpf = '' OR c."CgcCpf" ILIKE '%' || p_cpf || '%')
    AND CASE p_contact_filter
      WHEN 'com_telefone' THEN (
        (c."Telefones" IS NOT NULL AND TRIM(c."Telefones") <> '')
        OR EXISTS (
          SELECT 1 FROM public.contatos ct
          WHERE ct.contribuinte_crc = c."CRC"
          AND (ct.tipo ILIKE '%telefone%' OR ct.tipo ILIKE '%celular%')
          AND ct.valor IS NOT NULL AND TRIM(ct.valor) <> ''
        )
      )
      WHEN 'com_email' THEN (
        (c."Email" IS NOT NULL AND TRIM(c."Email") <> '')
        OR EXISTS (
          SELECT 1 FROM public.contatos ct
          WHERE ct.contribuinte_crc = c."CRC"
          AND ct.tipo = 'email'
          AND ct.valor IS NOT NULL AND TRIM(ct.valor) <> ''
        )
      )
      WHEN 'com_ambos' THEN (
        ((c."Telefones" IS NOT NULL AND TRIM(c."Telefones") <> '') OR EXISTS (
          SELECT 1 FROM public.contatos ct WHERE ct.contribuinte_crc = c."CRC" AND (ct.tipo ILIKE '%telefone%' OR ct.tipo ILIKE '%celular%') AND ct.valor IS NOT NULL AND TRIM(ct.valor) <> ''
        ))
        AND
        ((c."Email" IS NOT NULL AND TRIM(c."Email") <> '') OR EXISTS (
          SELECT 1 FROM public.contatos ct WHERE ct.contribuinte_crc = c."CRC" AND ct.tipo = 'email' AND ct.valor IS NOT NULL AND TRIM(ct.valor) <> ''
        ))
      )
      WHEN 'sem_telefone' THEN NOT EXISTS (
        SELECT 1 FROM public.contatos ct
        WHERE ct.contribuinte_crc = c."CRC"
        AND (ct.tipo ILIKE '%telefone%' OR ct.tipo ILIKE '%celular%')
      ) AND (c."Telefones" IS NULL OR TRIM(c."Telefones") = '')
      WHEN 'sem_email' THEN NOT EXISTS (
        SELECT 1 FROM public.contatos ct
        WHERE ct.contribuinte_crc = c."CRC"
        AND ct.tipo = 'email'
      ) AND (c."Email" IS NULL OR TRIM(c."Email") = '')
      ELSE true
    END
  ORDER BY c."Nome" NULLS LAST;
$$;
