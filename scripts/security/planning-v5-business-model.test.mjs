import test from "node:test";
import assert from "node:assert/strict";
import { businessModelReady, canvasKeys, newBusinessModel, publicBusinessModel, readBusinessModelDraft, validBusinessModelTransition } from "../../src/lib/planning/businessModel.ts";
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
