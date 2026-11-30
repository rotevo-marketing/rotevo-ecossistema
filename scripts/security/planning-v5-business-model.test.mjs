import test from "node:test";
import assert from "node:assert/strict";
import { businessModelReady, businessModelRelations, businessMonetization, businessOverview, canvasKeys, newBusinessModel, publicBusinessModel, readBusinessModelDraft, validBusinessModelTransition } from "../../src/lib/planning/businessModel.ts";
import { normalizeCompanyText } from "../../src/lib/planning/companyAnalysisRichText.ts";
import { projectForActivePresentation } from "../../src/lib/security/projectForPresentation.ts";

const primary = { ...newBusinessModel("primary"), name: "Empresa sintética", referenceDate: "2026-11-30",
  description: "Serviços e materiais de teste", creation: "Criação", delivery: "Entrega", capture: "Captura",
  revenues: [{ id: "r1", title: "Consultoria", description: "Receita de teste", monetization: "Por projeto", payer: "Empresas", situation: "operating" }],
  canvas: Object.fromEntries(canvasKeys.map(key => [key, [`${key} 1`, `${key} 2`]])) };
const secondary = { ...primary, id: "secondary", name: "Material sintético", revenues: [] };
const draft = { models: [primary, secondary], status: "draft" };
const review = { ...draft, status: "review" };
const approved = { ...draft, status: "approved" };

test("02.02 preserva modelos independentes, nove listas e monetização vinculada à sua receita", () => {
  assert.deepEqual(readBusinessModelDraft(JSON.parse(JSON.stringify(draft))), draft);
  assert.equal(canvasKeys.length, 9);
  assert.equal(businessModelReady(draft), true);
  assert.equal(businessModelReady({ models: [newBusinessModel("incomplete")] }), false);
  assert.equal(readBusinessModelDraft({ ...draft, models: [primary, primary] }), null);
  assert.equal(readBusinessModelDraft({ ...draft, models: [{ ...primary, referenceDate: "2026-02-30" }] }), null);
  assert.equal(readBusinessModelDraft({ ...draft, models: [{ ...primary, confidentialRevenue: 12 }] }), null);
  assert.equal(readBusinessModelDraft({ ...draft, models: [{ ...primary, fronts: [{ id: "x", title: "Frente", description: "", situation: "unknown" }] }] }), null);
});

test("02.02 exige revisão e aprovação antes de disponibilizar o snapshot salvo", () => {
  const published = publicBusinessModel(approved);
  assert.ok(published);
  assert.equal(validBusinessModelTransition(undefined, draft, undefined, undefined), true);
  assert.equal(validBusinessModelTransition(draft, approved, undefined, undefined), false);
  assert.equal(validBusinessModelTransition(draft, review, undefined, undefined), true);
  assert.equal(validBusinessModelTransition(review, approved, undefined, undefined), true);
  assert.equal(validBusinessModelTransition(review, approved, undefined, published), false);
  assert.equal(validBusinessModelTransition(approved, approved, undefined, published), true);
  assert.equal(validBusinessModelTransition(approved, approved, published, null), false);
  const updated = { ...draft, models: [{ ...primary, name: "Somente no rascunho" }] };
  assert.equal(validBusinessModelTransition(approved, updated, published, published), true);
  assert.equal(validBusinessModelTransition(approved, updated, published, publicBusinessModel(updated)), false);
  assert.equal(validBusinessModelTransition({ legacy: true }, draft, undefined, undefined), false);
});

test("02.02 disponibiliza ao cliente apenas a versão publicada pelo acesso já existente", () => {
  const snapshot = publicBusinessModel(approved);
  const row = { id: "fixture", client_id: "fixture-client", title: "Sintético", slug: "fixture", description: null, status: "published", clients: null,
    data: { planningStructureVersion: 5, portalModules: ["planning"], businessModel0202: { models: [{ ...primary, name: "Rascunho privado" }], status: "draft" } } };
  assert.equal(projectForActivePresentation(row, false, ["planning"]).data.businessModel0202, undefined);
  const released = { ...row, data: { ...row.data, publishedBusinessModel0202: snapshot } };
  const client = projectForActivePresentation(released, false, ["planning"]);
  assert.deepEqual(client.data.businessModel0202, snapshot);
  assert.doesNotMatch(JSON.stringify(client), /Rascunho privado|"status":"approved"/);
  assert.equal(projectForActivePresentation({ ...released, status: "draft" }, false, ["planning"]), null);
  assert.equal(projectForActivePresentation(released, false, ["execution"]), null);
});

