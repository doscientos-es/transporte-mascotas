-- Carry the request's documents into letters created by either confirmation
-- path. Preserve the installed bodies, including numbering and payment logic.
do $migration$
declare
  target regprocedure;
  definition text;
  statement_old text;
  statement_new text;
  marker constant text := 'request.billing_payer, billing_client';
begin
  foreach target in array array[
    'public.confirm_transport_request(uuid,uuid,uuid,uuid,text)'::regprocedure,
    'public.auto_finalize_paid_transport(uuid,timestamptz,jsonb,jsonb)'::regprocedure
  ]
  loop
    definition := pg_get_functiondef(target);
    statement_old := substring(definition from 'insert into public\.carriage_letters \([\s\S]+?\);');
    if statement_old is null
      or position('accompanying_documents' in statement_old) > 0
      or (length(definition) - length(replace(definition, statement_old, ''))) <> length(statement_old)
      or (length(statement_old) - length(replace(statement_old, 'billing_payer, billing_client, entry_source', '')))
        <> length('billing_payer, billing_client, entry_source')
      or (length(statement_old) - length(replace(statement_old, marker, ''))) <> length(marker)
    then
      raise exception 'Unexpected carriage letter INSERT in %; migration aborted', target;
    end if;
    statement_new := replace(
      statement_old, 'billing_payer, billing_client, entry_source',
      'billing_payer, billing_client, accompanying_documents, entry_source'
    );
    statement_new := replace(statement_new, marker, marker || ', request.accompanying_documents');
    execute replace(definition, statement_old, statement_new);
  end loop;
end;
$migration$;

-- These helpers remain available to their SECURITY DEFINER callers only.
revoke execute on function
  public.submit_transport_request(text,text,text,uuid,text,text,date,text,jsonb,public.payer_type,jsonb,text,text,text,text,text),
  public.submit_transport_request_admin(text,text,text,uuid,text,text,date,text,jsonb,public.payer_type,jsonb,text,text,text,text,text)
  from public, anon, authenticated;

notify pgrst, 'reload schema';
