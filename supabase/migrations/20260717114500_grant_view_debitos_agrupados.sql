DO $$
BEGIN
  -- Grant select access to authenticated and anon roles for the view
  GRANT SELECT ON public.view_debitos_agrupados TO authenticated;
  GRANT SELECT ON public.view_debitos_agrupados TO anon;
END $$;
