import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  mockAnalysisPosts,
  mockGlossary,
  mockGuides,
  mockProfile,
  mockRecommendedPortfolios,
} from "./mock.ts";

describe("mockProfile", () => {
  it("traz conta, corretoras e datas em ISO", () => {
    const profile = mockProfile();

    assert.match(profile.email, /@/);
    assert.equal(profile.initials.length, 2);
    assert.ok(profile.brokers.length > 0);
    for (const instante of [profile.memberSince, ...profile.brokers.map((b) => b.connectedAt)]) {
      assert.match(instante, /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/);
    }
  });
});

describe("biblioteca de educação", () => {
  it("todo guia tem nível conhecido, tempo e categoria", () => {
    for (const guide of mockGuides()) {
      assert.ok(["iniciante", "intermediario", "avancado"].includes(guide.level), guide.level);
      assert.ok(guide.minutes > 0);
      assert.ok(guide.category.length > 0);
      assert.ok(guide.description.length > 0);
    }
  });

  it("há guia exclusivo e guia aberto", () => {
    const guides = mockGuides();
    // O selo só significa algo se não estiver em todos.
    assert.ok(guides.some((guide) => guide.exclusive));
    assert.ok(guides.some((guide) => !guide.exclusive));
  });

  it("o glossário não repete termo e define todos", () => {
    const terms = mockGlossary();
    const nomes = terms.map((item) => item.term.toLowerCase());

    assert.equal(new Set(nomes).size, nomes.length);
    for (const item of terms) {
      assert.ok(item.definition.length > 20, item.term);
      assert.ok(item.category.length > 0, item.term);
    }
  });
});

describe("mockAnalysisPosts", () => {
  it("toda análise tem slug único, corpo e pontos-chave", () => {
    const posts = mockAnalysisPosts();
    const slugs = posts.map((post) => post.slug);

    assert.equal(new Set(slugs).size, slugs.length);
    for (const post of posts) {
      assert.match(post.slug, /^[a-z0-9-]+$/);
      assert.ok(post.body.length >= 3, post.slug);
      assert.ok(post.takeaways.length >= 2, post.slug);
      assert.ok(post.minutes > 0);
      assert.ok(post.tags.length > 0, post.slug);
    }
  });

  it("toda análise é assinada e datada", () => {
    for (const post of mockAnalysisPosts()) {
      assert.ok(post.author.name.length > 0, post.slug);
      assert.equal(post.author.initials.length, 2, post.slug);
      // Sem assinatura e sem data, análise vira boato.
      assert.match(post.publishedAt, /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/);
    }
  });

  it("a direção é uma das três leituras possíveis", () => {
    for (const post of mockAnalysisPosts()) {
      assert.ok(["alta", "baixa", "neutro"].includes(post.direction), post.direction);
    }
  });

  it("vem da mais recente para a mais antiga", () => {
    const datas = mockAnalysisPosts().map((post) => post.publishedAt);
    assert.deepEqual(datas, [...datas].sort().reverse());
  });
});

describe("mockRecommendedPortfolios", () => {
  it("os três perfis existem, sem repetir", () => {
    const perfis = mockRecommendedPortfolios().map((item) => item.profile);
    assert.deepEqual([...perfis].sort(), ["arrojada", "conservadora", "moderada"]);
  });

  it("cada carteira recomendada soma exatamente 100%", () => {
    for (const portfolio of mockRecommendedPortfolios()) {
      assert.equal(
        portfolio.allocation.reduce((total, slice) => total + slice.percent, 0),
        100,
        portfolio.profile,
      );
    }
  });

  it("nenhuma classe aparece duas vezes na mesma carteira", () => {
    for (const portfolio of mockRecommendedPortfolios()) {
      const classes = portfolio.allocation.map((slice) => slice.assetClass);
      assert.equal(new Set(classes).size, classes.length, portfolio.profile);
    }
  });

  it("o risco cresce do conservador ao arrojado", () => {
    const porPerfil = new Map(
      mockRecommendedPortfolios().map((item) => [item.profile, item]),
    );
    const bolsa = (perfil: "conservadora" | "moderada" | "arrojada") => {
      const carteira = porPerfil.get(perfil);
      return (
        carteira?.allocation
          .filter((slice) => ["stocks", "etf", "crypto"].includes(slice.assetClass))
          .reduce((total, slice) => total + slice.percent, 0) ?? 0
      );
    };

    // Se esta ordem se invertesse, os rótulos estariam mentindo.
    assert.ok(bolsa("conservadora") < bolsa("moderada"));
    assert.ok(bolsa("moderada") < bolsa("arrojada"));

    const horizonte = (perfil: "conservadora" | "moderada" | "arrojada") =>
      porPerfil.get(perfil)?.horizonYears ?? 0;
    assert.ok(horizonte("conservadora") < horizonte("moderada"));
    assert.ok(horizonte("moderada") < horizonte("arrojada"));
  });
});
