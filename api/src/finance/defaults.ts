/**
 * Categories every new account starts with. The user renames, archives and
 * adds freely; these only spare a blank screen on day one.
 */

type Seed = {
  name: string;
  kind: "income" | "expense";
  essential?: boolean;
  fixed?: boolean;
  passive?: boolean;
  children?: string[];
};

export const DEFAULT_CATEGORIES: Seed[] = [
  { name: "Salário", kind: "income", fixed: true },
  { name: "Renda extra", kind: "income" },
  { name: "Rendimentos", kind: "income", passive: true, children: ["Juros", "Dividendos", "Aluguéis recebidos"] },
  { name: "Reembolsos", kind: "income" },
  { name: "Moradia", kind: "expense", essential: true, fixed: true, children: ["Aluguel", "Condomínio", "Energia", "Água", "Internet", "Gás"] },
  { name: "Alimentação", kind: "expense", essential: true, children: ["Mercado", "Restaurantes", "Delivery"] },
  { name: "Transporte", kind: "expense", essential: true, children: ["Combustível", "Aplicativos", "Transporte público", "Manutenção"] },
  { name: "Saúde", kind: "expense", essential: true, children: ["Plano de saúde", "Farmácia", "Consultas"] },
  { name: "Educação", kind: "expense", essential: true, fixed: true, children: ["Mensalidade", "Cursos", "Livros"] },
  { name: "Lazer", kind: "expense", children: ["Viagens", "Passeios", "Hobbies"] },
  { name: "Assinaturas", kind: "expense", fixed: true, children: ["Streaming", "Software", "Academia"] },
  { name: "Compras", kind: "expense", children: ["Roupas", "Eletrônicos", "Casa"] },
  { name: "Cuidados pessoais", kind: "expense" },
  { name: "Impostos e tarifas", kind: "expense", essential: true, children: ["Tarifas bancárias", "IPTU", "IPVA"] },
  { name: "Juros e encargos", kind: "expense" },
  { name: "Presentes e doações", kind: "expense" },
  { name: "Pets", kind: "expense" },
  { name: "Outros", kind: "expense" },
];