test("02.02 aceita dados anteriores e conserva análise integrada formatada em três modelos independentes", () => {
  const legacy = { ...primary };
  delete legacy.situation;
  assert.deepEqual(readBusinessModelDraft({ models: [legacy], status: "draft" }), { models: [legacy], status: "draft" });
  const rich = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Análise integrada", marks: [{ type: "bold" }] }] }] };
  const models = [primary, secondary, { ...primary, id: "third", name: "Terceiro modelo", situation: "implementing", canvas: { ...primary.canvas, segments: ["Terceiro segmento"] } }];
  const next = { models, status: "review", integratedAnalysis: { analysis: rich, findings: [], conclusion: "" } };
  assert.deepEqual(readBusinessModelDraft(JSON.parse(JSON.stringify(next))), next);
  assert.deepEqual(publicBusinessModel(next).integratedAnalysis.analysis, rich);
  const edited = { ...next.integratedAnalysis, conclusion: "Edição após revisão" };
  assert.equal(validBusinessModelTransition(next, { ...next, status: "approved", integratedAnalysis: edited }, undefined, undefined), false);
  const invalid = { type: "doc", content: [{ type: "script", text: "inválido" }] };
  assert.equal(readBusinessModelDraft({ ...next, integratedAnalysis: { ...edited, analysis: invalid } }), null);
});

test("02.02 conserva os dados antigos e consolida as relações por identificador de modelo", () => {
  const reference = { ...draft, models: [{ ...primary, costs: [{ id: "ct", title: "Tecnologia", description: "Sistemas" }] }, secondary] };
  const legacy = JSON.stringify(reference);
  const overview = businessOverview(reference);
  assert.deepEqual(overview.costs[0].modelIds, [primary.id]);
  assert.deepEqual(businessModelRelations(overview, primary.id).map(item => item.id), ["r1", "ct"]);
  assert.equal(JSON.stringify(reference), legacy);
  assert.ok(readBusinessModelDraft(reference));
  for (let count = 1; count <= 4; count++) {
    const models = Array.from({ length: count }, (_, index) => ({ ...newBusinessModel(`mn-${index}`), name: `Modelo ${index}`, situation: index ? "developing" : "operating",
      canvas: Object.fromEntries(canvasKeys.map(key => [key, [`${index}: ${key}`, "Texto completo ".repeat(46)]])), canvasContext: { segments: "Contexto" } }));
    const modelIds = models.map(model => model.id);
    const consolidated = { ...businessOverview({ models: [] }), name: "Empresa sintética", referenceDate: "2026-11-30", description: "Caracterização completa",
      fronts: [{ id: "front", modelIds, title: "Frente compartilhada", description: "Atendimento", situation: "operating" }],
      costs: [{ id: "shared", modelIds, title: "Tecnologia", description: "Sistemas", nature: "Compartilhada", caveats: "" }],
      revenues: models.map((model, index) => ({ id: `rev-${index}`, modelId: model.id, title: "Assinatura", description: "Origem", payer: "Empresas",
        monetization: "Assinatura", situation: index ? "unconfirmed" : "operating", notes: "", frequency: "Mensal", caveats: "" })),
      extras: [{ id: "table", kind: "table", title: "Comparação", description: "", rows: [["Modelo", "Canal"], ["A", "Direto"]] }],
    };
    const value = { models, overview: consolidated, status: "draft" };
    assert.deepEqual(readBusinessModelDraft(JSON.parse(JSON.stringify(value))), value);
    assert.equal(businessModelReady(value), true);
    assert.equal(businessMonetization(consolidated.revenues).length, Math.min(2, count));
    assert.equal(businessModelRelations(consolidated, modelIds[0]).length, 3);
    assert.equal(readBusinessModelDraft({ ...value, models: models.slice(1) }), null);
    assert.deepEqual(readBusinessModelDraft({ ...value, models: models.slice().reverse() }).overview.costs[0].modelIds, modelIds);
    const review = { ...value, status: "review" };
    assert.equal(validBusinessModelTransition(value, review, undefined, undefined), true);
    assert.equal(validBusinessModelTransition(review, { ...review, status: "approved", overview: { ...consolidated, name: "Mudança" } }, undefined, undefined), false);
    assert.equal(validBusinessModelTransition(value, { models, status: "draft" }, undefined, undefined), false);
  }
});

test("02.02 renderiza formatação avançada apenas a partir de atributos e marcas permitidos", () => {
  const expected = { type: "doc", content: [{ type: "heading", attrs: { level: 2, textAlign: "center" }, content: [
    { type: "text", text: "Título", marks: [{ type: "bold" }, { type: "strike" }] },
  ] }, { type: "paragraph", attrs: { textAlign: "justify" } }] };
  assert.deepEqual(normalizeCompanyText(expected, true), expected);
  assert.equal(normalizeCompanyText(expected), null);
  const outsideStyle = { ...expected.content[0], attrs: { level: 2, textAlign: "fixed", background: "red" } };
  assert.deepEqual(normalizeCompanyText({ ...expected, content: [outsideStyle] }, true).content[0].attrs, { level: 2 });
  assert.equal(normalizeCompanyText({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Link", marks: [{ type: "link", attrs: { href: "javascript:invalid" } }] }] }] }, true), null);
});
