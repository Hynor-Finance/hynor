# Espaços

Um espaço define de quem são os dados: de uma pessoa (`personal`) ou de uma empresa (`business`, que chega no F9+).

- **O espaço pessoal tem o mesmo id do usuário.** Ele é criado com a conta (`workspaces/personal.ts`). Para as contas que já existiam, a migração `0014_espacos` cria o espaço pessoal. Assim, toda tabela do Personal separada por `user_id` já fica separada pelo espaço pessoal, e a política `user_id = hynor_tenant()` continua valendo.
- **Tabelas do Business** têm `workspace_id uuid not null references workspaces(id) on delete cascade` e a política abaixo, com ENABLE e FORCE, como nas outras tabelas:

  ```sql
  CREATE POLICY "tenant" ON "<tabela>"
    USING (hynor_tenant() IS NULL OR "workspace_id" = ANY (hynor_workspaces()))
    WITH CHECK (hynor_tenant() IS NULL OR "workspace_id" = ANY (hynor_workspaces()));
  ```

- `hynor_workspaces()` devolve os espaços de quem está na sessão. Ela lê `workspace_members`, que já está sob RLS: cada pessoa só vê as próprias participações.
- Ainda falta, e chega com o Business: convites, papéis (`admin` e `member`), um admin listar os membros do espaço e escolher o espaço ativo na interface.
- `GET /api/workspaces` lista os espaços da pessoa.
